// Shared UI pieces: sheets, popover menus, toasts, confirm dialogs, symbol picker, theme.
import { h, icon, iconNames } from "./icons.js";

export function toast(text) {
  document.querySelector(".toast")?.remove();
  const t = h("div", { class: "toast glass", role: "status", text });
  document.body.append(t);
  setTimeout(() => t.remove(), 2400);
}

/** Opens a modal sheet. build(close) returns the sheet's content. Returns close(). */
export function sheet(build, { cls = "", label = "Dialog", onClose = null } = {}) {
  const prevFocus = document.activeElement;
  const scrim = h("div", { class: "scrim" });
  const panel = h("div", { class: `sheet glass ${cls}`, role: "dialog", "aria-modal": "true", "aria-label": label });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    scrim.remove();
    document.removeEventListener("keydown", onKey, true);
    prevFocus?.focus?.();
    onClose?.();
  };
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  scrim.addEventListener("mousedown", (e) => { if (e.target === scrim) close(); });
  document.addEventListener("keydown", onKey, true);
  panel.append(build(close));
  scrim.append(panel);
  document.body.append(scrim);
  panel.querySelector("input, button.btn-primary, button")?.focus();
  return close;
}

export function confirmSheet({ title, message, confirm = "Delete", danger = true }) {
  return new Promise((resolve) => {
    let ok = false;
    sheet((close) => h("div", {},
      h("h2", { text: title }), h("p", { class: "sub", text: message }),
      h("div", { class: "sheet-actions" },
        h("button", { class: "btn", text: "Cancel", onclick: close }),
        h("button", { class: `btn ${danger ? "btn-danger" : "btn-primary"}`, text: confirm,
          onclick: () => { ok = true; close(); } }))), { label: title, onClose: () => resolve(ok) });
  });
}

/** Popover menu anchored to an element. items: [{label, icon, onClick, danger} | "-"] */
export function menu(anchor, items, { align = "right", cls = "", content = null } = {}) {
  document.querySelector(".menu")?.remove();
  const m = h("div", { class: `menu glass ${cls}`, role: "menu" });
  if (content) m.append(content);
  for (const it of items) {
    if (it === "-") { m.append(h("hr")); continue; }
    m.append(h("button", { role: "menuitem", class: it.danger ? "danger" : "", disabled: it.disabled,
      onclick: () => { m.remove(); it.onClick(); } }, it.icon ? icon(it.icon) : null, h("span", { text: it.label })));
  }
  document.body.append(m);
  const r = anchor.getBoundingClientRect();
  const mw = m.offsetWidth, mh = m.offsetHeight;
  let left = align === "right" ? r.right - mw : r.left;
  left = Math.max(8, Math.min(left, innerWidth - mw - 8));
  let top = r.bottom + 6;
  if (top + mh > innerHeight - 8) top = Math.max(8, r.top - mh - 6);
  Object.assign(m.style, { left: left + "px", top: top + "px" });
  const off = (e) => {
    if (!m.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) { m.remove(); cleanup(); }
  };
  const esc = (e) => { if (e.key === "Escape") { m.remove(); cleanup(); anchor.focus?.(); } };
  const cleanup = () => { document.removeEventListener("mousedown", off, true); document.removeEventListener("keydown", esc, true); };
  setTimeout(() => { document.addEventListener("mousedown", off, true); document.addEventListener("keydown", esc, true); });
  m.querySelector("input, button")?.focus();
  return m;
}

/** Grid of icons with search; calls onPick(name). */
export function symbolGrid(current, onPick, { allowNone = false } = {}) {
  const grid = h("div", { class: "sym-grid", role: "listbox" });
  const search = h("input", { class: "input", placeholder: "Search symbols", "aria-label": "Search symbols" });
  const draw = () => {
    const f = search.value.trim().toLowerCase();
    const names = iconNames.filter((n) => !f || n.includes(f));
    grid.replaceChildren(
      ...(allowNone && !f ? [h("button", { type: "button", title: "None", "aria-pressed": String(!current), onclick: () => onPick("") }, icon("xmark", { size: 18 }))] : []),
      ...names.map((n) => h("button", { type: "button", title: n, "aria-label": n, "aria-pressed": String(n === current), onclick: () => onPick(n) }, icon(n))));
  };
  search.addEventListener("input", draw);
  draw();
  return h("div", {}, search, grid);
}

export function symbolPickerButton(current, onChange, opts = {}) {
  const btn = h("button", { type: "button", class: "btn sym-btn" },
    current ? icon(current) : icon("xmark"), h("span", { text: current || "None" }), h("span", { class: "grow" }), icon("chevron.down", { size: 14 }));
  btn.addEventListener("click", () => {
    const m = menu(btn, [], { align: "left", cls: "sym-pop",
      content: symbolGrid(current, (n) => { m.remove(); onChange(n); }, opts) });
  });
  return btn;
}

// ---- theme: system / light / dark, remembered ----
const THEME_KEY = "webui.studio.theme";
export function applyTheme() {
  const t = localStorage.getItem(THEME_KEY) ?? "system";
  if (t === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.dataset.theme = t;
  return t;
}
export function cycleTheme() {
  const order = ["system", "light", "dark"];
  const next = order[(order.indexOf(localStorage.getItem(THEME_KEY) ?? "system") + 1) % 3];
  localStorage.setItem(THEME_KEY, next);
  applyTheme();
  toast(`Theme: ${next[0].toUpperCase() + next.slice(1)}`);
  return next;
}
export const getTheme = () => localStorage.getItem(THEME_KEY) ?? "system";
export function setTheme(t) { localStorage.setItem(THEME_KEY, t); applyTheme(); }
export const themeIcon = () => ({ system: "circle.lefthalf.filled", light: "sun.max", dark: "moon" })[localStorage.getItem(THEME_KEY) ?? "system"];

export function appIcon(project, size = 52) {
  const c = project.icon?.color ?? project.accent;
  return h("div", { class: "app-icon", style: {
    width: size + "px", height: size + "px", background: `linear-gradient(160deg, color-mix(in srgb, ${c} 70%, #fff), ${c} 60%)`,
  } }, icon(project.icon?.symbol ?? "app", { size: Math.round(size * 0.55), weight: 2 }));
}

export function timeAgo(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

// ---- full screen: hides the browser's tabs and address bar so only the app shows ----
// Uses the Fullscreen API where it exists (desktop browsers, Android, iPad). iPhone Safari has no
// Fullscreen API for pages, so there the button is hidden; "Add to Home Screen" gives the same effect.
const fsEl = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null;
const fsSupported = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
export const isFullscreen = () => !!fsEl();
export function toggleFullscreen() {
  if (fsEl()) return (document.exitFullscreen ?? document.webkitExitFullscreen).call(document);
  const root = document.documentElement;
  const req = root.requestFullscreen ?? root.webkitRequestFullscreen;
  return Promise.resolve(req?.call(root, { navigationUI: "hide" })).catch(() => toast("Full screen isn't allowed here"));
}
export function fullscreenButton({ cls = "btn btn-icon btn-ghost" } = {}) {
  if (!fsSupported()) return null;
  const b = h("button", { class: `${cls} fs-toggle`, onclick: () => toggleFullscreen() });
  const draw = () => {
    const on = isFullscreen();
    b.title = on ? "Exit full screen (Esc)" : "Full screen (Ctrl+Shift+F)";
    b.setAttribute("aria-label", on ? "Exit full screen" : "Full screen");
    b.replaceChildren(icon(on ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right"));
  };
  draw();
  document.addEventListener("fullscreenchange", draw);
  document.addEventListener("webkitfullscreenchange", draw);
  return b;
}
addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === "f" && fsSupported()) { e.preventDefault(); toggleFullscreen(); }
});

// ---------------------------------------------------------------- install (PWA)
// The browser fires beforeinstallprompt when the app can be installed; we keep it and show an Install button.
let installEvent = null;
const installListeners = new Set();
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvent = e; installListeners.forEach((f) => f()); });
addEventListener("appinstalled", () => { installEvent = null; installListeners.forEach((f) => f()); });
/** @returns {HTMLButtonElement} a button that is hidden until the app can be installed */
export function installButton({ cls = "btn btn-ghost", label = "Install app" } = {}) {
  const b = h("button", { class: cls, title: "Install ViewLab as an app: it opens in its own window and works offline", onclick: async () => {
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice.catch(() => null);
    installEvent = null; draw();
  } }, icon("square.and.arrow.down"), h("span", { class: "hide-sm", text: label }));
  const draw = () => { b.hidden = !installEvent; };
  installListeners.add(draw);
  draw();
  return b;
}
