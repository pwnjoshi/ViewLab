// The project editor: screens + outline + library | canvas / code | inspector.
import { h, icon } from "./icons.js";
import { isUserFileKey, isImageName, isImageData, imageExt, MAX_IMAGE_BYTES, MAX_IMAGES } from "./model.js";
import { CATALOG, GROUPS, customViewName, versionLess, DEVICES, clone, findComponent, makeComponent, makeScreen, screenById, swiftTypeName, uid, walk } from "./model.js";
import { History } from "./store.js";
import { Preview, PreviewGroup } from "./render.js";
import { generate, typeNames } from "./codegen.js";
import { componentInspector, screenInspector, appInspector } from "./inspector.js";
import { symbolPickerButton } from "./ui.js";
import { LiveSwiftUI } from "./swiftui/live.js";
import { bracketPairs } from "./codeeditor.js";
import { appIcon, confirmSheet, fullscreenButton, menu, sheet, getTheme, setTheme, themeIcon, toast } from "./ui.js";
import { exportProjectFile, exportSource, runOnPhone, shareLink, syncLive } from "./share.js";
import { zip, download } from "./zip.js";
import { parseScreen, carryIds } from "./swiftparse.js";
import { CodeEditor } from "./codeeditor.js";
import { VIEWS, MODIFIERS, VALUES, KEYWORDS } from "./swiftapi.js";
import { fileInspector, historyInspector, quickHelp } from "./inspectors.js";
import { captureScreen, screenshotName } from "./screenshot.js";

export function openEditor(app, project, { autorun = false } = {}) {
  const hist = new History(project, () => {});
  const st = {
    screenId: (project.navigation === "tabs" ? project.tabs[0]?.screenId : project.rootScreenId) ?? project.screens[0].id,
    selected: null,
    view: !project.codeOnly && localStorage.getItem("webui.studio.view") === "design" ? "design" : "code", // code (default) | design
    mode: "interact",   // interact (default: use the app) | select (click views to edit them)
    inspTab: localStorage.getItem("webui.studio.inspTab") ?? "attributes",
    codeFile: null,
    runError: /** @type {any} */ (null), // why the running app stopped, or null
  };
  const P = () => hist.project;
  st.closedGroups ??= new Set();
  st.navTab ??= "project";
  st.navFilter ??= "";
  st.findQuery ??= "";
  st.tabs ??= [];
  st.log ??= [];
  st.consoleTab ??= "console";
  st.issuesOpen ??= true;
  /** @type {((line: number) => void) | null} */
  var jumpUpdate = null;
  const screen = () => screenById(P(), st.screenId) ?? P().screens[0];

  /** All edits go through here. opts.rerender refreshes the inspector (structural changes). */
  function edit(fn, label = "edit", opts = {}) {
    // A design edit to a screen that has hand-written code regenerates that screen's code from the
    // design (the Code editor and the canvas must agree). Undo brings the hand-written code back.
    const regenerated = [];
    hist.commit((p) => {
      const key = (s) => JSON.stringify({ ...s, source: null });
      const before = new Map(p.screens.filter((s) => s.source != null).map((s) => [s.id, key(s)]));
      fn(p);
      for (const s of p.screens) {
        if (!before.has(s.id) || before.get(s.id) === key(s)) continue;
        // only worth a warning when the hand-written code had parts the design can't hold
        if (parseScreen(s.source, { screen: s, project: p }).diags.some((d) => d.severity !== "info" && !d.availability)) regenerated.push(s.name);
        s.source = null;
      }
    }, label);
    if (regenerated.length) toast(`${regenerated[0]}.swift was rewritten from the design, dropping code the preview doesn't support. Use Undo to get it back.`);
    refresh({ inspector: !!opts.rerender });
  }

  // ---------- layout ----------
  const left = h("aside", { class: "panel glass left" });
  const right = h("aside", { class: "panel glass right" });
  const canvas = h("section", { class: "canvas glass" });
  const stage = h("div", { class: "canvas-stage" });
  const crumb = h("div", { class: "crumb glass" });
  const titleInput = h("input", { class: "title-input", value: project.name, maxLength: 60, "aria-label": "Project name",
    oninput: (e) => edit((p) => { p.name = e.target.value || "Untitled"; }, "name"),
    onkeydown: (e) => { if (e.key === "Enter") e.target.blur(); } });
  const iconSlot = h("span", {});
  const undoBtn = h("button", { class: "btn btn-icon btn-ghost", title: "Undo (Ctrl+Z)", "aria-label": "Undo", onclick: () => { hist.undo(); afterHistory(); } }, icon("arrow.uturn.backward"));
  const redoBtn = h("button", { class: "btn btn-icon btn-ghost", title: "Redo (Ctrl+Shift+Z)", "aria-label": "Redo", onclick: () => { hist.redo(); afterHistory(); } }, icon("arrow.uturn.forward"));
  const viewSeg = h("div", { class: "segmented", role: "group", "aria-label": "View" });
  const modeSeg = h("div", { class: "segmented", role: "group", "aria-label": "Canvas mode" });
  const themeBtn = h("button", { class: "btn btn-ghost", title: "Light or dark: the Studio and the iPhone preview", "aria-label": "Appearance",
    onclick: () => appearanceMenu() });
  const drawThemeBtn = () => themeBtn.replaceChildren(icon(themeIcon()), h("span", { class: "hide-md", text: "Appearance" }));
  drawThemeBtn();
  const isDrawer = () => matchMedia("(max-width: 860px)").matches;
  const navBtn = h("button", { class: "btn btn-icon btn-ghost", title: "Show or hide the navigator (Ctrl+0)", "aria-label": "Navigator",
    onclick: () => { if (isDrawer()) toggleDrawer(left); else { lay.left = !lay.left; applyLayout(); } } }, icon("sidebar.left"));
  const inspBtn = h("button", { class: "btn btn-icon btn-ghost", title: "Show or hide the inspector (Ctrl+Alt+0)", "aria-label": "Inspector",
    onclick: () => { if (isDrawer()) toggleDrawer(right); else { lay.right = !lay.right; applyLayout(); } } }, icon("sidebar.right"));
  const exportBtn = h("button", { class: "btn", onclick: () => exportMenu(exportBtn) }, icon("square.and.arrow.up"), h("span", { class: "hide-sm", text: "Export" }));

  const runBtn = h("button", { class: "btn btn-icon run-btn", title: "Run in the Simulator (Ctrl+R)", "aria-label": "Run", onclick: () => run() }, icon("play.fill"));
  const stopBtn = h("button", { class: "btn btn-icon btn-ghost", title: "Stop (Ctrl+.)", "aria-label": "Stop", disabled: true, onclick: () => stop() }, icon("stop.fill"));
  const activity = h("div", { class: "activity hide-md" });
  const bar = h("header", { class: "bar glass" },
    h("a", { class: "btn btn-icon btn-ghost", href: "/studio", title: "All projects", "aria-label": "All projects", onclick: () => hist.flush() }, icon("chevron.left")),
    navBtn,
    iconSlot, titleInput,
    h("div", { class: "sep hide-sm" }), runBtn, stopBtn, activity,
    h("div", { class: "sep hide-sm" }), undoBtn, redoBtn,
    h("div", { class: "grow" }),
    viewSeg,
    h("div", { class: "grow" }),
    themeBtn,
    fullscreenButton(),
    h("button", { class: "btn hide-sm", onclick: () => runOnPhone(P()) }, icon("iphone"), "Run on iPhone"),
    exportBtn,
    inspBtn);

  const panes = h("div", { class: "panes" }, left, canvas, right);
  const root = h("div", { class: "editor" }, bar, panes);
  app.replaceChildren(root);

  function toggleDrawer(el) { el.classList.toggle("open"); }

  // ---------- panel layout: hide / show and drag-to-resize (remembered across sessions) ----------
  const LAYOUT_KEY = "webui.studio.layout";
  const LAYOUT_DEFAULT = { left: true, right: true, lw: innerWidth < 1100 ? 250 : 290, rw: innerWidth < 1100 ? 290 : 330, fw: 190, cw: 0 };
  const lay = { ...LAYOUT_DEFAULT };
  try { Object.assign(lay, JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? "{}")); } catch {}
  function applyLayout(save = true) {
    const codeMode = st.view === "code";
    panes.classList.toggle("hide-left", !lay.left);
    panes.classList.toggle("hide-right", !lay.right);
    panes.style.setProperty("--lw", !lay.left || codeMode ? "0px" : `${lay.lw}px`);
    panes.style.setProperty("--rw", lay.right ? `${lay.rw}px` : "0px");
    panes.style.setProperty("--fw", lay.left ? `${lay.fw}px` : "0px");
    panes.style.setProperty("--cw", lay.cw ? `${lay.cw}px` : "38%");
    navBtn.setAttribute("aria-pressed", String(lay.left));
    inspBtn.setAttribute("aria-pressed", String(lay.right));
    if (save) localStorage.setItem(LAYOUT_KEY, JSON.stringify(lay));
    requestAnimationFrame(() => preview?.fit?.());
  }
  /** A drag handle. `grow` is +1 when dragging right widens the panel, -1 when dragging left does. */
  function resizer(key, grow, min, max, measure) {
    const el = h("div", { class: "resizer", role: "separator", "aria-orientation": "vertical", title: "Drag to resize. Double-click to reset." });
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const x0 = e.clientX, w0 = lay[key] || measure?.() || LAYOUT_DEFAULT[key];
      document.body.classList.add("resizing");
      const move = (ev) => { lay[key] = Math.round(Math.max(min, Math.min(max(), w0 + grow * (ev.clientX - x0)))); applyLayout(false); };
      const up = () => { el.removeEventListener("pointermove", move); document.body.classList.remove("resizing"); applyLayout(); };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up, { once: true });
      el.addEventListener("pointercancel", up, { once: true });
    });
    el.addEventListener("dblclick", () => { lay[key] = LAYOUT_DEFAULT[key]; applyLayout(); });
    return el;
  }
  const leftResizer = resizer("lw", 1, 200, () => Math.min(520, innerWidth * 0.4));
  const rightResizer = resizer("rw", -1, 260, () => Math.min(560, innerWidth * 0.42));

  function appearanceMenu() {
    const studio = getTheme(), phone = P().appearance;
    const item = (label, on, fn) => ({ label, icon: on ? "checkmark" : "blank", onClick: fn });
    const heading = (label) => ({ label, icon: "blank", disabled: true, onClick: () => {} });
    const m = menu(themeBtn, [
      heading("Studio"),
      item("System", studio === "system", () => { setTheme("system"); drawThemeBtn(); drawCanvasTools(); }),
      item("Light", studio === "light", () => { setTheme("light"); drawThemeBtn(); }),
      item("Dark", studio === "dark", () => { setTheme("dark"); drawThemeBtn(); }),
      "-",
      heading("iPhone preview"),
      item("Light", phone === "light", () => setPhoneAppearance("light")),
      item("Dark", phone === "dark", () => setPhoneAppearance("dark")),
      item("Match system", phone === "system", () => setPhoneAppearance("system")),
    ], { cls: "appearance-menu" });
    m.querySelectorAll("button[disabled]").forEach((b) => b.classList.add("menu-heading"));
  }
  function setPhoneAppearance(a) {
    if (P().appearance !== a) edit((p) => { p.appearance = a; }, "appearance", { rerender: true });
    drawCanvasTools();
    liveApp?.render(); // the running app follows too
  }
  const phoneDark = () => P().appearance === "dark" || (P().appearance === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  function schemeBtn() {
    const dark = phoneDark();
    const label = dark ? "Preview in light mode" : "Preview in dark mode";
    return h("button", { class: "btn btn-icon btn-sm glass scheme-btn", title: label, "aria-label": label,
      onclick: () => setPhoneAppearance(dark ? "light" : "dark") }, icon(dark ? "sun.max" : "moon"));
  }
  function drawCanvasTools() {
    if (st.view === "code") code?.drawBar?.();
    else if (canvas.querySelector(".canvas-tools")) {
      canvas.querySelector(".canvas-tools").replaceChildren(modeSeg, crumb, deviceSelect());
      canvas.querySelector(".canvas-bottom")?.replaceWith(canvasBottomBar());
    }
  }

  // ---------- canvas ----------
  let preview = null;
  function drawCanvas() {
    panes.classList.toggle("code-mode", st.view === "code");
    applyLayout(false);
    viewSeg.style.display = P().codeOnly ? "none" : ""; // a code-only project has no design screens
    viewSeg.replaceChildren(...[["code", "Code"], ["design", "Design"]].map(([k, l]) =>
      h("button", { "aria-pressed": String(st.view === k), text: l, onclick: () => {
        if (st.view === k) return;
        preview?.destroy(); preview = null;
        st.view = k; localStorage.setItem("webui.studio.view", k); drawCanvas();
      } })));
    if (st.view === "code") {
      preview?.destroy(); preview = null;
      buildCodeView();
      return;
    }
    code?.ed.destroy(); code = null;
    modeSeg.replaceChildren(...[["interact", "Interact"], ["select", "Select"]].map(([k, l]) =>
      h("button", { "aria-pressed": String(st.mode === k), title: k === "select" ? "Click views to edit them" : "Use the app: tap links, toggles and tabs",
        text: l, onclick: () => { st.mode = k; preview?.setMode(k); drawCanvas(); } })));
    if (!canvas.contains(stage)) {
      canvas.replaceChildren(h("div", { class: "canvas-tools" }, modeSeg, crumb, deviceSelect()), stage, canvasBottomBar());
    } else {
      canvas.querySelector(".canvas-tools").replaceChildren(modeSeg, crumb, deviceSelect());
      canvas.querySelector(".canvas-bottom").replaceWith(canvasBottomBar());
    }
    if (!preview) makePreview(stage);
    drawCrumb();
  }
  function makePreview(host) {
    const opts = {
      mode: st.mode, maxScale: 1,
      onScale: (sc) => { if (zoomLabel) zoomLabel.textContent = `${Math.round(sc * 100)}%`; },
      onSelect: (id, screenId) => {
        if (screenId !== st.screenId) { openScreen(screenId); }
        select(id);
      },
      onNavigate: (screenId) => {
        st.screenId = screenId; st.selected = null;
        drawLeft(); drawRight(); drawCrumb();
        if (st.view === "code") buildCodeView();
      },
    };
    const vs = variantList();
    preview = vs ? new PreviewGroup(host, P(), opts, vs)
      : new Preview(host, P(), { ...opts, landscape: cv.landscape, zoom: cv.zoom });
    preview.show(st.screenId);
  }

  // ---------- canvas options (like Xcode's canvas bar): device, orientation, color scheme, variants, zoom ----------
  const CANVAS_KEY = "webui.studio.canvas";
  const cv = { landscape: false, zoom: null, variants: "off" };
  try { Object.assign(cv, JSON.parse(localStorage.getItem(CANVAS_KEY) ?? "{}")); } catch {}
  const saveCv = () => localStorage.setItem(CANVAS_KEY, JSON.stringify(cv));
  let zoomLabel = null;
  const ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 2];
  function variantList() {
    const dev = DEVICES[P().device] ?? DEVICES["iphone-16-pro"];
    const base = { landscape: cv.landscape };
    if (cv.variants === "scheme") return [{ label: "Light", ...base, appearance: "light" }, { label: "Dark", ...base, appearance: "dark" }];
    if (cv.variants === "orientation") return [{ label: "Portrait", landscape: false }, { label: "Landscape", landscape: true }];
    if (cv.variants === "devices") {
      const keys = dev.family === "iPad" ? ["ipad-mini", "ipad-air-11", "ipad-pro-13"] : ["iphone-se", "iphone-16-pro", "iphone-16-pro-max"];
      return keys.map((k) => ({ label: `${DEVICES[k].name} · ${DEVICES[k].inch}″`, ...base, device: k }));
    }
    return null;
  }
  function remakePreview() {
    const host = st.view === "code" ? codeStage : stage;
    if (!preview || (st.view === "code" && !st.showCanvas)) return;
    preview.destroy(); preview = null;
    makePreview(host);
    preview.select(st.selected);
  }
  function deviceSelect() {
    const groups = {};
    for (const [k, d] of Object.entries(DEVICES)) (groups[d.family] ??= []).push(h("option", { value: k, selected: k === P().device, text: `${d.name}  ·  ${d.inch}″` }));
    return h("select", { class: "select device-select", "aria-label": "Preview device", title: "Preview device",
      onchange: (e) => { edit((p) => { p.device = e.target.value; }, "device"); if (cv.variants === "devices") remakePreview(); } },
      ...Object.entries(groups).map(([fam, opts]) => h("optgroup", { label: fam }, ...opts)));
  }
  function canvasBottomBar() {
    const btn = (ic, label, on, fn, extra = "") => h("button", { class: `btn btn-icon btn-sm btn-ghost ${extra}`, title: label, "aria-label": label,
      "aria-pressed": on == null ? null : String(on), onclick: fn }, icon(ic));
    const setZoom = (z) => { cv.zoom = z; saveCv(); if (preview?.setView) preview.setView({ zoom: z }); else remakePreview(); drawCanvasTools(); };
    const cur = () => preview?.scale ?? 1;
    zoomLabel = h("button", { class: "btn btn-sm btn-ghost zoom-label", title: cv.zoom ? "Zoom to fit" : "Actual size (100%)",
      onclick: () => setZoom(cv.zoom ? null : 1), text: `${Math.round(cur() * 100)}%` });
    const variants = h("button", { class: `btn btn-sm btn-ghost${cv.variants !== "off" ? " on" : ""}`, title: "Variants: show several previews side by side",
      onclick: () => menu(variants, [
        ["off", "Single preview"], ["scheme", "Color scheme (light and dark)"], ["devices", "Device sizes"], ["orientation", "Orientations"],
      ].map(([k, l]) => ({ label: l, icon: cv.variants === k ? "checkmark" : "blank",
        onClick: () => { cv.variants = k; saveCv(); remakePreview(); drawCanvasTools(); } })), { align: "left" }) },
      icon("square.grid.2x2"), h("span", { text: "Variants" }));
    const single = cv.variants === "off";
    return h("div", { class: "canvas-bottom glass" },
      btn(cv.landscape ? "rectangle" : "rectangle.portrait", cv.landscape ? "Rotate to portrait" : "Rotate to landscape", cv.landscape,
        () => { cv.landscape = !cv.landscape; saveCv(); if (preview?.setView && single) preview.setView({ landscape: cv.landscape }); else remakePreview(); drawCanvasTools(); }),
      schemeBtn(),
      variants,
      h("span", { class: "sep" }),
      btn("minus", "Zoom out", null, () => setZoom(ZOOMS.slice().reverse().find((z) => z < cur() - 0.001) ?? ZOOMS[0]), single ? "" : "hidden-v"),
      single ? zoomLabel : null,
      btn("plus", "Zoom in", null, () => setZoom(ZOOMS.find((z) => z > cur() + 0.001) ?? ZOOMS[ZOOMS.length - 1]), single ? "" : "hidden-v"),
      single ? btn("arrow.up.left.and.arrow.down.right", "Zoom to fit", !cv.zoom, () => setZoom(null)) : null);
  }
  function drawCrumb() {
    const s = screen();
    const c = st.selected && findComponent(s, st.selected)?.node;
    crumb.textContent = c ? `${s.name} › ${CATALOG[c.type].name}` : s.name;
  }

  // ---------- code view: Xcode-style editor + live canvas ----------
  // Screen files are editable: every change is parsed (debounced) and, when it parses, becomes the
  // screen's design, so the canvas, outline and inspector follow the code. With errors the canvas keeps
  // the last good preview ("Preview paused"). App, ContentView and Components start generated; editing one
  // keeps the hand-written version (project.files["@app"] …). The user can add their own files too.
  let code = null;
  const codeStage = h("div", { class: "canvas-stage code-stage" });
  st.showCanvas = localStorage.getItem("webui.studio.codeCanvas") !== "0";
  const fileKeyFor = (screenId) => `${swiftTypeName(P().name) || "MyApp"}/Views/${typeNames(P()).get(screenId)}.swift`;
  const screenOfFile = (f) => P().screens.find((s) => fileKeyFor(s.id) === f) ?? null;
  const appDir = () => swiftTypeName(P().name) || "MyApp";
  /** project.files key for a non-screen file path, or null (README). */
  const ownKey = (f) => {
    const a = appDir();
    if (f === `${a}/${a}App.swift`) return "@app";
    if (f === `${a}/ContentView.swift`) return "@content";
    if (f === `${a}/Views/Components.swift`) return "@components";
    return f.startsWith(a + "/") && f.endsWith(".swift") ? f.slice(a.length + 1) : null;
  };
  const isGenerated = (k) => k === "@app" || k === "@content" || k === "@components";

  function saveOwnFile(key, text) {
    const wasApp = runsAsApp();
    hist.commit((p) => { p.files = { ...(p.files ?? {}), [key]: text }; }, "code");
    undoBtn.disabled = !hist.canUndo; redoBtn.disabled = !hist.canRedo;
    drawFileNav();
    code?.status("saved");
    if (!wasApp && st.showCanvas) buildCodeView(); else reloadLiveApp();
  }

  // ---------- Live app: once App, ContentView or the user's own files are edited, the canvas runs the whole
  // project's Swift (all files, from @main) in the live SwiftUI engine, so every file's edits show. ----------
  var liveApp = null, liveHost = null, liveTimer = 0;
  const runsAsApp = () => !!P().codeOnly || Object.keys(P().files ?? {}).length > 0;
  /** Every Swift file joined, without #Preview blocks (the app starts from @main, as on a phone). */
  function appSource() {
    let src = Object.entries(generate(P())).filter(([f]) => f.endsWith(".swift")).map(([, v]) => v).join("\n");
    for (let i = src.indexOf("#Preview"); i >= 0; i = src.indexOf("#Preview", i)) {
      const open = src.indexOf("{", i);
      if (open < 0) break;
      let d = 0, j = open;
      for (; j < src.length; j++) { if (src[j] === "{") d++; else if (src[j] === "}" && --d === 0) break; }
      src = src.slice(0, i) + src.slice(j + 1);
    }
    return src;
  }
  function startLiveApp(host) {
    if (liveApp && liveHost === host && host.isConnected) { reloadLiveApp(); return; }
    stopLiveApp();
    host.replaceChildren();
    liveHost = host;
    let lastUnsupported = "";
    liveApp = new LiveSwiftUI(host, {
      maxScale: 1,
      images: (n) => P().images?.[n] ?? null,
      dark: () => phoneDark(),
      onStatus: (s) => {
        if (!code) return;
        code.status(s.ok ? "app" : "apperr");
        // the header counts an app that can't run, even when the open file itself is fine
        const hadErr = !!st.runError; st.runError = s.ok ? null : s.error;
        if (hadErr !== !!st.runError) drawIssues(code.diags);
        if (!s.ok) logLine("error", `Run: ${s.error.line ? `line ${s.error.line}: ` : ""}${s.error.message}`);
        // said once per new set, not on every redraw
        const miss = s.ok ? (s.unsupported ?? []).join(", ") : "";
        if (miss && miss !== lastUnsupported) logLine("info", `Not in the live preview yet (shown without them): ${miss}`);
        lastUnsupported = miss;
      },
      onLog: (t) => { for (const line of t.split("\n")) if (line) logLine("print", line); if (code && st.consoleTab === "console") drawIssues(code.diags); },
    });
    logLine("info", `Running ${P().name} from @main (${Object.keys(generate(P())).filter((f) => f.endsWith(".swift")).length} files)`);
    reloadLiveApp(false);
  }
  function reloadLiveApp(keepState = true) {
    if (!liveApp) return;
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => liveApp?.load(appSource(), { keepState }), 120);
  }
  function stopLiveApp() { liveApp = null; liveHost = null; }

  /** Small sheet asking for a type name; resolves to it or null. */
  function askName(title, placeholder) {
    return new Promise((resolve) => {
      let out = null;
      sheet((close) => {
        const input = h("input", { class: "field", value: placeholder, "aria-label": "Name", spellcheck: "false" });
        const ok = () => { const v = swiftTypeName(input.value.trim()); if (!v) return; out = v; close(); };
        input.addEventListener("keydown", (e) => { if (e.key === "Enter") ok(); });
        requestAnimationFrame(() => input.select());
        return h("div", {}, h("h2", { text: title }), h("p", { class: "sub", text: "A Swift type name, like ItemRow or Expense." }), input,
          h("div", { class: "sheet-actions" }, h("button", { class: "btn", text: "Cancel", onclick: close }), h("button", { class: "btn btn-primary", text: "Create", onclick: ok })));
      }, { label: title, onClose: () => resolve(out) });
    });
  }

  const TEMPLATES_NEW = {
    view: (n) => `import SwiftUI\n\nstruct ${n}: View {\n    var body: some View {\n        Text("Hello, World!")\n    }\n}\n\n#Preview {\n    ${n}()\n}\n`,
    model: (n) => `import Foundation\n\nstruct ${n}: Identifiable, Hashable {\n    let id = UUID()\n    var name: String\n}\n`,
    observable: (n) => `import Foundation\nimport Observation\n\n@Observable\nclass ${n} {\n    var items: [String] = []\n\n    func add(_ item: String) {\n        items.append(item)\n    }\n}\n`,
    swift: (n) => `import Foundation\n\n`,
    ext: (n) => `import SwiftUI\n\nextension Color {\n    static let brand = Color.accentColor\n}\n`,
  };
  async function newFile(kind) {
    if (kind === "screen") { addScreen(); return; }
    const folder = { view: "Views", model: "Models", observable: "ViewModels", swift: "Models", ext: "Extensions" }[kind];
    const def = { view: "DetailView", model: "Item", observable: "ItemStore", swift: "Helpers", ext: "Color+Brand" }[kind];
    let name = kind === "ext" ? def : await askName(`New ${{ view: "SwiftUI View", model: "Model", observable: "Observable class", swift: "Swift File" }[kind]}`, def);
    if (!name) return;
    let key = `${folder}/${name}.swift`;
    for (let i = 2; generate(P())[`${appDir()}/${key}`]; i++) key = `${folder}/${name}${i}.swift`;
    if (!isUserFileKey(key)) { toast("That name can't be used for a Swift file"); return; }
    saveOwnFile(key, TEMPLATES_NEW[kind](name.replace(/\+.*/, "")));
    st.codeFile = `${appDir()}/${key}`;
    if (st.view !== "code") { preview?.destroy(); preview = null; st.view = "code"; drawCanvas(); } else buildCodeView();
  }
  async function renameFile(key) {
    const old = key.split("/").pop().replace(/\.swift$/, "");
    const name = await askName("Rename file", old);
    if (!name || name === old) return;
    const nk = key.replace(/[^/]+\.swift$/, `${name}.swift`);
    if (P().files?.[nk]) { toast("A file with that name already exists"); return; }
    hist.commit((p) => { const f = { ...p.files }; f[nk] = f[key]; delete f[key]; p.files = f; }, "rename");
    st.codeFile = `${appDir()}/${nk}`; buildCodeView();
  }
  async function deleteFile(key) {
    if (!(await confirmSheet({ title: `Delete ${key.split("/").pop()}?`, message: "The file is removed from the project. You can undo this." }))) return;
    hist.commit((p) => { const f = { ...p.files }; delete f[key]; p.files = f; }, "delete");
    st.codeFile = null; buildCodeView();
  }

  function buildCodeView() {
    if (st.codeFile === "@assets" || st.codeFile?.startsWith("@diff:")) return buildSpecialView();
    const files = generate(P());
    const names = Object.keys(files).filter((f) => f.endsWith(".swift"));
    const mine = fileKeyFor(st.screenId);
    if (P().codeOnly && files[st.codeFile] == null) st.codeFile = `${appDir()}/ContentView.swift`;
    else if (files[st.codeFile] == null || (screenOfFile(st.codeFile) && st.codeFile !== mine)) st.codeFile = mine;
    const file = st.codeFile;
    const fileScreen = screenOfFile(file);
    const key = fileScreen ? null : ownKey(file);
    const readOnly = !fileScreen && !key;
    code?.ed.destroy();

    const ed = new CodeEditor({
      value: files[file], readOnly, label: `${file.split("/").pop()} source`,
      onChange: (text) => {
        clearTimeout(code.timer); code.status("typing");
        code.timer = setTimeout(() => (code.fileScreen ? codeChanged(text) : saveOwnFile(code.key, text)), 260);
      },
      onCursor: (line) => { jumpUpdate?.(line); clearTimeout(code.curTimer); code.curTimer = setTimeout(() => cursorAt(line), 120); },
      completions: completionsFor,
    });
    const nav = h("nav", { class: "code-files", "aria-label": "Files" });
    const issues = h("div", { class: "code-issues" });
    const statusPill = h("div", { class: "code-status" });
    const paused = h("div", { class: "code-paused glass", hidden: true });
    const edited = key && P().files?.[key] != null;
    const note = P().codeOnly ? null : key && isGenerated(key) ? h("div", { class: "code-note" }, icon("info.circle"),
      h("span", { text: edited
        ? "Edited by you: this version is exported as it is, and the Studio no longer rewrites it from your app settings. The preview runs the whole app, including this file."
        : file.endsWith("Components.swift")
          ? "Shared helper views used by your screens. Generated by the Studio; edit it and your version is kept."
          : "Generated from your app settings (name, navigation, tabs, accent). Edit it and your version is kept and exported." }))
      : key ? h("div", { class: "code-note" }, icon("info.circle"), h("span", { text: "Your own file: saved with the project and exported with the Xcode source. The preview runs the whole app, including this file." }))
      : readOnly ? h("div", { class: "code-note" }, icon("info.circle"), h("span", { text: "Project notes, generated for the exported Xcode project." })) : null;
    const canvasBtn = h("button", { class: "btn btn-sm glass", "aria-pressed": String(st.showCanvas), title: "Show or hide the live canvas",
      onclick: () => { st.showCanvas = !st.showCanvas; localStorage.setItem("webui.studio.codeCanvas", st.showCanvas ? "1" : "0"); buildCodeView(); } },
      icon("rectangle.righthalf.inset.filled"), h("span", { class: "hide-sm", text: "Canvas" }));
    const regenOwn = edited && isGenerated(key) && !P().codeOnly ? h("button", { class: "btn btn-sm glass", title: "Throw away your edits and let the Studio generate this file again",
      onclick: async () => {
        if (!(await confirmSheet({ title: "Regenerate this file?", message: "Your edits are replaced by the generated version. You can undo this.", confirm: "Regenerate", danger: false }))) return;
        hist.commit((p) => { const f = { ...p.files }; delete f[key]; p.files = f; }, "regen");
        buildCodeView();
      } }, icon("arrow.clockwise"), h("span", { class: "hide-sm", text: "Regenerate" })) : null;
    const resetBtn = regenOwn ?? (fileScreen?.source != null ? h("button", { class: "btn btn-sm glass", title: "Throw away your code changes and regenerate this file from the design",
      onclick: async () => {
        if (!(await confirmSheet({ title: "Regenerate from design?", message: "Your typed code in this file is replaced by code generated from the screen's design. You can undo this.", confirm: "Regenerate", danger: false }))) return;
        hist.commit((p) => { screenById(p, fileScreen.id).source = null; }, "regen");
        refresh({ inspector: true }); buildCodeView();
      } }, icon("arrow.clockwise"), h("span", { class: "hide-sm", text: "Regenerate" })) : null);
    const tools = h("div", { class: "canvas-tools code-tools" },
      jumpBar(file, ed),
      h("div", { class: "hstack" }, resetBtn,
        h("button", { class: "btn btn-sm glass", title: "Copy this file", onclick: async () => {
          try { await navigator.clipboard.writeText(ed.value); toast("Copied to clipboard"); } catch { toast("Your browser blocked clipboard access"); }
        } }, icon("doc.on.doc"), h("span", { class: "hide-sm", text: "Copy" })),
        h("button", { class: "btn btn-sm glass", title: "Download the whole Xcode project source", onclick: () => exportSource(P()) }, icon("square.and.arrow.down"), h("span", { class: "hide-sm", text: ".zip" })),
        canvasBtn));
    openTab(file);
    const editorCol = h("div", { class: "code-editor-col" }, resizer("fw", 1, 140, () => 360), tabBar(file), note, ed.el, issues);
    const canvasBar = h("div", { class: "code-canvas-bar" });
    const canvasCol = st.showCanvas ? h("div", { class: "code-canvas" },
      resizer("cw", -1, 260, () => Math.max(300, canvas.clientWidth - 420), () => canvasCol.offsetWidth),
      canvasBar, paused, codeStage) : null;
    let bottom = null;
    const drawBar = () => {
      canvasBar.replaceChildren(statusPill, h("div", { class: "hstack" }, modeSeg, deviceSelect()));
      if (canvasCol) { const b = canvasBottomBar(); bottom ? bottom.replaceWith(b) : canvasCol.append(b); bottom = b; }
    };
    drawBar();
    canvas.replaceChildren(tools, h("div", { class: `code-ide${st.showCanvas ? "" : " no-canvas"}` }, nav, editorCol, canvasCol));

    code = {
      ed, file, fileScreen, key, nav, issues, editorCol, paused, canvasCol, drawBar, timer: 0, curTimer: 0, lineMap: [], diags: [],
      status(kind, n = 0) {
        const map = { ok: ["checkmark.circle", "Live", "ok"], typing: ["ellipsis", "Updating…", "busy"], warn: ["exclamationmark.triangle", `Live · ${n} not previewed`, "warn"],
          error: ["xmark.octagon", "Preview paused", "error"], empty: ["doc", "Empty file", "warn"], ro: ["checkmark.circle", "Live", "ok"],
          saved: ["checkmark.circle", "Saved", "ok"], app: ["play.fill", "Running app", "ok"], apperr: ["xmark.octagon", "App stopped: see Console", "error"] };
        const [ic, label, cls] = map[kind];
        statusPill.className = `code-status ${cls}`;
        statusPill.replaceChildren(icon(ic), h("span", { text: label }));
      },
    };
    drawModeSeg();
    drawFileNav();
    if (st.showCanvas && runsAsApp()) {
      preview?.destroy(); preview = null;
      startLiveApp(codeStage);
    } else if (st.showCanvas) {
      stopLiveApp();
      if (!preview) makePreview(codeStage);
      else { preview.setProject(P()); preview.show(st.screenId); }
      preview.select(st.selected);
      requestAnimationFrame(() => preview?.fit?.());
    }
    analyze(ed.value, false);
    if (st.selected) markSelected();
  }

  // Ctrl/⌘+B: Build, like Xcode
  const onBuildKey = (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "b" && st.view === "code" && code) { e.preventDefault(); buildProject(); } };
  document.addEventListener("keydown", onBuildKey);

  function drawModeSeg() {
    modeSeg.replaceChildren(...[["interact", "Interact"], ["select", "Select"]].map(([k, l]) =>
      h("button", { "aria-pressed": String(st.mode === k), title: k === "select" ? "Click views to find them in the code" : "Use the app: tap links, toggles and tabs",
        text: l, onclick: () => { st.mode = k; preview?.setMode(k); drawModeSeg(); } })));
  }

  // Project navigator, Xcode style: the app folder, its groups (Views, Models, …) and files, plus README.

  /** Open-file tabs, like Xcode's tab bar. */
  function openTab(f) { if (!st.tabs.includes(f)) st.tabs.push(f); if (st.tabs.length > 8) st.tabs.shift(); }
  function openFile(f, line) {
    const s = screenOfFile(f);
    st.codeFile = f;
    if (s) openScreen(s.id); else buildCodeView();
    if (line) requestAnimationFrame(() => code?.ed.goTo(line, 1));
  }
  function tabBar(current) {
    const files = generate(P());
    st.tabs = st.tabs.filter((f) => files[f] != null);
    return h("div", { class: "code-tabs", role: "tablist", "aria-label": "Open files" }, st.tabs.map((f) =>
      h("div", { class: `code-tab${f === current ? " on" : ""}`, role: "tab", "aria-selected": String(f === current), title: f, tabindex: "0",
        onclick: () => { if (f !== current) openFile(f); },
        onkeydown: (e) => { if (e.key === "Enter" && f !== current) openFile(f); },
        onauxclick: (e) => { if (e.button === 1) closeTab(f, current); } },
        icon(f.endsWith(".md") ? "doc.text" : "swift"), h("span", { text: f.split("/").pop() }),
        h("button", { class: "code-tab-x", title: "Close tab", "aria-label": `Close ${f.split("/").pop()}`, onclick: (e) => { e.stopPropagation(); closeTab(f, current); } }, icon("xmark")))));
  }
  function closeTab(f, current) {
    const i = st.tabs.indexOf(f);
    st.tabs.splice(i, 1);
    if (f !== current) { code.editorCol?.querySelector(".code-tabs")?.replaceWith(tabBar(current)); buildCodeView(); return; }
    const next = st.tabs[Math.min(i, st.tabs.length - 1)];
    openFile(next ?? fileKeyFor(st.screenId));
  }

  /** Declarations in a Swift file for the jump bar: types, funcs, properties (with their lines). */
  function symbolsOf(text) {
    const out = [];
    text.split("\n").forEach((line, i) => {
      const m = line.match(/^(\s*)(?:@\w+(?:\([^)]*\))?\s+)*(?:(?:private|fileprivate|public|internal|static|final|override|mutating)\s+)*(struct|class|enum|protocol|extension|func|var|let|case)\s+([A-Za-z_][\w.]*)/);
      if (!m || m[2] === "case" || ((m[2] === "var" || m[2] === "let") && m[1].length > 8)) return;
      out.push({ kind: m[2], name: m[3], line: i + 1, depth: Math.floor(m[1].length / 4) });
    });
    return out;
  }
  const KIND_BADGE = { struct: ["S", "#a167e6"], class: ["C", "#a167e6"], enum: ["E", "#a167e6"], protocol: ["Pr", "#a167e6"], extension: ["Ex", "#a167e6"], func: ["M", "#4ea8ff"], var: ["P", "#4ec97a"], let: ["P", "#4ec97a"] };
  const badge = (k) => h("span", { class: "sym-badge", style: { background: KIND_BADGE[k]?.[1] ?? "#888" }, text: KIND_BADGE[k]?.[0] ?? "?" });
  function jumpBar(file, ed) {
    const parts = file.split("/");
    const sym = h("button", { class: "jb-seg jb-sym", title: "Jump to a declaration", onclick: (e) => {
      const syms = symbolsOf(ed.value);
      if (!syms.length) { toast("No declarations in this file"); return; }
      menu(e.currentTarget, syms.map((s) => ({ label: `${"  ".repeat(s.depth)}${s.name}`, icon: s.kind === "func" ? "chevron.left.forwardslash.chevron.right" : s.kind === "var" || s.kind === "let" ? "circle" : "square.stack", onClick: () => ed.goTo(s.line, 1) })), { align: "left", cls: "jb-menu" });
    } });
    const drawSym = (line) => {
      const syms = symbolsOf(ed.value).filter((s) => s.line <= line);
      const cur = syms[syms.length - 1];
      sym.replaceChildren(...(cur ? [badge(cur.kind), h("span", { text: cur.name })] : [h("span", { class: "muted", text: "No selection" })]), icon("chevron.down"));
    };
    drawSym(1);
    jumpUpdate = drawSym;
    return h("nav", { class: "jumpbar glass", "aria-label": "Jump bar" },
      ...parts.flatMap((p, i) => [i ? h("span", { class: "jb-sep" }, icon("chevron.right")) : null,
        h("span", { class: "jb-seg" }, icon(i === parts.length - 1 ? (p.endsWith(".md") ? "doc.text" : "swift") : "folder"), h("span", { text: p }))]),
      h("span", { class: "jb-sep" }, icon("chevron.right")), sym);
  }

  function drawFileNav() {
    if (!code) return;
    const tabs = h("div", { class: "nav-tabs", role: "tablist", "aria-label": "Navigators" }, [["project", "folder", "Project"], ["vcs", "clock", "Source Control"], ["find", "magnifyingglass", "Find"], ["issues", "exclamationmark.triangle", "Issues"]].map(([k, ic, l]) =>
      h("button", { role: "tab", "aria-selected": String(st.navTab === k), title: `${l} navigator`, "aria-label": `${l} navigator`, onclick: () => { st.navTab = k; drawFileNav(); } }, icon(ic))));
    if (st.navTab === "find") return drawFind(tabs);
    if (st.navTab === "issues") return drawIssueNav(tabs);
    if (st.navTab === "vcs") return drawVcs(tabs);
    drawProject(tabs);
  }
  function drawFind(tabs) {
    const input = h("input", { class: "nav-search", type: "search", placeholder: "Find in project", value: st.findQuery, "aria-label": "Find in project" });
    const results = h("div", { class: "find-results" });
    const run = () => {
      const q = st.findQuery = input.value;
      if (!q.trim()) { results.replaceChildren(h("p", { class: "nav-empty", text: "Search every file in the project." })); return; }
      const files = generate(P()); let total = 0;
      const lc = q.toLowerCase(), out = [];
      for (const [f, text] of Object.entries(files)) {
        if (f.includes(".xcassets/")) continue;
        const hits = [];
        text.split("\n").forEach((line, i) => { if (line.toLowerCase().includes(lc) && hits.length < 50) hits.push([i + 1, line]); });
        if (!hits.length) continue;
        total += hits.length;
        out.push(h("div", { class: "find-file" }, icon(f.endsWith(".md") ? "doc.text" : "swift"), h("span", { text: f.split("/").pop() }), h("span", { class: "find-n", text: String(hits.length) })),
          ...hits.map(([n, line]) => {
            const t = line.trim(), at = t.toLowerCase().indexOf(lc);
            return h("button", { class: "find-hit", onclick: () => openFile(f, n) }, h("span", { class: "find-ln", text: String(n) }),
              h("span", {}, t.slice(0, at), h("mark", { text: t.slice(at, at + q.length) }), t.slice(at + q.length)));
          }));
      }
      results.replaceChildren(h("p", { class: "nav-empty", text: total ? `${total} result${total === 1 ? "" : "s"}` : "No results" }), ...out);
    };
    input.addEventListener("input", run);
    code.nav.replaceChildren(tabs, input, results);
    run();
    input.focus();
  }
  function drawIssueNav(tabs) {
    const out = [];
    for (const s of P().screens) {
      const f = fileKeyFor(s.id), text = generate(P())[f];
      const diags = parseScreen(text, { screen: s, project: P() }).diags.filter((d) => d.severity !== "info");
      if (!diags.length) continue;
      out.push(h("div", { class: "find-file" }, icon("swift"), h("span", { text: f.split("/").pop() }), h("span", { class: "find-n", text: String(diags.length) })),
        ...diags.map((d) => h("button", { class: `find-hit issue-${d.severity}`, onclick: () => openFile(f, d.line) },
          icon(d.severity === "error" ? "xmark.octagon" : "exclamationmark.triangle"), h("span", { text: `${d.message} (line ${d.line})` }))));
    }
    code.nav.replaceChildren(tabs, out.length ? h("div", { class: "find-results" }, ...out) : h("p", { class: "nav-empty" }, icon("checkmark.circle"), " No issues"));
  }
  function drawProject(tabs) {
    const all = Object.keys(generate(P())).filter((f) => !f.includes(".xcassets/"));
    const a = appDir();
    const fileRow = (f, depth) => {
      const s = screenOfFile(f), k = s ? null : ownKey(f);
      const mine = k && !isGenerated(k);
      const modified = !P().codeOnly && (s ? s.source != null : k ? P().files?.[k] != null && isGenerated(k) : false);
      const row = h("button", { class: "code-file", "aria-pressed": String(f === code.file), title: f, style: { paddingLeft: 9 + depth * 14 + "px" },
        onclick: () => { if (s) { st.codeFile = f; openScreen(s.id); } else { st.codeFile = f; buildCodeView(); } },
        oncontextmenu: mine ? (e) => { e.preventDefault(); fileMenu(row, k); } : null },
        icon(f.endsWith(".md") ? "doc.text" : "swift"), h("span", { text: f.split("/").pop() }),
        modified ? h("span", { class: "code-edited", title: "Edited by hand", text: "M" }) : null,
        mine ? h("span", { class: "code-more", role: "button", title: "Rename or delete", "aria-label": "File actions", onclick: (e) => { e.stopPropagation(); fileMenu(row, k); } }, icon("ellipsis")) : null);
      return row;
    };
    const folder = (path, name, depth, kids) => {
      const closed = st.closedGroups.has(path);
      return [h("button", { class: "code-folder", style: { paddingLeft: 9 + depth * 14 + "px" }, "aria-expanded": String(!closed),
        onclick: () => { closed ? st.closedGroups.delete(path) : st.closedGroups.add(path); drawFileNav(); } },
        h("span", { class: "code-disclosure" }, icon("chevron.right")), icon("folder"), h("span", { text: name })), ...(closed ? [] : kids)];
    };
    // top-level files of the app folder first (App, ContentView), then sub-folders A→Z, Views first
    const inApp = all.filter((f) => f.startsWith(a + "/")).map((f) => f.slice(a.length + 1));
    const top = inApp.filter((f) => !f.includes("/")).sort((x, y) => (Number(y.endsWith("App.swift")) - Number(x.endsWith("App.swift"))) || x.localeCompare(y));
    // folders nest as deep as the files do (an imported Xcode project keeps its Features/Home/Views…)
    const subdirs = (pre) => [...new Set(inApp.filter((f) => f.startsWith(pre) && f.slice(pre.length).includes("/")).map((f) => f.slice(pre.length).split("/")[0]))]
      .sort((x, y) => Number(y === "Views") - Number(x === "Views") || x.localeCompare(y));
    const dirKids = (d, depth) => {
      const pre = d + "/";
      const files = inApp.filter((f) => f.startsWith(pre) && !f.slice(pre.length).includes("/")).sort((x, y) => {
        const sx = screenOfFile(`${a}/${x}`) ? 0 : 1, sy = screenOfFile(`${a}/${y}`) ? 0 : 1;
        return sx - sy || x.localeCompare(y);
      }).map((f) => fileRow(`${a}/${f}`, depth + 1));
      return [...subdirs(pre).flatMap((s) => folder(`${a}/${pre}${s}`, s, depth + 1, dirKids(pre + s, depth + 1))), ...files];
    };
    const dirs = subdirs("");
    const head = h("div", { class: "code-nav-head" }, h("span", { text: "Project" }),
      h("button", { class: "btn btn-icon btn-ghost btn-sm", title: "New file", "aria-label": "New file", onclick: (e) => menu(e.currentTarget, [
        { label: "Screen (with design)", icon: "iphone", onClick: () => newFile("screen") },
        { label: "SwiftUI View", icon: "swift", onClick: () => newFile("view") },
        "-",
        { label: "Model (struct)", icon: "doc", onClick: () => newFile("model") },
        { label: "Observable class", icon: "doc", onClick: () => newFile("observable") },
        { label: "Swift File", icon: "doc", onClick: () => newFile("swift") },
        { label: "Color extension", icon: "paintpalette", onClick: () => newFile("ext") },
      ], { align: "left" }) }, icon("plus")));
    const q = st.navFilter.trim().toLowerCase();
    const filterBox = h("input", { class: "nav-search nav-filter", type: "search", placeholder: "Filter", value: st.navFilter, "aria-label": "Filter files" });
    filterBox.addEventListener("input", () => { st.navFilter = filterBox.value; drawFileNav(); code.nav.querySelector(".nav-filter")?.focus(); });
    const tree = q
      ? all.filter((f) => f.split("/").pop().toLowerCase().includes(q)).map((f) => fileRow(f, 0))
      : [...folder(a, a, 0, [
        ...top.map((f) => fileRow(`${a}/${f}`, 1)),
        h("button", { class: "code-file", "aria-pressed": String(code.file === "@assets"), style: { paddingLeft: "23px" }, title: "Assets.xcassets: accent colour and app icon",
          onclick: () => { st.codeFile = "@assets"; buildCodeView(); } }, icon("photo"), h("span", { text: "Assets.xcassets" })),
        ...dirs.flatMap((d) => folder(`${a}/${d}`, d, 1, dirKids(d, 1))),
      ]), ...all.filter((f) => !f.startsWith(a + "/")).map((f) => fileRow(f, 0))];
    code.nav.replaceChildren(tabs, head, h("div", { class: "nav-tree" }, ...tree), filterBox);
    const cur = code.nav.querySelector(".nav-filter");
    if (q && cur) { cur.focus(); cur.setSelectionRange(cur.value.length, cur.value.length); }
  }
  function fileMenu(anchor, k) {
    menu(anchor, [
      { label: "Rename…", icon: "pencil", onClick: () => renameFile(k) },
      { label: "Delete", icon: "trash", danger: true, onClick: () => deleteFile(k) },
    ], { align: "left" });
  }

  /** Parses the current file: diagnostics, issue list, line ↔ view map. Commits when `commit` is set. */
  function analyze(text, commit) {
    if (!code) return;
    const s = code.fileScreen && screenById(P(), code.fileScreen.id);
    if (!s) { code.ed.setDiagnostics([]); drawIssues([]); if (!liveApp) code.status(code.key ? "saved" : "ro"); code.paused.hidden = true; return; }
    // An empty file is an empty screen, not an error that keeps showing the old preview.
    const empty = !text.trim();
    const res = empty
      ? { screen: { children: [], title: "", titleDisplay: s.titleDisplay, layout: s.layout, toolbar: [] }, typeName: null, lines: null,
          diags: [{ severity: "warning", line: 1, col: 1, message: `The file is empty, so the screen shows nothing. ContentView still uses ${s.name}, so the exported Xcode project won't build until it's back. Undo (Ctrl+Z) or Regenerate restores it.` }] }
      : parseScreen(text, { screen: s, project: P() });
    const errors = res.diags.filter((d) => d.severity === "error");
    code.canvasCol?.classList.toggle("stale", errors.length > 0);
    if (res.screen) carryIds(s.children, res.screen.children);
    if (res.screen) res.screen.toolbar.forEach((t, i) => { if (s.toolbar[i]) t.id = s.toolbar[i].id; });
    code.diags = res.diags;
    code.lineMap = [];
    if (res.lines) for (const [c, [from, to]] of res.lines) if (c.id) code.lineMap.push({ id: c.id, from, to });
    code.ed.setDiagnostics(res.diags);
    drawIssues(res.diags);
    code.paused.hidden = !errors.length;
    if (errors.length) {
      code.paused.replaceChildren(icon("xmark.octagon"), h("div", {},
        h("b", { text: "Preview paused" }),
        h("span", { text: `Line ${errors[0].line}: ${errors[0].message}` })));
      code.paused.onclick = () => code.ed.goTo(errors[0].line, errors[0].col);
    }
    const nWarn = res.diags.filter((d) => d.severity === "warning").length;
    if (!liveApp) code.status(errors.length ? "error" : empty ? "empty" : nWarn ? "warn" : "ok", nWarn);
    if (!commit) return;
    const renamed = res.typeName && res.typeName !== s.name && /^[A-Z][A-Za-z0-9_]*$/.test(res.typeName) && !P().screens.some((x) => x.id !== s.id && x.name === res.typeName);
    hist.commit((p) => {
      const sc = screenById(p, s.id);
      sc.source = text;
      if (!errors.length && res.screen) {
        sc.children = res.screen.children;
        sc.title = res.screen.title;
        sc.titleDisplay = res.screen.titleDisplay;
        sc.layout = res.screen.layout;
        sc.toolbar = res.screen.toolbar;
        if (renamed) sc.name = res.typeName;
      }
    }, "code");
    if (renamed) { st.codeFile = fileKeyFor(s.id); code.file = st.codeFile; }
    // refresh everything except the editor text (the editor is the source of truth right now)
    const p = P();
    undoBtn.disabled = !hist.canUndo; redoBtn.disabled = !hist.canRedo;
    if (st.selected && !findComponent(screen(), st.selected)) st.selected = null;
    if (preview) { preview.setProject(p); preview.select(st.selected); }
    drawLeft(); drawRight(); drawCrumb(); drawFileNav();
    reloadLiveApp();
    syncLive(p);
    sim?.update();
  }
  function codeChanged(text) { analyze(text, true); }
  /** The project changed outside the editor (design edit, undo, app settings): show the new text. */
  function updateCode() {
    if (!code) return buildCodeView();
    clearTimeout(code.timer);
    const files = generate(P());
    const want = code.fileScreen ? fileKeyFor(code.fileScreen.id) : code.file;
    if (files[want] == null || want !== code.file || (code.fileScreen && !screenById(P(), code.fileScreen.id))) { st.codeFile = want; return buildCodeView(); }
    code.fileScreen = screenOfFile(code.file);
    code.ed.setValue(files[code.file]);
    analyze(code.ed.value, false);
    drawFileNav();
  }

  // ---------- debug area: Console (build log) + Issues ----------
  function logLine(kind, text) {
    st.log.push({ t: new Date(), kind, text });
    if (st.log.length > 300) st.log.splice(0, st.log.length - 300);
  }
  /** Checks every Swift file (screens with the SwiftUI parser, other files for balanced brackets) and logs it. */
  function buildProject() {
    const t0 = performance.now(), files = generate(P()), a = appDir();
    const swift = Object.keys(files).filter((f) => f.endsWith(".swift"));
    logLine("info", `Build ${P().name}: ${swift.length} Swift files`);
    let errors = 0, warnings = 0;
    for (const f of swift) {
      const s = screenOfFile(f), name = f.split("/").pop();
      let diags = [];
      if (s) diags = parseScreen(files[f], { screen: s, project: P() }).diags.filter((d) => d.severity !== "info");
      else {
        const text = files[f], pairs = bracketPairs(text);
        const stray = [...text.matchAll(/[{}()[\]]/g)].find((m) => !pairs.has(m.index) && !inStringOrComment(text, m.index));
        if (stray) diags = [{ severity: "error", line: text.slice(0, stray.index).split("\n").length, message: `Unmatched '${stray[0]}'` }];
      }
      for (const d of diags) {
        d.severity === "error" ? errors++ : warnings++;
        logLine(d.severity, `${name}:${d.line}: ${d.severity}: ${d.message}`);
      }
      if (!diags.length) logLine("ok", `Compiling ${name}`);
    }
    const ms = Math.max(1, Math.round(performance.now() - t0));
    logLine(errors ? "error" : "done", errors ? `Build failed: ${errors} error${errors > 1 ? "s" : ""}${warnings ? `, ${warnings} warning${warnings > 1 ? "s" : ""}` : ""} (${ms} ms)` : `Build succeeded${warnings ? ` with ${warnings} warning${warnings > 1 ? "s" : ""}` : ""} (${ms} ms)`);
    st.consoleTab = "console"; st.issuesOpen = true;
    drawIssues(code?.diags ?? []);
  }
  function inStringOrComment(text, i) {
    const line = text.slice(text.lastIndexOf("\n", i - 1) + 1, i);
    return /\/\//.test(line) || ((line.match(/"/g)?.length ?? 0) % 2 === 1);
  }
  function drawIssues(diags) {
    if (!code) return;
    const errs = diags.filter((d) => d.severity === "error").length + (st.runError ? 1 : 0), warns = diags.filter((d) => d.severity === "warning").length, infos = diags.filter((d) => d.severity !== "error" && d.severity !== "warning").length;
    const open = st.issuesOpen;
    const seg = h("div", { class: "segmented dbg-seg", role: "group", "aria-label": "Debug area" }, [["console", "Console"], ["issues", `Issues${diags.length ? ` (${diags.length})` : ""}`]].map(([k, l]) =>
      h("button", { "aria-pressed": String(st.consoleTab === k), text: l, onclick: (e) => { e.stopPropagation(); st.consoleTab = k; st.issuesOpen = true; drawIssues(code.diags); } })));
    const head = h("div", { class: "code-issues-head" },
      h("button", { class: "dbg-toggle", "aria-expanded": String(open), title: open ? "Hide the debug area" : "Show the debug area", onclick: () => { st.issuesOpen = !st.issuesOpen; drawIssues(code.diags); } },
        icon(open ? "chevron.down" : "chevron.right")),
      icon(errs ? "xmark.octagon" : warns ? "exclamationmark.triangle" : infos ? "info.circle" : "checkmark.circle"),
      h("span", { class: "dbg-sum", title: st.runError ? `The app can't run: ${st.runError.message}` : null, text: !diags.length && !st.runError ? "No issues" : [errs && `${errs} error${errs > 1 ? "s" : ""}`, warns && `${warns} warning${warns > 1 ? "s" : ""}`, infos && `${infos} note${infos > 1 ? "s" : ""}`].filter(Boolean).join(", ") }),
      h("span", { class: "grow" }), seg,
      h("button", { class: "btn btn-sm btn-ghost", title: "Build: check every file (Ctrl+B)", onclick: buildProject }, icon("hammer"), h("span", { class: "hide-sm", text: "Build" })),
      h("button", { class: "btn btn-icon btn-sm btn-ghost", title: "Clear the console", "aria-label": "Clear the console", onclick: () => { st.log = []; drawIssues(code.diags); } }, icon("trash")));
    code.issues.className = `code-issues${errs ? " has-errors" : warns ? " has-warnings" : ""}${open ? " open" : ""}`;
    let body = null;
    if (open && st.consoleTab === "issues") body = diags.length ? h("ul", { class: "code-issue-list" }, ...[...diags].sort((a, b) => a.line - b.line || a.col - b.col).map((d) =>
      h("li", {}, h("button", { class: d.severity, onclick: () => code.ed.goTo(d.line, d.col) },
        icon(d.severity === "error" ? "xmark.octagon" : d.severity === "info" ? "info.circle" : "exclamationmark.triangle"),
        h("span", { class: "msg", text: d.message }), h("span", { class: "where", text: `Line ${d.line}` }))))) : h("p", { class: "dbg-empty", text: "No issues in this file." });
    else if (open) {
      const fmt = (t) => t.toTimeString().slice(0, 8);
      body = h("div", { class: "dbg-log", role: "log", "aria-label": "Console" }, ...(st.log.length ? st.log.map((l) =>
        h("div", { class: `dbg-line ${l.kind}` }, h("span", { class: "dbg-t", text: fmt(l.t) }), h("span", { text: l.text })))
        : [h("p", { class: "dbg-empty", text: "Build output appears here. Press Build (Ctrl+B) to check every file in the project." })]));
      requestAnimationFrame(() => { body.scrollTop = body.scrollHeight; });
    }
    code.issues.replaceChildren(...[head, body].filter(Boolean));
  }

  // ---------- Assets.xcassets and diffs: views in place of the code editor ----------
  function buildSpecialView() {
    code?.ed.destroy();
    const nav = h("nav", { class: "code-files", "aria-label": "Files" });
    const issues = h("div", { class: "code-issues" });
    const isAssets = st.codeFile === "@assets";
    const main = h("div", { class: "special-view" });
    const crumb = h("nav", { class: "jumpbar glass", "aria-label": "Jump bar" }, h("span", { class: "jb-seg" }, icon("folder"), h("span", { text: appDir() })),
      h("span", { class: "jb-sep" }, icon("chevron.right")), h("span", { class: "jb-seg" }, icon(isAssets ? "photo" : "clock"), h("span", { text: isAssets ? "Assets.xcassets" : `${st.codeFile.slice(6).split("/").pop()} (changes)` })));
    canvas.replaceChildren(h("div", { class: "canvas-tools code-tools" }, crumb), h("div", { class: "code-ide no-canvas" }, nav, h("div", { class: "code-editor-col" }, main), null));
    const fakeEd = { value: "", goTo() {}, destroy() {}, setDiagnostics() {}, setValue() {}, markLines() {} };
    code = { ed: fakeEd, file: st.codeFile, fileScreen: null, key: null, nav, issues, paused: h("div"), canvasCol: null, drawBar() {}, timer: 0, curTimer: 0, lineMap: [], diags: [], status() {} };
    drawFileNav();
    if (isAssets) drawAssets(main); else drawDiff(main, st.codeFile.slice(6));
  }
  // ---------- Image sets: Image("Name") in the app draws these (PNG, JPEG, GIF, WebP or SVG) ----------
  const imageNameFrom = (file) => {
    const base = file.name.replace(/\.[^.]+$/, "").replace(/@[123]x$/i, "").replace(/[^A-Za-z0-9_-]+/g, "");
    return isImageName(base) ? base : isImageName("Image" + base) ? "Image" + base : "Image";
  };
  const readAsDataUrl = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(file); });
  /** Adds image files to Assets.xcassets; a file with an existing name replaces that image, as in Xcode. */
  async function addImages(files, main, replaceName = null) {
    const added = {};
    for (const file of files) {
      if (file.size > MAX_IMAGE_BYTES) { toast(`${file.name}: larger than 2 MB`); continue; }
      let data;
      try { data = await readAsDataUrl(file); } catch { toast(`${file.name}: could not be read`); continue; }
      if (!isImageData(data)) { toast(`${file.name}: use PNG, JPEG, GIF, WebP or SVG`); continue; }
      added[replaceName ?? imageNameFrom(file)] = data;
    }
    const names = Object.keys(added);
    if (!names.length) return;
    if (Object.keys({ ...(P().images ?? {}), ...added }).length > MAX_IMAGES) { toast(`A project holds up to ${MAX_IMAGES} images`); return; }
    edit((p) => { p.images = { ...(p.images ?? {}), ...added }; }, "images");
    st.asset = "img:" + names[0];
    toast(names.length === 1 ? `Added ${names[0]}` : `Added ${names.length} images`);
    reloadLiveApp(false);
    drawAssets(main);
  }
  function pickImages(main, replaceName = null) {
    const input = h("input", { type: "file", accept: "image/png,image/jpeg,image/gif,image/webp,image/svg+xml,.svg", multiple: !replaceName, style: { display: "none" } });
    input.addEventListener("change", () => { addImages([...(input.files ?? [])], main, replaceName); input.remove(); });
    document.body.append(input);
    input.click();
  }

  function drawAssets(main) {
    st.asset ??= "AccentColor";
    const p = P();
    const images = Object.keys(p.images ?? {}).sort((a, b) => a.localeCompare(b));
    if (st.asset.startsWith("img:") && !images.includes(st.asset.slice(4))) st.asset = "AccentColor";
    const list = h("div", { class: "asset-list" },
      ...[["AccentColor", "paintpalette"], ["AppIcon", "app"]].map(([n, ic]) =>
        h("button", { "aria-pressed": String(st.asset === n), onclick: () => { st.asset = n; drawAssets(main); } }, icon(ic), h("span", { text: n }))),
      ...images.map((n) => h("button", { "aria-pressed": String(st.asset === "img:" + n), title: n, onclick: () => { st.asset = "img:" + n; drawAssets(main); } },
        h("img", { class: "asset-thumb", src: p.images[n], alt: "" }), h("span", { text: n }))),
      h("button", { class: "asset-add", onclick: () => pickImages(main) }, icon("plus"), h("span", { text: "Add Images…" })));
    let detail;
    if (st.asset.startsWith("img:")) {
      const n = st.asset.slice(4), data = p.images[n];
      const nameIn = h("input", { class: "asset-name", value: n, "aria-label": "Image set name", spellcheck: "false" });
      nameIn.addEventListener("change", () => {
        const to = nameIn.value.trim();
        if (to === n) return;
        if (!isImageName(to)) { toast("Use letters, digits, _ or -, starting with a letter"); nameIn.value = n; return; }
        if (p.images[to]) { toast(`There is already an image named ${to}`); nameIn.value = n; return; }
        edit((proj) => { const next = {}; for (const [k, v] of Object.entries(proj.images ?? {})) next[k === n ? to : k] = v; proj.images = next; }, "images");
        st.asset = "img:" + to; reloadLiveApp(false); drawAssets(main);
      });
      const kb = Math.max(1, Math.round((data.length * 3) / 4 / 1024)), ext = imageExt(data);
      detail = h("div", { class: "asset-detail" }, h("h3", { text: n }),
        h("p", { class: "sub", text: `Image Set · Universal · ${ext.toUpperCase()}${ext === "svg" ? " (vector, any size)" : ""} · ${kb} KB` }),
        h("div", { class: "asset-preview" }, h("img", { src: data, alt: n })),
        h("label", { class: "asset-row" }, h("span", { text: "Name" }), nameIn),
        h("div", { class: "asset-row" }, h("span", { text: "In code" }), h("code", { text: `Image("${n}")` })),
        h("div", { class: "asset-actions" },
          h("button", { class: "btn btn-sm", onclick: () => pickImages(main, n) }, icon("arrow.triangle.2.circlepath"), "Replace…"),
          h("button", { class: "btn btn-sm danger", onclick: () => {
            edit((proj) => { const next = { ...(proj.images ?? {}) }; delete next[n]; if (Object.keys(next).length) proj.images = next; else delete proj.images; }, "images");
            st.asset = "AccentColor"; toast(`Deleted ${n}`); reloadLiveApp(false); drawAssets(main);
          } }, icon("trash"), "Delete")));
    } else if (st.asset === "AccentColor") {
      const color = h("input", { type: "color", value: p.accent, "aria-label": "Accent colour" });
      color.addEventListener("change", () => { edit((proj) => { proj.accent = color.value; proj.icon.color = color.value; }, "app.accent", { rerender: true }); drawAssets(main); });
      detail = h("div", { class: "asset-detail" }, h("h3", { text: "AccentColor" }), h("p", { class: "sub", text: "Color Set · Universal. Used by .tint and .accentColor across the app." }),
        h("div", { class: "swatch-big", style: { background: p.accent } }),
        h("label", { class: "asset-row" }, h("span", { text: "Any Appearance" }), color, h("code", { text: p.accent.toUpperCase() })));
    } else {
      const bg = h("input", { type: "color", value: p.icon.color, "aria-label": "Icon background" });
      bg.addEventListener("change", () => { edit((proj) => { proj.icon.color = bg.value; }, "app.icon", { rerender: true }); drawAssets(main); });
      detail = h("div", { class: "asset-detail" }, h("h3", { text: "AppIcon" }), h("p", { class: "sub", text: "App Icon · iOS · single size (1024 pt). Xcode makes the smaller sizes from it." }),
        h("div", { class: "icon-sizes" }, ...[[120, "1024 pt"], [76, "Home Screen"], [44, "Spotlight"], [30, "Settings"]].map(([s, l]) =>
          h("figure", {}, appIcon(P(), Number(s)), h("figcaption", { text: l })))),
        h("label", { class: "asset-row" }, h("span", { text: "Symbol" }), symbolPickerButton(p.icon.symbol, (v) => { edit((proj) => { proj.icon.symbol = v; }, "app.icon", { rerender: true }); drawAssets(main); })),
        h("label", { class: "asset-row" }, h("span", { text: "Background" }), bg));
    }
    const box = h("div", { class: "assets" }, list, detail);
    box.addEventListener("dragover", (e) => { e.preventDefault(); box.classList.add("drop"); });
    box.addEventListener("dragleave", () => box.classList.remove("drop"));
    box.addEventListener("drop", (e) => { e.preventDefault(); box.classList.remove("drop"); addImages([...(e.dataTransfer?.files ?? [])], main); });
    main.replaceChildren(box);
  }

  // ---------- Source Control: commits kept in this browser, changes and diffs ----------
  const vcsKey = () => `webui.vcs.${P().id}`;
  function commits() { try { return JSON.parse(localStorage.getItem(vcsKey()) ?? "[]"); } catch { return []; } }
  function saveCommits(list) {
    try { localStorage.setItem(vcsKey(), JSON.stringify(list.slice(-25))); return true; }
    catch { toast("Not enough browser storage for another commit: delete older projects or export this one"); return false; }
  }
  function changes() {
    const now = generate(P()), last = commits().at(-1)?.files ?? {};
    const out = [];
    for (const f of Object.keys(now)) if (last[f] == null) out.push([f, "A"]); else if (last[f] !== now[f]) out.push([f, "M"]);
    for (const f of Object.keys(last)) if (now[f] == null) out.push([f, "D"]);
    return out.filter(([f]) => !f.includes(".xcassets/")).sort((x, y) => x[0].localeCompare(y[0]));
  }
  function drawVcs(tabs) {
    const list = commits(), ch = changes();
    const msg = h("textarea", { class: "nav-search vcs-msg", rows: 2, placeholder: "Commit message", "aria-label": "Commit message" });
    const commitBtn = h("button", { class: "btn btn-primary btn-sm", disabled: !ch.length, onclick: () => {
      const text = msg.value.trim() || `Update ${ch.length} file${ch.length > 1 ? "s" : ""}`;
      if (saveCommits([...list, { id: uid("c"), msg: text, time: Date.now(), files: generate(P()), project: clone(P()) }])) {
        toast(`Committed: ${text}`); logLine("ok", `Committed "${text}" (${ch.length} file${ch.length > 1 ? "s" : ""})`); drawFileNav();
      }
    } }, icon("checkmark"), h("span", { text: "Commit" }));
    code.nav.replaceChildren(tabs,
      h("div", { class: "code-nav-head" }, h("span", { text: `Changes (${ch.length})` })),
      msg, commitBtn,
      h("div", { class: "find-results" },
        ...(ch.length ? ch.map(([f, k]) => h("button", { class: "code-file vcs-change", title: f, onclick: () => { st.codeFile = "@diff:" + f; buildCodeView(); } },
          icon("swift"), h("span", { text: f.split("/").pop() }), h("span", { class: `vcs-badge ${k}`, text: k })))
          : [h("p", { class: "nav-empty", text: list.length ? "No changes since the last commit." : "No commits yet." })]),
        h("div", { class: "code-nav-head" }, h("span", { text: "History" })),
        ...(list.length ? [...list].reverse().map((c, i) => h("div", { class: "vcs-commit" },
          h("div", {}, h("b", { text: c.msg }), h("span", { class: "muted", text: timeAgoSafe(c.time) + (i === 0 ? " · latest" : "") })),
          h("button", { class: "btn btn-sm btn-ghost", title: "Restore the project to this commit (you can undo)", onclick: async () => {
            if (!(await confirmSheet({ title: "Restore this commit?", message: `The project goes back to "${c.msg}". You can undo this.`, confirm: "Restore", danger: false }))) return;
            hist.commit((p) => { const id = p.id; for (const k of Object.keys(p)) delete p[k]; Object.assign(p, clone(c.project), { id }); }, "restore");
            afterHistory(); toast("Restored");
          } }, icon("arrow.uturn.backward"))))
          : [h("p", { class: "nav-empty", text: "Commits are saved in this browser, per project." })])));
  }
  function timeAgoSafe(t) { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleDateString(); }
  /** Line diff (longest common subsequence), shown like Xcode's comparison: removed in red, added in green. */
  function drawDiff(main, f) {
    const a = (commits().at(-1)?.files?.[f] ?? "").split("\n"), b = (generate(P())[f] ?? "").split("\n");
    if (a.length * b.length > 4_000_000) { main.replaceChildren(h("p", { class: "dbg-empty", text: "This file is too large to compare here." })); return; }
    const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const rows = []; let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a[i] === b[j]) { rows.push([" ", i + 1, j + 1, a[i]]); i++; j++; }
      else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) { rows.push(["+", "", j + 1, b[j]]); j++; }
      else { rows.push(["-", i + 1, "", a[i]]); i++; }
    }
    const added = rows.filter((r) => r[0] === "+").length, removed = rows.filter((r) => r[0] === "-").length;
    main.replaceChildren(h("div", { class: "diff" },
      h("div", { class: "diff-head" }, h("b", { text: f.split("/").pop() }), h("span", { class: "add", text: `+${added}` }), h("span", { class: "del", text: `−${removed}` }),
        h("span", { class: "grow" }), h("button", { class: "btn btn-sm", onclick: () => { st.codeFile = f; const s = screenOfFile(f); s ? openScreen(s.id) : buildCodeView(); } }, icon("pencil"), h("span", { text: "Open file" }))),
      h("pre", { class: "diff-body" }, ...rows.map(([k, x, y, t]) => h("div", { class: `diff-row ${k === "+" ? "add" : k === "-" ? "del" : ""}` },
        h("span", { class: "diff-ln", text: String(x) }), h("span", { class: "diff-ln", text: String(y) }), h("span", { class: "diff-k", text: k }), h("span", { text: t }))))));
  }

  /** Cursor moved in the editor → select the innermost view on that line (Xcode-like). */
  function cursorAt(line) {
    if (!code?.fileScreen) return;
    const hits = code.lineMap.filter((x) => line >= x.from && line <= x.to).sort((a, b) => (a.to - a.from) - (b.to - b.from));
    const id = hits[0]?.id ?? null;
    if (id === st.selected) return;
    st.selected = id;
    preview?.select(id);
    drawLeft(); drawRight(); drawCrumb();
  }
  function markSelected() {
    if (!code) return;
    const hit = code.lineMap.find((x) => x.id === st.selected);
    code.ed.markLines(hit ? hit.from : null, hit?.to);
  }

  function completionsFor({ kind, text }) {
    if (kind === "modifier") return MODIFIERS;
    if (kind === "value") return VALUES;
    const states = [...text.matchAll(/@State\s+(?:private\s+)?var\s+([A-Za-z_]\w*)/g)].map((m) => ({ kind: "state", label: m[1], insert: m[1], detail: "@State property in this view", type: "@State" }));
    if (kind === "state") return states;
    const screens = P().screens.map((s) => ({ kind: "type", label: typeNames(P()).get(s.id), insert: `${typeNames(P()).get(s.id)}()`, detail: `Screen “${s.title || s.name}” in this project`, type: "View" }));
    return [...VIEWS, ...KEYWORDS, ...screens, ...states];
  }
  const screenName = () => typeNames(P()).get(screen().id);

  // ---------- left: screens, outline, library ----------
  function drawLeft() {
    const p = P();
    const s = screen();
    const screens = h("ul", { class: "tree", "aria-label": "Screens" }, ...p.screens.map((x) => {
      const isTab = p.navigation === "tabs" && p.tabs.find((t) => t.screenId === x.id);
      const isRoot = p.navigation === "stack" && p.rootScreenId === x.id;
      return h("li", {}, h("div", { class: `item${x.id === s.id ? " sel" : ""}`, tabindex: 0, role: "button",
        onclick: () => openScreen(x.id), onkeydown: (e) => { if (e.key === "Enter") openScreen(x.id); } },
        icon(isTab ? isTab.symbol : isRoot ? "house" : "iphone"),
        h("span", { text: x.title || x.name }), h("span", { class: "sub", text: x.name }),
        isTab ? h("span", { class: "badge", text: "Tab" }) : isRoot ? h("span", { class: "badge", text: "Root" }) : null));
    }));
    const outline = h("ul", { class: "tree", "aria-label": "Views on this screen" });
    const addRows = (list, depth) => {
      for (const c of list) {
        const def = CATALOG[c.type];
        const item = h("div", { class: `item${c.id === st.selected ? " sel" : ""}`, tabindex: 0, role: "treeitem", draggable: "true",
          "aria-selected": String(c.id === st.selected), style: { paddingLeft: 6 + depth * 16 + "px" },
          onclick: () => select(c.id), onkeydown: (e) => { if (e.key === "Enter") select(c.id); } },
          icon(def.icon), h("span", { text: def.name }), h("span", { class: "sub", text: summary(c) }),
          h("span", { class: "acts" },
            h("button", { title: "Move up", "aria-label": "Move up", onclick: (e) => { e.stopPropagation(); move(c.id, -1); } }, icon("arrow.up")),
            h("button", { title: "Move down", "aria-label": "Move down", onclick: (e) => { e.stopPropagation(); move(c.id, 1); } }, icon("arrow.down")),
            h("button", { title: "Delete", "aria-label": "Delete", onclick: (e) => { e.stopPropagation(); remove(c.id); } }, icon("trash"))));
        dnd(item, c);
        outline.append(h("li", {}, item));
        if (c.children) addRows(c.children, depth + 1);
      }
    };
    addRows(s.children, 0);
    if (!s.children.length) outline.append(h("li", { class: "muted tiny", style: { padding: "6px" }, text: "No views yet. Add one below." }));

    const target = insertionTarget();
    const library = h("div", { class: "library" }, ...GROUPS.flatMap((g) => {
      const items = Object.entries(CATALOG).filter(([, def]) => def.group === g);
      return items.length ? [h("div", { class: "lib-group", text: g }), ...items.map(([type, def]) => {
        const ok = canInsert(type, target);
        const newer = versionLess(p.deploymentTarget || "17.0", def.minOS);
        return h("button", { class: "lib-item", disabled: !ok, title: ok ? `Add ${def.name} (iOS ${def.minOS}+)` : `${def.name} can't go here`,
          onclick: () => add(type) }, icon(def.icon), def.name, newer ? h("span", { class: "lib-min", text: `iOS ${def.minOS}` }) : null);
      })] : [];
    }));

    left.replaceChildren(h("div", { class: "panel-scroll" },
      h("div", { class: "group-title" }, h("span", { text: "Screens" }),
        h("button", { class: "btn btn-sm btn-ghost", onclick: addScreen, "aria-label": "Add screen" }, icon("plus"), "Add")),
      screens,
      h("div", { class: "group-title" }, h("span", { text: `Views in ${s.name}` }),
        st.selected ? h("button", { class: "btn btn-sm btn-ghost", onclick: () => select(null), text: "Deselect" }) : null),
      outline,
      h("div", { class: "group-title" }, h("span", { text: "Library" }), h("span", { class: "tiny muted", style: { textTransform: "none", letterSpacing: 0 }, text: target.label })),
      library), leftResizer);
  }
  const summary = (c) => {
    const p = c.props;
    if (c.type === "custom") return customViewName(p.code);
    return p.text ?? p.title ?? p.label ?? p.header ?? p.placeholder ?? (p.symbol || "");
  };

  // ---------- right: inspector ----------
  const INSPECTORS = [
    ["file", "doc", "File inspector"], ["history", "clock", "History inspector"], ["help", "questionmark.circle", "Quick Help"],
    ["attributes", "slider.horizontal.3", "Attributes inspector"], ["app", "app", "App settings"],
  ];
  function drawRight() {
    if (!INSPECTORS.some(([k]) => k === st.inspTab)) st.inspTab = "attributes";
    const seg = h("div", { class: "insp-bar", role: "tablist", "aria-label": "Inspectors" }, ...INSPECTORS.map(([k, ic, l]) =>
      h("button", { role: "tab", "aria-selected": String(st.inspTab === k), title: l, "aria-label": l,
        onclick: () => { st.inspTab = k; localStorage.setItem("webui.studio.inspTab", k); drawRight(); } }, icon(ic))));
    let body;
    const s = screen();
    if (st.inspTab === "app" || (P().codeOnly && st.inspTab === "attributes")) body = appInspector(P(), edit);
    else if (st.inspTab === "history") body = historyInspector({ hist, goto: (steps) => {
      for (let i = 0; i < Math.abs(steps); i++) steps < 0 ? hist.undo() : hist.redo();
      afterHistory();
    } });
    else if (st.inspTab === "help") body = quickHelp({ node: st.selected && findComponent(s, st.selected)?.node, screen: s });
    else if (st.inspTab === "file") {
      const path = fileKeyFor(s.id), text = generate(P())[path] ?? "";
      body = fileInspector({ project: P(), screen: s, path, text,
        onOpenCode: () => { if (st.view !== "code") { preview?.destroy(); preview = null; st.view = "code"; st.codeFile = path; drawCanvas(); } },
        onCopy: async () => { try { await navigator.clipboard.writeText(text); toast("Copied to clipboard"); } catch { toast("Your browser blocked clipboard access"); } },
        onDownload: () => download(new Blob([text], { type: "text/x-swift" }), path.split("/").pop()) });
    } else {
      const hit = st.selected && findComponent(s, st.selected);
      body = hit
        ? componentInspector(P(), s, hit.node, edit, { duplicate: () => duplicate(hit.node.id), remove: () => remove(hit.node.id), newDestination })
        : screenInspector(P(), s, edit, { duplicateScreen, deleteScreen });
    }
    right.replaceChildren(seg, h("div", { class: "panel-scroll" }, body), rightResizer);
  }

  // ---------- operations ----------
  function insertionTarget() {
    const s = screen();
    const hit = st.selected && findComponent(s, st.selected);
    if (hit && CATALOG[hit.node.type].container) return { list: hit.node.children, index: hit.node.children.length, parent: hit.node, label: `into ${CATALOG[hit.node.type].name}` };
    if (hit) return { list: hit.list, index: hit.list.indexOf(hit.node) + 1, parent: hit.parent, label: "after selection" };
    return { list: s.children, index: s.children.length, parent: null, label: `into ${s.name}` };
  }
  function canInsert(type, target) {
    if (type === "section") return target.parent === null || target.parent.type === "list"; // top level, or in a List
    if (CATALOG[type].onlyIn) return target.parent?.type === CATALOG[type].onlyIn; // GridRow only in a Grid
    if (target.parent?.type === "section" && type === "spacer") return false;
    return true;
  }
  function locate(p, id) { return findComponent(screenById(p, st.screenId), id); }

  function add(type) {
    const t = insertionTarget();
    if (!canInsert(type, t)) return;
    const c = makeComponent(type);
    // sensible defaults for a fresh control: a unique @State name per screen
    if (CATALOG[type].state) {
      const used = new Set(); walk(screen().children, (x) => { if (x.props.binding) used.add(x.props.binding); });
      let b = c.props.binding, i = 2; while (used.has(b)) b = c.props.binding + i++;
      c.props.binding = b;
    }
    // t.list is a live array inside the project, which edit() mutates in place.
    edit(() => { t.list.splice(Math.min(t.index, t.list.length), 0, c); }, "add", { rerender: true });
    select(c.id);
    toast(`Added ${CATALOG[type].name}`);
  }

  function remove(id) {
    edit((p) => { const hit = locate(p, id); hit?.list.splice(hit.list.indexOf(hit.node), 1); }, "remove", { rerender: true });
    if (st.selected === id) select(null);
  }
  function duplicate(id) {
    let copyId = null;
    edit((p) => {
      const hit = locate(p, id);
      const copy = clone(hit.node);
      const reid = (c) => { c.id = uid("c"); c.children?.forEach(reid); };
      reid(copy);
      copyId = copy.id;
      hit.list.splice(hit.list.indexOf(hit.node) + 1, 0, copy);
    }, "duplicate", { rerender: true });
    select(copyId);
  }
  function move(id, d) {
    edit((p) => {
      const hit = locate(p, id);
      const i = hit.list.indexOf(hit.node), j = i + d;
      if (j < 0 || j >= hit.list.length) return;
      hit.list.splice(i, 1); hit.list.splice(j, 0, hit.node);
    }, "move", { rerender: true });
  }

  // drag-and-drop in the outline: drop on a container = put inside, on anything else = put before
  let dragId = null;
  function dnd(item, c) {
    item.addEventListener("dragstart", (e) => { dragId = c.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.id); });
    item.addEventListener("dragend", () => { dragId = null; });
    item.addEventListener("dragover", (e) => {
      if (!dragId || dragId === c.id) return;
      e.preventDefault();
      item.classList.toggle("drop-inside", !!CATALOG[c.type].container);
      item.classList.toggle("drop-before", !CATALOG[c.type].container);
    });
    item.addEventListener("dragleave", () => item.classList.remove("drop-inside", "drop-before"));
    item.addEventListener("drop", (e) => {
      e.preventDefault();
      item.classList.remove("drop-inside", "drop-before");
      const from = dragId; dragId = null;
      if (!from || from === c.id) return;
      const s = screen();
      const dragged = findComponent(s, from)?.node;
      if (!dragged) return;
      let inside = false; walk([dragged], (x) => { if (x.id === c.id) inside = true; });
      if (inside) { toast("Can't move a view into itself"); return; }
      const into = !!CATALOG[c.type].container;
      if (dragged.type === "section" && (into || findComponent(s, c.id).parent)) { toast("Sections stay at the top level"); return; }
      edit((p) => {
        const sc = screenById(p, st.screenId);
        const src = findComponent(sc, from);
        src.list.splice(src.list.indexOf(src.node), 1);
        const dst = findComponent(sc, c.id);
        if (into) dst.node.children.push(src.node);
        else dst.list.splice(dst.list.indexOf(dst.node), 0, src.node);
      }, "move", { rerender: true });
    });
  }

  function addScreen() {
    let n = 2; const names = new Set(P().screens.map((s) => s.name));
    while (names.has(`Screen${n}View`)) n++;
    const s = makeScreen(`Screen${n}View`, `Screen ${n}`, "list");
    s.titleDisplay = "inline";
    edit((p) => { p.screens.push(s); }, "screen", { rerender: true });
    openScreen(s.id);
    toast("Screen added. Link to it with a Navigation Link, a button or a tab.");
    return s;
  }
  function newDestination(c) {
    const s = addScreen();
    const fromScreen = [...P().screens].find((x) => findComponent(x, c.id));
    edit((p) => {
      const sc = screenById(p, fromScreen.id);
      const hit = findComponent(sc, c.id);
      hit.node.props.target = s.id;
      if (hit.node.type === "button") hit.node.props.action = "navigate";
      screenById(p, s.id).title = hit.node.props.title || hit.node.props.label || s.title;
    }, "dest", { rerender: true });
  }
  function duplicateScreen() {
    const src = screen();
    const copy = clone(src);
    copy.id = uid("s"); copy.name = swiftTypeName(src.name.replace(/View$/, "") + "Copy") + "View";
    const reid = (c) => { c.id = uid("c"); c.children?.forEach(reid); };
    copy.children.forEach(reid);
    copy.toolbar.forEach((t) => { t.id = uid("t"); });
    edit((p) => { p.screens.push(copy); }, "screen", { rerender: true });
    openScreen(copy.id);
  }
  async function deleteScreen() {
    const s = screen();
    if (P().screens.length < 2) return;
    if (!(await confirmSheet({ title: `Delete ${s.name}?`, message: "Links and tabs that open this screen will be cleared. You can undo this." }))) return;
    edit((p) => {
      p.screens = p.screens.filter((x) => x.id !== s.id);
      if (p.rootScreenId === s.id) p.rootScreenId = p.screens[0].id;
      p.tabs = p.tabs.filter((t) => t.screenId !== s.id);
      if (p.navigation === "tabs" && !p.tabs.length) p.navigation = "stack";
      for (const sc of p.screens) {
        walk(sc.children, (c) => { if (c.props.target === s.id) c.props.target = ""; });
        sc.toolbar.forEach((t) => { if (t.target === s.id) t.target = ""; });
      }
    }, "screen", { rerender: true });
    openScreen(P().navigation === "tabs" ? P().tabs[0].screenId : P().rootScreenId);
  }

  function openScreen(id) {
    st.screenId = id;
    st.selected = null;
    preview?.show(id);
    drawLeft(); drawRight(); drawCrumb();
    if (st.view === "code") buildCodeView();
  }

  function select(id) {
    st.selected = id;
    if (st.inspTab === "app" && id) st.inspTab = "attributes";
    preview?.select(id);
    drawLeft(); drawRight(); drawCrumb();
    if (st.view === "code") markSelected();
    if (id && innerWidth <= 860 && st.view !== "code") right.classList.add("open");
  }

  function exportMenu(anchor) {
    menu(anchor, [
      { label: "Export Project (.webui)", icon: "doc", onClick: () => exportProjectFile(P()) },
      { label: "Export SwiftUI Source (.zip)", icon: "chevron.left.forwardslash.chevron.right", onClick: () => exportSource(P()) },
      { label: "Export Current Screen (.swift)", icon: "doc.on.doc", onClick: () => {
        const files = generate(P());
        const key = Object.keys(files).find((f) => f.endsWith(`/Views/${screenName()}.swift`));
        download(new Blob([files[key]], { type: "text/plain" }), key.split("/").pop());
      } },
      "-",
      { label: "Run on iPhone…", icon: "iphone", onClick: () => runOnPhone(P()) },
      { label: "Copy Share Link", icon: "link", onClick: async () => {
        try { await navigator.clipboard.writeText(await shareLink(P())); toast("Share link copied"); } catch { toast("Your browser blocked clipboard access"); }
      } },
      { label: "Download Everything (.zip)", icon: "tray.and.arrow.down", onClick: () => {
        const files = generate(P());
        files[`${swiftTypeName(P().name)}.webui`] = JSON.stringify(P(), null, 2);
        download(zip(files), `${swiftTypeName(P().name)}-SwiftUI.zip`);
      } },
    ]);
  }

  // ---------- refresh ----------
  function refresh({ inspector = false } = {}) {
    const p = P();
    undoBtn.disabled = !hist.canUndo;
    redoBtn.disabled = !hist.canRedo;
    iconSlot.replaceChildren(appIcon(p, 30));
    if (document.activeElement !== titleInput) titleInput.value = p.name;
    document.title = `${p.name} · ViewLab`;
    if (!screenById(p, st.screenId)) st.screenId = p.screens[0].id;
    if (st.selected && !findComponent(screen(), st.selected)) st.selected = null;
    if (preview) { preview.setProject(p); preview.select(st.selected); }
    if (st.view === "code") updateCode();
    drawLeft();
    if (inspector || st.inspTab === "history" || st.inspTab === "file") drawRight();
    drawCrumb();
    syncLive(p);
    sim?.update();
    drawActivity();
  }
  function afterHistory() { refresh({ inspector: true }); }

  // ---------- Run: build check + Simulator ----------
  let sim = null;
  let buildState = { kind: "ready", text: "Ready" };
  function drawActivity() {
    const d = DEVICES[P().device] ?? DEVICES["iphone-16-pro"];
    activity.className = `activity hide-md ${buildState.kind}`;
    activity.replaceChildren(
      h("button", { class: "activity-dest", title: "Choose the run destination", onclick: (e) => destinationMenu(e.currentTarget) },
        h("span", { class: "scheme", text: P().name }), icon("chevron.right", { size: 10, weight: 2.6 }), icon(d.family === "iPad" ? "ipad" : "iphone"), h("span", { text: d.name })),
      h("span", { class: "activity-status", text: buildState.text }));
  }
  function destinationMenu(anchor) {
    const items = [];
    let fam = null;
    for (const [k, d] of Object.entries(DEVICES)) {
      if (d.family !== fam) { if (fam) items.push("-"); fam = d.family; items.push({ label: `${fam} Simulators`, icon: "blank", disabled: true, onClick: () => {} }); }
      items.push({ label: `${d.name}  ${d.inch}″`, icon: k === P().device ? "checkmark" : "blank", onClick: () => { edit((p) => { p.device = k; }, "device"); drawCanvasTools(); } });
    }
    menu(anchor, items, { align: "left" }).querySelectorAll("button[disabled]").forEach((b) => b.classList.add("menu-heading"));
  }
  /** Like Xcode's build step: every screen's code must parse before the app runs. */
  function buildCheck() {
    const problems = [];
    for (const s of P().screens) {
      if (s.source == null) continue;
      const errs = parseScreen(s.source, { screen: s, project: P() }).diags.filter((d) => d.severity === "error");
      if (errs.length) problems.push({ s, e: errs[0], n: errs.length });
    }
    return problems;
  }
  function run() {
    buildState = { kind: "busy", text: `Building ${P().name}…` };
    drawActivity();
    setTimeout(() => {
      const problems = buildCheck();
      if (problems.length) {
        const n = problems.reduce((a, x) => a + x.n, 0);
        buildState = { kind: "error", text: `Build failed · ${n} error${n > 1 ? "s" : ""}` };
        drawActivity();
        const { s, e } = problems[0];
        toast(`${s.name}.swift line ${e.line}: ${e.message}`);
        st.screenId = s.id; st.selected = null;
        if (st.view !== "code") { preview?.destroy(); preview = null; st.view = "code"; }
        st.codeFile = fileKeyFor(s.id);
        drawCanvas(); drawLeft(); drawRight();
        setTimeout(() => code?.ed.goTo(e.line, e.col), 50);
        return;
      }
      const d = DEVICES[P().device] ?? DEVICES["iphone-16-pro"];
      buildState = { kind: "running", text: `Running on ${d.name}` };
      if (sim) sim.relaunch(); else sim = openSimulator();
      stopBtn.disabled = false;
      drawActivity();
    }, 350);
  }
  function stop() {
    sim?.close();
  }
  function openSimulator() {
    const SIM_KEY = "webui.studio.sim";
    const pos = { x: innerWidth - 420, y: 76, w: 380, h: Math.min(820, innerHeight - 100), landscape: false };
    try { Object.assign(pos, JSON.parse(localStorage.getItem(SIM_KEY) ?? "{}")); } catch {}
    pos.x = Math.max(0, Math.min(pos.x, innerWidth - 200)); pos.y = Math.max(0, Math.min(pos.y, innerHeight - 120));
    pos.w = Math.max(pos.w, 320); pos.h = Math.max(pos.h, Math.min(700, innerHeight - pos.y - 20)); // never reopen too small
    const host = h("div", { class: "sim-host" });
    const title = h("div", { class: "sim-title" });
    const tools = h("div", { class: "sim-tools" });
    const win = h("section", { class: "sim-window glass", role: "dialog", "aria-label": "Simulator" }, title, tools, host);
    Object.assign(win.style, { left: pos.x + "px", top: pos.y + "px", width: pos.w + "px", height: pos.h + "px" });
    document.body.append(win);
    const save = () => localStorage.setItem(SIM_KEY, JSON.stringify(pos));
    let pv = new Preview(host, P(), { mode: "interact", maxScale: 1, landscape: pos.landscape });
    const tb = (ic, label, fn) => h("button", { class: "btn btn-icon btn-sm btn-ghost", title: label, "aria-label": label, onclick: fn }, icon(ic));
    const draw = () => {
      const d = DEVICES[P().device] ?? DEVICES["iphone-16-pro"];
      title.replaceChildren(
        h("button", { class: "sim-close", title: "Stop and close (Ctrl+.)", "aria-label": "Close Simulator", onclick: () => api.close() }),
        h("div", { class: "sim-name" }, h("b", { text: d.name }), h("span", { text: `iOS 26 · ${P().name}` })));
      const dark = P().appearance === "dark" || (P().appearance === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
      tools.replaceChildren(
        tb("house", "Home: back to the first screen", () => pv.setProject(P(), true)),
        tb("rotate.right", pos.landscape ? "Rotate to portrait" : "Rotate to landscape", () => { pos.landscape = !pos.landscape; save(); pv.setView({ landscape: pos.landscape }); draw(); }),
        tb(dark ? "sun.max" : "moon", dark ? "Light appearance" : "Dark appearance", () => setPhoneAppearance(dark ? "light" : "dark")),
        tb("camera", "Save screenshot (PNG at the device's resolution)", () => shoot()),
        h("div", { class: "grow" }),
        tb("arrow.up.right.square", "Open in a browser tab", async () => { const w = open("about:blank", "_blank"); const u = await shareLink(P()); if (w) w.location = u; }),
        tb("iphone", "Run on your iPhone", () => runOnPhone(P())));
    };
    draw();
    let shooting = false;
    async function shoot() {
      if (shooting || !pv.screenEl) return;
      shooting = true;
      win.classList.remove("flash"); void win.offsetWidth; win.classList.add("flash");
      const d = DEVICES[P().device] ?? DEVICES["iphone-16-pro"];
      try {
        const blob = await captureScreen(pv.screenEl, { scale: d.chrome === "home" || d.family === "iPad" ? 2 : 3 });
        const ext = blob.type === "image/png" ? "png" : "svg";
        download(blob, screenshotName(P().name, ext));
        toast(ext === "png" ? "Screenshot saved to Downloads" : "Saved as SVG: this browser won't export the PNG");
      } catch (e) {
        toast("Couldn't take the screenshot in this browser");
      } finally { shooting = false; }
    }
    // drag by the title bar
    title.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      title.setPointerCapture(e.pointerId);
      const x0 = e.clientX - win.offsetLeft, y0 = e.clientY - win.offsetTop;
      const move = (ev) => {
        pos.x = Math.max(-pos.w + 120, Math.min(innerWidth - 120, ev.clientX - x0));
        pos.y = Math.max(0, Math.min(innerHeight - 40, ev.clientY - y0));
        win.style.left = pos.x + "px"; win.style.top = pos.y + "px";
      };
      title.addEventListener("pointermove", move);
      title.addEventListener("pointerup", () => { title.removeEventListener("pointermove", move); save(); }, { once: true });
    });
    // the window is resizable (CSS resize); remember its size
    const ro = new ResizeObserver(() => { pos.w = win.offsetWidth; pos.h = win.offsetHeight; save(); });
    ro.observe(win);
    const api = {
      update() { pv.setProject(P()); draw(); },
      relaunch() { pv.destroy(); pv = new Preview(host, P(), { mode: "interact", maxScale: 1, landscape: pos.landscape }); win.classList.remove("launch"); void win.offsetWidth; win.classList.add("launch"); },
      close() {
        ro.disconnect(); pv.destroy(); win.remove(); sim = null;
        stopBtn.disabled = true; buildState = { kind: "ready", text: "Ready" }; drawActivity();
      },
    };
    win.classList.add("launch");
    return api;
  }

  // ---------- keyboard ----------
  function onKey(e) {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); e.shiftKey ? hist.redo() : hist.undo(); afterHistory(); }
    else if (mod && e.key.toLowerCase() === "y" && !typing) { e.preventDefault(); hist.redo(); afterHistory(); }
    else if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); hist.flush(); toast("Saved"); }
    else if (mod && e.key === "0") { e.preventDefault(); (e.altKey ? inspBtn : navBtn).click(); }
    else if (mod && e.key.toLowerCase() === "r" && !e.shiftKey) { e.preventDefault(); run(); }
    else if (mod && e.key === ".") { e.preventDefault(); stop(); }
    else if (typing || document.querySelector(".scrim, .menu")) return;
    else if ((e.key === "Delete" || e.key === "Backspace") && st.selected) { e.preventDefault(); remove(st.selected); }
    else if (mod && e.key.toLowerCase() === "d" && st.selected) { e.preventDefault(); duplicate(st.selected); }
    else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && st.selected) { e.preventDefault(); move(st.selected, e.key === "ArrowUp" ? -1 : 1); }
    else if (e.key === "Escape" && st.selected) select(null);
  }
  document.addEventListener("keydown", onKey);
  const onUnload = () => hist.flush();
  addEventListener("beforeunload", onUnload);

  drawCanvas();
  refresh({ inspector: true });
  if (autorun) setTimeout(run, 300);

  return () => {
    hist.flush();
    preview?.destroy();
    code?.ed.destroy();
    document.removeEventListener("keydown", onKey);
    removeEventListener("beforeunload", onUnload);
    sim?.close();
  };
}
