// Xcode-style extra inspectors: File, History and Quick Help. (Attributes and App live in inspector.js.)
import { h, icon } from "./icons.js";
import { CATALOG, minOSOf } from "./model.js";
import { VIEWS } from "./swiftapi.js";
import { timeAgo } from "./ui.js";

const kv = (k, v, mono = false) => h("div", { class: "kv" }, h("span", { text: k }), h("b", { class: mono ? "mono" : "", text: v }));
const section = (title, ...kids) => h("div", { class: "insp-section" }, h("div", { class: "insp-section-title", text: title }), ...kids);

/** File inspector: the Swift file behind the current screen. */
export function fileInspector({ project, screen, path, text, onOpenCode, onCopy, onDownload }) {
  const name = path.split("/").pop();
  const lines = text ? text.split("\n").length : 0;
  const bytes = new Blob([text ?? ""]).size;
  return h("div", { class: "insp" },
    h("h3", {}, icon("doc"), name),
    section("Identity and Type",
      kv("Name", name),
      kv("Type", "Swift Source"),
      kv("Location", "Relative to Group"),
      kv("Full Path", path, true)),
    section("Contents",
      kv("Declares", `struct ${screen.name}: View`, true),
      kv("Lines", String(lines)),
      kv("Size", bytes < 1024 ? `${bytes} bytes` : `${(bytes / 1024).toFixed(1)} KB`),
      kv("Source", screen.source != null ? "Edited by hand" : "Generated from the design")),
    section("Target Membership",
      h("label", { class: "kv check" }, h("input", { type: "checkbox", checked: true, disabled: true }), h("span", { text: project.name })),
      kv("Deployment", `iOS ${project.deploymentTarget ?? "17.0"}`),
      kv("Bundle ID", project.bundleId, true)),
    h("div", { class: "hstack wrap" },
      h("button", { class: "btn btn-sm", onclick: onOpenCode }, icon("chevron.left.forwardslash.chevron.right"), "Open in Code"),
      h("button", { class: "btn btn-sm", onclick: onCopy }, icon("doc.on.doc"), "Copy"),
      h("button", { class: "btn btn-sm", onclick: onDownload }, icon("square.and.arrow.down"), "Download")));
}

const LABELS = {
  edit: "Edit", code: "Code edit", regen: "Regenerate from design", name: "Rename project", device: "Change device",
  appearance: "Change appearance", add: "Add view", remove: "Delete view", move: "Move view", duplicate: "Duplicate view",
  screen: "Screen change", "add-screen": "Add screen", "delete-screen": "Delete screen",
};
const human = (k) => k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_.]/g, " ").toLowerCase();
function pretty(l) {
  if (LABELS[l]) return LABELS[l];
  const prop = /^[a-z]+_?[a-z0-9]*\.(\w+)$/i.exec(l);   // "<component id>.<property>" from the inspectors
  if (prop) return `Change ${human(prop[1])}`;
  const h1 = human(l);
  return h1.charAt(0).toUpperCase() + h1.slice(1);
}

/** History inspector: every undo step this session; click one to go back (or forward) to it. */
export function historyInspector({ hist, goto }) {
  const undo = hist.undoLog, redo = hist.redoLog;
  const row = (entry, cls, steps, title) => h("button", { class: `hist-row ${cls}`, title, onclick: () => goto(steps) },
    h("i", { class: "hist-dot" }), h("span", { class: "grow", text: pretty(entry.label) }), h("span", { class: "muted tiny", text: timeAgo(entry.time) }));
  const items = [];
  // future steps: redo[redo.length-1] is the next redo; show furthest future first
  for (let i = 0; i < redo.length; i++) {
    const steps = redo.length - i; // redo this many times
    items.push(row(redo[i], "future", steps, `Redo ${steps} step${steps > 1 ? "s" : ""}`));
  }
  items.push(h("div", { class: "hist-row now" }, h("i", { class: "hist-dot" }), h("b", { class: "grow", text: "Current state" })));
  for (let i = undo.length - 1; i >= 0; i--) {
    const steps = -(undo.length - i); // undo this many times
    items.push(row(undo[i], "past", steps, `Undo ${-steps} step${steps < -1 ? "s" : ""}`));
  }
  return h("div", { class: "insp" },
    h("h3", {}, icon("clock"), "History"),
    h("p", { class: "hint", style: { marginTop: 0 }, text: undo.length || redo.length
      ? "Every change in this session. Click a step to go back to it; you can come forward again until you make a new change."
      : "No changes yet in this session. Edits you make appear here." }),
    h("div", { class: "hist-list" }, ...items));
}

/** Swift type for a library view. */
export function swiftNameOf(type) {
  return CATALOG[type]?.swift ?? type;
}

/** Quick Help: SwiftUI docs for the selected view (or the screen). */
export function quickHelp({ node, screen }) {
  const name = node ? swiftNameOf(node.type) : "View";
  const api = VIEWS.find((v) => v.label === name);
  const decl = node ? (api?.insert ?? `${name}()`).replace(/<#([^#]*)#>/g, "$1")
    : `struct ${screen.name}: View {\n    var body: some View { … }\n}`;
  const summary = node ? (api?.detail ?? "A SwiftUI view.")
    : "A screen in your app. Its body describes the views on the screen; the Studio generates it from the design or uses the code you write.";
  const doc = `https://developer.apple.com/documentation/swiftui/${(node ? name : "view").toLowerCase()}`;
  return h("div", { class: "insp quick-help" },
    h("h3", {}, icon("questionmark.circle"), node ? name : screen.name),
    section("Declaration", h("pre", { class: "qh-decl", text: decl })),
    section("Summary", h("p", { text: summary })),
    node ? section("In the Studio", h("p", { text: CATALOG[node.type].container
      ? "A container: select it and add views from the Library to put them inside."
      : "Change it in the Attributes inspector, or edit its line in the Code view." })) : null,
    section("Availability", h("p", { text: `iOS ${node ? minOSOf(node) : "13.0"}+${node && CATALOG[node.type].import ? ` · import ${CATALOG[node.type].import}` : ""}` })),
    h("a", { class: "btn btn-sm", href: doc, target: "_blank", rel: "noopener noreferrer" }, icon("arrow.up.right.square"), "Open in Developer Documentation"));
}
