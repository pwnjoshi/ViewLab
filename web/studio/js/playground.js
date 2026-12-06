// Swift Playground: write plain Swift and see results per line, like an Xcode playground.
// The code runs in a Web Worker through the interpreter in pg/runtime.js (a subset of Swift).
import { h, icon } from "./icons.js";
import { go } from "./nav.js";
import { CodeEditor } from "./codeeditor.js";
import { cycleTheme, fullscreenButton, menu, sheet, themeIcon, toast } from "./ui.js";
import { EXAMPLES } from "./pg/examples.js";

const STORE = "webui.studio.playgrounds";
const PREFS = "webui.studio.pgPrefs";
const TIME_LIMIT = 4000;

export function listPlaygrounds() {
  try { return JSON.parse(localStorage.getItem(STORE)) ?? []; } catch { return []; }
}
function savePlaygrounds(list) { localStorage.setItem(STORE, JSON.stringify(list)); }
const uid = () => "pg_" + Math.random().toString(36).slice(2, 10);

export function createPlayground(name = "MyPlayground", code = EXAMPLES[0].code) {
  const list = listPlaygrounds();
  let n = name, i = 2;
  while (list.some((p) => p.name === n)) n = `${name} ${i++}`;
  const pg = { id: uid(), name: n, code, updated: Date.now() };
  list.unshift(pg);
  savePlaygrounds(list);
  return pg;
}

export function openPlayground(app, id) {
  let list = listPlaygrounds();
  let pg = list.find((p) => p.id === id);
  if (!pg) { pg = createPlayground(); history.replaceState(null, "", `/studio/playground/${pg.id}`); list = listPlaygrounds(); }
  const prefs = { auto: true, console: 200, results: 300, ...safeJSON(localStorage.getItem(PREFS)) };
  const savePrefs = () => localStorage.setItem(PREFS, JSON.stringify(prefs));
  document.title = `${pg.name} · Swift Playground`;

  // ---------- toolbar ----------
  const titleInput = h("input", { class: "title-input", value: pg.name, "aria-label": "Playground name", spellcheck: "false",
    onchange: () => { const v = titleInput.value.trim() || "MyPlayground"; titleInput.value = v; update({ name: v }); document.title = `${v} · Swift Playground`; } });
  const runBtn = h("button", { class: "btn btn-icon run-btn", title: "Run (Ctrl+Enter)", "aria-label": "Run", onclick: () => run() }, icon("play.fill"));
  const stopBtn = h("button", { class: "btn btn-icon btn-ghost", title: "Stop", "aria-label": "Stop", disabled: true, onclick: () => stop("Stopped") }, icon("stop.fill"));
  const activity = h("div", { class: "activity pg-activity" });
  const autoBtn = h("button", { class: "btn btn-sm pg-auto", "aria-pressed": String(prefs.auto), title: "Run automatically after each change",
    onclick: () => { prefs.auto = !prefs.auto; autoBtn.setAttribute("aria-pressed", String(prefs.auto)); savePrefs(); if (prefs.auto) run(); } },
    h("span", { class: "pg-auto-dot" }), "Auto-run");
  const themeBtn = h("button", { class: "btn btn-icon btn-ghost", title: "Theme", "aria-label": "Change theme",
    onclick: () => { cycleTheme(); themeBtn.replaceChildren(icon(themeIcon())); } }, icon(themeIcon()));
  const examplesBtn = h("button", { class: "btn", onclick: () => examplesMenu(examplesBtn) }, icon("book"), h("span", { class: "hide-sm", text: "Examples" }));
  const fileBtn = h("button", { class: "btn btn-icon btn-ghost", title: "Playgrounds", "aria-label": "Playgrounds", onclick: () => fileMenu(fileBtn) }, icon("ellipsis.circle"));
  const helpBtn = h("button", { class: "btn btn-icon btn-ghost", title: "What Swift runs here", "aria-label": "What Swift runs here", onclick: () => showHelp() }, icon("questionmark.circle"));

  const bar = h("header", { class: "bar glass" },
    h("a", { class: "btn btn-icon btn-ghost", href: "/studio", title: "All projects", "aria-label": "All projects" }, icon("chevron.left")),
    h("div", { class: "pg-badge", "aria-hidden": "true" }, icon("swift")),
    titleInput,
    h("div", { class: "sep hide-sm" }), runBtn, stopBtn, activity,
    h("div", { class: "grow" }),
    autoBtn, examplesBtn, helpBtn, themeBtn, fullscreenButton(), fileBtn);

  // ---------- editor with a results column ----------
  const ed = new CodeEditor({
    value: pg.code, label: "Swift code",
    onChange: (text) => { update({ code: text }); markStale(); if (prefs.auto) scheduleRun(); },
    completions: swiftCompletions,
  });
  const resultsInner = h("div", { class: "pg-results-inner" });
  const results = h("div", { class: "pg-results", "aria-label": "Results" }, resultsInner);
  const resultsResizer = h("div", { class: "resizer pg-results-resizer", title: "Drag to resize", role: "separator" });
  const codeWrap = h("section", { class: "panel glass pg-code" }, ed.el, resultsResizer, results);
  ed.scroller.addEventListener("scroll", () => { resultsInner.style.transform = `translateY(${-ed.scroller.scrollTop}px)`; });

  // ---------- console ----------
  const consoleOut = h("div", { class: "pg-out", role: "log", "aria-live": "polite" });
  const consoleInfo = h("span", { class: "pg-console-info" });
  const consoleResizer = h("div", { class: "resizer pg-console-resizer", title: "Drag to resize", role: "separator" });
  const consoleEl = h("section", { class: "panel glass pg-console" },
    consoleResizer,
    h("div", { class: "pg-console-head" }, icon("terminal"), h("b", { text: "Console" }), consoleInfo, h("span", { class: "grow" }),
      h("button", { class: "btn btn-sm btn-ghost", onclick: () => navigator.clipboard?.writeText(lastOutputText()).then(() => toast("Output copied")) }, icon("doc.on.doc"), "Copy"),
      h("button", { class: "btn btn-sm btn-ghost", onclick: () => { consoleOut.replaceChildren(); consoleInfo.textContent = ""; } }, icon("trash"), "Clear")),
    consoleOut);

  const body = h("div", { class: "pg-body" }, codeWrap, consoleEl);
  const root = h("div", { class: "editor pg" }, bar, body);
  app.replaceChildren(root);
  const applySizes = () => { root.style.setProperty("--pg-console", prefs.console + "px"); root.style.setProperty("--pg-results", prefs.results + "px"); };
  applySizes();
  drag(consoleResizer, "y", () => prefs.console, (v) => { prefs.console = Math.max(90, Math.min(innerHeight - 220, v)); applySizes(); }, -1);
  drag(resultsResizer, "x", () => prefs.results, (v) => { prefs.results = Math.max(140, Math.min(codeWrap.clientWidth - 260, v)); applySizes(); }, -1);

  function drag(handle, axis, get, set, dir) {
    handle.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      const start = axis === "x" ? e.clientX : e.clientY, v0 = get();
      const move = (ev) => set(v0 + dir * ((axis === "x" ? ev.clientX : ev.clientY) - start));
      const up = () => { handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); savePrefs(); };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", up);
    });
  }

  // ---------- persistence ----------
  let saveTimer = 0;
  function update(patch) {
    Object.assign(pg, patch, { updated: Date.now() });
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 300);
  }
  function flush() {
    clearTimeout(saveTimer);
    const all = listPlaygrounds().filter((p) => p.id !== pg.id);
    all.unshift(pg);
    savePlaygrounds(all);
  }

  // ---------- running ----------
  let worker = null, runId = 0, timer = 0, killTimer = 0, last = null, running = false;
  function scheduleRun() { clearTimeout(timer); timer = setTimeout(run, 650); }
  function setActivity(kind, text) { activity.className = `activity pg-activity ${kind}`; activity.replaceChildren(h("span", { class: "activity-status", text })); }
  setActivity("", "Ready");

  function run() {
    clearTimeout(timer);
    const src = ed.value;
    const id = ++runId;
    if (running) { worker?.terminate(); worker = null; }
    running = true;
    stopBtn.disabled = false;
    setActivity("busy", "Running…");
    try {
      worker ??= new Worker(new URL("./pg/worker.js", import.meta.url), { type: "module" });
      worker.onmessage = (e) => { if (e.data.id === runId) finish(e.data.result); };
      worker.onerror = (e) => { e.preventDefault?.(); fallbackRun(src, id); };
      worker.postMessage({ id, src, timeLimit: TIME_LIMIT });
      clearTimeout(killTimer);
      killTimer = setTimeout(() => { if (running && id === runId) stop(`Stopped: it didn't finish in ${(TIME_LIMIT + 2000) / 1000} seconds`); }, TIME_LIMIT + 2000);
    } catch { fallbackRun(src, id); }
  }
  async function fallbackRun(src, id) {
    // no module workers: run on this thread (the interpreter still stops after its time limit)
    worker = null;
    const { runSwift } = await import("./pg/runtime.js");
    if (id === runId) finish(runSwift(src, { timeLimit: TIME_LIMIT }));
  }
  function stop(message) {
    worker?.terminate(); worker = null;
    running = false; stopBtn.disabled = true;
    clearTimeout(killTimer);
    setActivity("error", message);
    showConsole({ output: [], results: [], warnings: [], error: { message, line: 0, col: 0, kind: "runtime" }, ms: 0 });
  }
  function finish(r) {
    running = false; stopBtn.disabled = true;
    clearTimeout(killTimer);
    last = r;
    showResults(r);
    showConsole(r);
    const diags = r.warnings.map((w) => ({ line: w.line, col: w.col, severity: "warning", message: w.message }));
    if (r.error && r.error.line) diags.push({ line: r.error.line, col: r.error.col || 1, severity: "error", message: errorText(r.error) });
    ed.setDiagnostics(diags);
    if (r.error) {
      const what = /^Stopped/.test(r.error.message) ? "Stopped" : r.error.kind === "runtime" ? "Crashed" : "Error";
      setActivity("error", r.error.line ? `${what} on line ${r.error.line}` : what);
    }
    else setActivity("ok", `Finished in ${r.ms < 1 ? "<1" : Math.round(r.ms)} ms`);
  }
  const errorText = (e) => (e.kind === "runtime" && !/^Stopped/.test(e.message) ? "Fatal error: " : "") + e.message;

  function markStale() { results.classList.add("stale"); }
  function showResults(r) {
    results.classList.remove("stale");
    const lh = ed.lh || 20;
    resultsInner.replaceChildren(...r.results.map(([line, text, n]) => {
      const label = n > 1 ? `(${n} times)` : text;
      return h("button", { class: "pg-result", style: { top: 10 + (line - 1) * lh + "px", height: lh + "px" }, title: n > 1 ? `Last value: ${text}` : text,
        onclick: () => ed.goTo(line, 1) }, label);
    }));
    if (r.error?.line) resultsInner.append(h("div", { class: "pg-result error", style: { top: 10 + (r.error.line - 1) * lh + "px", height: lh + "px" }, title: errorText(r.error) }, icon("xmark.octagon"), errorText(r.error)));
    resultsInner.style.height = ed.content?.offsetHeight + "px";
  }
  function showConsole(r) {
    const nodes = [];
    for (const o of r.output) {
      nodes.push(h("span", { class: "pg-print", title: `Printed on line ${o.line}`, onclick: () => ed.goTo(o.line, 1) }, o.text));
    }
    const out = h("pre", { class: "pg-pre" }, ...nodes);
    const extra = [];
    if (r.error) {
      extra.push(h("button", { class: `pg-error ${r.error.kind}`, onclick: () => r.error.line && ed.goTo(r.error.line, r.error.col || 1) },
        icon("xmark.octagon"), h("span", { text: errorText(r.error) }), r.error.line ? h("span", { class: "where", text: `Line ${r.error.line}` }) : null));
    }
    for (const w of r.warnings) {
      extra.push(h("button", { class: "pg-error warning", onclick: () => ed.goTo(w.line, w.col || 1) },
        icon("exclamationmark.triangle"), h("span", { text: w.message }), h("span", { class: "where", text: `Line ${w.line}` })));
    }
    consoleOut.replaceChildren(...(r.output.length ? [out] : [h("p", { class: "pg-empty", text: r.error ? "" : "No output. Use print(…) to write here." })]), ...extra);
    consoleInfo.textContent = r.output.length ? `${r.output.length} print${r.output.length === 1 ? "" : "s"}` : "";
    consoleOut.scrollTop = consoleOut.scrollHeight;
  }
  const lastOutputText = () => (last?.output ?? []).map((o) => o.text).join("");

  // ---------- menus and sheets ----------
  function examplesMenu(anchor) {
    menu(anchor, EXAMPLES.map((ex) => ({ label: `${ex.title} · ${ex.summary}`, icon: "doc.text",
      onClick: () => {
        const p = createPlayground(ex.title, ex.code);
        go(`/studio/playground/${p.id}`);
      } })), { align: "right" });
  }
  function fileMenu(anchor) {
    const others = listPlaygrounds().filter((p) => p.id !== pg.id).slice(0, 8);
    menu(anchor, [
      { label: "New Playground", icon: "plus", onClick: () => { flush(); const p = createPlayground("MyPlayground", "// A blank playground\n\nprint(\"Hello, playground\")\n"); go(`/studio/playground/${p.id}`); } },
      { label: "Duplicate", icon: "doc.on.doc", onClick: () => { flush(); const p = createPlayground(pg.name + " copy", ed.value); go(`/studio/playground/${p.id}`); } },
      { label: "Download .swift file", icon: "square.and.arrow.down", onClick: () => download() },
      { label: "Copy code", icon: "doc.on.doc", onClick: () => navigator.clipboard?.writeText(ed.value).then(() => toast("Code copied")) },
      ...(others.length ? ["-", ...others.map((p) => ({ label: p.name, icon: "swift", onClick: () => { flush(); go(`/studio/playground/${p.id}`); } }))] : []),
      "-",
      { label: "Delete Playground", icon: "trash", danger: true, onClick: () => remove() },
    ]);
  }
  function download() {
    const name = (pg.name.replace(/[^\w.-]+/g, "") || "Playground") + ".swift";
    const a = h("a", { href: URL.createObjectURL(new Blob([ed.value], { type: "text/x-swift" })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(`Downloaded ${name}`);
  }
  function remove() {
    if (!confirm(`Delete “${pg.name}”? This can't be undone.`)) return;
    clearTimeout(saveTimer);
    savePlaygrounds(listPlaygrounds().filter((p) => p.id !== pg.id));
    go("/studio");
    toast("Playground deleted");
  }
  function showHelp() {
    sheet((close) => h("div", {},
      h("div", { class: "sheet-head" }, h("h2", { text: "What runs in the Playground" }), h("button", { class: "btn btn-icon btn-ghost", "aria-label": "Close", onclick: close }, icon("xmark"))),
      h("div", { class: "pg-help" },
        h("p", { text: "The Playground runs a subset of Swift in your browser with an interpreter, so it works offline and needs no Mac. It isn't the Swift compiler: use Xcode or Swift Playgrounds to check anything important." }),
        h("h3", { text: "Supported" }),
        h("ul", {}, ...[
          "let / var, Int, Double, String, Character, Bool, tuples, type annotations",
          "Integer overflow, index out of range and force-unwrapping nil stop the program, like Swift",
          "Optionals: ?, !, ??, if let, guard let, optional chaining",
          "Arrays, dictionaries, sets, ranges, stride, and their common methods (map, filter, reduce, sorted…)",
          "if, switch with patterns (ranges, tuples, where, enum cases), for-in, while, repeat, defer",
          "Functions with labels, defaults, variadics, inout; closures, trailing closures, $0",
          "Structs (memberwise init, mutating), classes (inheritance, override, super), enums (raw and associated values)",
          "Protocols with extensions, extensions on Int/String/Array, generics, throw / do / catch / try?",
          "Variables that are never changed get Xcode's 'consider let' warning",
        ].map((t) => h("li", { text: t }))),
        h("h3", { text: "Not supported (yet)" }),
        h("ul", {}, ...[
          "SwiftUI, UIKit and other Apple frameworks: build screens in the Studio's Design or Code view instead",
          "Foundation beyond the basics (String(format:), components, trimming): no Date, URL, JSON or networking",
          "async / await, actors, key paths, custom subscripts, custom operators, macros, result builders",
          "Compile-time type checking: type errors are reported when that line runs, so code in branches that never run isn't checked",
          "Very deep recursion (over about 900 calls) and very long loops (a 4 second limit)",
        ].map((t) => h("li", { text: t }))),
        h("p", { class: "muted", text: "Results on the right show each line's last value, or how many times it ran." }))),
    { label: "About the Playground", cls: "pg-help-sheet" });
  }

  // ---------- keys ----------
  const onKey = (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === "Enter" || e.key.toLowerCase() === "r")) { e.preventDefault(); run(); }
    else if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); flush(); toast("Saved in this browser"); }
    else if (mod && e.key === ".") { e.preventDefault(); if (running) stop("Stopped"); }
  };
  addEventListener("keydown", onKey);
  addEventListener("beforeunload", flush);

  run();
  requestAnimationFrame(() => ed.focus());

  return () => {
    flush();
    removeEventListener("keydown", onKey);
    removeEventListener("beforeunload", flush);
    worker?.terminate();
    clearTimeout(timer); clearTimeout(killTimer);
    ed.destroy();
  };
}

function safeJSON(s) { try { return JSON.parse(s) ?? {}; } catch { return {}; } }

// ---------- completions ----------
const KEYWORDS = ["let", "var", "func", "if", "else", "guard", "for", "in", "while", "repeat", "switch", "case", "default", "return", "break", "continue",
  "struct", "class", "enum", "protocol", "extension", "init", "self", "true", "false", "nil", "throw", "throws", "try", "do", "catch", "defer", "where",
  "mutating", "static", "private", "override", "inout", "import", "fallthrough", "lazy"];
const SNIPPETS = [
  { label: "func", insert: "func <#name#>(<#parameters#>) -> <#Type#> {\n    <#code#>\n}", type: "function" },
  { label: "for-in", insert: "for <#item#> in <#collection#> {\n    <#code#>\n}", type: "loop" },
  { label: "if-let", insert: "if let <#value#> = <#optional#> {\n    <#code#>\n}", type: "unwrap" },
  { label: "guard-let", insert: "guard let <#value#> = <#optional#> else { return }", type: "unwrap" },
  { label: "switch", insert: "switch <#value#> {\ncase <#pattern#>:\n    <#code#>\ndefault:\n    <#code#>\n}", type: "statement" },
  { label: "struct", insert: "struct <#Name#> {\n    <#properties#>\n}", type: "type" },
  { label: "class", insert: "class <#Name#> {\n    <#properties#>\n\n    init(<#parameters#>) {\n        <#code#>\n    }\n}", type: "type" },
  { label: "enum", insert: "enum <#Name#> {\n    case <#a#>, <#b#>\n}", type: "type" },
  { label: "do-catch", insert: "do {\n    try <#expression#>\n} catch {\n    print(error)\n}", type: "errors" },
];
const GLOBAL_FUNCS = ["print", "min", "max", "abs", "sqrt", "pow", "stride", "zip", "swap", "type", "assert", "precondition", "fatalError", "readLine", "floor", "ceil", "round"];
const TYPES = ["Int", "Double", "String", "Character", "Bool", "Array", "Dictionary", "Set", "Optional", "Result", "Error", "Equatable", "Comparable", "Hashable", "CustomStringConvertible", "CaseIterable", "Any"];
const MEMBERS = ["count", "isEmpty", "first", "last", "append", "insert", "remove", "removeLast", "removeFirst", "removeAll", "popLast", "contains", "map", "filter",
  "reduce", "compactMap", "flatMap", "forEach", "sorted", "sort", "reversed", "reverse", "min", "max", "enumerated", "firstIndex", "joined", "indices",
  "uppercased", "lowercased", "hasPrefix", "hasSuffix", "split", "components", "replacingOccurrences", "trimmingCharacters", "keys", "values", "removeValue",
  "updateValue", "union", "intersection", "subtracting", "isMultiple", "rounded", "squareRoot", "description", "rawValue", "allCases", "toggle", "randomElement",
  "shuffled", "prefix", "suffix", "dropFirst", "dropLast", "allSatisfy", "isLetter", "isNumber", "isUppercase", "isLowercase", "isWhitespace", "pi", "max", "min", "random"];

function swiftCompletions({ kind, text }) {
  if (kind === "modifier" || kind === "value") return [...new Set(MEMBERS)].map((m) => ({ label: m, kind: "modifier" }));
  const declared = [...new Set([...text.matchAll(/\b(?:let|var|func|struct|class|enum|protocol)\s+([A-Za-z_]\w*)/g)].map((m) => m[1]))];
  return [
    ...SNIPPETS.map((s) => ({ ...s, kind: "snippet" })),
    ...KEYWORDS.map((k) => ({ label: k, kind: "keyword" })),
    ...GLOBAL_FUNCS.map((f) => ({ label: f, kind: "value", insert: `${f}(<#value#>)`, type: "function" })),
    ...TYPES.map((t) => ({ label: t, kind: "type" })),
    ...declared.map((d) => ({ label: d, kind: /^[A-Z]/.test(d) ? "type" : "state" })),
  ];
}
