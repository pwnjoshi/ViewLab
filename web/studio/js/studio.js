// ViewLab entry: routing, projects dashboard and the new-project wizard.
import { h, icon } from "./icons.js";
import { ACCENTS, DEVICES, TEMPLATES, bundleIdFor, makeProject } from "./model.js";
import { deleteProject, duplicateProject, listProjects, loadProject, saveProject } from "./store.js";
import { Preview } from "./render.js";
import { LiveSwiftUI } from "./swiftui/live.js";
import { appIcon, applyTheme, confirmSheet, cycleTheme, fullscreenButton, installButton, menu, sheet, symbolGrid, themeIcon, timeAgo, toast } from "./ui.js";
import { exportProjectFile, exportSource, readProjectFile } from "./share.js";
import { entriesFromDrop, entriesFromFiles, entriesFromZip, importSwiftProject } from "./swiftimport.js";
import { openEditor } from "./editor.js";
import { createPlayground, listPlaygrounds, openPlayground } from "./playground.js";
import { openLearn } from "./learn.js";
import { go, interceptLinks } from "./nav.js";

applyTheme();
// Offline support in deployed builds (the dev server sets __WEBUI_DEV__ and uses live reload instead).
if ("serviceWorker" in navigator && !window.__WEBUI_DEV__) navigator.serviceWorker.register("/sw.js").catch(() => {});
const app = document.getElementById("app");
let teardown = null;

function route() {
  teardown?.();
  teardown = null;
  const hash = location.pathname.replace(/^\/studio\/?/, "").replace(/\/$/, "");
  const [view, id, action] = hash.split("/");
  if (view === "demo" && TEMPLATES[id]) {
    // A shareable "try it" link: makes a new project from the template and opens it.
    const p = makeProject({ name: TEMPLATES[id].name, template: id });
    saveProject(p);
    history.replaceState(null, "", `/studio/p/${p.id}${action === "run" ? "/run" : ""}`);
    return route();
  }
  if (view === "learn") {
    teardown = openLearn(app, id, action);
    return;
  }
  if (view === "playground") {
    // #/playground opens the most recent playground (or makes one); #/playground/new makes a new one
    if (!id || id === "new") {
      const pg = id !== "new" && listPlaygrounds()[0] || createPlayground();
      history.replaceState(null, "", `/studio/playground/${pg.id}`);
      return route();
    }
    teardown = openPlayground(app, id);
    return;
  }
  if (view === "p" && id) {
    const p = loadProject(id);
    if (!p) { toast("That project no longer exists"); go("/studio"); return; }
    teardown = openEditor(app, p, { autorun: action === "run" });
    if (action === "run") history.replaceState(null, "", `/studio/p/${p.id}`);
    document.title = `${p.name} · ViewLab`;
    return;
  }
  document.title = "Projects · ViewLab";
  dashboard();
  if (view === "new") newProjectWizard();
}
// Old #/… links (bookmarks from before clean paths) become /studio/….
if (location.hash.startsWith("#/")) history.replaceState(null, "", "/studio/" + location.hash.slice(2).replace(/^\/+/, ""));
addEventListener("popstate", route);
interceptLinks();
route();

// ---------------- dashboard ----------------
function dashboard() {
  let query = "";
  let sort = localStorage.getItem("webui.studio.sort") ?? "recent";
  const grid = h("div", { class: "cards" });
  const themeBtn = h("button", { class: "btn btn-icon btn-ghost", title: "Theme", "aria-label": "Change theme",
    onclick: () => { cycleTheme(); themeBtn.replaceChildren(icon(themeIcon())); } }, icon(themeIcon()));

  const bar = h("header", { class: "bar glass" },
    h("a", { class: "brand", href: "./" }, h("img", { src: "icons/icon-192.png", alt: "", width: 26, height: 26 }), h("span", { class: "hide-sm", text: "ViewLab" })),
    h("div", { class: "sep hide-sm" }),
    h("label", { class: "search" }, icon("magnifyingglass"),
      h("input", { class: "input", type: "search", placeholder: "Search projects", "aria-label": "Search projects",
        oninput: (e) => { query = e.target.value.toLowerCase(); draw(); } })),
    h("div", { class: "grow" }),
    themeBtn,
    installButton(),
    fullscreenButton(),
    h("a", { class: "btn", href: "/studio/learn", title: "Learn Swift and SwiftUI: lessons, quizzes, viva and a mock exam" }, icon("graduationcap"), h("span", { class: "hide-sm", text: "Learn" })),
    h("a", { class: "btn", href: "/studio/playground", title: "Swift Playground: run plain Swift and see results per line" }, icon("swift"), h("span", { class: "hide-sm", text: "Playground" })),
    h("button", { class: "btn", onclick: importFiles }, icon("square.and.arrow.down"), h("span", { class: "hide-sm", text: "Import" })),
    h("button", { class: "btn btn-primary", onclick: () => newProjectWizard() }, icon("plus"), h("span", { class: "hide-sm", text: "New Project" })));

  const sortSeg = h("div", { class: "segmented", role: "group", "aria-label": "Sort" });
  const drawSort = () => sortSeg.replaceChildren(...[["recent", "Recent"], ["name", "Name"]].map(([k, l]) =>
    h("button", { "aria-pressed": String(sort === k), text: l, onclick: () => { sort = k; localStorage.setItem("webui.studio.sort", k); drawSort(); draw(); } })));
  drawSort();

  const count = h("p", {});
  const main = h("main", { class: "dash" },
    h("div", { class: "dash-head" }, h("div", {}, h("h1", { text: "Projects" }), count), sortSeg),
    grid);
  app.replaceChildren(bar, main);

  function draw() {
    let projects = listProjects();
    count.textContent = projects.length ? `${projects.length} project${projects.length === 1 ? "" : "s"}, saved in this browser` : "Saved in this browser";
    if (!projects.length) {
      grid.replaceWith(emptyState());
      return;
    }
    if (sort === "name") projects.sort((a, b) => a.name.localeCompare(b.name));
    if (query) projects = projects.filter((p) => `${p.name} ${p.bundleId}`.toLowerCase().includes(query));
    grid.replaceChildren(
      h("button", { class: "card new", onclick: () => newProjectWizard() }, icon("plus"), "New Project"),
      ...projects.map(card));
  }

  function emptyState() {
    return h("section", { class: "empty glass" },
      h("div", { style: { display: "flex", justifyContent: "center" } }, appIcon({ accent: "#0a84ff", icon: { symbol: "sparkles", color: "#0a84ff" } }, 72)),
      h("h2", { text: "Create your first app" }),
      h("p", { text: "Start from a template, or import a SwiftUI project from Xcode." }),
      h("div", { class: "hstack", style: { justifyContent: "center" } },
        h("button", { class: "btn btn-primary btn-lg", onclick: () => newProjectWizard() }, icon("plus"), "New Project"),
        h("button", { class: "btn btn-lg glass", onclick: importFiles }, icon("square.and.arrow.down"), "Import")));
  }

  function card(p) {
    const more = h("button", { class: "btn btn-icon btn-sm btn-ghost", "aria-label": `More actions for ${p.name}`,
      onclick: (e) => {
        e.stopPropagation();
        menu(more, [
          { label: "Open", icon: "folder", onClick: () => (go(`/studio/p/${p.id}`)) },
          { label: "Rename", icon: "pencil", onClick: () => rename(p) },
          { label: "Duplicate", icon: "doc.on.doc", onClick: () => { duplicateProject(p); draw(); toast("Duplicated"); } },
          "-",
          { label: "Export Project (.webui)", icon: "square.and.arrow.up", onClick: () => exportProjectFile(p) },
          { label: "Export SwiftUI Source (.zip)", icon: "chevron.left.forwardslash.chevron.right", onClick: () => exportSource(p) },
          "-",
          { label: "Delete", icon: "trash", danger: true, onClick: async () => {
            if (await confirmSheet({ title: `Delete “${p.name}”?`, message: "It will be removed from this browser. Export it first if you want a backup." })) {
              deleteProject(p.id); draw(); toast("Project deleted");
            }
          } },
        ]);
      } }, icon("ellipsis"));
    return h("article", { class: "card glass", tabindex: 0, role: "link", "aria-label": `Open ${p.name}`,
      onclick: () => (go(`/studio/p/${p.id}`)),
      onkeydown: (e) => { if (e.key === "Enter") go(`/studio/p/${p.id}`); } },
      h("div", { class: "top" }, appIcon(p, 56), more),
      h("div", {}, h("h3", { text: p.name }), h("div", { class: "meta", text: p.bundleId })),
      h("div", { class: "chips" },
        h("span", { class: "chip", text: `${p.screens.length} screen${p.screens.length === 1 ? "" : "s"}` }),
        h("span", { class: "chip", text: p.navigation === "tabs" ? `${p.tabs.length} tabs` : "Stack" }),
        h("span", { class: "chip", text: `iOS ${p.deploymentTarget}` })),
      h("div", { class: "meta", text: `Edited ${timeAgo(p.modified)}` }));
  }

  function rename(p) {
    sheet((close) => {
      const input = h("input", { class: "input", value: p.name, maxLength: 60, "aria-label": "Project name" });
      const save = () => {
        const v = input.value.trim();
        if (!v) return;
        p.name = v; p.modified = Date.now(); saveProject(p); close(); draw();
      };
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") save(); });
      setTimeout(() => input.select());
      return h("div", {}, h("h2", { text: "Rename Project" }), h("p", { class: "sub", text: "The bundle identifier stays the same." }), input,
        h("div", { class: "sheet-actions" }, h("button", { class: "btn", text: "Cancel", onclick: close }),
          h("button", { class: "btn btn-primary", text: "Save", onclick: save })));
    }, { label: "Rename project" });
  }

  function importFiles() {
    importSheet((projects) => {
      for (const p of projects) saveProject(p);
      if (projects.length === 1) go(`/studio/p/${projects[0].id}`); else draw();
    });
  }

  draw();
}

// ---------------- import: a SwiftUI project (folder, .zip, .swift files) or a .webui file ----------------
function importSheet(done) {
  sheet((close) => {
    const status = h("div", { class: "import-status", role: "status", "aria-live": "polite" });
    const say = (text, kind = "") => { status.className = `import-status ${kind}`; status.textContent = text; };
    let busy = false;
    const finish = (projects, msg) => { close(); toast(msg); done(projects); };

    // what was given decides the route: .webui files are ViewLab projects; anything else is a Swift project
    const run = async (getEntries, files, name) => {
      if (busy) return;
      busy = true; drop.classList.add("busy"); say("Reading…");
      try {
        const list = [...(files ?? [])];
        if (list.length && list.every((f) => /\.(webui|json)$/i.test(f.name))) {
          const ps = [];
          for (const f of list) ps.push(await readProjectFile(f).catch((e) => { throw new Error(`${f.name}: ${e.message}`); }));
          return finish(ps, `Imported ${ps.length} project${ps.length === 1 ? "" : "s"}`);
        }
        const zipFile = list.length === 1 && /\.zip$/i.test(list[0].name) ? list[0] : null;
        const entries = zipFile ? await entriesFromZip(zipFile) : await getEntries();
        // a dropped .webui or .zip inside a drop of one item
        const { project, report } = await importSwiftProject(entries, zipFile?.name ?? name);
        const bits = [`${report.swift} Swift file${report.swift === 1 ? "" : "s"}`, report.images && `${report.images} image${report.images === 1 ? "" : "s"}`].filter(Boolean).join(" and ");
        const extra = [...report.notes, ...(report.skipped.length ? [`Not imported: ${report.skipped.slice(0, 3).join("; ")}${report.skipped.length > 3 ? ` and ${report.skipped.length - 3} more` : ""}.`] : [])];
        finish([project], `Imported “${project.name}”: ${bits}${extra.length ? `. ${extra[0]}` : ""}`);
      } catch (e) {
        say(String(e?.message ?? e), "error");
      } finally { busy = false; drop.classList.remove("busy"); }
    };
    const folderName = (files) => (files[0]?.webkitRelativePath || "").split("/")[0] || "";
    const picker = (folder) => {
      const input = h("input", { type: "file", multiple: true, style: { display: "none" }, ...(folder ? { webkitdirectory: "" } : { accept: ".zip,.swift,.webui,.json" }) });
      input.addEventListener("change", () => { const fs = [...input.files]; input.remove(); if (fs.length) run(async () => entriesFromFiles(fs), folder ? null : fs, folder ? folderName(fs) : fs.length === 1 ? fs[0].name : "Imported App"); });
      document.body.append(input); input.click();
    };

    const drop = h("div", { class: "import-drop", tabindex: "0", role: "button", "aria-label": "Drop a project here, or press Enter to choose files",
      onclick: () => picker(false), onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); picker(false); } } },
      icon("square.and.arrow.down", { size: 30 }),
      h("b", { text: "Drop a SwiftUI project here" }),
      h("span", { text: "An Xcode project folder, a .zip of it, .swift files, or a ViewLab .webui file" }));
    drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
    drop.addEventListener("dragleave", () => drop.classList.remove("over"));
    drop.addEventListener("drop", (e) => {
      e.preventDefault(); drop.classList.remove("over");
      const dt = /** @type {DataTransfer} */ (e.dataTransfer);
      const files = [...dt.files];
      const entry = dt.items[0]?.webkitGetAsEntry?.();
      // one dropped file (.zip, .webui) goes by its type; folders and several files are read as a project
      if (files.length === 1 && entry && !entry.isDirectory) return run(async () => entriesFromFiles(files), files, files[0].name);
      const p = entriesFromDrop(dt); // read the entries now: the DataTransfer empties after this event
      run(() => p, null, entry?.isDirectory ? entry.name : "Imported App");
    });

    return h("div", { class: "import-sheet" },
      h("h2", { text: "Import" }),
      h("p", { class: "sub", text: "Open a SwiftUI app made in Xcode (or anywhere else) and keep working on it here." }),
      drop,
      h("div", { class: "import-pick" },
        h("button", { class: "btn", onclick: () => picker(false) }, icon("doc"), "Choose Files…"),
        h("button", { class: "btn", onclick: () => picker(true) }, icon("folder"), "Choose Folder…")),
      status,
      h("ul", { class: "import-notes" },
        h("li", { text: "Your @main App file and ContentView.swift run as the app; every other Swift file keeps its folder." }),
        h("li", { text: "Images and the accent colour come from Assets.xcassets; the bundle identifier and iOS version from the .xcodeproj." }),
        h("li", { text: "Tests, packages and build folders are left out. Everything stays in this browser: nothing is uploaded." })),
      h("div", { class: "sheet-actions" }, h("button", { class: "btn", text: "Cancel", onclick: close })));
  }, { cls: "import", label: "Import" });
}

// ---------------- new project wizard ----------------
function newProjectWizard() {
  const state = { step: 0, template: "app", name: "My App", organization: "com.example", accent: "#0a84ff",
                  symbol: "sparkles", device: "iphone-16-pro", appearance: "system" };
  let preview = null;

  sheet((close) => {
    const root = h("div", { style: { display: "contents" } });
    const pane = h("div", { class: "pane" });
    const phone = h("div", { class: "phone" });
    const iconBox = h("div", { class: "icon-preview" });
    const side = h("aside", { class: "side" }, iconBox, phone);
    root.append(pane, side);

    const project = () => makeProject({ ...state });
    const refreshPreview = () => {
      const p = project();
      p.device = state.device; p.appearance = state.appearance;
      // a code-only template (Xcode's App) shows what its ContentView.swift draws; the others show their designed screens
      if (p.codeOnly && p.files?.["@content"]) {
        if (preview && !(preview instanceof LiveSwiftUI)) { preview.destroy?.(); preview = null; phone.replaceChildren(); }
        if (!preview) preview = new LiveSwiftUI(phone, { maxScale: 0.62, dark: () => state.appearance === "dark" || (state.appearance === "system" && matchMedia("(prefers-color-scheme: dark)").matches) });
        preview.load(p.files["@content"], { keepState: false });
      } else {
        if (preview instanceof LiveSwiftUI) { preview.destroy?.(); preview = null; phone.replaceChildren(); }
        if (!preview) preview = new Preview(phone, p, { mode: "interact", maxScale: 0.62 });
        else preview.setProject(p, true);
      }
      iconBox.replaceChildren(appIcon(p, 60), h("div", {}, h("b", { text: state.name || "My App" }),
        h("span", { class: "tiny muted", text: bundleIdFor(state.organization, state.name) })));
    };

    const stepsInd = () => h("div", { class: "steps-ind", "aria-hidden": "true" }, h("i", { class: "on" }), h("i", { class: state.step > 0 ? "on" : "" }));

    function drawStep() {
      if (state.step === 0) {
        pane.replaceChildren(stepsInd(),
          h("h2", { text: "Choose a template" }),
          h("p", { class: "sub", text: "You can change everything later." }),
          h("div", { class: "tpls", role: "radiogroup" }, ...Object.entries(TEMPLATES).map(([k, t]) =>
            h("button", { class: "tpl", role: "radio", "aria-pressed": String(state.template === k), "aria-checked": String(state.template === k),
              onclick: () => { state.template = k; drawStep(); refreshPreview(); } },
              h("span", { class: "ic" }, icon(t.icon)), h("div", {}, h("b", { text: t.name }), h("span", { text: t.blurb }))))),
          h("div", { class: "sheet-actions" },
            h("button", { class: "btn", text: "Cancel", onclick: close }),
            h("button", { class: "btn btn-primary", text: "Next", onclick: () => { state.step = 1; drawStep(); } })));
      } else {
        const bundle = h("input", { class: "input", value: bundleIdFor(state.organization, state.name), readOnly: true, "aria-label": "Bundle identifier" });
        const sync = () => { bundle.value = bundleIdFor(state.organization, state.name); refreshPreview(); };
        const name = h("input", { class: "input", value: state.name, maxLength: 60, required: true,
          oninput: (e) => { state.name = e.target.value; sync(); } });
        const swatches = h("div", { class: "swatches", role: "radiogroup", "aria-label": "Accent colour" });
        const drawSw = () => swatches.replaceChildren(...ACCENTS.map(([n, c]) =>
          h("button", { class: "swatch", title: n, "aria-label": n, "aria-pressed": String(state.accent === c), style: { background: c, color: c },
            onclick: () => { state.accent = c; drawSw(); refreshPreview(); } })));
        drawSw();
        const symbols = symbolGrid(state.symbol, (n) => { state.symbol = n; refreshPreview(); drawStep(); });
        pane.replaceChildren(stepsInd(),
          h("h2", { text: "Project details" }),
          h("p", { class: "sub", text: "Used for the app icon, the generated code and the Xcode bundle identifier." }),
          h("div", { class: "form-grid" },
            h("label", { class: "field full" }, h("span", { text: "Product name" }), name),
            h("label", { class: "field" }, h("span", { text: "Organization identifier" }),
              h("input", { class: "input", value: state.organization, maxLength: 80, oninput: (e) => { state.organization = e.target.value; sync(); } })),
            h("label", { class: "field" }, h("span", { text: "Bundle identifier" }), bundle),
            h("div", { class: "field full" }, h("span", { text: "Accent colour" }), swatches),
            h("div", { class: "field full" }, h("span", { text: "App icon symbol" }), symbols),
            h("label", { class: "field" }, h("span", { text: "Preview device" }),
              h("select", { class: "select", onchange: (e) => { state.device = e.target.value; refreshPreview(); } },
                ...Object.entries(DEVICES).map(([k, d]) => h("option", { value: k, selected: k === state.device, text: d.name })))),
            h("label", { class: "field" }, h("span", { text: "Appearance" }),
              h("select", { class: "select", onchange: (e) => { state.appearance = e.target.value; refreshPreview(); } },
                ...[["system", "Match system"], ["light", "Light"], ["dark", "Dark"]].map(([k, l]) => h("option", { value: k, selected: k === state.appearance, text: l }))))),
          h("div", { class: "sheet-actions" },
            h("button", { class: "btn", text: "Back", onclick: () => { state.step = 0; drawStep(); } }),
            h("button", { class: "btn btn-primary", onclick: create }, icon("checkmark"), "Create Project")));
        name.focus();
      }
    }

    function create() {
      if (!state.name.trim()) { toast("Give your app a name"); return; }
      const p = project();
      p.name = state.name.trim();
      p.device = state.device; p.appearance = state.appearance;
      saveProject(p);
      close();
      go(`/studio/p/${p.id}`);
    }

    drawStep();
    requestAnimationFrame(refreshPreview);
    return root;
  }, { cls: "wizard", label: "New project", onClose: () => {
    preview?.destroy();
    if (location.pathname === "/studio/new") history.replaceState(null, "", "/studio");
  } });
}
