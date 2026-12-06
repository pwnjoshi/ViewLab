// Live iOS-style preview of a project: device frame, navigation stacks, tab bar,
// lists, controls and alerts. Used by the editor canvas, the landing page and run.html.
import { h, icon } from "./icons.js";
import { DEVICES, CATALOG, screenById, splitList, parseData, parseTree, customViewName } from "./model.js";

const FONT = {
  largeTitle: [34, 41], title: [28, 34], title2: [22, 28], title3: [20, 25], headline: [17, 22],
  body: [17, 22], callout: [16, 21], subheadline: [15, 20], footnote: [13, 18], caption: [12, 16],
};
const WEIGHT = { regular: 400, medium: 500, semibold: 600, bold: 700, heavy: 800 };
const NAMED = {
  red: "#ff3b30", orange: "#ff9500", yellow: "#ffcc00", green: "#34c759", mint: "#00c7be", teal: "#30b0c7",
  blue: "#007aff", indigo: "#5856d6", purple: "#af52de", pink: "#ff2d55", white: "#ffffff",
  cyan: "#32ade6", brown: "#a2845e", gray: "#8e8e93", black: "#000000", clear: "transparent",
};
const colorOf = (name) =>
  name === "primary" ? "var(--label)" : name === "secondary" ? "var(--label-2)" : name === "accent" ? "var(--tint)" : NAMED[name] ?? "var(--label)";
const ALIGN = { leading: "flex-start", center: "center", trailing: "flex-end" };

// Status bar glyphs (our own drawings of the standard cellular / Wi-Fi / battery indicators).
const SVGNS = "http://www.w3.org/2000/svg";
function svg(w, hgt, parts) {
  const el = document.createElementNS(SVGNS, "svg");
  el.setAttribute("viewBox", `0 0 ${w} ${hgt}`); el.setAttribute("width", w); el.setAttribute("height", hgt); el.setAttribute("aria-hidden", "true");
  for (const [tag, attrs] of parts) {
    const n = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    el.append(n);
  }
  return el;
}
const signalGlyph = () => svg(18, 12, [0, 1, 2, 3].map((i) => ["rect", { x: i * 5, y: 12 - (4.2 + i * 2.6), width: 3.2, height: 4.2 + i * 2.6, rx: 1, fill: "currentColor" }]));
const wifiGlyph = () => svg(16, 12, [
  ["path", { d: "M1.4 4.6a9.4 9.4 0 0 1 13.2 0", fill: "none", stroke: "currentColor", "stroke-width": 2.1, "stroke-linecap": "round" }],
  ["path", { d: "M3.9 7.1a5.8 5.8 0 0 1 8.2 0", fill: "none", stroke: "currentColor", "stroke-width": 2.1, "stroke-linecap": "round" }],
  ["path", { d: "M8 11.4 5.9 9.4a3 3 0 0 1 4.2 0Z", fill: "currentColor", stroke: "currentColor", "stroke-width": 1, "stroke-linejoin": "round" }],
]);
const batteryGlyph = (level = 0.8) => svg(28, 13, [
  ["rect", { x: 0.6, y: 0.6, width: 24.3, height: 11.8, rx: 3.8, fill: "none", stroke: "currentColor", "stroke-opacity": 0.4, "stroke-width": 1.1 }],
  ["rect", { x: 2.3, y: 2.3, width: 20.9 * level, height: 8.4, rx: 2.3, fill: "currentColor" }],
  ["path", { d: "M26.3 4.6v3.8a2.1 2.1 0 0 0 0-3.8Z", fill: "currentColor", "fill-opacity": 0.4 }],
]);

export class Preview {
  /**
   * @param {HTMLElement} host
   * @param {object} opts  mode: "interact" | "select"; onSelect(componentId|null, screenId);
   *                       onNavigate(screenId); fit: scale device to host; frame: draw device bezel
   *                       device / appearance: override the project's (for preview variants)
   *                       landscape: rotate the device; zoom: a fixed scale (null = fit to the host)
   */
  constructor(host, project, opts = {}) {
    this.host = host;
    this.opts = { mode: "interact", fit: true, frame: true, ...opts };
    this.values = new Map();   // @State stand-ins, keyed by screen + binding
    this.tab = 0;
    this.stacks = [];          // one navigation path (screen ids) per tab
    this.selected = null;
    this.stage = h("div", { class: "device-stage" });
    host.replaceChildren(this.stage);
    if (this.opts.fit) {
      this.ro = new ResizeObserver(() => this.fit());
      this.ro.observe(host);
    }
    this.setProject(project, true);
  }

  destroy() { this.ro?.disconnect(); this.host.replaceChildren(); }

  setProject(project, reset = false) {
    this.project = project;
    const roots = this.roots();
    if (reset || this.stacks.length !== roots.length) {
      this.tab = Math.min(this.tab, roots.length - 1);
      this.stacks = roots.map((id) => [id]);
    }
    // drop screens that were deleted
    const ok = (id) => !!screenById(project, id);
    this.stacks = this.stacks.map((s, i) => (s.filter(ok).length ? s.filter(ok) : [roots[i]]));
    this.stacks.forEach((s, i) => { s[0] = roots[i]; });
    this.build();
  }

  roots() {
    const p = this.project;
    if (p.navigation === "tabs" && p.tabs.length) return p.tabs.map((t) => t.screenId);
    return [p.rootScreenId ?? p.screens[0]?.id];
  }
  get currentScreenId() { const s = this.stacks[this.tab]; return s[s.length - 1]; }

  /** Change view options (device, appearance, landscape, zoom) without touching the project. */
  setView(o) {
    Object.assign(this.opts, o);
    if ("zoom" in o && Object.keys(o).length === 1) this.fit(); else this.build();
  }
  setMode(mode) { this.opts.mode = mode; this.screenEl?.classList.toggle("selecting", mode === "select"); }
  select(id) {
    this.selected = id;
    this.screenEl?.querySelectorAll(".selected").forEach((e) => e.classList.remove("selected"));
    if (id) this.screenEl?.querySelector(`[data-cid="${CSS.escape(id)}"]`)?.classList.add("selected");
  }

  /** Bring a screen into view: switch to its tab, or push it onto the current stack. */
  show(screenId) {
    const roots = this.roots();
    const t = roots.indexOf(screenId);
    if (t >= 0) { this.tab = t; this.stacks[t] = [screenId]; }
    else if (this.currentScreenId !== screenId) {
      const stack = this.stacks[this.tab];
      const at = stack.indexOf(screenId);
      if (at >= 0) stack.length = at + 1; else stack.push(screenId);
    }
    this.renderPages(null);
  }

  // ---------- device + chrome ----------
  build() {
    const p = this.project;
    const native = !!this.opts.native; // running on a real phone: fill the viewport, no fake chrome
    const base = native ? { w: innerWidth, h: innerHeight, chrome: "island", island: true, radius: 0 }
      : (DEVICES[this.opts.device ?? p.device] ?? DEVICES["iphone-16-pro"]);
    const land = !native && !!this.opts.landscape;
    const dev = land ? { ...base, w: base.h, h: base.w } : base;
    this.dev = dev;
    const appearance = this.opts.appearance ?? p.appearance;
    const dark = appearance === "dark" || (appearance === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    // "no-island" = the short status bar layout (home-button iPhones and iPads)
    const short = dev.chrome === "home" || dev.chrome === "ipad";
    const screen = h("div", { class: `ios chrome-${dev.chrome}${dark ? " dark" : ""}${short ? " no-island" : ""}${dev.chrome === "ipad" ? " ipad" : ""}${land ? " landscape" : ""}${native ? " native" : ""}${this.opts.mode === "select" ? " selecting" : ""}` });
    screen.style.width = dev.w + "px";
    screen.style.height = dev.h + "px";
    screen.style.setProperty("--tint", p.accent);
    screen.style.setProperty("--dr", dev.radius + "px");
    this.screenEl = screen;

    if (!native) screen.append(
      h("div", { class: "statusbar" },
        h("span", { class: "sb-ear sb-time", text: dev.chrome === "ipad" ? "9:41  Mon 9 Jun" : "9:41" }),
        h("span", { class: "sb-ear sb-icons" }, signalGlyph(), wifiGlyph(), batteryGlyph())),
    );
    if (!native) {
      if (dev.chrome === "island") screen.append(h("div", { class: "island" }, h("i", { class: "lens" })));
      if (dev.chrome === "notch") screen.append(h("div", { class: "notch" }, h("i", { class: "speaker-grille" }), h("i", { class: "lens" })));
      if (dev.chrome !== "home") screen.append(h("div", { class: "home-indicator" }));
    }
    this.stackEl = h("div", { class: "stack" });
    screen.append(this.stackEl);

    if (p.navigation === "tabs" && p.tabs.length) {
      this.tabbar = h("nav", { class: "tabbar lg", role: "tablist" });
      screen.append(this.tabbar);
      screen.classList.add("has-tabs");
    } else this.tabbar = null;

    let frameEl = screen;
    if (this.opts.frame) {
      // titanium band → black bezel → screen, plus the hardware buttons
      const bezel = h("div", { class: "bezel" }, screen);
      const hw = dev.chrome === "ipad" ? ["top-btn", "vol-up", "vol-down"]
        : dev.chrome === "island" ? ["action", "vol-up", "vol-down", "power", "camera"] : ["action", "vol-up", "vol-down", "power"];
      frameEl = h("div", { class: `device dev-${dev.chrome}${dev.chrome === "home" ? " se" : ""}${land ? " landscape" : ""}` }, bezel,
        ...hw.map((b) => h("i", { class: `hw ${b}` })));
      frameEl.style.setProperty("--dr", dev.radius + "px");
      if (dev.chrome === "home") bezel.append(h("div", { class: "speaker" }), h("div", { class: "home-button" }));
      if (dev.chrome === "ipad") bezel.append(h("i", { class: "ipad-cam" }));
    }
    this.scaler = h("div", { class: "device-scaler" }, frameEl);
    this.stage.replaceChildren(this.scaler);
    this.renderPages(null);
    this.fit();
  }

  fit() {
    if (!this.opts.fit || !this.scaler) return;
    // Available space = the host's content box (its padding is not usable).
    const cs = getComputedStyle(this.host);
    const availW = this.host.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const availH = this.host.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    // layout size of the frame (offset sizes ignore transforms and zoom)
    const frame = this.scaler.firstChild;
    const fw = frame.offsetWidth || this.dev.w, fh = frame.offsetHeight || this.dev.h;
    const fitScale = Math.max(0.1, Math.min((availW - 32) / fw, (availH - 32) / fh, this.opts.maxScale ?? 1));
    this.fitScale = fitScale;
    const z = this.opts.zoom;
    this.stage.classList.toggle("zoomed", !!z && z > fitScale);
    if (z) { this.scaler.style.transform = ""; this.scaler.style.zoom = z; }
    else { this.scaler.style.zoom = ""; this.scaler.style.transform = `scale(${fitScale})`; }
    this.scale = z || fitScale;
    this.opts.onScale?.(this.scale);
  }

  renderTabbar() {
    if (!this.tabbar) return;
    this.tabbar.replaceChildren(...this.project.tabs.map((t, i) =>
      h("button", {
        class: `tab${i === this.tab ? " on" : ""}`, role: "tab", "aria-selected": String(i === this.tab),
        onclick: () => {
          if (i === this.tab) this.stacks[i] = [this.stacks[i][0]]; // tap again: pop to root
          this.tab = i;
          this.renderPages(null);
          this.opts.onNavigate?.(this.currentScreenId);
        },
      }, icon(t.symbol, { fill: true, size: 26 }), h("span", { text: t.title }))));
  }

  /** anim: "push" | "pop" | null */
  renderPages(anim) {
    this.renderTabbar();
    const stack = this.stacks[this.tab];
    const top = screenById(this.project, stack[stack.length - 1]) ?? this.project.screens[0];
    const prev = stack.length > 1 ? screenById(this.project, stack[stack.length - 2]) : null;
    const page = this.page(top, prev);
    if (anim === "push") {
      page.classList.add("enter");
      this.stackEl.append(page);
      page.addEventListener("animationend", () => {
        page.classList.remove("enter");
        [...this.stackEl.children].forEach((c) => c !== page && c.remove());
      }, { once: true });
    } else if (anim === "pop") {
      const old = this.stackEl.lastElementChild;
      page.classList.add("under");
      this.stackEl.prepend(page);
      old?.classList.add("leave");
      old?.addEventListener("animationend", () => old.remove(), { once: true });
      page.addEventListener("animationend", () => page.classList.remove("under"), { once: true });
    } else {
      this.stackEl.replaceChildren(page);
    }
    if (this.selected) this.select(this.selected);
  }

  push(screenId) {
    if (!screenById(this.project, screenId)) return;
    this.stacks[this.tab].push(screenId);
    this.renderPages("push");
    this.opts.onNavigate?.(screenId);
  }
  pop() {
    const s = this.stacks[this.tab];
    if (s.length < 2) return;
    s.pop();
    this.renderPages("pop");
    this.opts.onNavigate?.(this.currentScreenId);
  }

  alert(message) {
    const scrim = h("div", { class: "alert-scrim" },
      h("div", { class: "alert lg", role: "alertdialog" },
        h("p", { text: message || "Alert" }),
        h("button", { text: "OK", onclick: () => scrim.remove() })));
    this.screenEl.append(scrim);
  }

  // ---------- one screen ----------
  page(screen, prev) {
    const large = screen.titleDisplay === "large" && screen.title;
    const nav = h("header", { class: `navbar${large ? " large" : ""}`, "data-screen": screen.id });
    const left = h("div", { class: "nav-side" });
    const right = h("div", { class: "nav-side right" });
    if (prev) {
      left.append(h("button", { class: "bar-btn lg", "aria-label": "Back", onclick: (e) => { e.stopPropagation(); this.pop(); } },
        icon("chevron.left", { weight: 2.4 }), h("span", { class: "back-label", text: prev.title || "Back" })));
    }
    for (const t of screen.toolbar ?? []) {
      const b = h("button", {
        class: `bar-btn lg${t.label && !t.symbol ? "" : " icon-only"}`, "aria-label": t.label || t.symbol,
        onclick: (e) => { if (this.opts.mode === "select") return; e.stopPropagation(); if (t.target) this.push(t.target); },
      }, t.symbol ? icon(t.symbol, { weight: 2 }) : h("span", { text: t.label }));
      (t.placement === "leading" ? left : right).append(b);
    }
    nav.append(left, h("div", { class: "nav-title", text: screen.title }), right);

    const scroll = h("div", { class: "scroll" });
    if (large) scroll.append(h("div", { class: "large-title", text: screen.title }));
    const content = screen.layout === "list" ? this.list(screen) : this.vstackRoot(screen);
    scroll.append(content);
    scroll.addEventListener("scroll", () => nav.classList.toggle("scrolled", scroll.scrollTop > (large ? 36 : 2)), { passive: true });
    if (!large && !screen.title && !prev && !(screen.toolbar ?? []).length) nav.style.display = "none";

    const page = h("section", { class: `page${screen.layout === "scroll" ? " plain" : ""}` }, scroll, nav);
    // In select mode, clicks pick views instead of operating them (mode can change at any time).
    page.addEventListener("click", (e) => {
      if (this.opts.mode !== "select") return;
      const hit = e.target.closest("[data-cid]");
      e.preventDefault();
      e.stopPropagation();
      this.opts.onSelect?.(hit ? hit.dataset.cid : null, screen.id);
    }, true);
    return page;
  }

  list(screen, children = screen.children) {
    const wrap = h("div", { class: "list content" });
    let loose = null; // consecutive rows outside a Section share one implicit section
    const flush = () => { loose = null; };
    for (const c of flatRows(children)) {
      if (c.type === "section") {
        flush();
        wrap.append(this.section(c, screen));
      } else if (c.type === "spacer") {
        flush(); // a Spacer in a List just separates groups
      } else {
        if (!loose) { loose = h("div", { class: "cells" }); wrap.append(h("div", { class: "section" }, loose)); }
        loose.append(this.row(c, screen));
      }
    }
    if (!children.length) wrap.append(this.empty());
    return wrap;
  }

  section(c, screen) {
    const el = h("div", { class: "section", "data-cid": c.id });
    if (c.props.header) el.append(h("div", { class: "section-header", text: c.props.header }));
    const cells = h("div", { class: "cells" });
    for (const k of flatRows(c.children)) cells.append(this.row(k, screen));
    if (!c.children.length) cells.append(h("div", { class: "row", style: { color: "var(--label-3)" }, text: "Empty section" }));
    el.append(cells);
    if (c.props.footer) el.append(h("div", { class: "section-footer", text: c.props.footer }));
    return el;
  }

  vstackRoot(screen) {
    const el = h("div", { class: "content vstack-root" });
    for (const c of screen.children) el.append(this.node(c, screen, "block"));
    if (!screen.children.length) el.append(this.empty());
    return el;
  }

  empty() {
    return h("div", { class: "empty-screen", text: this.opts.mode === "select" ? "Empty screen. Add views from the library." : "" });
  }

  key(screen, binding) { return `${screen.id}:${binding}`; }
  value(screen, c) {
    const k = this.key(screen, c.props.binding);
    if (!this.values.has(k)) this.values.set(k, c.props.initial);
    return this.values.get(k);
  }
  setValue(screen, c, v) { this.values.set(this.key(screen, c.props.binding), v); }

  /** A component inside a list section. */
  row(c, screen) {
    const p = c.props;
    const tile = (sym, tint) => h("span", { class: "tile", style: { background: tint } }, icon(sym, { fill: true, size: 19, weight: 1.8 }));
    let el;
    switch (c.type) {
      case "label":
        el = h("div", { class: `row${p.symbol ? " has-tile" : ""}` },
          p.symbol ? tile(p.symbol, p.tint) : null, h("span", { class: "grow", text: p.title }),
          p.detail ? h("span", { class: "detail", text: p.detail }) : null);
        break;
      case "navlink":
        el = h("div", {
          class: `row tappable${p.symbol ? " has-tile" : ""}`, role: "link",
          onclick: () => { if (this.opts.mode !== "select" && p.target) this.push(p.target); },
        }, p.symbol ? tile(p.symbol, p.tint) : null, h("span", { class: "grow", text: p.title }),
          p.detail ? h("span", { class: "detail", text: p.detail }) : null, icon("chevron.right", { size: 15, weight: 3.4 }));
        el.lastChild.classList.add("chev");
        break;
      case "toggle": {
        const input = h("input", { type: "checkbox", class: "ios-switch", role: "switch", checked: !!this.value(screen, c),
          onchange: (e) => this.setValue(screen, c, e.target.checked) });
        el = h("label", { class: "row" }, h("span", { class: "grow", text: p.label }), input);
        break;
      }
      case "textfield":
        el = h("div", { class: "row" }, this.field(c, screen));
        break;
      case "button":
        el = h("div", { class: "row button-row", role: "button", onclick: () => this.act(p) },
          p.symbol ? icon(p.symbol, { size: 20 }) : null, h("span", { text: p.label }));
        break;
      case "divider":
        el = h("div", { class: "row", style: { minHeight: "0", padding: "0" } });
        break;
      default:
        el = h("div", { class: "row" }, this.node(c, screen, "row"));
        el.firstChild.style.flex = "1";
    }
    el.dataset.cid = c.id;
    return el;
  }

  act(p) {
    if (this.opts.mode === "select") return;
    if (p.action === "navigate" && p.target) this.push(p.target);
    else if (p.action === "alert") this.alert(p.message || p.label);
  }

  field(c, screen) {
    return h("input", {
      class: "ios-field", type: c.props.secure ? "password" : "text", placeholder: c.props.placeholder,
      value: String(this.value(screen, c) ?? ""), "aria-label": c.props.placeholder,
      oninput: (e) => this.setValue(screen, c, e.target.value),
      readOnly: this.opts.mode === "select",
    });
  }

  /** A component in free layout (VStack/HStack or scroll screen). */
  node(c, screen, ctx) {
    const p = c.props;
    let el;
    switch (c.type) {
      case "text": {
        const [size, lh] = FONT[p.style] ?? FONT.body;
        const w = p.style === "headline" && p.weight === "regular" ? 600 : (WEIGHT[p.weight] ?? 400);
        el = h("div", { text: p.text, style: {
          fontSize: size + "px", lineHeight: lh + "px", fontWeight: w, color: colorOf(p.color),
          textAlign: { leading: "left", center: "center", trailing: "right" }[p.align] ?? "left",
          alignSelf: ctx === "block" && p.align !== "leading" ? "stretch" : null,
          letterSpacing: size >= 20 ? "0.35px" : "-0.4px", whiteSpace: "pre-wrap",
        } });
        break;
      }
      case "image":
        el = h("span", { class: "img", style: { color: colorOf(p.color), alignSelf: ctx === "block" ? "center" : null } },
          icon(p.symbol, { size: p.size, weight: p.size > 40 ? 1.4 : 1.8 }));
        break;
      case "label":
        el = h("div", { class: "stack-h", style: { gap: "10px", alignItems: "center" } },
          icon(p.symbol || "app", { size: 22 }), h("span", { text: p.title }));
        el.firstChild.style.color = p.tint;
        break;
      case "button":
        el = h("button", { class: `btn-ios ${p.style}${/glass/i.test(p.style) ? " lg" : ""}`, type: "button", onclick: () => this.act(p) },
          p.symbol ? icon(p.symbol) : null, h("span", { text: p.label }));
        break;
      case "navlink":
        el = h("button", { class: "btn-ios bordered", type: "button",
          onclick: () => { if (this.opts.mode !== "select" && p.target) this.push(p.target); } },
          p.symbol ? icon(p.symbol) : null, h("span", { text: p.title }), icon("chevron.right", { size: 16, weight: 2.4 }));
        break;
      case "textfield":
        el = h("label", { class: "field-standalone" }, this.field(c, screen));
        break;
      case "toggle":
        el = h("label", { class: "stack-h", style: { alignItems: "center", gap: "12px" } },
          h("span", { class: "grow", style: { flex: "1" }, text: p.label }),
          h("input", { type: "checkbox", class: "ios-switch", role: "switch", checked: !!this.value(screen, c),
            onchange: (e) => this.setValue(screen, c, e.target.checked) }));
        break;
      case "slider":
        el = h("input", { type: "range", class: "ios-slider", min: p.min, max: p.max, step: (p.max - p.min) / 100 || 0.01,
          value: this.value(screen, c), "aria-label": p.binding,
          oninput: (e) => { this.setValue(screen, c, Number(e.target.value)); fillSlider(e.target); } });
        fillSlider(el);
        break;
      case "stepper": {
        const out = h("span", { class: "grow", style: { flex: "1" } });
        const show = () => { out.textContent = `${p.label}: ${this.value(screen, c)}`; };
        const step = (d) => () => {
          const v = Math.min(p.max, Math.max(p.min, Number(this.value(screen, c)) + d));
          this.setValue(screen, c, v); show();
        };
        show();
        el = h("div", { class: "stack-h", style: { alignItems: "center", gap: "12px" } }, out,
          h("span", { class: "stepper" },
            h("button", { type: "button", "aria-label": "Decrement", onclick: step(-1) }, icon("minus", { weight: 2.4 })),
            h("button", { type: "button", "aria-label": "Increment", onclick: step(1) }, icon("plus", { weight: 2.4 }))));
        break;
      }
      case "picker": {
        const opts = p.options.split(",").map((s) => s.trim()).filter(Boolean);
        el = h("div", { class: "seg", role: "radiogroup" });
        const draw = () => {
          const cur = this.value(screen, c);
          el.replaceChildren(...opts.map((o) => h("button", {
            type: "button", class: o === cur ? "on" : "", role: "radio", "aria-checked": String(o === cur), text: o,
            onclick: () => { this.setValue(screen, c, o); draw(); },
          })));
        };
        draw();
        break;
      }
      case "progress":
        if (p.style !== "linear") { // iPhone draws a spinner for circular, even with a value
          el = h("div", { class: "stack-v", style: { gap: "6px", alignItems: "center", alignSelf: ctx === "block" ? "center" : null } },
            spinner(), p.label ? h("span", { text: p.label, style: { fontSize: "15px", color: "var(--label-2)" } }) : null);
          break;
        }
        el = h("div", { class: "stack-v", style: { gap: "6px", alignSelf: "stretch" } },
          p.label ? h("span", { text: p.label, style: { fontSize: "15px", color: "var(--label-2)" } }) : null,
          h("div", { class: "progress" }, h("i", { style: { width: `${Math.round(Math.min(1, Math.max(0, p.value)) * 100)}%` } })));
        break;
      case "vstack":
      case "hstack": {
        const v = c.type === "vstack";
        el = h("div", { class: `${v ? "stack-v" : "stack-h"}${p.background !== "none" ? ` stack-bg-${p.background}` : ""}`, style: {
          gap: p.spacing + "px", padding: p.padding + "px",
          alignItems: v ? ALIGN[p.alignment] ?? "flex-start" : { top: "flex-start", center: "center", bottom: "flex-end" }[p.alignment] ?? "center",
          alignSelf: ctx === "block" ? "stretch" : null,
        } });
        for (const k of c.children) el.append(this.node(k, screen, "inner"));
        if (!c.children.length && this.opts.mode === "select") {
          el.append(h("div", { text: `Empty ${CATALOG[c.type].name}`, style: { color: "var(--label-3)", fontSize: "13px", padding: "8px" } }));
        }
        break;
      }
      case "zstack": {
        const [ai, ji] = { topLeading: ["start", "start"], top: ["start", "center"], topTrailing: ["start", "end"], leading: ["center", "start"],
          center: ["center", "center"], trailing: ["center", "end"], bottomLeading: ["end", "start"], bottom: ["end", "center"], bottomTrailing: ["end", "end"] }[p.alignment] ?? ["center", "center"];
        el = h("div", { class: `stack-z${p.background !== "none" ? ` stack-bg-${p.background}` : ""}`, style: {
          display: "grid", alignItems: ai, justifyItems: ji, padding: p.padding + "px", alignSelf: ctx === "block" ? "stretch" : null } });
        for (const k of c.children) { const n = this.node(k, screen, "inner"); n.style.gridArea = "1 / 1"; el.append(n); }
        if (!c.children.length && this.opts.mode === "select") el.append(h("div", { text: "Empty ZStack", style: { color: "var(--label-3)", fontSize: "13px", padding: "8px" } }));
        break;
      }
      case "section":
        el = this.section(c, screen);
        el.style.margin = "0";
        el.style.alignSelf = "stretch";
        return el;
      case "spacer":
        el = h("div", { class: "spacer" });
        break;
      case "divider":
        el = h("div", { class: "divider" });
        break;
      default:
        el = this.extra(c, screen, ctx) ?? h("div", { text: c.type });
    }
    el.dataset.cid = c.id;
    return el;
  }

  /** Placeholder text shown only while selecting (empty containers, EmptyView). */
  hintEl(text) {
    return this.opts.mode === "select" ? h("div", { class: "ph-hint", text }) : null;
  }
  kids(list, screen, el) {
    for (const k of list) el.append(this.node(k, screen, "inner"));
    if (!list.length) { const hh = this.hintEl(`Empty`); if (hh) el.append(hh); }
    return el;
  }

  /** The components added after the original set (layout, lists, pickers, shapes, media, charts…). */
  extra(c, screen, ctx) {
    const p = c.props;
    const stretch = ctx === "block" ? "stretch" : null;
    const sized = (el, { w = p.width, hh = p.height } = {}) => {
      if (Number(w) > 0) el.style.width = w + "px"; else el.style.alignSelf = "stretch";
      if (Number(hh) > 0) el.style.height = hh + "px"; else el.style.minHeight = "80px";
      return el;
    };
    const interact = () => this.opts.mode !== "select";
    switch (c.type) {
      // ---- layout ----
      case "lazyvstack":
      case "lazyhstack":
        return this.node({ ...c, type: c.type === "lazyvstack" ? "vstack" : "hstack" }, screen, ctx);
      case "scrollview": {
        const hz = p.axis === "horizontal";
        const inner = this.kids(c.children, screen, h("div", { class: hz ? "stack-h" : "stack-v", style: { gap: p.spacing + "px", alignItems: hz ? "center" : "flex-start" } }));
        inner.querySelectorAll(":scope > *").forEach((k) => { k.style.flex = "none"; });
        return h("div", { class: `ios-scrollview ${hz ? "hz" : "vt"}${p.indicators ? "" : " no-ind"}`, style: { alignSelf: "stretch" } }, inner);
      }
      case "group":
        return this.kids(c.children, screen, h("div", { class: "ios-group" }));
      case "groupbox":
        return h("div", { class: "ios-groupbox", style: { alignSelf: stretch } },
          p.title ? h("div", { class: "gb-title", text: p.title }) : null,
          this.kids(c.children, screen, h("div", { class: "stack-v", style: { gap: "8px" } })));
      case "controlgroup":
        return this.kids(c.children, screen, h("div", { class: "ios-ctlgroup", style: { alignSelf: stretch } }));
      case "labeledcontent":
        return h("div", { class: "stack-h", style: { alignItems: "center", gap: "12px", alignSelf: "stretch" } },
          h("span", { style: { flex: "1" }, text: p.title }), h("span", { style: { color: "var(--label-2)" }, text: p.value }));
      case "viewthatfits": {
        const el = h("div", { class: "ios-vtf", style: { alignSelf: "stretch" } });
        const opts = c.children.map((k) => h("div", { class: "vtf-opt" }, this.node(k, screen, "inner")));
        el.append(...opts);
        if (!opts.length) { const hh = this.hintEl("Empty ViewThatFits"); if (hh) el.append(hh); return el; }
        // like SwiftUI: the first child whose ideal width fits (height: just the first child)
        requestAnimationFrame(() => {
          let pick = opts.length - 1;
          if (p.axes !== "vertical") {
            for (let i = 0; i < opts.length; i++) { opts[i].classList.add("measure"); const fits = opts[i].scrollWidth <= el.clientWidth + 0.5; opts[i].classList.remove("measure"); if (fits) { pick = i; break; } }
          } else pick = 0;
          opts.forEach((o, i) => { o.hidden = i !== pick; });
        });
        opts.forEach((o, i) => { o.hidden = i !== 0; });
        return el;
      }
      case "unavailable":
        return h("div", { class: "ios-unavailable", style: { alignSelf: "stretch" } },
          icon(p.symbol || "exclamationmark.triangle", { size: 52, weight: 1.6 }), h("div", { class: "cu-title", text: p.title }),
          p.description ? h("div", { class: "cu-desc", text: p.description }) : null);
      case "emptyview":
        return h("div", { class: "ios-empty" }, this.hintEl("EmptyView"));
      // ---- lists & grids ----
      case "list": {
        const el = this.list(screen, c.children);
        el.classList.remove("content");
        el.classList.add("ios-embedded-list", `ls-${p.kind === "Form" ? "insetGrouped" : p.style}`);
        el.style.alignSelf = "stretch";
        if (p.height > 0) { el.style.height = p.height + "px"; el.style.overflowY = "auto"; }
        return el;
      }
      case "foreach": {
        const el = h("div", { class: "ios-group" });
        for (const k of flatRows([c])) el.append(this.node(k, screen, ctx === "row" ? "inner" : ctx));
        if (!c.children.length) { const hh = this.hintEl("Empty ForEach"); if (hh) el.append(hh); }
        return el;
      }
      case "disclosure": {
        const open = !!this.value(screen, c);
        const body = this.kids(c.children, screen, h("div", { class: "stack-v disc-body", style: { gap: "10px" } }));
        body.hidden = !open;
        const el = h("div", { class: `ios-disclosure${open ? " open" : ""}`, style: { alignSelf: "stretch" } },
          h("button", { type: "button", class: "disc-head", "aria-expanded": String(open), onclick: (e) => {
            if (!interact()) return;
            e.stopPropagation();
            const v = !this.value(screen, c); this.setValue(screen, c, v);
            el.classList.toggle("open", v); body.hidden = !v; e.currentTarget.setAttribute("aria-expanded", String(v));
          } }, h("span", { text: p.title }), icon("chevron.right", { size: 15, weight: 2.6 })), body);
        return el;
      }
      case "outline": {
        const el = h("div", { class: "ios-outline", style: { alignSelf: "stretch" } });
        const add = (nodes, depth, host) => {
          for (const n of nodes) {
            const kidsBox = h("div", { hidden: true });
            const head = h("div", { class: "ol-row", style: { paddingLeft: depth * 20 + "px" } },
              n.children.length ? h("button", { type: "button", class: "ol-chev", "aria-label": `Expand ${n.name}`, onclick: (e) => {
                if (!interact()) return; e.stopPropagation(); kidsBox.hidden = !kidsBox.hidden; head.classList.toggle("open", !kidsBox.hidden);
              } }, icon("chevron.right", { size: 13, weight: 2.6 })) : h("span", { class: "ol-chev" }),
              h("span", { text: n.name }));
            host.append(head, kidsBox);
            add(n.children, depth + 1, kidsBox);
          }
        };
        add(parseTree(p.items), 0, el);
        return el;
      }
      case "table": {
        // iPhone (compact width): only the first column, no headers
        const rows = String(p.rows).split("\n").map((l) => l.split(",")[0].trim()).filter(Boolean);
        return h("div", { class: "ios-table", style: { alignSelf: "stretch" } }, ...rows.map((r) => h("div", { class: "tb-row", text: r })));
      }
      case "grid": {
        const rows = c.children.map((k) => (k.type === "gridrow" ? k.children.length : 0));
        const cols = Math.max(1, ...rows);
        const el = h("div", { class: "ios-grid", style: { gridTemplateColumns: `repeat(${cols}, auto)`, columnGap: p.hspacing + "px", rowGap: p.vspacing + "px",
          justifyItems: { leading: "start", trailing: "end" }[p.alignment] ?? "center", alignSelf: ctx === "block" ? "flex-start" : null } });
        for (const k of c.children) {
          const n = this.node(k, screen, "inner");
          if (k.type !== "gridrow") n.style.gridColumn = "1 / -1";
          el.append(n);
        }
        if (!c.children.length) { const hh = this.hintEl("Empty Grid: add GridRows"); if (hh) el.append(hh); }
        return el;
      }
      case "gridrow": {
        const el = h("div", { class: "ios-gridrow" });
        for (const k of c.children) { const n = this.node(k, screen, "inner"); n.style.alignSelf = { top: "start", bottom: "end" }[p.alignment] ?? "center"; el.append(n); }
        return el;
      }
      case "lazyvgrid":
      case "lazyhgrid": {
        const n = Math.max(1, Math.round(p.count)), s = p.size + "px";
        const track = p.kind === "fixed" ? `repeat(${n}, ${s})` : p.kind === "adaptive" ? (c.type === "lazyvgrid" ? `repeat(auto-fill, minmax(${s}, 1fr))` : `repeat(2, ${s})`) : `repeat(${n}, minmax(0, 1fr))`;
        const el = h("div", { class: "ios-lazygrid", style: c.type === "lazyvgrid"
          ? { gridTemplateColumns: track, gap: p.spacing + "px", justifyContent: "center", alignSelf: "stretch" }
          : { gridTemplateRows: p.kind === "flexible" ? `repeat(${n}, auto)` : track, gridAutoFlow: "column", gap: p.spacing + "px", alignItems: "center" } });
        return this.kids(c.children, screen, el);
      }
      // ---- controls ----
      case "texteditor":
        return h("textarea", { class: "ios-texteditor", text: String(this.value(screen, c) ?? ""), readOnly: !interact(), "aria-label": p.binding,
          style: { height: (p.height || 120) + "px" }, oninput: (e) => this.setValue(screen, c, e.target.value) });
      case "link":
        return h("a", { class: "ios-link", text: p.title, href: safeUrl(p.url) ?? undefined, target: "_blank", rel: "noopener noreferrer",
          onclick: (e) => { if (!interact() || !safeUrl(p.url)) e.preventDefault(); } });
      case "sharelink":
        return h("button", { type: "button", class: "btn-ios plain", title: "The share sheet isn't simulated" }, icon("square.and.arrow.up"), h("span", { text: p.title || "Share" }));
      case "menu": {
        const pop = h("div", { class: "ios-menu-pop lg", hidden: true }, ...splitList(p.items).map((t) => h("button", { type: "button", text: t, onclick: (e) => { e.stopPropagation(); pop.hidden = true; } })));
        return h("div", { class: "ios-menu" },
          h("button", { type: "button", class: "btn-ios plain", onclick: (e) => { if (!interact()) return; e.stopPropagation(); pop.hidden = !pop.hidden; } },
            p.symbol ? icon(p.symbol) : null, h("span", { text: p.title })), pop);
      }
      case "editbutton": {
        const b = h("button", { type: "button", class: "btn-ios plain", text: "Edit", onclick: () => { if (interact()) b.textContent = b.textContent === "Edit" ? "Done" : "Edit"; } });
        return b;
      }
      case "pastebutton":
        return h("button", { type: "button", class: "ios-paste", title: "The preview doesn't read your clipboard" }, icon("doc.on.clipboard", { size: 18 }), h("span", { text: "Paste" }));
      case "signin":
        return h("button", { type: "button", class: `ios-siwa ${p.style}`, style: { height: (p.height || 50) + "px", alignSelf: "stretch" },
          text: { signIn: "Sign in with Apple", continue: "Continue with Apple", signUp: "Sign up with Apple" }[p.label] ?? "Sign in with Apple" });
      // ---- pickers ----
      case "datepicker":
        return this.datePicker(c, screen);
      case "multidatepicker": {
        const set = this.value(screen, c) instanceof Set ? this.value(screen, c) : new Set();
        this.setValue(screen, c, set);
        return h("div", { class: "stack-v", style: { gap: "8px", alignSelf: "stretch" } }, h("span", { text: p.label }),
          calendar(new Date(), (d) => set.has(d.toDateString()), (d) => { const k = d.toDateString(); set.has(k) ? set.delete(k) : set.add(k); }, interact));
      }
      case "colorpicker": {
        const cur = this.value(screen, c) || p.initial;
        const sw = h("span", { class: "cp-swatch", style: { background: cur } });
        const input = h("input", { type: "color", class: "cp-input", value: cur, "aria-label": p.label, disabled: !interact(),
          oninput: (e) => { this.setValue(screen, c, e.target.value); sw.style.background = e.target.value; } });
        return h("label", { class: "stack-h", style: { alignItems: "center", gap: "12px", alignSelf: "stretch" } },
          h("span", { style: { flex: "1" }, text: p.label }), h("span", { class: "cp-ring" }, sw, input));
      }
      case "gauge":
        return gauge(p);
      // ---- shapes & colour ----
      case "rectangle": case "roundedrect": case "unevenrect": case "circle": case "ellipse": case "capsule": case "containershape": {
        const col = colorOf(p.color);
        const el = sized(h("div", { class: "ios-shape" }));
        const r = { roundedrect: `${p.cornerRadius}px`, capsule: "9999px", ellipse: "50%", circle: "50%",
          unevenrect: `${p.topLeading}px ${p.topTrailing}px ${p.bottomTrailing}px ${p.bottomLeading}px` }[c.type] ?? "0";
        const fig = h("div", { style: { borderRadius: r, width: "100%", height: "100%" } });
        if (c.type === "circle") { fig.style.aspectRatio = "1"; fig.style.width = "auto"; fig.style.maxWidth = "100%"; fig.style.margin = "0 auto"; }
        if (p.mode === "stroke") fig.style.boxShadow = `inset 0 0 0 ${p.lineWidth}px ${col}`; else fig.style.background = col;
        el.append(fig);
        return el;
      }
      case "color":
        return sized(h("div", { style: { background: colorOf(p.color) } }));
      case "lineargradient": case "radialgradient": case "angulargradient": case "ellipticalgradient": case "meshgradient":
        return sized(h("div", { class: c.type === "meshgradient" ? "ios-mesh" : null, style: { background: gradientCss(c) } }));
      // ---- media & web ----
      case "asyncimage": {
        const url = safeUrl(p.url);
        const box = h("div", { class: `ios-asyncimage ${p.mode}`, style: { height: p.height > 0 ? p.height + "px" : null, alignSelf: "stretch" } }, spinner());
        if (url) {
          const img = h("img", { alt: "", referrerpolicy: "no-referrer", decoding: "async" });
          img.addEventListener("load", () => box.replaceChildren(img));
          img.addEventListener("error", () => box.replaceChildren(spinner()));
          img.src = url;
        }
        return box;
      }
      case "videoplayer": {
        const url = safeUrl(p.url);
        const box = h("div", { class: "ios-video", style: { height: (p.height || 220) + "px", alignSelf: "stretch" } });
        if (url) { const v = h("video", { controls: true, playsInline: true, preload: "metadata" }); v.src = url; box.append(v); }
        else box.append(icon("play.fill", { size: 40 }));
        return box;
      }
      case "map":
        return h("div", { class: "ios-map", style: { height: (p.height || 240) + "px", alignSelf: "stretch" } },
          h("div", { class: "map-pin" }, icon("mappin", { size: 30, fill: true }), p.marker ? h("span", { text: p.marker }) : null),
          h("div", { class: "map-note", text: `Map stand-in · ${Number(p.latitude).toFixed(4)}, ${Number(p.longitude).toFixed(4)} · MapKit draws the real map` }));
      case "webview": {
        const url = safeUrl(p.url);
        const box = h("div", { class: "ios-webview", style: { height: (p.height || 400) + "px", alignSelf: "stretch" } });
        if (url) {
          // sandboxed: scripts may run, but with an opaque origin (no cookies, no access to the Studio)
          const f = h("iframe", { sandbox: "allow-scripts", referrerpolicy: "no-referrer", loading: "lazy", title: "WebView preview" });
          f.src = url;
          box.append(f);
        } else box.append(h("div", { class: "map-note", text: "Enter an http(s) URL" }));
        return box;
      }
      // ---- charts ----
      case "chart":
        return chartSvg(p);
      // ---- advanced ----
      case "custom":
        return h("div", { class: "ios-custom", style: { alignSelf: "stretch" } },
          h("div", { class: "cu-head" }, icon("chevron.left.forwardslash.chevron.right", { size: 16 }), h("b", { text: customViewName(p.code) }), h("span", { text: "Custom SwiftUI" })),
          h("div", { class: "cu-note", text: "Shown as a placeholder; exported exactly as written and runs in Xcode." }));
    }
    return null;
  }

  datePicker(c, screen) {
    const p = c.props;
    let d = this.value(screen, c);
    if (!(d instanceof Date)) { d = new Date(); this.setValue(screen, c, d); }
    const dateStr = d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    const timeStr = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    const showDate = p.components !== "hourAndMinute", showTime = p.components !== "date";
    if (p.style === "graphical") {
      return h("div", { class: "stack-v", style: { gap: "8px", alignSelf: "stretch" } }, h("span", { text: p.label }),
        showDate ? calendar(d, (x) => x.toDateString() === this.value(screen, c).toDateString(), (x) => this.setValue(screen, c, x), () => this.opts.mode !== "select", true) : null,
        showTime ? h("div", { class: "stack-h", style: { justifyContent: "space-between", alignItems: "center" } }, h("span", { text: "Time" }), h("span", { class: "dp-pill", text: timeStr })) : null);
    }
    if (p.style === "wheel") {
      const cols = showDate ? [d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })] : [];
      if (showTime) cols.push(timeStr);
      return h("div", { class: "stack-v", style: { gap: "4px", alignSelf: "stretch" } }, h("span", { text: p.label }),
        h("div", { class: "ios-wheel" }, ...cols.map((t) => h("div", { class: "wh-col" }, h("div", { class: "wh-dim", text: "·" }), h("div", { class: "wh-sel", text: t }), h("div", { class: "wh-dim", text: "·" })))));
    }
    return h("div", { class: "stack-h", style: { alignItems: "center", gap: "8px", alignSelf: "stretch" } }, h("span", { style: { flex: "1" }, text: p.label }),
      showDate ? h("span", { class: "dp-pill", text: dateStr }) : null, showTime ? h("span", { class: "dp-pill", text: timeStr }) : null);
  }
}

// ---------- helpers for the newer components ----------
const safeUrl = (u) => { try { const x = new URL(String(u)); return x.protocol === "https:" || x.protocol === "http:" ? x.href : null; } catch { return null; } };

/** List rows with ForEach expanded (once per item) and Groups flattened, like SwiftUI does in a List. */
function flatRows(list) {
  const out = [];
  for (const c of list) {
    if (c.type === "group") out.push(...flatRows(c.children));
    else if (c.type === "foreach") {
      const items = c.props.mode === "items" ? splitList(c.props.items) : Array.from({ length: Math.max(0, Math.min(50, Math.round(c.props.count))) }, (_, i) => i);
      const v = c.props.variable || "item";
      for (const it of items.slice(0, 50)) {
        const fill = (k) => ({ ...k, props: Object.fromEntries(Object.entries(k.props).map(([key, val]) => [key, typeof val === "string" ? val.split(`\\(${v})`).join(String(it)) : val])),
          children: k.children?.map(fill) });
        out.push(...flatRows(c.children.map(fill)));
      }
    } else out.push(c);
  }
  return out;
}

/** The iOS activity indicator (ProgressView with no value). */
function spinner() {
  const el = svg(24, 24, Array.from({ length: 8 }, (_, i) => ["rect", { x: 11, y: 2, width: 2, height: 6, rx: 1, fill: "currentColor",
    opacity: String(0.25 + (i / 8) * 0.75), transform: `rotate(${i * 45} 12 12)` }]));
  el.classList.add("ios-spinner");
  return el;
}

/** A month grid (graphical DatePicker / MultiDatePicker). */
function calendar(month, isOn, toggle, canEdit, single = false) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const grid = h("div", { class: "cal-grid" }, ...["S", "M", "T", "W", "T", "F", "S"].map((d) => h("span", { class: "cal-wd", text: d })));
  for (let i = 0; i < first.getDay(); i++) grid.append(h("span", {}));
  const today = new Date().toDateString();
  for (let n = 1; n <= days; n++) {
    const d = new Date(month.getFullYear(), month.getMonth(), n);
    const b = h("button", { type: "button", class: `cal-day${isOn(d) ? " on" : ""}${d.toDateString() === today ? " today" : ""}`, text: String(n),
      onclick: (e) => {
        if (!canEdit()) return;
        e.stopPropagation();
        toggle(d);
        if (single) grid.querySelectorAll(".cal-day.on").forEach((x) => x.classList.remove("on"));
        b.classList.toggle("on", isOn(d));
      } });
    grid.append(b);
  }
  return h("div", { class: "ios-calendar" },
    h("div", { class: "cal-head" }, h("b", { text: month.toLocaleDateString(undefined, { month: "long", year: "numeric" }) }), icon("chevron.right", { size: 14, weight: 2.6 })),
    grid);
}

function gauge(p) {
  const f = Math.min(1, Math.max(0, (p.value - p.min) / ((p.max - p.min) || 1)));
  const circular = /Circular/.test(p.style);
  if (circular) {
    const cap = p.style === "accessoryCircularCapacity";
    const r = 22, len = 2 * Math.PI * r, arc = cap ? 1 : 0.75;
    const el = svg(58, 58, [
      ["circle", { cx: 29, cy: 29, r, fill: "none", stroke: "currentColor", "stroke-opacity": 0.2, "stroke-width": 6, "stroke-linecap": "round",
        "stroke-dasharray": `${len * arc} ${len}`, transform: `rotate(${cap ? -90 : 135} 29 29)` }],
      ["circle", { cx: 29, cy: 29, r, fill: "none", stroke: "var(--tint)", "stroke-width": 6, "stroke-linecap": "round",
        "stroke-dasharray": `${len * arc * f} ${len}`, transform: `rotate(${cap ? -90 : 135} 29 29)` }]]);
    return h("div", { class: "ios-gauge circ" }, el, h("span", { class: "g-val", text: p.valueLabel || "" }), h("span", { class: "g-label", text: p.label }));
  }
  const thin = p.style === "accessoryLinear" || p.style === "accessoryLinearCapacity";
  return h("div", { class: "stack-v", style: { gap: "6px", alignSelf: "stretch" } },
    h("div", { class: "stack-h", style: { justifyContent: "space-between", fontSize: "15px" } }, h("span", { text: p.label }), h("span", { style: { color: "var(--label-2)" }, text: p.valueLabel || "" })),
    p.style === "accessoryLinear"
      ? h("div", { class: "progress thin" }, h("b", { class: "g-dot", style: { left: `calc(${f * 100}% - 4px)` } }))
      : h("div", { class: `progress${thin ? " thin" : ""}` }, h("i", { style: { width: `${Math.round(f * 100)}%` } })));
}

const POINT = { top: "50% 0%", bottom: "50% 100%", leading: "0% 50%", trailing: "100% 50%", center: "50% 50%",
  topLeading: "0% 0%", topTrailing: "100% 0%", bottomLeading: "0% 100%", bottomTrailing: "100% 100%" };
function gradientCss(c) {
  const p = c.props;
  const cols = splitList(p.colors).map(colorOf);
  if (cols.length < 2) cols.push(cols[0] ?? "var(--tint)");
  const at = POINT[p.center] ?? "50% 50%";
  switch (c.type) {
    case "lineargradient": {
      const [x1, y1] = (POINT[p.start] ?? "50% 0%").split(" ").map(parseFloat), [x2, y2] = (POINT[p.end] ?? "50% 100%").split(" ").map(parseFloat);
      return `linear-gradient(${Math.round(Math.atan2(x2 - x1, -(y2 - y1)) * 180 / Math.PI)}deg, ${cols.join(", ")})`;
    }
    case "radialgradient": return `radial-gradient(circle at ${at}, ${cols.map((col, i) => `${col} ${p.startRadius + (i / (cols.length - 1)) * (p.endRadius - p.startRadius)}px`).join(", ")})`;
    case "angulargradient": return `conic-gradient(from ${p.startAngle + 90}deg at ${at}, ${cols.map((col, i) => `${col} ${(i / (cols.length - 1)) * (p.endAngle - p.startAngle)}deg`).join(", ")})`;
    case "ellipticalgradient": return `radial-gradient(ellipse closest-side at ${at}, ${cols.map((col, i) => `${col} ${(p.startFraction + (i / (cols.length - 1)) * (p.endFraction - p.startFraction)) * 200}%`).join(", ")})`;
    case "meshgradient": { // an approximation: a soft radial blob at each of the 9 mesh points
      const pts = ["0% 0%", "50% 0%", "100% 0%", "0% 50%", "50% 50%", "100% 50%", "0% 100%", "50% 100%", "100% 100%"];
      return pts.map((pt, i) => `radial-gradient(circle at ${pt}, ${cols[i] ?? cols[cols.length - 1]} 0%, transparent 55%)`).join(", ") + `, ${cols[4] ?? cols[0]}`;
    }
  }
  return cols[0];
}

/** Swift Charts look-alike drawn with SVG: bar / line / point / area / sector. */
function chartSvg(p) {
  const data = parseData(p.data);
  const W = 320, H = Math.max(80, p.height || 200), padL = 30, padB = 22, padT = 8;
  const max = Math.max(1, ...data.map((d) => d.value)), min = Math.min(0, ...data.map((d) => d.value));
  const col = p.color === "accent" ? "var(--tint)" : colorOf(p.color);
  const parts = [];
  const PALETTE = ["#007aff", "#34c759", "#ff9500", "#af52de", "#ff2d55", "#5ac8fa", "#ffcc00", "#8e8e93"];
  if (p.mark === "sector") {
    const total = data.reduce((s, d) => s + Math.max(0, d.value), 0) || 1;
    let a = -Math.PI / 2;
    const cx = W / 2, cy = H / 2, r = Math.min(W, H) / 2 - 6;
    data.forEach((d, i) => {
      const da = (Math.max(0, d.value) / total) * Math.PI * 2, b = a + da;
      const large = da > Math.PI ? 1 : 0;
      parts.push(["path", { d: da >= Math.PI * 2 - 1e-6 ? `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0` :
        `M${cx} ${cy}L${cx + r * Math.cos(a)} ${cy + r * Math.sin(a)}A${r} ${r} 0 ${large} 1 ${cx + r * Math.cos(b)} ${cy + r * Math.sin(b)}Z`, fill: PALETTE[i % PALETTE.length] }]);
      a = b;
    });
  } else {
    const plotW = W - padL - 4, plotH = H - padB - padT;
    const y = (v) => padT + plotH - ((v - min) / (max - min || 1)) * plotH;
    for (let i = 0; i <= 3; i++) { const v = min + ((max - min) * i) / 3; parts.push(["line", { x1: padL, x2: W - 4, y1: y(v), y2: y(v), stroke: "currentColor", "stroke-opacity": 0.15 }]); }
    const step = plotW / Math.max(1, data.length);
    const xs = data.map((_, i) => padL + step * (i + 0.5));
    if (p.mark === "bar") data.forEach((d, i) => parts.push(["rect", { x: xs[i] - step * 0.3, width: step * 0.6, y: Math.min(y(d.value), y(0)), height: Math.abs(y(0) - y(d.value)), rx: 2, fill: col }]));
    if (p.mark === "area" && data.length) parts.push(["path", { d: `M${xs[0]} ${y(0)}` + data.map((d, i) => `L${xs[i]} ${y(d.value)}`).join("") + `L${xs[xs.length - 1]} ${y(0)}Z`, fill: col, "fill-opacity": 0.35 }]);
    if ((p.mark === "line" || p.mark === "area") && data.length) parts.push(["path", { d: data.map((d, i) => `${i ? "L" : "M"}${xs[i]} ${y(d.value)}`).join(""), fill: "none", stroke: col, "stroke-width": 2.5, "stroke-linejoin": "round" }]);
    if (p.mark === "point") data.forEach((d, i) => parts.push(["circle", { cx: xs[i], cy: y(d.value), r: 4, fill: col }]));
  }
  const el = svg(W, H, parts);
  el.removeAttribute("width"); el.removeAttribute("height");
  el.classList.add("ios-chart");
  // axis labels as SVG text (textContent only)
  if (p.mark !== "sector") {
    const plotW = W - padL - 4, step = plotW / Math.max(1, data.length);
    data.forEach((d, i) => { const t = document.createElementNS(SVGNS, "text"); t.setAttribute("x", padL + step * (i + 0.5)); t.setAttribute("y", H - 6); t.setAttribute("text-anchor", "middle"); t.textContent = d.label; el.append(t); });
    [min, max].forEach((v, i) => { const t = document.createElementNS(SVGNS, "text"); t.setAttribute("x", padL - 4); t.setAttribute("y", i ? padT + 8 : H - padB); t.setAttribute("text-anchor", "end"); t.textContent = String(Math.round(v * 100) / 100); el.append(t); });
  }
  const legend = p.mark === "sector" ? h("div", { class: "chart-legend" }, ...data.map((d, i) => h("span", {}, h("i", { style: { background: PALETTE[i % PALETTE.length] } }), d.label))) : null;
  return h("div", { class: "stack-v", style: { alignSelf: "stretch", gap: "6px" } }, el, legend);
}

/** Paints the part of an iOS slider track left of the thumb in the tint colour. */
function fillSlider(input) {
  const min = Number(input.min), max = Number(input.max), v = Number(input.value);
  input.style.setProperty("--v", ((v - min) / ((max - min) || 1)) * 100 + "%");
}

/**
 * Several previews of the same project side by side (Xcode's canvas "Variants"): each variant
 * overrides device / appearance / orientation. Same methods as Preview, so the editor can use either.
 */
export class PreviewGroup {
  constructor(host, project, opts, variants) {
    this.host = host;
    const grid = h("div", { class: "variants-grid" });
    this.items = variants.map((v) => {
      const box = h("div", { class: "variant-host" });
      grid.append(h("div", { class: "variant" }, h("div", { class: "variant-label", text: v.label }), box));
      const { label, ...over } = v;
      return new Preview(box, project, { ...opts, ...over, onScale: null,
        onNavigate: (id) => { this.items.forEach((p) => p.currentScreenId !== id && p.show(id)); opts.onNavigate?.(id); } });
    });
    host.replaceChildren(grid);
    this.scale = null;
  }
  get currentScreenId() { return this.items[0].currentScreenId; }
  setProject(p, reset) { this.items.forEach((x) => x.setProject(p, reset)); }
  show(id) { this.items.forEach((x) => x.show(id)); }
  select(id) { this.items.forEach((x) => x.select(id)); }
  setMode(m) { this.items.forEach((x) => x.setMode(m)); }
  fit() { this.items.forEach((x) => x.fit()); }
  destroy() { this.items.forEach((x) => x.destroy()); this.host.replaceChildren(); }
}
