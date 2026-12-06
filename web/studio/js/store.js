// Local persistence (localStorage) and undo/redo history for the open project.
import { clone, validateProject } from "./model.js";

const INDEX = "webui.studio.index";
const KEY = (id) => `webui.studio.project.${id}`;

export function listProjects() {
  try {
    const ids = JSON.parse(localStorage.getItem(INDEX) ?? "[]");
    return ids.map((id) => loadProject(id)).filter(Boolean).sort((a, b) => b.modified - a.modified);
  } catch { return []; }
}

export function loadProject(id) {
  try {
    const raw = localStorage.getItem(KEY(id));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function saveProject(p) {
  localStorage.setItem(KEY(p.id), JSON.stringify(p));
  const ids = new Set(JSON.parse(localStorage.getItem(INDEX) ?? "[]"));
  ids.add(p.id);
  localStorage.setItem(INDEX, JSON.stringify([...ids]));
}

export function deleteProject(id) {
  localStorage.removeItem(KEY(id));
  const ids = JSON.parse(localStorage.getItem(INDEX) ?? "[]").filter((x) => x !== id);
  localStorage.setItem(INDEX, JSON.stringify(ids));
}

export function duplicateProject(p) {
  const copy = validateProject(clone(p)); // fresh id, cleaned
  copy.name = `${p.name} Copy`;
  copy.created = copy.modified = Date.now();
  saveProject(copy);
  return copy;
}

/** Edits go through commit(): snapshot for undo, mark modified, save (debounced). */
export class History {
  constructor(project, onChange) {
    this.project = project;
    this.undoStack = [];
    this.redoStack = [];
    // what each undo / redo step was, for the History inspector: { label, time }
    this.undoLog = [];
    this.redoLog = [];
    this.onChange = onChange;
    this.timer = null;
    this.lastLabel = null;
    this.lastTime = 0;
  }
  commit(mutate, label = "edit") {
    const before = JSON.stringify(this.project);
    mutate(this.project);
    const after = JSON.stringify(this.project);
    if (before === after) return;
    // Coalesce rapid edits of the same field (typing) into one undo step.
    const now = performance.now();
    if (!(label === this.lastLabel && now - this.lastTime < 800)) {
      this.undoStack.push(before);
      this.undoLog.push({ label, time: Date.now() });
      if (this.undoStack.length > 150) { this.undoStack.shift(); this.undoLog.shift(); }
    } else if (this.undoLog.length) this.undoLog[this.undoLog.length - 1].time = Date.now();
    this.lastLabel = label; this.lastTime = now;
    this.redoStack = [];
    this.redoLog = [];
    this.project.modified = Date.now();
    this.changed();
  }
  undo() { this.#swap(this.undoStack, this.redoStack, this.undoLog, this.redoLog); }
  redo() { this.#swap(this.redoStack, this.undoStack, this.redoLog, this.undoLog); }
  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
  #swap(from, to, fromLog, toLog) {
    if (!from.length) return;
    toLog.push(fromLog.pop() ?? { label: "edit", time: Date.now() });
    to.push(JSON.stringify(this.project));
    const next = JSON.parse(from.pop());
    for (const k of Object.keys(this.project)) delete this.project[k];
    Object.assign(this.project, next);
    this.lastLabel = null;
    this.changed();
  }
  changed() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { try { saveProject(this.project); } catch (e) { console.error(e); } }, 250);
    this.onChange?.();
  }
  flush() { clearTimeout(this.timer); saveProject(this.project); }
}
