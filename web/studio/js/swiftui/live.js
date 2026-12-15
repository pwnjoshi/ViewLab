// Live SwiftUI: runs SwiftUI source in the Playground interpreter and draws the views it makes on an iPhone.
//
// How it works
//  - The interpreter (pg/runtime.js) runs the file with a `ui` host (below). Unknown capitalized names
//    (`Text`, `VStack`, `Color`…) become SwiftUI values: calling one makes an SView, `.padding()` on a view
//    adds a modifier, `.title` / `Color.blue` are SSym constants. `body`, `some View` functions and container
//    closures run as result builders, so `if`, `switch`, `let` and helper functions work as in Swift.
//  - Every render calls `body` from the root down. @State lives in a store keyed by the view's place in the
//    tree; @Binding / `$x` are boxes that read and write it. After every tap or edit everything is drawn again.
//  - NavigationStack, sheets, alerts, TabView, List, Form, controls and the common modifiers are drawn here
//    with the device styles in css/device.css; anything unknown is drawn as its children (or skipped).
import { runSwift } from "../pg/runtime.js";
import { SBox, SView, SSym, SStruct, SObject, SFunc, SBuiltin, SArray, SOpt, NIL, SType, SRange, STuple, SEnum, SDict, SSet, SRef, SwiftError } from "../pg/values.js";
import { h, icon } from "../icons.js";
import { Preview } from "../render.js";
import { makeProject } from "../model.js";
import { KNOWN_MODS } from "./known-mods.js";
import { snapshot as animSnapshot, animate, resumeLoops, timingOf, DEFAULT_TIMING } from "./animate.js";

// capitalized SwiftUI names that are values, not views
// SwiftUI, Charts and MapKit names the preview knows (anything else called like a view is "Cannot find … in scope")
const KNOWN_UI = new Set(("AngularGradient AsyncImage Button Canvas Capsule Chart Circle Color ColorPicker ContentUnavailableView ControlGroup DatePicker " +
  "DisclosureGroup Divider EditButton Ellipse EllipticalGradient EmptyView ForEach Form Gauge GeometryReader Grid GridRow Group GroupBox HStack Image " +
  "Label LabeledContent LazyHGrid LazyHStack LazyVGrid LazyVStack LinearGradient Link List Map Marker Annotation MapCircle Menu MultiDatePicker " +
  "NavigationLink NavigationSplitView NavigationStack NavigationView OutlineGroup PasteButton Path Picker ProgressView RadialGradient Rectangle " +
  "RoundedRectangle Scene ScrollView ScrollViewReader Section SecureField ShareLink Slider Spacer SpriteView Stepper Tab TabView Table TableColumn " +
  "Text TextEditor TextField TimelineView Toggle ToolbarItem ToolbarItemGroup UnevenRoundedRectangle VStack VideoPlayer ViewThatFits Window " +
  "WindowGroup ZStack Settings DocumentGroup AxisMarks AxisGridLine AxisTick AxisValueLabel StrokeStyle ContainerRelativeShape TupleView " +
  "SignInWithAppleButton PhotosPicker ImageRenderer AnyView AnyShape Gradient Font Material Alert ConfirmationDialog " +
  "BarMark LineMark PointMark AreaMark RuleMark RectangleMark SectorMark RenameButton HelpLink MapUserLocationButton MapCompass MapScaleView " +
  "MapPitchToggle Inspector SystemImage InlinePresentation TextFieldLink ToolbarTitleMenu ToolbarSpacer Rotation3DEffect").split(" "));
const VALUE_TYPES = new Set(["Font", "Angle", "UUID", "Animation", "EdgeInsets", "CGSize", "CGPoint", "CGRect", "GridItem", "Locale",
  "URL", "Calendar", "Edge", "Alignment", "UnitPoint", "Gradient", "AnyTransition", "IndexSet", "ToolbarItemPlacement", "Visibility",
  "ColorScheme", "Axis", "Text.Case", "DateComponents", "TimeInterval", "PersistentIdentifier", "CharacterSet", "Measurement"]);
const COLORS = { red: "#ff3b30", orange: "#ff9500", yellow: "#ffcc00", green: "#34c759", mint: "#00c7be", teal: "#30b0c7", cyan: "#32ade6",
  blue: "#007aff", indigo: "#5856d6", purple: "#af52de", pink: "#ff2d55", brown: "#a2845e", gray: "#8e8e93", grey: "#8e8e93", black: "#000",
  white: "#fff", clear: "transparent", primary: "var(--label)", secondary: "var(--label-2)", tertiary: "var(--label-3)",
  accentColor: "var(--tint)", accent: "var(--tint)", systemBackground: "var(--bg-plain)", secondarySystemBackground: "var(--bg-2)", tertiarySystemBackground: "var(--bg-3)",
  tertiarySystemGroupedBackground: "var(--bg-grouped-3)", systemFill: "var(--sys-fill)", secondarySystemFill: "var(--sys-fill-2)",
  tertiarySystemFill: "var(--sys-fill-3)", quaternarySystemFill: "var(--sys-fill-4)", tertiaryLabel: "var(--label-3)",
  quaternaryLabel: "var(--label-4)", placeholderText: "var(--label-3)", opaqueSeparator: "var(--opaque-sep)",
  systemBlue: "#007aff", systemRed: "#ff3b30", systemGreen: "#34c759", systemOrange: "#ff9500", systemIndigo: "#5856d6",
  systemPink: "#ff2d55", systemPurple: "#af52de", systemTeal: "#30b0c7", systemYellow: "#ffcc00", systemMint: "#00c7be",
  systemCyan: "#32ade6", systemBrown: "#a2845e", quaternary: "var(--label-4)",
  systemGroupedBackground: "var(--bg-grouped)", secondarySystemGroupedBackground: "var(--bg-cell)", background: "var(--bg-plain)",
  systemGray: "#8e8e93", systemGray2: "var(--gray2)", systemGray3: "var(--gray3)", systemGray4: "var(--gray4)", systemGray5: "var(--gray5)", systemGray6: "var(--gray6)",
  label: "var(--label)", secondaryLabel: "var(--label-2)", separator: "var(--sep)" };
/** Calls on a colour that still give a colour (not view modifiers). */
const COLOR_SUFFIX = new Set(["opacity", "gradient", "mix", "secondary", "tertiary", "primary", "init"]);
const FONTS = { largeTitle: [34, 400, 41], title: [28, 400, 34], title2: [22, 400, 28], title3: [20, 400, 25], headline: [17, 600, 22],
  body: [17, 400, 22], callout: [16, 400, 21], subheadline: [15, 400, 20], footnote: [13, 400, 18], caption: [12, 400, 16], caption2: [11, 400, 13] };
const WEIGHTS = { ultraLight: 100, thin: 200, light: 300, regular: 400, medium: 500, semibold: 600, bold: 700, heavy: 800, black: 900 };
const ALIGN = { leading: "flex-start", top: "flex-start", center: "center", trailing: "flex-end", bottom: "flex-end", firstTextBaseline: "baseline", lastTextBaseline: "baseline" };
const GROW_KINDS = new Set(["List", "Form", "ScrollView", "TabView", "NavigationStack", "NavigationView", "NavigationSplitView", "Color", "Rectangle",
  "RoundedRectangle", "Circle", "Capsule", "Ellipse", "LinearGradient", "RadialGradient", "AngularGradient", "Map", "TextEditor", "GeometryReader", "Chart", "ContentUnavailableView"]);
const INJECTED = /^@(Environment|EnvironmentObject|FocusState|Namespace|GestureState|AccessibilityFocusState|Query)$/;

/** Identity used to match an element across renders: its place in the tree plus what kind of view it is,
 *  so an if/else that shifts positions does not pair a card with a button. */
/** A redraw replaces every element. Animations still running on the old ones (a withAnimation while a
 *  TimelineView ticks, say) carry on, at the same point, on the new element with the same key. */
function carryAnimations(root) {
  const moving = [];
  for (const a of root.getAnimations({ subtree: true })) {
    const fx = /** @type {KeyframeEffect | null} */ (a.effect);
    const t = /** @type {HTMLElement | null} */ (fx?.target ?? null);
    if (!fx || !t?.dataset?.p || a.playState === "finished" || fx.getTiming().iterations === Infinity) continue; // repeatForever: resumeLoops restarts those
    const kf = fx.getKeyframes();
    if (!kf.some((k) => Object.keys(k).some((p) => !["offset", "easing", "composite", "computedOffset"].includes(p)))) continue; // a clock for a drawing loop: it keeps time detached
    moving.push({ key: t.dataset.p, old: t, kf, timing: fx.getTiming(), at: a.currentTime });
  }
  const ghosts = [...root.querySelectorAll(":scope > .sui-ghost")];
  const olds = [...root.querySelectorAll("[data-p]")];
  return () => {
    if (ghosts.length) root.append(...ghosts);
    const byKey = new Map();
    for (const n of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll("[data-p]"))) if (!byKey.has(n.dataset.p)) byKey.set(n.dataset.p, n);
    for (const o of /** @type {HTMLElement[]} */ (olds)) { const n = byKey.get(o.dataset.p); if (n && n !== o) /** @type {any} */ (o).__next = n; }
    for (const m of moving) {
      const n = byKey.get(m.key);
      if (!n) continue;
      if (m.old.style.transformOrigin) n.style.transformOrigin = m.old.style.transformOrigin;
      const a = n.animate(/** @type {Keyframe[]} */ (m.kf), /** @type {any} */ (m.timing));
      if (m.at !== null) a.currentTime = m.at;
    }
  };
}
const animKey = (v, ctx) => `${ctx.path}~${v?.kind ?? v?.def?.name ?? typeof v}`;

export class LiveSwiftUI {
  /** @param {HTMLElement} host  the element the phone is drawn in */
  constructor(host, { onStatus = (/** @type {any} */ _s) => {}, onLog = (/** @type {string} */ _t) => {}, maxScale = 0.6, images = (/** @type {string} */ _n) => /** @type {string | null} */ (null),
    dark = /** @type {(() => boolean) | null} */ (null) } = {}) {
    this.host = host;
    this.dark = dark; // the phone's appearance (light or dark), chosen in the Studio; null: the system's
    this.images = images; // Image("Name") → the project's Assets.xcassets image (a data URL), or null
    this.onStatus = onStatus;
    this.onLog = onLog;
    this.pv = new Preview(host, makeProject({ name: "Live", template: "blank" }), { mode: "interact", maxScale });
    this.store = new Map();        // @State storage: "path#name" → { v }
    /** @type {Map<string, { w: number, h: number }>} */ this.geoMeasured = new Map(); // GeometryReader sizes from the last layout
    this.nav = new Map();          // NavigationStack path → pushed entries
    /** @type {Map<string, any>} */ this.navs = new Map(); // NavigationStack path → its nav record from the last draw (tab reselect pops it)
    this.sel = new Map();          // TabView / DisclosureGroup / Picker sheet state by path
    this.appeared = new Map();     // path → onDisappear action, for views that appeared last render
    this.changes = new Map();      // path → last onChange value
    this.lastDepth = new Map();    // NavigationStack path → stack depth last render (for the push animation)
    /** @type {any} the animation withAnimation asked for, used by the next redraw */
    this.pendingAnim = null;
    this.loops = new Map();        // view key → a repeating animation (.repeatForever) to restart after redraws
    /** @type {(() => void)[]} */ this.canvasDraws = []; // Canvas and Shape drawings to run once the new screen is in place
    this.tagN = new Map();         // view path → elements tagged with it this render
    /** @type {number | null} how soon a TimelineView wants the next frame (ms) */
    this.timelineMs = null;
    /** @type {any} */
    this.timelineTimer = null;
    /** @type {Set<string>} */ this.unsupported = new Set();
    this.api = null;
    this.root = null;
    this.mount();
  }

  mount() {
    const screen = this.pv.screenEl;
    this.screen = screen;
    screen.querySelector(".stack")?.remove();
    this.appEl = h("div", { class: "sui-app" });
    screen.append(this.appEl);
  }

  // ------------------------------------------------------------------ load and run
  /** Runs the source; returns { ok, error }. The phone keeps state across loads when the code still fits. */
  /** Stops the app (timers and tasks check `api`) and empties the host. */
  destroy() { this.api = null; this.pv.destroy(); }

  load(src, { keepState = true } = {}) {
    if (!keepState) { this.store.clear(); this.nav.clear(); this.navs?.clear(); this.sel.clear(); this.changes.clear(); }
    this.appeared.clear();
    const prepared = prepareSource(src);
    const r = runSwift(prepared.code, { ui: this.uiHost(), timeLimit: 3000 });
    this.logFrom = 0;
    if (r.error) { this.api = null; this.showError(r.error); return { ok: false, error: r.error }; }
    this.api = /** @type {any} */ (r).ui;
    this.flushLog();
    const root = this.findRoot(prepared);
    if (root.error) { this.showError(root.error); return { ok: false, error: root.error }; }
    this.rootValue = root.v;
    return this.render();
  }

  findRoot(prepared) {
    const api = this.api;
    if (prepared.preview) {
      const r = api.run(() => api.call(api.lookup("__preview")));
      return r.error ? { error: r.error } : { v: r.v };
    }
    const defs = [...new Set(api.typeDefs.values())].filter((d) => d.kind === "struct" && d.node);
    const app = defs.find((d) => d.protocols?.includes("App"));
    if (app) {
      const r = api.run(() => api.getMember(api.construct(new SType(app), []), "body"));
      return r.error ? { error: r.error } : { v: r.v }; // the app starts from @main, as on a phone: its errors are the app's
    }
    const views = defs.filter((d) => this.isViewDef(d)).sort((a, b) => (a.node.line ?? 0) - (b.node.line ?? 0));
    // the screen to show: ContentView, else a view no other view uses (the top of the tree), else any view
    const code = prepared.code;
    const tops = views.filter((d) => !new RegExp(String.raw`(^|[^\w.])${d.name}\s*\(`, "m").test(code));
    const pick = [...new Set([views.find((d) => d.name === "ContentView"), ...tops, ...views].filter(Boolean))];
    let firstErr = null;
    for (const d of pick) {
      let r = api.run(() => api.construct(new SType(d), []));
      // a view that needs data gets sample values, as a #Preview would pass them
      if (r.error && /Missing argument/.test(r.error.message)) r = api.run(() => api.construct(new SType(d), this.sampleArgs(d, 0)));
      if (!r.error) return { v: r.v };
      firstErr ??= r.error;
    }
    return { error: firstErr ?? { message: "No SwiftUI view found: write `struct ContentView: View { var body: some View { … } }`", line: 0 } };
  }

  /** Memberwise arguments with sample values: what a #Preview would pass to a view that needs data. */
  sampleArgs(def, depth) {
    const args = [];
    for (const s of def.stored) {
      const mods = s.node?.mods ?? [];
      if (s.init || INJECTED.test(mods.find((m) => INJECTED.test(m)) ?? "")) continue;
      let v = this.sample(s.type, s.name, depth, 1);
      if (mods.includes("@Binding")) { const cell = { v }; v = new SBox(() => cell.v, (nv) => { cell.v = nv; }); }
      args.push({ label: s.name, v });
    }
    return args;
  }

  sample(t, name = "", depth = 0, i = 1) {
    const api = this.api;
    const words = String(name).replace(/s$/, "").replace(/([a-z])([A-Z])/g, "$1 $2");
    const nice = words.charAt(0).toUpperCase() + words.slice(1);
    if (!t) return `${nice} ${i}`;
    switch (t.k) {
      case "opt": return NIL;
      case "arr": return new SArray(depth > 2 ? [] : [1, 2, 3].map((n) => this.sample(t.of, name, depth + 1, n)));
      case "dict": return new SDict();
      case "fn": return new SBuiltin("sample", () => (t.ret?.k === "name" && t.ret.name === "Bool" ? false : undefined));
      case "tuple": return new STuple(t.items.map((x, n) => this.sample(x, t.labels?.[n] ?? name, depth + 1, i)), t.labels);
      case "name": {
        switch (t.name) {
          case "Int": case "Int64": case "Int32": case "UInt": return BigInt(i * (/score|mark|percent/i.test(name) ? 30 : 1));
          case "Double": case "Float": case "CGFloat": return i * 2.5;
          case "Bool": return false;
          case "String": case "Substring": case "LocalizedStringKey": return `${nice} ${i}`;
          case "Character": return "A";
          case "Date": return dateVal(Date.now());
          case "UUID": return `${i}-sample`;
          case "Color": return new SSym(["blue"]);
          case "Binding": { const cell = { v: this.sample(t.args?.[0], name, depth, i) }; return new SBox(() => cell.v, (nv) => { cell.v = nv; }); }
        }
        const def = api.typeDefs.get(t.name);
        if (def?.kind === "enum" && def.caseList?.length) return api.getMember(new SType(def), def.caseList[Math.min(i - 1, def.caseList.length - 1)].name);
        if (def && depth < 4) { try { return api.construct(new SType(def), this.sampleArgs(def, depth + 1)); } catch { return api.construct(new SType(def), []); } }
        return `${nice} ${i}`;
      }
    }
    return `${nice} ${i}`;
  }

  isViewDef(d) { return !!d && (d.protocols?.includes("View") || d.protocols?.includes("Shape") || d.protocols?.includes("InsettableShape") || (d.kind === "struct" && d.computed?.has("body") && !d.protocols?.includes("App"))); }

  /** The object the interpreter calls for SwiftUI names (see `ui` in runSwift). */
  uiHost() {
    const self = this;
    let uuid = 0;
    const mkView = (kind, args) => new SView(kind, args.map((a) => ({ label: a.label ?? null, v: a.v })));
    return {
      /** "\(x, format: …)" inside a string: the same formatting as Text(x, format: …). */
      formatValue(v, fmt) {
        if (v instanceof SSym && v.path[0] === "Date") return dateFormat(v, fmt);
        if (typeof v === "bigint" || typeof v === "number") return numberFormat(v, fmt);
        return str(v, self);
      },
      global(name) {
        switch (name) {
          case "UUID": return new SBuiltin("UUID", () => `${(++uuid).toString(16).padStart(8, "0")}-uuid`);
          case "Date": return new SBuiltin("Date", (args) => dateVal(args[0] ? Number(args[0].v) * 1000 : Date.now()));
          case "withAnimation": case "withTransaction": return new SBuiltin(name, (args) => {
            // the change inside is drawn animated: the next redraw tweens from the old screen
            const f = args.find((a) => a.v instanceof SFunc || a.v instanceof SBuiltin);
            const an = args.find((a) => a !== f)?.v;
            if (name === "withAnimation" && an !== NIL) self.pendingAnim = an === undefined ? { ...DEFAULT_TIMING } : animTiming(an);
            return f ? self.api.call(f.v) : undefined;
          });
          // State(initialValue:) / State(wrappedValue:) and friends, assigned to _name in an init: the starting value itself
          case "AttributedString": return new SBuiltin(name, (args) => String(args[0]?.v ?? ""));
          case "State": case "StateObject": case "ObservedObject": return new SBuiltin(name, (args) => args[0]?.v);
          case "NavigationPath": return new SBuiltin(name, () => new SArray([]));
          case "CGFloat": return new SBuiltin(name, (args) => Number(args[0]?.v ?? 0));
          case "Path": return new SBuiltin("Path", (args) => {
            const p = newPath();
            const f = args.find((a) => a.v instanceof SFunc)?.v;
            if (f) self.api.call(f, [p]);
            const r = (l) => rectOf(args.find((a) => a.label === l)?.v);
            if (r("ellipseIn")) p.cmds.push(["addEllipse", [{ label: "in", v: args.find((a) => a.label === "ellipseIn").v }]]);
            if (args.find((a) => a.label === "roundedRect")) p.cmds.push(["addRoundedRect", [{ label: "in", v: args.find((a) => a.label === "roundedRect").v }, ...args.filter((a) => a.label === "cornerRadius")]]);
            else if (args[0] && args[0].label === null && rectOf(args[0].v)) p.cmds.push(["addRect", [args[0]]]);
            return p;
          });
          case "DragGesture": case "TapGesture": case "LongPressGesture": case "SpatialTapGesture": return new SBuiltin(name, (args) => {
            const g = /** @type {any} */ (new SSym(["__gesture"]));
            g.kind = name; g.on = {};
            g.min = num(args.find((a) => a.label === "minimumDistance")?.v) ?? 10;
            g.count = num(args.find((a) => a.label === "count")?.v) ?? 1;
            return g;
          });
          case "Binding": return new SSym(["Binding"]);
          case "Task": return new SBuiltin("Task", (args) => { const f = args.find((a) => a.v instanceof SFunc); if (f) self.api.call(f.v); return undefined; });
        }
        if (/^[A-Z]/.test(name)) return new SSym([name]);
        return undefined;
      },
      sym: (name) => new SSym([name]),
      /** context.opacity = 0.5 and context.blendMode = .multiply on a Canvas's GraphicsContext */
      setMember(v, name, value) {
        if (v instanceof SSym && v.path[0] === "__gctx") {
          const c = v.gx.c;
          if (name === "opacity") c.globalAlpha = num(value) ?? 1;
          if (name === "blendMode") c.globalCompositeOperation = { multiply: "multiply", screen: "screen", overlay: "overlay", plusLighter: "lighter", difference: "difference", normal: "source-over" }[symName(value) ?? "normal"] ?? "source-over";
          return true;
        }
        return false;
      },
      // `await Task.sleep(…)`: the rest of the task runs after the wait, then the app redraws
      later: (ms, fn) => {
        const api = self.api;
        setTimeout(() => {
          if (self.api !== api) return; // the code was edited and reloaded meanwhile
          if (!self.exec({ __run: fn })) { self.showError(self.error); return; }
          self.render();
        }, Math.min(10_000, Math.max(0, ms)));
      },
      durationMs: (v) => {
        if (!(v instanceof SSym)) return 0;
        const n = Number(v.args?.[0]?.v ?? 0);
        const unit = v.path[v.path.length - 1];
        return n * ({ seconds: 1000, milliseconds: 1, microseconds: 0.001, nanoseconds: 1e-6 }[unit] ?? 0);
      },
      group: (items) => { const g = new SView("__group"); g.items = items; return g; },
      objectBox: (obj) => new SBox(() => obj, () => {}, "object"),
      injected: (node) => !node.init && (node.mods ?? []).some((m) => INJECTED.test(m)),
      isViewDef: (d) => self.isViewDef(d),
      member(v, name) {
        if (v instanceof SView && v.kind === "__config") return name === "isPressed" ? false : (v.args.find((a) => a.label === name)?.v ?? NIL);
        if (v instanceof SView) {
          // Circle().path(in: rect) gives a Path (custom Shapes and Canvas use it)
          if (name === "path" && SHAPE_KINDS.has(v.kind)) return new SBuiltin(name, (args) => shapePath(v, rectOf(args[0]?.v) ?? makeRect(0, 0, 0, 0)));
          return new SBuiltin(name, (args) => new SView(v.kind, v.args, [...v.mods, { name, args: args.map((a) => ({ label: a.label ?? null, v: a.v })) }]));
        }
        if (v instanceof SBox) {
          if (name === "wrappedValue") return v.get();
          if (name === "projectedValue") return v;
          return new SBox(() => self.api.getMember(v.get(), name), (nv) => {
            const o = v.get();
            if (o instanceof SObject) self.api.setMember(o, name, nv);
            else { const c = self.api.copyVal(o); self.api.setMember(c, name, nv); v.set(c); }
          });
        }
        if (v instanceof SSym) {
          if (v.path[0] === "__path") {
            if (PATH_METHODS.has(name)) return new SBuiltin(name, (args) => { v.cmds.push([name, args.map((a) => ({ label: a.label ?? null, v: a.v }))]); return undefined; });
            // Path { … }.fill(.teal): the path becomes a view with that modifier
            return new SBuiltin(name, (args) => new SView("__pathview", [{ label: null, v }], [{ name, args: args.map((a) => ({ label: a.label ?? null, v: a.v })) }]));
          }
          if (v.path[0] === "__rect") return rectMember(v, name);
          if (v.path[0] === "__scrollProxy" && name === "scrollTo") return new SBuiltin(name, (args) => {
            const id = self.idKey(args[0]?.v), anchor = symName(args.find((a) => a.label === "anchor")?.v);
            const go = () => {
              const el = [...(self.screen?.querySelectorAll("[data-sid]") ?? [])].find((e) => /** @type {HTMLElement} */ (e).dataset.sid === id);
              el?.scrollIntoView({ block: anchor === "top" ? "start" : anchor === "bottom" ? "end" : anchor === "center" ? "center" : "nearest", behavior: self.pendingAnim ? "smooth" : "auto" });
            };
            requestAnimationFrame(go); // after the redraw this action causes
            return undefined;
          });
          if (v.path[0] === "__gctx") return gctxMember(v, name, self);
          if ((v.path[0] === "CGSize" || v.path[0] === "CGPoint") && v.path[1] === "zero" && v.path.length === 2 && ["width", "height", "x", "y"].includes(name)) return 0;
          if (v.path[0] === "__gesture") {
            const gv = /** @type {any} */ (v);
            // DragGesture().onChanged { … }.onEnded { … }: each call gives a new gesture with that action
            return new SBuiltin(name, (args) => {
              const g = /** @type {any} */ (new SSym(["__gesture"]));
              Object.assign(g, { kind: gv.kind, min: gv.min, count: gv.count, on: { ...gv.on } });
              const f = args.find((a) => a.v instanceof SFunc || a.v instanceof SBuiltin)?.v;
              g.updates = gv.updates ?? [];
              if ((name === "onChanged" || name === "onEnded") && f) g.on[name] = f;
              // .updating($dragOffset) { value, state, transaction in state = value.translation }
              else if (name === "updating" && f && args[0]?.v instanceof SBox) g.updates = [...g.updates, { box: args[0].v, f }];
              else if (name !== "simultaneously" && name !== "exclusively" && name !== "sequenced") self.unsupported.add(`${gv.kind}.${name}`);
              return g;
            });
          }
          if (v.path[0] === "__dragValue") {
            const d = /** @type {any} */ (v);
            switch (name) {
              case "translation": return geoSize(d.dx, d.dy);
              case "location": return point(d.x0 + d.dx, d.y0 + d.dy);
              case "startLocation": return point(d.x0, d.y0);
              case "velocity": return geoSize(d.vx, d.vy);
              case "predictedEndTranslation": return geoSize(d.dx + d.vx / 4, d.dy + d.vy / 4);
              case "predictedEndLocation": return point(d.x0 + d.dx + d.vx / 4, d.y0 + d.dy + d.vy / 4);
              case "time": return dateVal(d.t);
            }
            return undefined;
          }
          if (v.path[0] === "__timeline") return name === "date" ? dateVal(v.t ?? Date.now()) : undefined;
          if ((v.path[0] === "CGPoint" || v.path[0] === "CGSize") && v.args && v.path.length === 1) {
            const f = v.args.find((a) => a.label === name)?.v;
            if (f !== undefined) return f;
          }
          if (v.path[0] === "Date" && v.t !== undefined) return dateMember(v, name);
          if (v.path[0] === "Duration" && v.path.length === 2 && name === "formatted") return new SBuiltin(name, (args) => durationText(v, args[0]?.v));
          if (v.path[0] === "__insets") return { top: v.top ?? 59, bottom: 34 }[name] ?? 0; // an iPhone with a Dynamic Island
          if (v.path[0] === "__geo" && name === "safeAreaInsets") { const ins = new SSym(["__insets"]); ins.top = v.top; return ins; }
          if (v.path[0] === "__geo") return name === "size" ? geoSize(v.w, v.h) : name === "width" ? v.w : name === "height" ? v.h : 0;
          const s = v.args ? new SSym([name]) : new SSym([...v.path, name]);
          if (v.args || (v.path[0] && /^[a-z]/.test(name) && v.base)) s.base = v;
          else if (v.base) s.base = v.base;
          if (v.args) s.base = v;
          return s;
        }
        return undefined;
      },
      call(f, args, node) {
        if (f instanceof SSym) {
          const p = f.path, head = p[0];
          if (p.join(".") === "Binding" && !f.args) {
            const get = args.find((a) => a.label === "get")?.v, set = args.find((a) => a.label === "set")?.v;
            return new SBox(() => self.api.call(get), (nv) => { if (!self.exec(set, [nv])) self.showError(self.error); }); // a crash in set: stops the app and is shown
          }
          if ((p.join(".") === "Binding.constant" || (p.length === 1 && p[0] === "constant" && !f.base)) && !f.args) { const v = args[0]?.v; return new SBox(() => v, () => {}); }
          if (p.length === 1 && !f.args && !f.base && /^[A-Z]/.test(head) && !VALUE_TYPES.has(head)) {
            // a misspelt view (Buttosadsn) is an error, as in Xcode, not an empty box
            // (only Apple-shaped names (…Mark, …Style, …Shape, …Gradient) pass unknown; a missing RowLabel or ProfileView is an error)
            if (!KNOWN_UI.has(head) && !/(Mark|Marks|Style|Shape|Gradient)$/.test(head)) {
              throw new SwiftError(`Cannot find '${head}' in scope`, node);
            }
            return mkView(head, args);
          }
          const s = new SSym(p, args.map((a) => ({ label: a.label ?? null, v: a.v })));
          if (f.base) s.base = f.base;
          return s;
        }
        if (f instanceof SView) return f;
        return undefined;
      },
    };
  }

  // ------------------------------------------------------------------ render
  render() {
    if (!this.api) return { ok: false };
    const keep = this.snapshot();
    // the chosen appearance; a .preferredColorScheme in the app overrides it while drawing
    if (this.dark) this.screen.classList.toggle("dark", !!this.dark());
    let taskError = null; // an error in onAppear / task / onChange stops the app, as on a phone
    let old = null, animNow = null;
    this.timelineMs = null;
    /** @type {Set<string>} */ this.unsupported = new Set(); // views and modifiers this preview cannot show yet
    let geoPass = false;
    for (let pass = 0; pass < 6; pass++) {
      this.tagN = new Map();
      this.canvasDraws = [];
      this.appearNow = new Map();
      this.pending = [];
      this.presented = [];
      this.error = null;
      this.title = null;
      const ctx = this.rootCtx();
      let el, overlays;
      try { el = this.screenRoot(this.rootValue, ctx); overlays = this.drawPresentations(); }
      catch (e) { if (e?.swift) { this.showError(e.swift); return { ok: false, error: e.swift }; } throw e; }
      // an animated change: measure the old screen before it is replaced
      if (!geoPass && this.appEl.querySelector("[data-p]") && (this.pendingAnim || this.loops.size || this.appEl.querySelector("[data-anim]"))) {
        old = animSnapshot(this.appEl);
        if (this.pendingAnim) { animNow = this.pendingAnim; this.pendingAnim = null; }
      }
      const carry = carryAnimations(this.appEl);
      this.appEl.replaceChildren(el, ...overlays);
      carry();
      for (const d of this.canvasDraws) d(); // Canvas content is there in the same frame: no blank flash while a TimelineView ticks
      // a GeometryReader reports the space layout gave it: measure, and draw again if that differs from what it reported
      geoPass = false;
      for (const g of /** @type {NodeListOf<HTMLElement>} */ (this.appEl.querySelectorAll("[data-geo]"))) {
        const w = g.offsetWidth, hh = g.offsetHeight, given = /** @type {any} */ (g).__given;
        if (!w && !hh) continue;
        if (!given || Math.abs(given.w - w) > 0.5 || Math.abs(given.h - hh) > 0.5) { this.geoMeasured.set(g.dataset.geo ?? "", { w, h: hh }); geoPass = true; }
      }
      if (geoPass && pass < 3) continue; // onAppear and friends queue again in the next pass
      // views that left the screen
      for (const [path, f] of this.appeared) if (!this.appearNow.has(path) && f) this.exec(f);
      this.appeared = this.appearNow;
      if (!this.pending.length) break;
      // onAppear / task / onChange ran: draw again with what they changed
      for (const f of this.pending) { f(); if (this.error && !taskError) taskError = this.error; }
      if (taskError) break;
    }
    if (taskError) { this.showError(taskError); return { ok: false, error: taskError }; }
    this.restore(keep);
    this.runAnimations(old, animNow);
    this.scheduleTimeline();
    this.flushLog();
    if (this.error) { this.onStatus({ ok: false, error: this.error }); return { ok: false, error: this.error }; }
    this.onStatus({ ok: true, unsupported: [...this.unsupported] });
    return { ok: true };
  }

  /** Plays the animations for this redraw: implicit .animation(_, value:) first, then withAnimation. */
  runAnimations(old, animNow) {
    if (this.loops.size) resumeLoops(this.appEl, this.loops);
    if (!old) return;
    const done = new Set();
    const redraw = (el, sv) => el.__redraw?.(sv);
    try {
      for (const el of /** @type {NodeListOf<HTMLElement>} */ (this.appEl.querySelectorAll("[data-anim]"))) {
        const was = old.map.get(el.dataset.p);
        if (!was || (el.dataset.animv !== "*" && was.animv === el.dataset.animv)) continue;
        animate(old, this.appEl, el, parseTiming(el.dataset.anim), done, this.loops, redraw);
      }
      if (animNow) animate(old, this.appEl, this.appEl, animNow, done, this.loops, redraw);
    } catch (e) { console.warn("animation", e); }
  }
  /** TimelineView: draw again when its schedule says so. */
  scheduleTimeline() {
    clearTimeout(this.timelineTimer);
    if (!this.timelineMs) return;
    const api = this.api;
    this.timelineTimer = setTimeout(() => { if (this.api === api && this.appEl.isConnected) this.render(); }, Math.max(16, this.timelineMs));
  }
  /** Marks an element with its view path, so the next redraw can find it again. */
  tag(el, path) {
    if (!(el instanceof HTMLElement) || el.dataset.p) return el;
    const n = this.tagN.get(path) ?? 0;
    this.tagN.set(path, n + 1);
    el.dataset.p = n ? `${path}#${n}` : path;
    return el;
  }

  rootCtx() {
    return { path: "r", axis: "v", env: new Map(), dismiss: null, page: null, nav: null, list: false, tint: null, disabled: false };
  }

  /** Runs interpreter code from an event; returns false on error (shown in the status line). */
  exec(f, args = []) {
    const r = this.api.run(() => f.__run ? f.__run() : this.api.call(f, args));
    if (r.error) { this.error = r.error; this.onStatus({ ok: false, error: r.error }); return false; }
    return true;
  }
  act(f, args = []) {
    if (f && !this.exec(f, args)) { this.showError(this.error); return; } // a crash in an action stops the app, as on a phone
    this.render();
  }
  flushLog() {
    const out = this.api?.output;
    if (!out) return;
    if (out.length > (this.logFrom ?? 0)) { this.onLog(out.slice(this.logFrom ?? 0).map((o) => o.text).join("")); this.logFrom = out.length; }
  }

  showError(err) {
    this.appEl.replaceChildren(h("div", { class: "sui-error" }, icon("exclamationmark.triangle", { size: 28 }),
      h("b", { text: err.kind === "runtime" ? "The app crashed" : "Can't build this" }),
      h("span", { text: `${err.line ? `Line ${err.line}: ` : ""}${err.message}` })));
    this.onStatus({ ok: false, error: err });
  }

  // focus, caret and scroll survive a redraw
  snapshot() {
    const a = /** @type {HTMLInputElement} */ (document.activeElement);
    const focus = a && this.appEl.contains(a) ? { k: a.dataset.k, s: a.selectionStart, e: a.selectionEnd } : null;
    const scroll = [...this.appEl.querySelectorAll("[data-sk]")].map((x) => [x.dataset.sk, x.scrollTop, x.scrollLeft]);
    return { focus, scroll };
  }
  restore({ focus, scroll }) {
    for (const [k, t, l] of scroll) { const x = this.appEl.querySelector(`[data-sk="${CSS.escape(k)}"]`); if (x) { x.scrollTop = t; x.scrollLeft = l; } }
    if (focus?.k) {
      const x = /** @type {HTMLInputElement} */ (this.appEl.querySelector(`[data-k="${CSS.escape(focus.k)}"]`));
      if (x) { x.focus({ preventScroll: true }); try { x.setSelectionRange(focus.s, focus.e); } catch { /* not text */ } }
    }
  }

  // ------------------------------------------------------------------ evaluating views
  fail(err) { const e = new Error(err.message); /** @type {any} */ (e).swift = err; throw e; }
  run(f) { const r = this.api.run(f); if (r.error) this.fail(r.error); return r.v; }
  builder(f, args = []) { return f ? this.run(() => this.api.callBuilder(f, args)) : undefined; }

  /** A value from a builder → a flat list of views (groups, nil, arrays and ForEach-less optionals removed). */
  flat(v) {
    if (v === undefined || v === null || v === NIL) return [];
    // a @ViewBuilder content property holds the closure it was given: its views are what it builds
    if (v instanceof SFunc && !v.params?.length) return this.flat(this.builder(v));
    if (v instanceof SOpt) return this.flat(v.v);
    if (v instanceof SView && v.kind === "__group" && !v.mods.length) return v.items.flatMap((x) => this.flat(x));
    if (v instanceof SView && v.kind === "Group" && !v.mods.length) return this.flat(this.builder(arg(v, null, "closure")));
    if (v instanceof SArray) return v.items.flatMap((x) => this.flat(x));
    return [v];
  }

  /** Resolves a user View struct to its body (with @State wired) and an SView to itself. */
  resolve(v, ctx) {
    if (v instanceof SStruct && this.isViewDef(v.def)) {
      const path = `${ctx.path}/${v.def.name}`;
      this.wire(v, path, ctx);
      const body = this.run(() => this.api.getMember(v, "body"));
      return { body, path, name: v.def.name };
    }
    return null;
  }

  /** Puts @State storage, @Environment values and @AppStorage into a view struct before `body` runs. */
  wire(v, path, ctx) {
    const defs = [];
    for (let d = v.def; d; d = d.superDef) defs.push(d);
    for (const d of defs) for (const s of d.stored) {
      const mods = s.node?.mods ?? [];
      const args = s.node?.attrArgs ?? {};
      const raw = v.fields.get(s.name);
      if (raw instanceof SBox) continue;
      if (mods.some((m) => /^@(State|StateObject|SceneStorage|GestureState)$/.test(m))) {
        const key = `${path}#${s.name}`;
        if (!this.store.has(key)) this.store.set(key, { v: raw, initial: raw });
        const cell = this.store.get(key);
        const gesture = mods.includes("@GestureState");
        // an optional @State keeps its Optional wrapper when a plain value is assigned (`status = "Saved"`, then `if let status`)
        const opt = s.type?.k === "opt" || raw === NIL || raw instanceof SOpt;
        const box = new SBox(() => cell.v, (nv) => { cell.v = opt && nv !== NIL && !(nv instanceof SOpt) ? new SOpt(nv) : nv; }, gesture ? "gesture" : "");
        // @GestureState goes back to its first value when the gesture ends
        if (gesture) /** @type {any} */ (box).reset = () => { cell.v = cell.initial; };
        v.fields.set(s.name, box);
      } else if (mods.includes("@FocusState")) {
        const key = `${path}#${s.name}`;
        if (!this.store.has(key)) this.store.set(key, { v: s.type?.k === "opt" ? NIL : false });
        const cell = this.store.get(key);
        v.fields.set(s.name, new SBox(() => cell.v, (nv) => { cell.v = nv; }));
      } else if (mods.includes("@AppStorage")) {
        const k = `webui.appstorage.${String(args["@AppStorage"] ?? s.name).replace(/"/g, "")}`;
        let saved = null;
        try { saved = localStorage.getItem(k); } catch { /* private mode */ }
        let start = raw;
        if (saved !== null) { try { const j = JSON.parse(saved); start = typeof raw === "bigint" ? BigInt(j) : j; } catch { /* keep default */ } }
        const cell = { v: start };
        v.fields.set(s.name, new SBox(() => cell.v, (nv) => { cell.v = nv; try { localStorage.setItem(k, JSON.stringify(typeof nv === "bigint" ? Number(nv) : nv)); } catch { /* full */ } }));
      } else if (mods.includes("@Environment") || mods.includes("@EnvironmentObject")) {
        const a = String(args["@Environment"] ?? "");
        let val = /** @type {any} */ (NIL);
        const kp = /^\\\.(\w+)$/.exec(a)?.[1];
        const envDef = kp ? this.api?.typeDefs.get("EnvironmentValues") : null;
        if (kp && ctx.envKV?.has(kp)) val = ctx.envKV.get(kp);
        else if (kp && envDef && (envDef.computed?.has(kp) || envDef.stored?.some((x) => x.name === kp))) val = this.run(() => this.api.getMember(new SStruct(envDef), kp));
        else if (/dismiss$/.test(a)) val = new SBuiltin("dismiss", () => { ctx.dismiss?.(); return undefined; });
        else if (/colorScheme$/.test(a)) val = new SSym([this.screen.classList.contains("dark") ? "dark" : "light"]);
        else if (/horizontalSizeClass|verticalSizeClass/.test(a)) val = new SSym(["compact"]);
        else if (/isPresented$/.test(a)) val = !!ctx.dismiss;
        else if (/isEnabled$/.test(a)) val = !ctx.disabled;
        else if (/accessibility(ReduceMotion|ReduceTransparency|DifferentiateWithoutColor|InvertColors|VoiceOverEnabled)$|isSearching$|editMode$/.test(a)) val = false;
        else if (/(timeZone|calendar|locale)$/.test(a)) val = new SSym(["current"]);
        else {
          const type = a.replace(/\.self$/, "") || (s.type?.k === "name" ? s.type.name : "");
          val = ctx.env.get(type) ?? NIL;
          if (val === NIL && mods.includes("@EnvironmentObject")) this.fail({ message: `No ObservableObject of type ${type} found: add .environmentObject(…) to a parent view`, line: s.node?.line ?? 0 });
          if (val === NIL && type && /^[A-Z]/.test(type) && !/^\\/.test(a) && s.type?.k !== "opt") this.fail({ message: `No ${type} in the environment: add .environment(${type[0].toLowerCase() + type.slice(1)}) to a parent view`, line: s.node?.line ?? 0 });
        }
        v.fields.set(s.name, val);
      } else if (mods.includes("@Namespace")) v.fields.set(s.name, new SSym(["__namespace", s.name]));
      else if (mods.includes("@Query") && !(raw instanceof SArray)) {
        const key = `${path}#${s.name}`;
        if (!this.store.has(key)) this.store.set(key, { v: new SArray([]) });
        v.fields.set(s.name, this.store.get(key).v);
      }
    }
  }

  // ------------------------------------------------------------------ the screen
  screenRoot(v, ctx) {
    // a NavigationStack, TabView or List at the root fills the screen; anything else sits in the safe area, centred
    const kids = this.flat(v);
    const root = h("div", { class: "sui-root" });
    const box = h("div", { class: "sui-safe" });
    const els = kids.map((k, i) => this.view(k, { ...ctx, path: `${ctx.path}.${i}`, axis: "z" }));
    const full = els.some((e) => e.classList.contains("sui-fullscreen"));
    // a NavigationStack or TabView reached through stacks that fill the screen (a ZStack with a launch overlay, say) also fills it
    const leadsFull = (e) => e.classList.contains("sui-fullscreen") || (e.classList.contains("sui-grow-both") && [...e.children].some(leadsFull));
    if (full) root.append(...els);
    else if (els.some(leadsFull)) { box.classList.add("full"); box.append(...els); root.append(box); }
    else { box.append(...els); root.append(box); }
    return root;
  }

  /** Draws one view value (a user View struct, an SView, a string from a builder…). */
  view(v, ctx) {
    return this.tag(this.viewInner(v, ctx), animKey(v, ctx));
  }
  viewInner(v, ctx) {
    if (v instanceof SStruct && (v.def.protocols?.includes("Shape") || v.def.protocols?.includes("InsettableShape")) && !v.def.computed?.has("body")) return this.customShape(v);
    if (v instanceof SView && v.kind === "__pathview") return this.mods(this.pathView(v.args[0].v, null), v, ctx);
    if (v instanceof SSym && v.path[0] === "__path") return this.pathView(v, null);
    if (v instanceof SStruct && this.isViewDef(v.def)) {
      const r = this.resolve(v, ctx);
      const kids = this.flat(r.body);
      const inner = { ...ctx, path: r.path };
      if (kids.length === 1) return this.view(kids[0], inner);
      return this.stackOf(kids, inner, "v", null, null, "sui-group");
    }
    if (!(v instanceof SView)) {
      if (typeof v === "string") return h("span", { class: "sui-text", text: v });
      if (v instanceof SSym && v.path[0] === "ContentUnavailableView" && v.path[1] === "search") {
        // ContentUnavailableView.search / .search(text: "pizza")
        const q = v.args?.find((x) => x.label === "text")?.v;
        return this.view(new SView("ContentUnavailableView", [{ label: null, v: q ? `No Results for “${str(q, this)}”` : "No Results" }, { label: "systemImage", v: "magnifyingglass" }, { label: "description", v: "Check the spelling or try a new search." }]), ctx);
      }
      if (v instanceof SSym) {
        // Color.gray.frame(width: 200).ignoresSafeArea(): a colour followed by view modifiers
        const mods = [];
        let s = v;
        while (s.base && s.path.length === 1 && s.args && !COLOR_SUFFIX.has(s.path[0])) { mods.unshift({ name: s.path[0], args: s.args }); s = s.base; }
        const last = s.path[s.path.length - 1];
        if (s.args && s.path.length > 1 && !(last in COLORS) && !COLOR_SUFFIX.has(last)) { mods.unshift({ name: last, args: s.args }); s = new SSym(s.path.slice(0, -1)); }
        if (colorOf(s, this)) return this.view(new SView("Color", [{ label: null, v: s }], mods), ctx);
      }
      return h("span", { class: "sui-unknown", text: this.api.describe(v) });
    }
    if (v.kind === "__user") {
      const inner = v.args[0].v;
      const uctx = this.contextMods(v, ctx); // MyView().environment(x), .disabled(), .tint() reach its body
      return this.mods(this.view(inner, uctx), v, uctx);
    }
    // modifiers that change the context for the content (environment, tint, disabled, font…) apply first
    const cctx = this.contextMods(v, ctx);
    const el = this.tag(this.base(v, cctx), animKey(v, ctx));
    return this.mods(el, v, cctx);
  }

  contextMods(v, ctx) {
    let c = ctx;
    for (const m of v.mods) {
      if (m.name === "environment" && m.args.length === 2 && m.args[0].v instanceof SBuiltin && m.args[0].v.name.startsWith("\\")) {
        // .environment(\.key, value): the value @Environment(\.key) reads below
        const kp = m.args[0].v.name.split(".").pop();
        c = { ...c, envKV: new Map(c.envKV ?? []) }; c.envKV.set(kp, m.args[1].v);
      } else if (m.name === "environment" || m.name === "environmentObject") {
        let val = m.args[m.args.length - 1]?.v;
        if (val instanceof SBox) val = val.get();
        if (val instanceof SObject) { c = { ...c, env: new Map(c.env) }; c.env.set(val.def.name, val); }
      } else if (m.name === "disabled") c = { ...c, disabled: c.disabled || truthy(m.args[0]?.v) };
      else if (m.name === "tint" || m.name === "accentColor") c = { ...c, tint: colorOf(m.args[0]?.v, this) };
      else if (m.name === "navigationDestination") this.registerDestination(m, c);
      else if (m.name === "buttonStyle") { const bs = m.args[0]?.v; c = (bs instanceof SStruct || bs instanceof SObject) ? { ...c, buttonStyle: "custom", customStyle: bs } : { ...c, buttonStyle: symName(bs), customStyle: null }; }
      else if (m.name === "pickerStyle") c = { ...c, pickerStyle: symName(m.args[0]?.v) };
      else if (m.name === "textFieldStyle") c = { ...c, fieldStyle: symName(m.args[0]?.v) };
      else if (m.name === "labelsHidden") c = { ...c, labelsHidden: true };
      else if (m.name === "listStyle") c = { ...c, listStyle: symName(m.args[0]?.v) };
      else if (m.name === "toggleStyle") c = { ...c, toggleStyle: symName(m.args[0]?.v) };
      else if (m.name === "labelStyle") c = { ...c, labelStyle: symName(m.args[0]?.v) };
    }
    return c;
  }

  /** a value used as an .id or scrollTo target, as a string to compare */
  idKey(v) { if (v instanceof SOpt) v = v.v; return typeof v === "string" ? `s:${v}` : typeof v === "bigint" || typeof v === "number" ? `n:${Number(v)}` : `d:${this.api?.describe(v) ?? String(v)}`; }

  // ------------------------------------------------------------------ base views
  base(v, ctx) {
    const a = (label, i) => arg(v, label, i);
    const closure = (label) => arg(v, label, "closure");
    switch (v.kind) {
      case "Text": return this.text(v, ctx);
      case "__textcat": {
        // Text + Text: the parts flow as one paragraph, each keeping its own style
        const parts = [];
        const walk = (x) => { if (x instanceof SView && x.kind === "__textcat" && !x.mods.length) x.args.forEach((y) => walk(y.v)); else parts.push(x); };
        walk(v);
        return h("span", { class: "sui-text sui-textcat" }, ...parts.map((x, i) => { const e = this.view(x, { ...ctx, path: `${ctx.path}.t${i}` }); e.style.display = "inline"; return e; }));
      }
      case "Image": return this.image(v, ctx);
      case "Label": {
        // Label { Text("Custom") } icon: { … }: the first trailing closure is the title
        const titleClosure = closure("title") ?? (closure("icon") ? closure(null) : null);
        const title = titleClosure ? this.children(titleClosure, ctx, "h") : [h("span", { class: "sui-text", text: str(a(null, 0), this) })];
        const ic = a("systemImage") !== undefined ? h("span", { class: "sui-icon sui-label-icon" }, sfIcon(str(a("systemImage"), this))) : closure("icon") ? this.children(closure("icon"), ctx, "h")[0] : null;
        // inside ContentUnavailableView: a large icon over a bold title
        if (ctx.labelStyle === "unavailable") return h("div", { class: "sui-vstack", style: { alignItems: "center", gap: "10px" } }, a("systemImage") !== undefined ? h("span", { class: "sui-icon", style: { color: "var(--label-2)" } }, sfIcon(str(a("systemImage"), this), 52)) : ic, h("b", {}, ...title));
        if (ctx.labelStyle === "iconOnly") return ic ?? h("span");
        if (ctx.labelStyle === "titleOnly") return h("span", { class: "sui-hstack", style: { gap: "8px" } }, ...title);
        return h("span", { class: "sui-label" }, ic, ...title);
      }
      case "VStack": case "LazyVStack": {
        // LazyVStack(pinnedViews: [.sectionHeaders]): its sections' headers stick to the top while their rows scroll
        const pins = a("pinnedViews"), pinned = pins instanceof SArray && pins.items.some((p) => symName(p) === "sectionHeaders");
        return this.stackOf(this.flat(this.builder(closure(null) ?? closure("content"))), pinned ? { ...ctx, pinHeaders: true } : ctx, "v", a("alignment"), a("spacing"));
      }
      case "HStack": case "LazyHStack": return this.stackOf(this.flat(this.builder(closure(null) ?? closure("content"))), ctx, "h", a("alignment"), a("spacing"));
      case "ZStack": return this.stackOf(this.flat(this.builder(closure(null) ?? closure("content"))), ctx, "z", a("alignment"), null);
      case "AnyView": { const inner = this.flat(a(null, 0)); return inner.length === 1 ? this.view(inner[0], ctx) : this.stackOf(inner, ctx, "v"); }
      case "GroupBox": {
        // a rounded, filled box; its title (a string or a label: closure) above the content
        const t = a(null, 0), lf = closure("label");
        const title = typeof t === "string" ? [h("div", { class: "sui-text sui-groupbox-title", text: t })] : lf ? this.children(lf, ctx, "h") : [];
        const body = this.stackOf(this.flat(this.builder(closure(null) ?? closure("content"))), ctx, "v", a("alignment") ?? new SSym(["leading"]));
        return h("div", { class: "sui-groupbox sui-grow-w" }, title.length ? h("div", { class: "sui-groupbox-head" }, ...title) : null, body);
      }
      case "ScrollViewReader": {
        // the content gets a proxy whose scrollTo(id) scrolls the view marked .id(id) into sight
        const proxy = new SSym(["__scrollProxy"]);
        const kids = this.flat(this.builder(closure(null), [proxy]));
        return kids.length === 1 ? this.view(kids[0], ctx) : this.stackOf(kids, ctx, "v", null, null, "sui-group");
      }
      case "Group": return this.stackOf(this.flat(this.builder(closure(null))), ctx, ctx.axis === "h" ? "h" : "v", null, null, "sui-group");
      case "Spacer": { const min = num(a("minLength")); const el = h("div", { class: "sui-spacer" }); if (min !== null) el.style.setProperty("--min", `${min}px`); return el; }
      case "Divider": return h("div", { class: "sui-divider" });
      case "EmptyView": return h("span", { class: "sui-empty" });
      case "Color": case "Rectangle": case "RoundedRectangle": case "Circle": case "Capsule": case "Ellipse": case "UnevenRoundedRectangle":
        return this.shape(v, ctx);
      case "LinearGradient": case "RadialGradient": case "AngularGradient": case "EllipticalGradient": {
        const el = h("div", { class: "sui-shape sui-grow-both" });
        el.style.background = gradientCss(v, this);
        return el;
      }
      case "ScrollView": return this.scrollView(v, ctx);
      case "List": case "Form": return this.list(v, ctx);
      case "Section": {
        // outside a List or Form: the header, the content and the footer, one above the other
        const inner = { ...ctx, pinHeaders: false };
        const part = (label) => { const f = closure(label); return f ? this.flat(this.builder(f)).map((k, i) => this.view(k, { ...inner, path: `${ctx.path}.${label}${i}` })) : []; };
        const title = a(null, 0);
        const head = typeof title === "string" ? [h("div", { class: "sui-text", text: title })] : part("header");
        const body = this.stackOf(this.flat(this.builder(closure(null) ?? closure("content"))), inner, "v");
        const foot = part("footer");
        if (!head.length && !foot.length) return body;
        const headEl = head.length ? h("div", { class: `sui-section-plain-head${ctx.pinHeaders ? " pinned" : ""}` }, ...head) : null;
        return h("div", { class: "sui-vstack sui-section-plain" }, headEl, body, ...foot);
      }
      case "ForEach": return this.stackOf(this.forEach(v, ctx).map((x) => x.el), ctx, ctx.axis === "h" ? "h" : "v", null, null, "sui-group sui-foreach", true);
      case "NavigationStack": case "NavigationView": case "NavigationSplitView": return this.navStack(v, ctx);
      case "NavigationLink": return this.navLink(v, ctx);
      case "TabView": return this.tabView(v, ctx);
      case "Button": case "EditButton": case "ShareLink": case "PasteButton": return this.button(v, ctx);
      case "Link": {
        const el = h("a", { class: "sui-link", href: urlOf(a("destination")), target: "_blank", rel: "noopener" }, str(a(null, 0), this));
        return el;
      }
      case "Menu": return this.menu(v, ctx);
      case "Toggle": return this.toggle(v, ctx);
      case "TextField": case "SecureField": return this.textField(v, ctx);
      case "TextEditor": {
        const b = a("text");
        const el = h("textarea", { class: "sui-editor", "data-k": ctx.path, value: str(b?.get(), this) });
        el.value = str(b?.get(), this);
        el.oninput = () => { b?.set(el.value); this.render(); };
        return el;
      }
      case "Stepper": return this.stepper(v, ctx);
      case "Slider": return this.slider(v, ctx);
      case "Picker": return this.picker(v, ctx);
      case "DatePicker": return this.datePicker(v, ctx);
      case "ColorPicker": {
        const b = a("selection");
        const input = h("input", { type: "color", class: "sui-color", value: "#007aff", oninput: () => { b?.set(new SSym(["__hex"], [{ label: null, v: input.value }])); this.render(); } });
        return h("label", { class: "sui-control" }, h("span", { class: "sui-text grow", text: str(a(null, 0), this) }), input);
      }
      case "ProgressView": {
        const val = a("value");
        if (val === undefined) return h("span", { class: "sui-spinner-wrap" }, h("span", { class: "sui-spinner" }), a(null, 0) !== undefined ? h("span", { class: "sui-text", text: str(a(null, 0), this) }) : null);
        const total = num(a("total")) ?? 1;
        const label = typeof a(null, 0) === "string" ? h("span", { class: "sui-text", text: a(null, 0) }) : null;
        return h("div", { class: "sui-progress sui-grow-w" }, label, h("div", { class: "progress" }, h("i", { style: { width: `${Math.max(0, Math.min(1, (num(val) ?? 0) / total)) * 100}%` } })));
      }
      case "Gauge": {
        // Gauge(value:in:) { label } currentValueLabel: { … } minimumValueLabel: { … } maximumValueLabel: { … }
        const val = num(a("value")) ?? 0, r = a("in");
        const [lo, hi] = r instanceof SRange ? [Number(r.lo), Number(r.hi)] : [0, 1];
        const frac = Math.max(0, Math.min(1, (val - lo) / (hi - lo || 1)));
        const part = (label) => { const f = closure(label); if (!f) return null; const e = this.stackOf(this.flat(this.builder(f)), { ...ctx, path: `${ctx.path}.${label ?? "label"}` }, "h"); e.classList.add("sui-gauge-part"); return e; };
        const style = symName(v.mods.find((m) => m.name === "gaugeStyle")?.args[0]?.v) ?? "";
        const label = part(null) ?? part("label"), current = part("currentValueLabel"), min = part("minimumValueLabel"), max = part("maximumValueLabel");
        if (/Circular/i.test(style)) {
          // a ring: an open arc for .accessoryCircular, a closed one for .accessoryCircularCapacity
          const open = !/Capacity/.test(style), span = open ? 270 : 360, start = open ? 225 : 0;
          const ring = h("div", { class: "sui-gauge-ring" }, h("div", { class: "sui-gauge-arc", style: { background: `conic-gradient(from ${start}deg, var(--tint) 0deg ${frac * span}deg, var(--fill-ios) ${frac * span}deg ${span}deg, transparent ${span}deg)` } }),
            h("div", { class: "sui-gauge-center" }, current ?? label));
          if (open && (min || max)) ring.append(h("div", { class: "sui-gauge-ends" }, min ?? h("span"), max ?? h("span")));
          return ring;
        }
        const top = label || current ? h("div", { class: "sui-hstack sui-gauge-top" }, label ?? h("span"), h("div", { class: "sui-spacer" }), current) : null;
        const bar = h("div", { class: "progress" }, h("i", { style: { width: `${frac * 100}%` } }));
        const ends = min || max ? h("div", { class: "sui-hstack sui-gauge-top" }, min ?? h("span"), h("div", { class: "sui-spacer" }), max) : null;
        return h("div", { class: "sui-progress sui-grow-w" }, top, bar, ends);
      }
      case "DisclosureGroup": {
        const b = a("isExpanded");
        const labelFn = closure("label");
        const key = `${ctx.path}`;
        const open = b ? truthy(b.get()) : !!this.sel.get(key);
        const head = h("button", { class: "sui-disclosure", onclick: () => { if (b) b.set(!open); else this.sel.set(key, !open); this.render(); } },
          labelFn ? (() => { const l = this.stackOf(this.flat(this.builder(labelFn)), ctx, "h"); l.classList.add("grow"); return l; })() : h("span", { class: "sui-text grow", text: str(a(null, 0), this) }), h("span", { class: `sui-chev${open ? " open" : ""}` }, icon("chevron.right", { size: 14, weight: 2.6 })));
        const body = open ? this.stackOf(this.flat(this.builder(closure(null) ?? closure("content"))), ctx, "v", new SSym(["leading"]), null) : null;
        return h("div", { class: "sui-vstack sui-grow-w", style: { alignItems: "stretch" } }, head, body);
      }
      case "OutlineGroup": {
        // OutlineGroup(data, children: \.children) { item in … }: a tree; rows with children fold open like DisclosureGroup
        const kp = a("children"), fn = closure(null) ?? closure("content");
        const root = a(null, 0);
        const rows = (items, path, depth) => (items instanceof SArray ? items.items : [items]).map((item, i) => {
          const key = `${ctx.path}/og${path}.${i}`;
          let kids = kp ? this.api.call(kp, [item]) : null;
          if (kids instanceof SOpt) kids = kids.v;
          const label = this.stackOf(this.flat(this.builder(fn, [item])), ctx, "h");
          label.classList.add("grow");
          const pad = { paddingLeft: `${depth * 20}px` };
          if (!(kids instanceof SArray) || !kids.items.length) return h("div", { class: "sui-hstack sui-grow-w", style: pad }, label);
          const open = !!this.sel.get(key);
          const head = h("button", { class: "sui-disclosure", style: pad, onclick: () => { this.sel.set(key, !open); this.render(); } },
            label, h("span", { class: `sui-chev${open ? " open" : ""}` }, icon("chevron.right", { size: 14, weight: 2.6 })));
          return h("div", { class: "sui-vstack sui-grow-w", style: { alignItems: "stretch" } }, head, ...(open ? rows(kids, `${path}.${i}`, depth + 1) : []));
        });
        return h("div", { class: "sui-vstack sui-grow-w", style: { alignItems: "stretch", gap: "8px" } }, ...rows(root, "", 0));
      }
      case "LazyVGrid": case "LazyHGrid": case "Grid": return this.grid(v, ctx);
      case "ViewThatFits": {
        // every child is laid out at its natural size, then the first that fits the space is kept
        const axes = symName(a("in", 0)) ?? "both";
        const kids = this.flat(this.builder(closure(null) ?? closure("content"))).map((k, i) => this.view(k, { ...ctx, path: `${ctx.path}.vtf${i}` }));
        kids.forEach((k) => { k.style.gridArea = "1 / 1"; k.style.width = "max-content"; k.style.visibility = "hidden"; });
        const el = h("div", { class: "sui-vtf sui-grow-w" }, ...kids);
        const pick = () => {
          if (!el.isConnected) return;
          const W = el.clientWidth + 0.5, H = el.parentElement?.clientHeight ?? Infinity;
          let chosen = kids.findIndex((k) => (axes === "vertical" || k.offsetWidth <= W) && (axes === "horizontal" || k.offsetHeight <= H + 0.5));
          if (chosen < 0) chosen = kids.length - 1;
          kids.forEach((k, i) => { if (i === chosen) { k.style.width = ""; k.style.visibility = ""; } else k.style.display = "none"; });
        };
        requestAnimationFrame(pick);
        return el;
      }
      case "GridRow": return this.stackOf(this.flat(this.builder(closure(null))), ctx, "h");
      case "GeometryReader": {
        // the screen's size less its safe area; in a NavigationStack page the bar (44 pt) is part of the top inset
        const sw = this.screen?.clientWidth || 393, sh = this.screen?.clientHeight || 852;
        const top = this.screen?.classList.contains("no-island") ? 20 : 59, bar = ctx.page && !ctx.page.hidden ? 44 : 0;
        const geo = new SSym(["__geo"]); geo.w = sw; geo.h = sh - top - bar - 34; geo.top = top + bar;
        // its own .frame(width:height:) is the size it is offered (the first frame, before padding grows it)
        for (const m of v.mods ?? []) {
          if (/^(padding|safeAreaPadding)$/.test(m.name)) break;
          if (m.name !== "frame") continue;
          const fx = (l) => { const x = m.args.find((y) => y.label === l)?.v; return x === undefined || x === NIL || isInf(x) ? null : num(x); };
          const fw = fx("width"), fh = fx("height");
          if (fw !== null) geo.w = fw;
          if (fh !== null) geo.h = fh;
          break;
        }
        const seen = this.geoMeasured.get(ctx.path);
        if (seen) { geo.w = seen.w; geo.h = seen.h; }
        const el = this.stackOf(this.flat(this.builder(closure(null), [geo])), ctx, "z", new SSym(["topLeading"]));
        el.classList.add("sui-grow-both");
        el.dataset.geo = ctx.path;
        /** @type {any} */ (el).__given = { w: geo.w, h: geo.h };
        return el;
      }
      case "ContentUnavailableView": {
        const desc = a("description");
        // ContentUnavailableView { Label(…) } description: { Text(…) } actions: { Button(…) }
        if (closure(null) || closure("label")) {
          const part = (f, axis) => (f instanceof SFunc ? this.stackOf(this.flat(this.builder(f)), { ...ctx, labelStyle: "unavailable" }, axis) : null);
          const lab = part(closure(null) ?? closure("label"), "v");
          lab.classList.add("sui-unavailable-title");
          const d = part(desc, "v");
          d?.classList.add("sui-unavailable-desc");
          return h("div", { class: "sui-unavailable sui-grow-both" }, lab, d, part(closure("actions"), "v"));
        }
        return h("div", { class: "sui-unavailable sui-grow-both" },
          a("systemImage") !== undefined ? h("span", { class: "sui-icon", style: { fontSize: "48px", color: "var(--label-2)" } }, sfIcon(str(a("systemImage"), this), 52)) : null,
          h("b", { text: str(a(null, 0), this) }),
          desc !== undefined ? (desc instanceof SView ? this.view(desc, ctx) : h("span", { text: str(desc, this) })) : null);
      }
      case "LabeledContent": {
        const value = a("value") ?? a(null, 1);
        const right = closure(null) ? this.children(closure(null), ctx, "h") : [h("span", { class: "sui-text sui-secondary", text: str(value, this) })];
        return h("div", { class: "sui-control" }, h("span", { class: "sui-text grow", text: str(a(null, 0), this) }), ...right);
      }
      case "AsyncImage": {
        const url = urlOf(a("url") ?? a(null, 0));
        const img = h("img", { class: "sui-img", src: url, alt: "" });
        return img;
      }
      case "Chart": return this.chart(v, ctx);
      case "Map": return h("div", { class: "sui-map sui-grow-both" }, sfIcon("map", 40), h("span", { text: "Map" }));
      case "Canvas": return this.canvasView(v, ctx);
      case "TimelineView": {
        // TimelineView(.animation) { timeline in … }: redrawn on its schedule with timeline.date
        const sched = a(null, 0);
        const kind = sched instanceof SSym ? sched.path[sched.path.length - 1] : "animation";
        const by = num(sched instanceof SSym ? sched.args?.find((x) => x.label === "by" || x.label === "minimumInterval")?.v : null);
        const ms = kind === "periodic" ? (by ?? 1) * 1000 : kind === "everyMinute" ? 60000 - (Date.now() % 60000) : kind === "explicit" ? null : by ? by * 1000 : 33;
        if (ms) this.timelineMs = Math.min(this.timelineMs ?? Infinity, ms);
        const tl = new SSym(["__timeline"]); tl.t = Date.now();
        return this.stackOf(this.flat(this.builder(closure(null) ?? closure("content"), [tl])), ctx, "z");
      }
      case "SpriteView": case "VideoPlayer":
        this.unsupported.add(v.kind);
        return h("div", { class: "sui-placeholder" }, h("span", { text: `${v.kind} is drawn on a real iPhone only` }));
      case "WindowGroup": case "Window": case "Scene":
        return this.stackOf(this.flat(this.builder(closure(null))), ctx, "z");
      case "ToolbarItem": case "ToolbarItemGroup": return this.stackOf(this.flat(this.builder(closure(null) ?? closure("content"))), ctx, "h");
      case "Tab": return this.stackOf(this.flat(this.builder(closure(null) ?? closure("content"))), ctx, "v");
      default: {
        // an unknown view: draw what it contains, so the screen still shows, and say it is not supported yet
        this.unsupported.add(v.kind);
        const c = closure(null) ?? closure("content");
        if (c) return this.stackOf(this.flat(this.builder(c)), ctx, "v");
        return h("span", { class: "sui-unknown", text: v.kind });
      }
    }
  }

  children(f, ctx, axis, args = []) {
    return this.flat(this.builder(f, args)).map((k, i) => this.view(k, { ...ctx, path: `${ctx.path}.${i}`, axis }));
  }

  stackOf(kids, ctx, axis, alignment, spacing, extraClass = "", already = false) {
    const el = h("div", { class: `sui-${axis === "v" ? "vstack" : axis === "h" ? "hstack" : "zstack"}${extraClass ? " " + extraClass : ""}` });
    const al = symName(alignment);
    if (axis === "v") el.style.alignItems = ALIGN[al] ?? "center";
    if (axis === "h") el.style.alignItems = ALIGN[al] ?? "center";
    if (axis === "z") {
      const [y, x] = zAlign(al);
      el.style.placeItems = `${y} ${x}`;
    }
    const gap = num(spacing);
    if (gap !== null) el.style.gap = `${gap}px`;
    const els = already ? kids : kids.map((k, i) => this.view(k, { ...ctx, path: `${ctx.path}.${i}`, axis }));
    for (const c of els) el.append(c);
    this.sizeFromChildren(el, els, axis);
    return el;
  }

  /** A stack grows along an axis when a child does (a Spacer in a VStack makes it as tall as it can be). */
  sizeFromChildren(el, els, axis) {
    let w = false, hh = false;
    for (const c of els) {
      const cw = c.classList.contains("sui-grow-w") || c.classList.contains("sui-grow-both");
      const ch = c.classList.contains("sui-grow-h") || c.classList.contains("sui-grow-both");
      if (c.classList.contains("sui-spacer")) { if (axis === "v") hh = true; else if (axis === "h") w = true; continue; }
      if (c.classList.contains("sui-divider")) { if (axis === "v") w = true; continue; }
      w ||= cw; hh ||= ch;
    }
    if (w && hh) el.classList.add("sui-grow-both"); else if (w) el.classList.add("sui-grow-w"); else if (hh) el.classList.add("sui-grow-h");
  }

  text(v, ctx) {
    let t = arg(v, null, 0);
    const fmt = arg(v, "format");
    let s;
    if (t instanceof SSym && t.path[0] === "Date") s = dateFormat(t, arg(v, "style") ?? fmt);
    else if (fmt !== undefined && (typeof t === "bigint" || typeof t === "number")) s = numberFormat(t, fmt);
    else if (arg(v, "verbatim") !== undefined) s = str(arg(v, "verbatim"), this);
    else s = str(t, this);
    const el = h("span", { class: "sui-text" });
    // Markdown in a text literal: **bold**, *italic*, `code`, ~~struck~~, [link](url); Text(verbatim:) shows it as typed
    if (arg(v, "verbatim") === undefined && /[*_`~[]/.test(s)) el.append(...markdown(s));
    else el.textContent = s;
    return el;
  }

  image(v, ctx) {
    const sys = arg(v, "systemName");
    if (sys !== undefined) return h("span", { class: "sui-icon" }, sfIcon(str(sys, this)));
    const name = str(arg(v, null, 0), this);
    const url = this.images(name);
    if (url) {
      // an image from the project's asset catalog: resizable fills its frame (scaledToFit / scaledToFill keep its shape)
      const resizable = v.mods?.some((m) => m.name === "resizable");
      const fill = v.mods?.some((m) => m.name === "scaledToFill" || (m.name === "aspectRatio" && m.args.some((x) => symName(x.v) === "fill")));
      const fit = v.mods?.some((m) => m.name === "scaledToFit" || m.name === "aspectRatio");
      const img = h("img", { class: `sui-img${resizable ? " sui-img-resizable" : ""}`, src: url, alt: "", draggable: "false" });
      if (resizable) img.style.objectFit = fill ? "cover" : fit ? "contain" : "fill";
      return img;
    }
    // artwork from the asset catalog (resizable, sized by a frame) isn't in the browser: keep its space, draw nothing
    if (v.mods?.some((m) => m.name === "resizable")) return h("span", { class: "sui-image sui-image-missing", title: `Image "${name}" (not in this preview)` });
    return h("span", { class: "sui-image", title: name }, sfIcon("photo", 28), h("small", { text: name }));
  }

  /** A Path drawn as SVG in its frame. pathOf(w, h) gives the path for that size (custom Shapes). */
  pathView(path, pathOf) {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "sui-path-svg");
    const pe = document.createElementNS(svgNS, "path");
    pe.setAttribute("fill", "currentColor");
    svg.append(pe);
    const el = h("div", { class: "sui-shape sui-grow-both sui-path" }, svg);
    el.dataset.shape = "Path";
    el.__svgPath = pe;
    const draw = (pp) => { if (pp?.cmds) pe.setAttribute("d", pathD(pp.cmds)); };
    if (path) draw(path);
    if (pathOf) {
      // the size is known only after layout, so the path is drawn once the frame settles
      let lastW = -1, lastH = -1;
      const go = () => {
        if (!el.isConnected) return;
        const w = el.clientWidth, hh = el.clientHeight;
        if (w === lastW && hh === lastH) return;
        lastW = w; lastH = hh;
        try { draw(pathOf(w, hh)); } catch (e) { pe.setAttribute("d", ""); el.dataset.err = String(e?.message ?? e); }
      };
      this.canvasDraws.push(go); // drawn as soon as the screen is in place, so a redraw never shows it blank
      requestAnimationFrame(go);
      /** @type {any} */ (el).__redrawNow = () => { lastW = -1; go(); };
      if (typeof ResizeObserver !== "undefined") { const ro = new ResizeObserver(() => { if (!el.isConnected) { ro.disconnect(); return; } go(); }); requestAnimationFrame(() => ro.observe(el)); }
    }
    return el;
  }
  /** struct Triangle: Shape { func path(in rect: CGRect) -> Path { … } } */
  customShape(v) {
    const api = this.api;
    let cur = v;
    const el = this.pathView(null, (w, hh) => api.invoke(cur, "path", [{ label: "in", v: makeRect(0, 0, w, hh) }]));
    /** @type {any} */ (el).__shape = v;
    /** @type {any} */ (el).__redraw = (sv) => { cur = sv; /** @type {any} */ (el).__redrawNow?.(); };
    return el;
  }

  /** Canvas { context, size in … }: drawn with the 2D canvas through a GraphicsContext stand-in. */
  canvasView(v, ctx) {
    const fn = arg(v, "renderer") ?? arg(v, null, "closure");
    const cv = h("canvas", { class: "sui-canvas" });
    const el = h("div", { class: "sui-canvas-host sui-grow-both" }, cv);
    const api = this.api;
    let lastW = -1, lastH = -1;
    const draw = () => {
      if (!el.isConnected || !(fn instanceof SFunc)) return;
      const w = el.clientWidth, hh = el.clientHeight;
      if (w === lastW && hh === lastH) return;
      lastW = w; lastH = hh;
      const dpr = 2;
      cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(hh * dpr));
      cv.style.width = w + "px"; cv.style.height = hh + "px";
      const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = new SSym(["__gctx"]); g.gx = { c, el, live: this };
      try { api.call(fn, [g, geoSize(w, hh)]); delete el.dataset.err; } catch (e) { el.dataset.err = String(e?.message ?? e); }
    };
    this.canvasDraws.push(draw);
    requestAnimationFrame(draw);
    if (typeof ResizeObserver !== "undefined") { const ro = new ResizeObserver(() => { if (!el.isConnected) { ro.disconnect(); return; } draw(); }); requestAnimationFrame(() => ro.observe(el)); }
    return el;
  }

  shape(v, ctx) {
    const el = h("div", { class: "sui-shape sui-grow-both" });
    if (v.kind === "Color") el.style.background = colorOf(v, this) ?? "var(--label)";
    else el.style.background = "var(--label)";
    if (v.kind === "Circle") { el.style.borderRadius = "50%"; el.style.clipPath = "circle(closest-side)"; el.classList.add("sui-circle"); }
    if (v.kind === "Capsule") el.style.borderRadius = "9999px";
    if (v.kind === "Ellipse") el.style.borderRadius = "50%";
    if (v.kind === "RoundedRectangle") el.style.borderRadius = `${num(arg(v, "cornerRadius")) ?? 10}px`;
    if (v.kind === "UnevenRoundedRectangle") {
      const r = (k) => `${num(arg(v, k)) ?? 0}px`;
      el.style.borderRadius = `${r("topLeadingRadius")} ${r("topTrailingRadius")} ${r("bottomTrailingRadius")} ${r("bottomLeadingRadius")}`;
    }
    el.dataset.shape = v.kind;
    return el;
  }

  scrollView(v, ctx) {
    const horizontal = symName(arg(v, null, 0)) === "horizontal";
    const kids = this.flat(this.builder(arg(v, null, "closure")));
    const inner = this.stackOf(kids, ctx, horizontal ? "h" : "v", null, null);
    inner.classList.add("sui-scroll-content");
    const el = h("div", { class: `sui-scroll ${horizontal ? "x" : "y"} sui-grow-both`, "data-sk": ctx.path }, inner);
    if (!horizontal) el.classList.add("sui-fullscreen-able");
    return el;
  }

  // ------------------------------------------------------------------ List / Form / ForEach
  forEach(v, ctx, onSections = null) {
    const data = arg(v, null, 0);
    const idArg = arg(v, "id");
    const f = arg(v, null, "closure") ?? arg(v, "content");
    const out = [];
    const bindingParam = f instanceof SFunc && f.params?.[0]?.name?.startsWith("$");
    let items = [], boxes = null;
    if (data instanceof SBox) { // ForEach($items) { $item in … }
      const arr = data.get();
      items = arr instanceof SArray ? arr.items : [];
      boxes = items.map((_, i) => new SBox(() => data.get().items[i], (nv) => { data.get().items[i] = nv; }));
    } else items = listOf(data, this);
    const onDelete = v.mods.find((m) => m.name === "onDelete")?.args[0]?.v;
    const onMove = v.mods.find((m) => m.name === "onMove")?.args[0]?.v;
    items.forEach((item, i) => {
      let id = i;
      try {
        if (idArg !== undefined) id = this.api.describe(this.run(() => this.api.call(idArg, [item])));
        else if ((item instanceof SStruct || item instanceof SObject) && item.fields?.has("id")) id = this.api.describe(this.run(() => this.api.getMember(item, "id")));
        else id = this.api.describe(item);
      } catch { id = i; }
      const arg0 = bindingParam && boxes ? boxes[i] : item;
      const kids = this.flat(this.builder(f, [arg0]));
      const path = `${ctx.path}[${id}]`;
      // ForEach(groups) { g in Section { … } }: inside a List each Section is a section of its own, not a row
      if (onSections && kids.some((k) => k instanceof SView && k.kind === "Section")) { onSections(kids, path); return; }
      kids.forEach((k, j) => {
        const el = this.view(k, { ...ctx, path: `${path}.${j}` });
        out.push({ el, item, index: i, onDelete, onMove, tagValue: idArg !== undefined || item instanceof SStruct ? this.tagFromId(item, idArg) : item });
      });
    });
    return out;
  }
  tagFromId(item, idArg) {
    try { return idArg !== undefined ? this.run(() => this.api.call(idArg, [item])) : this.run(() => this.api.getMember(item, "id")); } catch { return item; }
  }

  /** List and Form: rows in inset-grouped cards (or plain rows), Section headers and footers, swipe to delete. */
  list(v, ctx) {
    const form = v.kind === "Form";
    const style = ctx.listStyle ?? (form ? "grouped" : "insetGrouped");
    const plain = style === "plain";
    const lctx = { ...ctx, list: true, axis: "h" };
    const sections = [];
    let loose = null;
    const addRow = (row) => { if (!loose) { loose = { header: null, footer: null, rows: [] }; sections.push(loose); } loose.rows.push(row); };
    const data = arg(v, null, 0);
    const content = arg(v, null, "closure");
    if (ctx.splitDetail && ctx.nav) {
      const sb = arg(v, "selection");
      if (sb instanceof SBox && !ctx.nav.flags.some((x) => x.key === "split")) ctx.nav.flags.push({ key: "split", box: sb, content: ctx.splitDetail, item: true });
    }
    const walk = (vals, c) => {
      vals.forEach((k, i) => {
        const p = `${c.path}.${i}`;
        if (k instanceof SView && k.kind === "Section" && !k.mods.length) {
          loose = null;
          const header = arg(k, "header") ?? (typeof arg(k, null, 0) === "string" ? arg(k, null, 0) : undefined);
          const footer = arg(k, "footer");
          const sec = { header, footer, rows: [], path: p };
          sections.push(sec);
          const saved = loose; loose = sec;
          walk(this.flat(this.builder(arg(k, null, "closure") ?? arg(k, "content"))), { ...c, path: p });
          loose = saved === sec ? null : null;
          return;
        }
        if (k instanceof SView && k.kind === "ForEach") {
          for (const r of this.forEach(k, { ...lctx, path: p }, (kids, path) => walk(kids, { ...c, path }))) addRow(r);
          return;
        }
        if (k instanceof SView && (k.kind === "Group" || k.kind === "__group") && !k.mods.length) { walk(this.flat(k.kind === "Group" ? this.builder(arg(k, null, "closure")) : k), { ...c, path: p }); return; }
        addRow({ el: this.view(k, { ...lctx, path: p }) });
      });
    };
    if (data !== undefined && !(data instanceof SFunc)) {
      // List(items) { item in … }
      const fe = new SView("ForEach", [{ label: null, v: data }, ...(arg(v, "id") !== undefined ? [{ label: "id", v: arg(v, "id") }] : []), { label: null, v: content }]);
      walk([fe], { ...ctx, path: `${ctx.path}.L` });
    } else walk(this.flat(this.builder(content)), ctx);

    // List(selection:): tapping a row selects its id (or its .tag)
    const selBox = arg(v, "selection") instanceof SBox ? /** @type {SBox} */ (arg(v, "selection")) : null;
    const el = h("div", { class: `sui-list ${plain ? "plain" : "grouped"} sui-grow-both`, "data-sk": ctx.path });
    for (const s of sections) {
      const sec = h("div", { class: "sui-section" });
      if (s.header !== undefined && s.header !== null) sec.append(h("div", { class: "section-header" }, ...this.headerEls(s.header, { ...ctx, path: `${s.path}.h` })));
      const cells = h("div", { class: plain ? "sui-plain-rows" : "cells" });
      for (const r of s.rows) cells.append(this.row(r, ctx, selBox));
      if (s.rows.length) sec.append(cells);
      if (s.footer !== undefined && s.footer !== null) sec.append(h("div", { class: "section-footer" }, ...this.headerEls(s.footer, { ...ctx, path: `${s.path}.f` })));
      el.append(sec);
    }
    return el;
  }

  row(r, ctx, selBox = null) {
    const c = r.el;
    const row = h("div", { class: "row sui-row" }, c);
    const value = r.tagValue !== undefined ? r.tagValue : c.__tag;
    if (selBox && value !== undefined && !(selBox.get() instanceof SSet)) {
      const cur = selBox.get(), now = cur instanceof SOpt ? cur.v : cur;
      if (now !== NIL && now !== undefined && str(now, this) === str(value, this)) row.classList.add("sui-selected");
      row.classList.add("tappable");
      row.addEventListener("click", (e) => { if (/** @type {HTMLElement} */ (e.target).closest("button, input, a")) return; selBox.set(value); this.render(); });
    }
    if (c.classList.contains("sui-navlink") || c.classList.contains("sui-button") || c.classList.contains("sui-menu")) {
      row.classList.add("tappable");
      row.onclick = (e) => { if (e.target === row) c.click(); };
    }
    const swipe = [];
    if (r.onDelete) swipe.push({ label: "Delete", role: "destructive", run: () => this.act(r.onDelete, [new SArray([BigInt(r.index)])]) });
    const sa = c.__swipe;
    if (sa) swipe.unshift(...sa);
    if (swipe.length) this.swipeable(row, swipe);
    if (c.__rowBg) row.style.background = c.__rowBg;
    if (c.__noSeparator) row.classList.add("sui-nosep");
    return row;
  }

  /** A Section header or footer: a string, a view, or a `header: { … }` closure. */
  headerEls(v, ctx) {
    if (v instanceof SFunc || v instanceof SBuiltin) return this.children(v, ctx, "h");
    if (v instanceof SView || v instanceof SStruct) return [this.view(v, ctx)];
    return [str(v, this)];
  }

  swipeable(row, actions) {
    const tray = h("div", { class: "sui-swipe-tray" }, actions.map((a) => h("button", { class: `sui-swipe-btn ${a.role ?? ""}`, style: a.tint ? { background: a.tint } : null, onclick: (e) => { e.stopPropagation(); a.run(); } }, a.label)));
    row.append(tray);
    row.classList.add("sui-swipeable");
    let x0 = null, dx = 0, open = false;
    const set = (x) => { row.style.setProperty("--dx", `${x}px`); };
    row.addEventListener("pointerdown", (e) => { if (/** @type {HTMLElement} */ (e.target).closest(".sui-swipe-btn")) return; x0 = e.clientX; dx = 0; });
    row.addEventListener("pointermove", (e) => { if (x0 === null) return; dx = Math.min(0, e.clientX - x0 + (open ? -tray.offsetWidth : 0)); if (Math.abs(e.clientX - x0) > 6) { row.classList.add("dragging"); set(dx); } });
    // a closed tray's buttons are hidden, so Tab and screen readers don't reach a button you can't see
    const end = () => { if (x0 === null) return; x0 = null; row.classList.remove("dragging"); open = dx < -40; row.classList.toggle("open", open); set(open ? -tray.offsetWidth : 0); };
    row.addEventListener("pointerup", end); row.addEventListener("pointerleave", end);
    row.addEventListener("contextmenu", (e) => { e.preventDefault(); open = !open; row.classList.toggle("open", open); set(open ? -tray.offsetWidth : 0); });
  }

  grid(v, ctx) {
    if (v.kind === "Grid") return this.tableGrid(v, ctx);
    const kids = this.flat(this.builder(arg(v, null, "closure")));
    const cols = listOf(arg(v, "columns") ?? arg(v, "rows"), this);
    const els = [];
    for (const [i, k] of kids.entries()) {
      if (k instanceof SView && k.kind === "ForEach") els.push(...this.forEach(k, { ...ctx, path: `${ctx.path}.${i}` }).map((x) => x.el));
      else els.push(this.view(k, { ...ctx, path: `${ctx.path}.${i}`, axis: "v" }));
    }
    const el = h("div", { class: "sui-grid sui-grow-w" }, ...els);
    const tracks = cols.map((g) => {
      const kind = g instanceof SSym ? g.args?.[0]?.v : null;
      const name = symName(kind);
      if (name === "fixed") return `${num(kind.args?.[0]?.v) ?? 100}px`;
      if (name === "adaptive") return `repeat(auto-fill, minmax(${num(kind.args?.find((x) => x.label === "minimum")?.v) ?? 80}px, 1fr))`;
      return "minmax(0, 1fr)";
    });
    if (v.kind === "Grid") el.style.display = "grid", el.style.gridTemplateColumns = "auto";
    else el.style.gridTemplateColumns = tracks.length ? tracks.join(" ") : "repeat(auto-fill, minmax(80px, 1fr))";
    const sp = num(arg(v, "spacing"));
    el.style.gap = `${sp ?? 8}px`;
    return el;
  }

  /** Grid { GridRow { … } }: cells line up in columns; anything outside a GridRow spans the whole width. */
  tableGrid(v, ctx) {
    const kids = this.flat(this.builder(arg(v, null, "closure")));
    const modOf = (k, name) => (k instanceof SView ? k.mods.find((m) => m.name === name) : null);
    const rows = [];
    kids.forEach((k, i) => {
      if (k instanceof SView && k.kind === "GridRow") {
        const cells = [];
        this.flat(this.builder(arg(k, null, "closure"))).forEach((c, j) => {
          if (c instanceof SView && c.kind === "ForEach") this.forEach(c, { ...ctx, path: `${ctx.path}.${i}.${j}` }).forEach((x) => cells.push({ el: x.el, span: 1, align: null }));
          else cells.push({ el: this.view(c, { ...ctx, path: `${ctx.path}.${i}.${j}`, axis: "h" }), span: num(modOf(c, "gridCellColumns")?.args[0]?.v) ?? 1, align: symName(modOf(c, "gridColumnAlignment")?.args[0]?.v) });
        });
        rows.push({ cells, rowAlign: symName(arg(k, "alignment")) });
      } else rows.push({ full: this.view(k, { ...ctx, path: `${ctx.path}.${i}`, axis: "v" }) });
    });
    const ncols = Math.max(1, ...rows.map((r) => (r.cells ? r.cells.reduce((n, c) => n + c.span, 0) : 1)));
    // a column takes the alignment that one of its cells asks for (gridColumnAlignment)
    const colAlign = [];
    for (const r of rows) if (r.cells) { let col = 0; for (const c of r.cells) { if (c.align) colAlign[col] = c.align; col += c.span; } }
    const al = symName(arg(v, "alignment")) ?? "center";
    const jx = (n) => (/leading|Leading/.test(n ?? "") ? "start" : /trailing|Trailing/.test(n ?? "") ? "end" : "center");
    const ay = (n) => (/^top/.test(n ?? "") || n === "firstTextBaseline" ? "start" : /^bottom/.test(n ?? "") || n === "lastTextBaseline" ? "end" : "center");
    const el = h("div", { class: "sui-tgrid", style: {
      gridTemplateColumns: `repeat(${ncols}, auto)`,
      columnGap: `${num(arg(v, "horizontalSpacing")) ?? 8}px`, rowGap: `${num(arg(v, "verticalSpacing")) ?? 8}px`,
      justifyItems: jx(al), alignItems: ay(al) } });
    for (const r of rows) {
      if (r.full) { r.full.style.gridColumn = "1 / -1"; if (r.full.classList.contains("sui-divider")) r.full.style.justifySelf = "stretch"; el.append(r.full); continue; }
      let col = 0;
      for (const c of r.cells) {
        if (c.span > 1) c.el.style.gridColumn = `span ${c.span}`;
        const ca = colAlign[col];
        if (ca && c.span === 1) c.el.style.justifySelf = jx(ca);
        if (r.rowAlign) c.el.style.alignSelf = ay(r.rowAlign);
        if (c.el.classList.contains("sui-grow-w") || c.el.classList.contains("sui-grow-both") || c.el.classList.contains("sui-shape")) c.el.style.justifySelf = "stretch";
        el.append(c.el);
        col += c.span;
      }
      // an unfilled row leaves its last columns empty, as in SwiftUI
      if (col < ncols) el.append(h("span", { style: { gridColumn: `span ${ncols - col}` } }));
    }
    return el;
  }

  // ------------------------------------------------------------------ controls
  button(v, ctx) {
    const action = buttonAction(v);
    let labelEls;
    const title = arg(v, null, 0);
    if (v.kind === "EditButton") labelEls = [h("span", { text: "Edit" })];
    else if (typeof title === "string" || title instanceof SSym) {
      labelEls = arg(v, "systemImage") !== undefined && !ctx.list
        ? [sfIcon(str(arg(v, "systemImage"), this), 20), ctx.inToolbar ? null : h("span", { text: str(title, this) })]
        : [arg(v, "systemImage") !== undefined ? sfIcon(str(arg(v, "systemImage"), this), 20) : null, h("span", { text: str(title, this) })];
    } else {
      const lab = arg(v, "label") ?? (arg(v, "action") !== undefined || buttonAction(v) !== arg(v, null, "closure") ? arg(v, null, "closure") : null); // Button(action) { label }: the last closure is the label
      labelEls = lab ? this.children(lab, ctx, "h") : [h("span", { text: v.kind })];
    }
    const role = symName(arg(v, "role"));
    // a custom ButtonStyle: its makeBody(configuration:) draws the button; a tap still runs the action
    if (ctx.customStyle && !ctx.inToolbar && !ctx.list) {
      const lab = arg(v, "label") ?? (arg(v, "action") !== undefined || buttonAction(v) !== arg(v, null, "closure") ? arg(v, null, "closure") : null); // Button(action) { label }: the last closure is the label
      const labelView = typeof title === "string" || title instanceof SSym
        ? (arg(v, "systemImage") !== undefined ? new SView("Label", [{ label: null, v: title }, { label: "systemImage", v: arg(v, "systemImage") }]) : new SView("Text", [{ label: null, v: title }]))
        : lab ? new SView("HStack", [{ label: null, v: lab }]) : new SView("Text", [{ label: null, v: v.kind }]);
      const btn = this.customStyled(labelView, arg(v, "role") ?? NIL, ctx);
      btn.onclick = (e) => { e.stopPropagation(); if (ctx.alertClose) ctx.alertClose(); if (action) this.act(action); else this.render(); };
      return btn;
    }
    const style = ctx.inToolbar ? "toolbar" : ctx.list ? "row" : ctx.buttonStyle ?? "automatic";
    const btn = h("button", { type: "button", class: `sui-button ${style}${role ? " " + role : ""}`, disabled: ctx.disabled },
      ...labelEls.filter(Boolean));
    if (ctx.tint) btn.style.setProperty("--tint", ctx.tint);
    btn.onclick = (e) => {
      e.stopPropagation();
      if (ctx.alertClose) ctx.alertClose();
      if (action) this.act(action); else this.render();
    };
    return btn;
  }

  /** A button-like control drawn by the custom ButtonStyle in ctx (its makeBody(configuration:)). */
  customStyled(labelView, role, ctx) {
    const styleV = ctx.customStyle;
    this.wire(styleV, `${ctx.path}#style`, ctx);
    const cfg = new SView("__config", [{ label: "label", v: labelView }, { label: "role", v: role }]);
    const body = this.run(() => this.api.invoke(styleV, "makeBody", [{ label: "configuration", v: cfg }]));
    const inner = this.view(body, { ...ctx, customStyle: null, buttonStyle: null, path: `${ctx.path}.style` });
    const btn = h("button", { type: "button", class: "sui-button sui-custom-style", disabled: ctx.disabled }, inner);
    if (inner.classList.contains("sui-grow-w") || inner.classList.contains("sui-grow-both")) btn.classList.add("sui-grow-w");
    return btn;
  }

  menu(v, ctx) {
    const title = arg(v, null, 0);
    const content = arg(v, "content") ?? (typeof title === "string" ? arg(v, null, "closure") : arg(v, null, 0));
    const label = arg(v, "label");
    const btn = h("button", { type: "button", class: "sui-button sui-menu automatic" },
      ...(label ? this.children(label, ctx, "h") : [h("span", { text: str(title, this) })]));
    btn.onclick = (e) => { e.stopPropagation(); this.openMenu = { path: ctx.path }; this.render(); };
    if (this.openMenu?.path === ctx.path) this.presented.push({ kind: "menu", content, ctx });
    return btn;
  }

  toggle(v, ctx) {
    const b = arg(v, "isOn");
    const on = truthy(b?.get());
    const input = h("input", { type: "checkbox", class: "ios-switch", role: "switch", checked: on, disabled: ctx.disabled, "data-k": ctx.path });
    if (ctx.tint) input.style.setProperty("--tint", ctx.tint);
    input.onchange = () => { b?.set(input.checked); this.render(); };
    const lab = typeof arg(v, null, 0) === "string" ? [h("span", { class: "sui-text grow", text: arg(v, null, 0) })] : arg(v, null, "closure") ? this.children(arg(v, null, "closure"), ctx, "h") : [];
    if (ctx.toggleStyle === "button") {
      const btn = h("button", { type: "button", class: `sui-button ${on ? "borderedProminent" : "bordered"}` }, ...lab);
      btn.onclick = () => { b?.set(!on); this.render(); };
      return btn;
    }
    const shown = ctx.labelsHidden ? [] : lab;
    const el = h("label", { class: "sui-control sui-grow-w" }, ...shown, shown.some((x) => x.classList?.contains("grow")) ? null : h("span", { class: "grow" }), input);
    return el;
  }

  textField(v, ctx) {
    const b = arg(v, "text") ?? arg(v, "value");
    const prompt = str(arg(v, "prompt") ?? arg(v, null, 0), this);
    const cur = b?.get();
    const isNum = typeof cur === "bigint" || typeof cur === "number";
    const input = h("input", { class: "ios-field sui-field", type: v.kind === "SecureField" ? "password" : isNum ? "text" : "text", placeholder: prompt, "aria-label": prompt, "data-k": ctx.path, disabled: ctx.disabled });
    input.value = cur === undefined || cur === NIL ? "" : str(cur, this);
    if (isNum) input.inputMode = "decimal";
    input.oninput = () => {
      if (!b) return;
      if (typeof cur === "bigint") { if (/^-?\d+$/.test(input.value)) b.set(BigInt(input.value)); else if (input.value === "") b.set(0n); }
      else if (typeof cur === "number") { const n = Number(input.value); if (!Number.isNaN(n)) b.set(n); }
      else b.set(input.value);
      this.render();
    };
    const submit = ctx.onSubmit;
    input.onkeydown = (e) => { if (e.key === "Enter" && submit) { e.preventDefault(); this.act(submit); } };
    const rounded = ctx.fieldStyle === "roundedBorder";
    return h("label", { class: `sui-textfield sui-grow-w${ctx.list ? " in-list" : ""}${rounded ? " rounded" : ""}` }, input);
  }

  stepper(v, ctx) {
    const b = arg(v, "value");
    const range = arg(v, "in");
    const step = arg(v, "step");
    const inc = arg(v, "onIncrement"), dec = arg(v, "onDecrement");
    const change = (dir) => {
      if (inc || dec) { this.act(dir > 0 ? inc : dec); return; }
      if (!b) return;
      const cur = b.get();
      const isInt = typeof cur === "bigint";
      let n = Number(cur) + dir * Number(step ?? 1);
      if (range instanceof SRange) { const lo = Number(range.lo), hi = Number(range.hi) - (range.closed ? 0 : 1); n = Math.max(lo, Math.min(hi, n)); }
      b.set(isInt ? BigInt(Math.round(n)) : n);
      this.render();
    };
    const lab = typeof arg(v, null, 0) === "string" ? [h("span", { class: "sui-text grow", text: arg(v, null, 0) })] : arg(v, "label") ? this.children(arg(v, "label"), ctx, "h") : arg(v, null, "closure") ? this.children(arg(v, null, "closure"), ctx, "h") : [];
    const st = h("span", { class: "stepper" },
      h("button", { type: "button", "aria-label": "Decrement", disabled: ctx.disabled, onclick: (e) => { e.stopPropagation(); change(-1); } }, icon("minus", { size: 17, weight: 2.4 })),
      h("button", { type: "button", "aria-label": "Increment", disabled: ctx.disabled, onclick: (e) => { e.stopPropagation(); change(1); } }, icon("plus", { size: 17, weight: 2.4 })));
    return h("div", { class: "sui-control sui-grow-w" }, ...lab, h("span", { class: "grow" }), st);
  }

  slider(v, ctx) {
    const b = arg(v, "value");
    const range = arg(v, "in");
    const step = num(arg(v, "step"));
    const [lo, hi] = range instanceof SRange ? [Number(range.lo), Number(range.hi)] : [0, 1];
    const cur = Number(b?.get() ?? 0);
    const input = h("input", { type: "range", class: "ios-slider", min: lo, max: hi, step: step ?? "any", value: cur, "data-k": ctx.path, disabled: ctx.disabled });
    input.value = String(cur);
    input.style.setProperty("--v", `${((cur - lo) / (hi - lo || 1)) * 100}%`);
    input.oninput = () => { const n = Number(input.value); b?.set(typeof b.get() === "bigint" ? BigInt(Math.round(n)) : n); this.render(); };
    // minimumValueLabel: { Image(systemName: "speaker") } maximumValueLabel: { … } sit at the ends
    const end = (l) => { const f = arg(v, l); return f instanceof SFunc ? this.stackOf(this.flat(this.builder(f)), { ...ctx, path: `${ctx.path}.${l}` }, "h") : null; };
    const mn = end("minimumValueLabel"), mx = end("maximumValueLabel");
    if (mn || mx) { input.style.flex = "1"; return h("div", { class: "sui-control sui-grow-w sui-slider-ends" }, mn, input, mx); }
    return h("div", { class: "sui-control sui-grow-w" }, input);
  }

  picker(v, ctx) {
    const b = arg(v, "selection");
    const title = arg(v, null, 0);
    const opts = [];
    const content = arg(v, "content") ?? arg(v, null, "closure");
    this.flat(this.builder(content)).forEach((k, i) => {
      if (k instanceof SView && k.kind === "ForEach") {
        for (const r of this.forEach(k, { ...ctx, path: `${ctx.path}.o${i}` })) opts.push({ el: r.el, tag: r.el.__tag !== undefined ? r.el.__tag : r.tagValue });
      } else {
        const el = this.view(k, { ...ctx, path: `${ctx.path}.o${i}` });
        opts.push({ el, tag: el.__tag });
      }
    });
    const cur = b?.get();
    const idx = opts.findIndex((o) => o.tag !== undefined && this.api.equals(o.tag, cur));
    const choose = (i) => { if (opts[i]?.tag !== undefined) { b?.set(opts[i].tag); this.render(); } };
    const style = ctx.pickerStyle ?? (ctx.list ? "menu" : "menu");
    const label = typeof title === "string" ? title : "";
    if (style === "segmented") {
      return h("div", { class: "seg sui-grow-w" }, opts.map((o, i) => h("button", { type: "button", class: i === idx ? "on" : "", onclick: () => choose(i) }, o.el.textContent)));
    }
    if (style === "inline" || style === "wheel" || style === "radioGroup") {
      return h("div", { class: "sui-inline-picker sui-grow-w" }, opts.map((o, i) => h("button", { type: "button", class: "sui-inline-opt", onclick: () => choose(i) }, h("span", { class: "grow", text: o.el.textContent }), i === idx ? icon("checkmark", { size: 16, weight: 2.6 }) : null)));
    }
    const select = h("select", { class: "sui-select", "aria-label": label || "Picker", "data-k": ctx.path, disabled: ctx.disabled },
      opts.map((o, i) => h("option", { value: String(i), text: o.el.textContent, selected: i === idx })));
    if (idx < 0) select.append(h("option", { value: "-1", text: "", selected: true }));
    select.onchange = () => choose(Number(select.value));
    // as iOS draws a menu picker: the chosen option and ⌃⌄, with the system menu under a tap
    const pick = h("span", { class: "sui-menu-pick" }, h("span", { class: "sui-menu-value", text: idx >= 0 ? opts[idx].el.textContent : "" }), icon("chevron.up.chevron.down", { size: 13, weight: 2.2 }), select);
    // Picker(selection:) { … } label: { Text("Count") }: the label closure's views are the label
    const labelFn = !label ? arg(v, "label") : undefined;
    const labelEl = ctx.labelsHidden ? null : label ? h("span", { class: "sui-text grow", text: label })
      : labelFn ? h("span", { class: "grow sui-picker-label" }, ...this.children(labelFn, ctx, "h")) : null;
    return h("label", { class: "sui-control sui-grow-w" }, labelEl ?? h("span", { class: "grow" }), pick);
  }

  datePicker(v, ctx) {
    const b = arg(v, "selection");
    const cur = b?.get();
    const t = cur instanceof SSym && cur.t !== undefined ? cur.t : Date.now();
    const comps = arg(v, "displayedComponents");
    const onlyTime = symName(comps) === "hourAndMinute";
    const d = new Date(t);
    const pad = (n) => String(n).padStart(2, "0");
    const input = h("input", { type: onlyTime ? "time" : "date", class: "sui-date", "data-k": ctx.path });
    input.value = onlyTime ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    input.onchange = () => {
      const nd = new Date(t);
      if (onlyTime) { const [hh, mm] = input.value.split(":").map(Number); nd.setHours(hh, mm); }
      else { const [y, m, dd] = input.value.split("-").map(Number); nd.setFullYear(y, m - 1, dd); }
      b?.set(dateVal(nd.getTime()));
      this.render();
    };
    return h("label", { class: "sui-control sui-grow-w" }, h("span", { class: "sui-text grow", text: str(arg(v, null, 0), this) }), input);
  }

  // ------------------------------------------------------------------ navigation
  /** NavigationStack: a root page plus pushed pages (links, values, isPresented destinations). */
  navStack(v, ctx) {
    const key = ctx.path;
    const pathBox = arg(v, "path");
    let entries = this.nav.get(key);
    if (!entries) { entries = []; this.nav.set(key, entries); }
    const nav = { key, entries, pathBox, destinations: [], links: new Map(), flags: [] };
    (this.navs ??= new Map()).set(key, nav);
    const stackEl = h("div", { class: "stack sui-stack" });
    const content = arg(v, null, "closure") ?? arg(v, "root");
    const pages = [];
    const pageFor = (makeKids, i, pctx) => {
      const page = { title: null, display: null, toolbar: [], hideBack: false, search: null, bottom: [] };
      const c = { ...pctx, page, nav, path: `${key}~${i}`, dismiss: i > 0 ? () => this.pop(nav, i) : pctx.dismiss, axis: "v" };
      const kids = makeKids(c);
      return { page, el: this.pageBody(kids, c, i) };
    };
    // the root page
    // NavigationSplitView on iPhone is a stack: the sidebar first, and choosing a row in its List pushes the detail
    const split = v.kind === "NavigationSplitView" ? arg(v, "detail", "closure") ?? null : null;
    pages.push(pageFor((c) => this.flat(this.builder(content)).map((k, j) => ({ k, c: { ...c, path: `${c.path}.${j}` } })), 0, split ? { ...ctx, splitDetail: split } : ctx));
    // pushed pages: the path binding drives them when there is one
    const valueEntries = pathBox ? listOf(pathBox.get(), this).map((val) => ({ value: val })) : null;
    const all = valueEntries ? [...valueEntries, ...entries.filter((e) => !("value" in e))] : entries;
    for (let i = 0; i < all.length; i++) {
      const e = all[i];
      let make = null;
      if (e.link) { const dest = nav.links.get(e.link); if (dest) make = (c) => this.flat(dest()).map((k, j) => ({ k, c: { ...c, path: `${c.path}.${j}` } })); }
      else if ("value" in e) {
        const d = this.destinationFor(nav, e.value);
        if (d) make = (c) => this.flat(this.builder(d, [e.value])).map((k, j) => ({ k, c: { ...c, path: `${c.path}.${j}` } }));
      } else if (e.flag) {
        const fl = nav.flags.find((x) => x.key === e.flag);
        if (fl && flagOn(fl)) make = (c) => this.flat(this.builder(fl.content, fl.item ? [unwrapOpt(fl.box.get())] : [])).map((k, j) => ({ k, c: { ...c, path: `${c.path}.${j}` } }));
      }
      if (!make) { all.splice(i); if (!pathBox) entries.splice(i); break; }
      pages.push(pageFor(make, i + 1, ctx));
    }
    // isPresented destinations that turned on push themselves
    for (const fl of nav.flags) if (flagOn(fl) && !entries.some((e) => e.flag === fl.key)) { entries.push({ flag: fl.key }); this.pending.push(() => {}); }
    const depth = pages.length;
    const was = this.lastDepth.get(key) ?? depth;
    this.lastDepth.set(key, depth);
    pages.forEach((p, i) => {
      const prev = pages[i - 1];
      const pageEl = this.pageChrome(p, prev, i, nav);
      if (i < depth - 1) pageEl.hidden = true;
      if (i === depth - 1 && depth > was) pageEl.classList.add("enter");
      stackEl.append(pageEl);
    });
    const root = h("div", { class: "sui-navstack sui-fullscreen sui-grow-both" }, stackEl);
    return root;
  }

  pop(nav, i) {
    // close page i (and everything above it)
    if (nav.pathBox) {
      const arr = nav.pathBox.get();
      if (arr instanceof SArray) { const keep = Math.max(0, i - 1); const n = arr.items.length; if (n > keep) { arr.items.splice(keep); nav.pathBox.set(arr); } }
    }
    const local = nav.entries;
    const start = nav.pathBox ? Math.max(0, i - 1 - listOf(nav.pathBox.get(), this).length) : i - 1;
    for (const e of local.slice(Math.max(0, start))) if (e.flag) { const fl = nav.flags.find((x) => x.key === e.flag); fl?.box.set(fl.item ? NIL : false); }
    local.splice(Math.max(0, start));
    this.render();
  }

  registerDestination(m, ctx) {
    const nav = ctx.nav;
    if (!nav) return;
    const isP = m.args.find((x) => x.label === "isPresented")?.v;
    const content = m.args.find((x) => x.label === "destination")?.v ?? m.args[m.args.length - 1]?.v;
    if (isP) { nav.flags.push({ key: `${ctx.path}:dest`, box: isP, content }); return; }
    // navigationDestination(item: $value): pushed while the value isn't nil, built from the unwrapped value
    const item = m.args.find((x) => x.label === "item")?.v;
    if (item) { nav.flags.push({ key: `${ctx.path}:dest`, box: item, content, item: true }); return; }
    const forType = m.args.find((x) => x.label === "for")?.v;
    nav.destinations.push({ type: typeName(forType), content });
  }
  destinationFor(nav, value) {
    const t = this.api.typeDesc(value);
    return (nav.destinations.find((d) => d.type === t) ?? nav.destinations.find((d) => d.type && value?.def?.name === d.type) ?? nav.destinations[0])?.content;
  }

  pageBody(items, c, i) {
    const els = items.map(({ k, c: cc }) => this.view(k, { ...cc, axis: "v" }));
    return els;
  }

  pageChrome(p, prev, i, nav) {
    const page = p.page;
    const els = p.el;
    const isList = els.length === 1 && (els[0].classList.contains("sui-list") || els[0].classList.contains("sui-scroll"));
    const large = page.title && page.display !== "inline" && (page.display === "large" || page.display === null);
    const navbar = h("header", { class: `navbar${large ? " large" : ""}` });
    const left = h("div", { class: "nav-side" }), right = h("div", { class: "nav-side right" });
    if (i > 0 && !page.hideBack) left.append(h("button", { class: "bar-btn lg", "aria-label": "Back", onclick: () => this.pop(nav, i) }, icon("chevron.left", { weight: 2.4 })));
    for (const t of page.toolbar) (t.placement === "left" ? left : t.placement === "principal" ? null : right)?.append(t.el);
    const principal = page.toolbar.find((t) => t.placement === "principal");
    navbar.append(left, principal ? h("div", { class: "nav-title" }, principal.el) : h("div", { class: "nav-title", text: page.title ?? "" }), right);
    const scroll = h("div", { class: "scroll sui-page-scroll", "data-sk": `${nav.key}~${i}` });
    // one view that fills the page and no title or search: it runs under the (empty) bar, as a full-screen design does
    if (!isList && !large && !page.search && els.length === 1 && els[0].classList.contains("sui-grow-both")) {
      scroll.classList.add("bleed");
      (els[0].querySelector(".sui-scroll.y") ?? els[0]).classList.add("sui-under-bar");
    }
    if (large) scroll.append(h("div", { class: "large-title", text: page.title }));
    if (page.search) scroll.append(page.search);
    const body = h("div", { class: `sui-page-body${isList ? " list" : ""}` }, ...els);
    scroll.append(body);
    scroll.addEventListener("scroll", () => navbar.classList.toggle("scrolled", scroll.scrollTop > 8), { passive: true });
    const pageEl = h("div", { class: `page sui-page${isList ? "" : " plain"}` }, navbar, scroll);
    if (page.bottom.length) pageEl.append(h("div", { class: "sui-bottombar lg" }, ...page.bottom));
    return pageEl;
  }

  navLink(v, ctx) {
    const title = arg(v, null, 0);
    const value = arg(v, "value");
    const dest = arg(v, "destination");
    const closure = arg(v, null, "closure");
    const labelF = arg(v, "label");
    // NavigationLink("Title") { Dest }  ·  NavigationLink(destination: Dest) { Label }  ·  NavigationLink { Dest } label: { Label }  ·  (value:) { Label }
    let labelEls, destMake = null;
    if (typeof title === "string" || title instanceof SSym) {
      labelEls = [h("span", { class: "sui-text", text: str(title, this) })];
      if (dest !== undefined) destMake = () => dest;
      else if (closure && value === undefined) destMake = () => this.builder(closure);
    } else {
      const lab = labelF ?? (dest !== undefined || value !== undefined ? closure : null);
      labelEls = lab ? this.children(lab, ctx, "h") : [h("span", { text: "Link" })];
      if (dest !== undefined) destMake = () => dest;
      else if (labelF && closure) destMake = () => this.builder(closure);
    }
    const nav = ctx.nav;
    const linkKey = ctx.path;
    if (nav && destMake) nav.links.set(linkKey, destMake);
    const styled = ctx.customStyle && !ctx.list && !ctx.inToolbar;
    const el = styled
      ? this.customStyled(typeof title === "string" || title instanceof SSym ? new SView("Text", [{ label: null, v: title }]) : new SView("HStack", [{ label: null, v: labelF ?? closure }]), NIL, ctx)
      : h("button", { type: "button", class: `sui-navlink${ctx.list ? " in-list" : ""}`, disabled: ctx.disabled }, ...labelEls);
    if (ctx.list && !styled) el.append(h("span", { class: "grow" }), h("span", { class: "chev" }, icon("chevron.right", { size: 15, weight: 3.4 })));
    el.onclick = (e) => {
      e.stopPropagation();
      if (!nav) return;
      if (value !== undefined) {
        if (nav.pathBox) { const arr = nav.pathBox.get(); if (arr instanceof SArray) { arr.items.push(value); nav.pathBox.set(arr); } }
        else nav.entries.push({ value });
      } else if (destMake) {
        // links on the page below the top one replace what was pushed after them
        const pageIdx = Number(/~(\d+)/.exec(linkKey.slice(nav.key.length))?.[1] ?? 0);
        nav.entries.splice(pageIdx);
        nav.entries.push({ link: linkKey });
      }
      this.render();
    };
    return el;
  }

  tabView(v, ctx) {
    const b = arg(v, "selection");
    // a ForEach inside a TabView makes one page per item
    const kids = this.flat(this.builder(arg(v, null, "closure"))).flatMap((k) => {
      if (!(k instanceof SView && k.kind === "ForEach")) return [k];
      const f = arg(k, null, "closure") ?? arg(k, "content");
      return listOf(arg(k, null, 0), this).flatMap((item) => this.flat(this.builder(f, [item])));
    });
    const tabs = kids.map((k, i) => {
      let label = null, sym = null, tag = i;
      if (k instanceof SView && k.kind === "Tab" && (() => { const r = arg(k, "role"); return (r instanceof SEnum ? r.name : symName(r)) === "search"; })()) { label = "Search"; sym = "magnifyingglass"; if (arg(k, "value") !== undefined) tag = arg(k, "value"); }
      else if (k instanceof SView && k.kind === "Tab") { label = str(arg(k, null, 0), this); sym = arg(k, "systemImage") !== undefined ? str(arg(k, "systemImage"), this) : null; if (arg(k, "value") !== undefined) tag = arg(k, "value"); }
      const mods = k instanceof SView ? k.mods : [];
      const ti = mods.find((m) => m.name === "tabItem");
      if (ti) {
        const items = this.flat(this.builder(ti.args[0]?.v));
        for (const it of items) {
          if (it instanceof SView && it.kind === "Label") { label = str(arg(it, null, 0), this); sym = arg(it, "systemImage") !== undefined ? str(arg(it, "systemImage"), this) : sym; }
          else if (it instanceof SView && it.kind === "Text") label = str(arg(it, null, 0), this);
          else if (it instanceof SView && it.kind === "Image") sym = str(arg(it, "systemName"), this);
        }
      }
      const tg = mods.find((m) => m.name === "tag");
      if (tg) tag = tg.args[0]?.v;
      const badge = mods.find((m) => m.name === "badge")?.args[0]?.v;
      return { k, label: label ?? `Tab ${i + 1}`, sym: sym ?? "circle", tag, badge };
    });
    const key = ctx.path;
    const cur = b ? b.get() : this.sel.get(key) ?? tabs[0]?.tag;
    let idx = tabs.findIndex((t) => this.api.equals(t.tag, cur) || t.tag === cur);
    if (idx < 0) idx = 0;
    const t = tabs[idx];
    // .tabViewStyle(.page): swipeable pages in place (onboarding), not a tab bar
    const styleArg = v.mods.find((m) => m.name === "tabViewStyle")?.args[0]?.v;
    if (styleArg instanceof SSym && /^page/.test(styleArg.path[styleArg.path.length - 1] ?? "")) {
      const go = (i) => { const n = tabs[Math.max(0, Math.min(tabs.length - 1, i))]; if (!n || i === idx) return; if (b) b.set(n.tag); else this.sel.set(key, n.tag); this.render(); };
      const pageEl = t ? this.view(t.k, { ...ctx, path: `${key}.t${idx}`, axis: "v" }) : h("div");
      const mode = styleArg.args?.find((x) => x.label === "indexDisplayMode")?.v;
      const dots = symName(mode) === "never" ? null : h("div", { class: "sui-pagedots" }, tabs.map((_, i) => h("button", { type: "button", class: i === idx ? "on" : "", "aria-label": `Page ${i + 1}`, onclick: (e) => { e.stopPropagation(); go(i); } })));
      const el = h("div", { class: "sui-pager sui-grow-both" }, h("div", { class: "sui-pager-page" }, pageEl), dots);
      let x0 = null;
      el.addEventListener("pointerdown", (e) => { x0 = e.clientX; });
      el.addEventListener("pointerup", (e) => { if (x0 === null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 40) go(idx + (dx < 0 ? 1 : -1)); });
      return el;
    }
    const page = t ? this.view(t.k, { ...ctx, path: `${key}.t${idx}`, axis: "v" }) : h("div");
    const content = page.classList.contains("sui-fullscreen") ? page : h("div", { class: "sui-safe tabbed" }, page);
    const bar = h("nav", { class: "tabbar lg" }, tabs.map((x, i) => h("button", { type: "button", class: `tab${i === idx ? " on" : ""}`, onclick: () => {
      // tapping the tab you're on goes back to its first page, as on iOS
      if (i === idx) { for (const [k, n] of this.navs ?? []) if (k.startsWith(`${key}.t${idx}`) && (n.entries.length || listOf(n.pathBox?.get(), this).length)) { this.pop(n, 1); return; } return; }
      if (b) b.set(x.tag); else this.sel.set(key, x.tag); this.render();
    } },
      sfIcon(x.sym, 26), h("span", { text: x.label }), x.badge !== undefined && x.badge !== NIL ? h("i", { class: "sui-badge", text: str(x.badge, this) }) : null)));
    return h("div", { class: "sui-tabview sui-fullscreen sui-grow-both" }, content, bar);
  }

  // ------------------------------------------------------------------ modifiers
  mods(el, v, ctx) {
    let cur = el;
    const wrap = (cls = "sui-wrap") => {
      const w = h("div", { class: cls }, cur);
      for (const c of ["sui-grow-w", "sui-grow-h", "sui-grow-both", "sui-fullscreen"]) if (cur.classList.contains(c)) w.classList.add(c);
      if (cur.__tag !== undefined) w.__tag = cur.__tag;
      for (const k of ["__swipe", "__rowBg", "__noSeparator"]) if (cur[k] !== undefined) w[k] = cur[k];
      cur = w;
      return w;
    };
    for (const m of v.mods) {
      const a0 = m.args[0]?.v;
      const named = (l) => m.args.find((x) => x.label === l)?.v;
      switch (m.name) {
        case "padding": {
          const w = wrap();
          const n = m.args.find((x) => typeof x.v === "bigint" || typeof x.v === "number")?.v;
          const edges = m.args.find((x) => x.v instanceof SSym)?.v;
          const size = n !== undefined ? `${Number(n)}px` : "16px";
          const e = symName(edges);
          const sides = { top: 0, bottom: 0, leading: 0, trailing: 0 };
          if (!edges || e === "all") Object.keys(sides).forEach((k) => (sides[k] = 1));
          else if (e === "horizontal") sides.leading = sides.trailing = 1;
          else if (e === "vertical") sides.top = sides.bottom = 1;
          else if (e in sides) sides[e] = 1;
          if (edges instanceof SSym && edges.args) for (const x of edges.args) { const nm = symName(x.v); if (nm in sides) sides[nm] = 1; if (nm === "horizontal") sides.leading = sides.trailing = 1; if (nm === "vertical") sides.top = sides.bottom = 1; }
          w.style.padding = ["top", "trailing", "bottom", "leading"].map((k) => (sides[k] ? size : "0")).join(" ");
          break;
        }
        case "frame": {
          const w = wrap("sui-frame");
          const px = (l) => { const x = named(l); return x === undefined || x === NIL ? null : isInf(x) ? Infinity : num(x); };
          const W = px("width"), H = px("height"), maxW = px("maxWidth"), maxH = px("maxHeight"), minW = px("minWidth"), minH = px("minHeight");
          // a fixed size stops growth only along the parent stack's axis (frame(width:) in a VStack can still grow taller)
          if (W !== null) { w.style.width = `${W}px`; if (ctx.axis === "h" || H !== null) w.style.flex = "none"; }
          if (H !== null) { w.style.height = `${H}px`; if (ctx.axis !== "h" || W !== null) w.style.flex = "none"; }
          if (minW !== null) w.style.minWidth = `${minW}px`;
          if (minH !== null) w.style.minHeight = `${minH}px`;
          if (maxW === Infinity) { w.classList.add(H !== null || maxH === Infinity ? "sui-grow-both" : "sui-grow-w"); } else if (maxW !== null) w.style.maxWidth = `${maxW}px`;
          if (maxH === Infinity) { w.classList.add(maxW === Infinity || W !== null ? "sui-grow-both" : "sui-grow-h"); } else if (maxH !== null) w.style.maxHeight = `${maxH}px`;
          if (W !== null && H !== null) for (const c of ["sui-grow-w", "sui-grow-h", "sui-grow-both"]) w.classList.remove(c);
          else if (W !== null) { w.classList.remove("sui-grow-w"); if (w.classList.contains("sui-grow-both")) { w.classList.remove("sui-grow-both"); w.classList.add("sui-grow-h"); } }
          else if (H !== null) { w.classList.remove("sui-grow-h"); if (w.classList.contains("sui-grow-both")) { w.classList.remove("sui-grow-both"); w.classList.add("sui-grow-w"); } }
          const [y, x] = zAlign(symName(named("alignment")));
          w.style.alignItems = x; w.style.justifyContent = y;
          // shapes and colours fill their frame
          if (el.classList.contains("sui-shape")) cur.firstChild.classList.add("sui-fill");
          break;
        }
        // .containerRelativeFrame(.horizontal) { w, _ in w * 0.5 } / (count:span:spacing:): a size from the screen's
        // (the nearest scroll view's or window's) length on that axis
        case "containerRelativeFrame": {
          const axes = symName(a0) ?? "";
          const sw = this.screen?.clientWidth || 393, sh = this.screen?.clientHeight || 852;
          const f = m.args.find((x) => x.v instanceof SFunc)?.v;
          const count = num(named("count")), span = num(named("span")) ?? 1, spacing = num(named("spacing")) ?? 0;
          const len = (full, axis) => {
            if (f) return num(this.api.call(f, [full, new SSym([axis])])) ?? full;
            if (count) return (full - spacing * (count - 1)) / count * span + spacing * (span - 1);
            return full;
          };
          const w = wrap("sui-frame");
          if (axes !== "vertical") { w.style.width = `${len(sw, "horizontal")}px`; w.style.flex = "none"; }
          if (axes !== "horizontal") { w.style.height = `${len(sh, "vertical")}px`; w.style.flex = "none"; }
          for (const c of ["sui-grow-w", "sui-grow-h", "sui-grow-both"]) w.classList.remove(c);
          if (el.classList.contains("sui-shape")) cur.firstChild.classList.add("sui-fill");
          break;
        }
        case "background": {
          // .background(alignment: .bottom) { … }: the content is the closure, not the first argument
          const bgArg = a0 === named("alignment") ? m.args.find((x) => x.label !== "alignment")?.v : a0;
          const c = bgArg instanceof SView || bgArg instanceof SStruct ? null : colorOf(bgArg, this);
          const content = bgArg instanceof SFunc ? this.flat(this.builder(bgArg)) : bgArg instanceof SView || bgArg instanceof SStruct ? [bgArg] : null;
          if (c) {
            cur.style.background = c;
            // .background(color, in: Capsule()) clips the fill to that shape
            const inShape = m.args.find((x) => x.label === "in")?.v;
            const r = shapeRadius(inShape);
            if (r) cur.style.borderRadius = r;
            break;
          }
          if (content?.length) {
            const host = cur.classList.contains("sui-wrap") || cur.classList.contains("sui-frame") ? cur : wrap();
            host.classList.add("sui-has-bg");
            const bg = h("div", { class: "sui-bg" }, ...content.map((k, i) => this.view(k, { ...ctx, path: `${ctx.path}.bg${i}`, axis: "z" })));
            host.prepend(bg);
            const r = shapeRadius(m.args.find((x) => x.label === "in")?.v);
            if (r) { bg.style.borderRadius = r; bg.style.overflow = "hidden"; }
          }
          break;
        }
        case "overlay": {
          // .overlay(Circle()), .overlay { … } and .overlay(alignment: .topTrailing) { … }
          const body = m.args.find((x) => x.label !== "alignment" && (x.v instanceof SFunc || x.v instanceof SView || x.v instanceof SStruct || x.v instanceof SSym))?.v;
          const content = body instanceof SFunc ? this.flat(this.builder(body)) : body !== undefined ? [body] : [];
          const host = cur.classList.contains("sui-wrap") ? cur : wrap();
          host.classList.add("sui-has-bg");
          const [y, x] = zAlign(symName(named("alignment")));
          const ov = h("div", { class: "sui-overlay", style: { alignItems: y, justifyContent: x } }, ...content.map((k, i) => this.view(k, { ...ctx, path: `${ctx.path}.ov${i}`, axis: "z" })));
          host.append(ov);
          break;
        }
        case "foregroundStyle": case "foregroundColor": {
          const c = colorOf(a0, this);
          if (c) { cur.style.color = c; cur.classList.add("sui-fg"); if (el.classList.contains("sui-shape") && cur === el && !el.__svgPath) el.style.background = c; }
          else if (a0 instanceof SView && /Gradient$/.test(a0.kind)) { cur.style.backgroundImage = gradientCss(a0, this); cur.classList.add("sui-gradient-text"); }
          break;
        }
        case "fill": {
          const c = colorOf(a0, this);
          if (el.__svgPath) { paintPath(el, this, a0, null); break; }
          if (el.classList.contains("sui-shape")) { el.style.background = c ?? (a0 instanceof SView ? gradientCss(a0, this) : el.style.background); }
          break;
        }
        case "stroke": case "strokeBorder": {
          // .stroke(.red, lineWidth: 3) or .stroke(.red, style: StrokeStyle(lineWidth: 4, dash: [6, 4]))
          const c = colorOf(a0, this) ?? (a0 instanceof SView && /Gradient$/.test(a0.kind) ? null : "var(--label)");
          const st = named("style") ?? m.args.find((x) => x.v instanceof SView && x.v.kind === "StrokeStyle")?.v;
          const lw = num(named("lineWidth")) ?? (st instanceof SView ? num(arg(st, "lineWidth")) : null) ?? (typeof m.args[1]?.v === "number" || typeof m.args[1]?.v === "bigint" ? num(m.args[1].v) : null) ?? 1;
          const dash = st instanceof SView ? listOf(arg(st, "dash"), this).map((x) => num(x) ?? 0) : [];
          if (!el.classList.contains("sui-shape")) break;
          if (el.__svgPath) { paintPath(el, this, a0, { lw, dash, cap: st instanceof SView ? symName(arg(st, "lineCap")) : null, join: st instanceof SView ? symName(arg(st, "lineJoin")) : null }); break; }
          const col = c ?? "var(--tint)";
          el.style.background = "transparent";
          if (el.dataset.shape === "Circle") {
            // a ring just inside the circle; trim(from:to:) later masks part of it
            el.style.background = `radial-gradient(closest-side, transparent calc(100% - ${lw}px - 0.5px), ${col} calc(100% - ${lw}px), ${col} calc(100% - 0.5px), transparent 100%)`;
            if (a0 instanceof SView && /Gradient$/.test(a0.kind)) {
              el.style.background = gradientCss(a0, this);
              el.style.mask = el.style.webkitMask = `radial-gradient(closest-side, transparent calc(100% - ${lw}px - 0.5px), #000 calc(100% - ${lw}px), #000 calc(100% - 0.5px), transparent 100%)`;
            }
            if (dash.length) el.dataset.dash = "1";
          } else if (dash.length) {
            el.style.border = `${lw}px dashed ${col}`;
            el.style.boxSizing = "border-box";
          } else {
            el.style.boxShadow = `inset 0 0 0 ${lw}px ${col}`;
          }
          break;
        }
        case "trim": {
          // Circle().trim(from: 0, to: 0.7): a conic mask; 0 is at the trailing side, going clockwise
          const from = Math.max(0, num(named("from")) ?? 0), to = Math.min(1, num(named("to")) ?? 1);
          if (el.__svgPath) {
            const pe = el.__svgPath;
            pe.setAttribute("pathLength", "1");
            pe.setAttribute("stroke-dasharray", `${to - from} 1`);
            pe.setAttribute("stroke-dashoffset", String(-from));
          } else if (el.dataset.shape === "Circle" || el.dataset.shape === "Ellipse") {
            el.dataset.trim = `${from},${to}`;
            const g = `conic-gradient(from 90deg, transparent ${from * 360}deg, #000 ${from * 360}deg, #000 ${to * 360}deg, transparent ${to * 360}deg)`;
            const old = el.style.mask && el.style.mask !== "none" ? el.style.mask : "";
            el.style.mask = el.style.webkitMask = old ? `${old}, ${g}` : g;
            if (old) el.style.maskComposite = "intersect";
          }
          break;
        }
        case "font": cur.style.font = fontCss(a0, this) ?? ""; cur.classList.add("sui-font"); break;
        case "fontWeight": cur.style.fontWeight = String(WEIGHTS[symName(a0)] ?? 600); break;
        case "bold": if (a0 !== false) cur.style.fontWeight = "700"; break;
        case "italic": cur.style.fontStyle = "italic"; break;
        // underline and strikethrough add up (Text("x").underline().strikethrough() shows both lines)
        case "underline": case "strikethrough": {
          if (a0 === false) break;
          const line = m.name === "underline" ? "underline" : "line-through";
          const has = (cur.style.textDecorationLine || "").split(" ").filter((x) => x && x !== "none");
          if (!has.includes(line)) has.push(line);
          cur.style.textDecorationLine = has.join(" ");
          const c = colorOf(named("color"), this);
          if (c) cur.style.textDecorationColor = c;
          break;
        }
        case "fontDesign": cur.style.fontFamily = designFont(symName(a0)); break;
        case "monospaced": case "monospacedDigit": cur.style.fontVariantNumeric = "tabular-nums"; if (m.name === "monospaced") cur.style.fontFamily = "ui-monospace, SFMono-Regular, Menlo, monospace"; break;
        case "textCase": cur.style.textTransform = symName(a0) === "uppercase" ? "uppercase" : symName(a0) === "lowercase" ? "lowercase" : ""; break;
        case "kerning": case "tracking": cur.style.letterSpacing = `${num(a0) ?? 0}px`; break;
        case "truncationMode": {
          // .middle and .head: CSS only ellipsizes the end, so a one-line text is cut by measuring it
          const mode = symName(a0);
          const t = el.classList.contains("sui-text") ? el : null;
          if (!t || (mode !== "middle" && mode !== "head")) break;
          requestAnimationFrame(() => {
            if (!t.isConnected || t.style.webkitLineClamp !== "1") return;
            const full = t.textContent ?? "";
            Object.assign(t.style, { display: "block", whiteSpace: "nowrap", overflow: "hidden", webkitLineClamp: "", textOverflow: "clip", minWidth: "0", maxWidth: "100%" });
            if (t.scrollWidth <= t.clientWidth + 0.5) return;
            const cut = (n) => (mode === "head" ? "…" + full.slice(full.length - n) : full.slice(0, Math.ceil(n / 2)) + "…" + full.slice(full.length - Math.floor(n / 2)));
            let lo = 0, hi = full.length;
            while (lo < hi) { const mid = (lo + hi + 1) >> 1; t.textContent = cut(mid); if (t.scrollWidth <= t.clientWidth + 0.5) lo = mid; else hi = mid - 1; }
            t.textContent = cut(lo);
          });
          break;
        }
        case "lineLimit": if (num(a0)) { cur.style.display = "-webkit-box"; cur.style.webkitLineClamp = String(num(a0)); cur.style.webkitBoxOrient = "vertical"; cur.style.overflow = "hidden"; } break;
        case "multilineTextAlignment": cur.style.textAlign = { leading: "left", center: "center", trailing: "right" }[symName(a0)] ?? ""; break;
        case "lineSpacing": cur.style.lineHeight = `calc(1.3em + ${num(a0) ?? 0}px)`; break;
        case "cornerRadius": cur.style.borderRadius = `${num(a0) ?? 0}px`; cur.style.overflow = "hidden"; break;
        case "clipped": cur.style.overflow = "hidden"; break;
        case "position": {
          // the view's centre goes to (x, y) in its parent, and the view takes all the space it is offered
          const x = num(named("x")) ?? (a0 instanceof SSym && a0.path[0] === "CGPoint" ? num(a0.args?.find((q) => q.label === "x")?.v) : null) ?? 0;
          const y = num(named("y")) ?? (a0 instanceof SSym && a0.path[0] === "CGPoint" ? num(a0.args?.find((q) => q.label === "y")?.v) : null) ?? 0;
          const inner = cur;
          inner.classList.remove("sui-grow-w", "sui-grow-h", "sui-grow-both");
          Object.assign(inner.style, { position: "absolute", left: `${x}px`, top: `${y}px`, translate: "-50% -50%" });
          const w = wrap("sui-position sui-grow-both");
          w.classList.add("sui-grow-both");
          w.style.position = "relative";
          w.style.alignSelf = "stretch";
          break;
        }
        case "refreshable": {
          // pull down from the top to refresh: a spinner shows while the action runs
          const f = a0 instanceof SFunc ? a0 : m.args.find((q) => q.v instanceof SFunc)?.v;
          const spin = h("div", { class: "sui-refresh", "aria-hidden": "true" });
          cur.prepend(spin);
          cur.addEventListener("pointerdown", (e) => {
            const scroller = /** @type {HTMLElement | null} */ (cur.closest(".scroll")) ?? cur;
            if (scroller.scrollTop > 0) return;
            const y0 = e.clientY;
            const move = (ev) => { const d = Math.max(0, ev.clientY - y0); spin.style.height = `${Math.min(70, d / 2)}px`; spin.classList.toggle("ready", d > 100); };
            const up = (ev) => {
              window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
              if (ev.clientY - y0 > 100 && f) { spin.classList.add("spinning"); setTimeout(() => this.act(f), 400); }
              else spin.style.height = "0";
            };
            window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
          });
          break;
        }
        // read by the sheet that shows this view (drawPresentations)
        case "presentationDetents": case "presentationDragIndicator": case "presentationCornerRadius": case "presentationBackground": case "presentationBackgroundInteraction": case "presentationContentInteraction": case "presentationCompactAdaptation": break;
        case "clipShape": case "mask": case "contentShape": {
          if (m.name === "contentShape") break;
          const s = a0 instanceof SView ? a0.kind : symName(a0);
          if (/Circle|circle|Ellipse/.test(s)) cur.style.borderRadius = "50%";
          else if (/Capsule|capsule/.test(s)) cur.style.borderRadius = "9999px";
          else if (/RoundedRectangle/.test(s) || s === "rect") cur.style.borderRadius = `${num(a0 instanceof SView ? arg(a0, "cornerRadius") : a0?.args?.find((x) => x.label === "cornerRadius")?.v) ?? 10}px`;
          cur.style.overflow = "hidden";
          break;
        }
        case "border": { const c = colorOf(a0, this) ?? "var(--label)"; cur.style.boxShadow = `${cur.style.boxShadow ? cur.style.boxShadow + ", " : ""}inset 0 0 0 ${num(named("width")) ?? 1}px ${c}`; break; }
        case "shadow": { const r = num(named("radius")) ?? 4, x = num(named("x")) ?? 0, y = num(named("y")) ?? 0; const c = colorOf(named("color"), this) ?? "rgba(0,0,0,.33)"; cur.style.filter = `${cur.style.filter ?? ""} drop-shadow(${x}px ${y}px ${r / 2}px ${c})`.trim(); break; }
        case "opacity": cur.style.opacity = String(num(a0) ?? 1); break;
        case "blur": cur.style.filter = `${cur.style.filter ?? ""} blur(${num(named("radius")) ?? num(a0) ?? 0}px)`.trim(); break;
        case "offset": {
          // .offset(x:y:) or .offset(someSize): a CGSize from a drag, CGSize(width:height:) or .zero
          const sz = /** @type {any} */ (named("x") === undefined && named("y") === undefined ? a0 : null);
          const fromSize = (l) => (sz?.path?.[0] === "__geo" ? (l === "width" ? sz.w : sz.h) : num(sz?.args?.find((q) => q.label === l)?.v));
          const x = num(named("x")) ?? fromSize("width") ?? 0, y = num(named("y")) ?? fromSize("height") ?? 0; cur.style.transform = `${cur.style.transform ?? ""} translate(${x}px, ${y}px)`.trim(); cur.style.position ||= "relative"; break; }
        case "rotationEffect": { const deg = angleDeg(a0); cur.style.transform = `${cur.style.transform ?? ""} rotate(${deg}deg)`.trim(); break; }
        case "scaleEffect": { const s = num(a0) ?? 1; cur.style.transform = `${cur.style.transform ?? ""} scale(${s})`.trim(); break; }
        case "zIndex": cur.style.zIndex = String(num(a0) ?? 0); cur.style.position ||= "relative"; break;
        case "tint": { const c = colorOf(a0, this); if (c) cur.style.setProperty("--tint", c); break; } // ProgressView, Toggle, Gauge … in that colour
        case "ignoresSafeArea": case "edgesIgnoringSafeArea": cur.classList.add("sui-ignore-safe"); break;
        case "safeAreaInset": {
          // .safeAreaInset(edge: .bottom) { Button(…) }: a bar pinned to that edge; the view fills the rest
          const fn = m.args.find((x) => x.v instanceof SFunc)?.v;
          if (!fn) break;
          const edge = symName(named("edge")) ?? "bottom";
          const horizontal = edge === "leading" || edge === "trailing";
          const bar = this.stackOf(this.flat(this.builder(fn)), { ...ctx, path: `${ctx.path}.inset` }, horizontal ? "v" : "h");
          bar.classList.add("sui-inset-bar");
          const sp = num(named("spacing"));
          const box = h("div", { class: `sui-${horizontal ? "hstack" : "vstack"} sui-grow-both sui-inset-host`, style: { gap: sp !== null ? `${sp}px` : "0", alignItems: "stretch" } });
          cur.classList.add("grow");
          if (edge === "top" || edge === "leading") box.append(bar, cur); else box.append(cur, bar);
          cur = box;
          break;
        }
        case "hidden": cur.style.visibility = "hidden"; break;
        case "fixedSize": {
          // fixedSize() fixes both axes; fixedSize(horizontal: false, vertical: true) lets text wrap and only stops it being cut short.
          const fh = named("horizontal"), fv = named("vertical");
          const both = fh === undefined && fv === undefined;
          if (both || fh === true) { cur.style.flex = "none"; cur.style.whiteSpace = "nowrap"; }
          else if (fv === true) cur.style.flexShrink = "0";
          break;
        }
        case "layoutPriority": {
          // a higher priority is offered the space first: it grows (up to its max) before its siblings, and shrinks last
          const p = num(a0) ?? 0;
          if (p > 0) { cur.style.flexShrink = "0"; if (/sui-grow/.test(cur.className)) cur.style.flexGrow = String(1 + p * 1000); }
          else if (p < 0) cur.style.flexShrink = String(1 - p * 1000);
          break;
        }
        case "aspectRatio": case "scaledToFit": case "scaledToFill": {
          const r = num(a0);
          if (r) {
            cur.style.aspectRatio = String(r);
            // .fit: as wide as offered and as tall as the ratio says (a view that would fill both ways can't keep a ratio)
            if (!m.args.some((x) => symName(x.v) === "fill") && cur.classList.contains("sui-grow-both")) {
              cur.classList.remove("sui-grow-both", "sui-grow-h");
              cur.classList.add("sui-grow-w");
              Object.assign(cur.style, { width: "100%", height: "auto", maxHeight: "100%", flex: "none", alignSelf: "center" });
            }
          }
          if (el.classList.contains("sui-icon")) cur.classList.add("sui-icon-fit");
          break;
        }
        case "resizable": if (el.classList.contains("sui-icon")) el.classList.add("sui-resizable"); break; // project images read it in image()
        case "imageScale": cur.style.fontSize = { small: "0.8em", medium: "1em", large: "1.3em" }[symName(a0)] ?? ""; break;
        case "symbolRenderingMode": case "symbolVariant": case "renderingMode": break;
        case "tag": cur.__tag = a0; break;
        case "id": cur.dataset.sid = this.idKey(a0); break; // ScrollViewReader's scrollTo finds it
        case "disabled": if (truthy(a0)) { cur.classList.add("sui-disabled"); cur.querySelectorAll("button, input, select, textarea").forEach((x) => (/** @type {HTMLButtonElement} */ (x).disabled = true)); } break;
        case "onTapGesture": {
          const f = m.args.find((x) => x.v instanceof SFunc)?.v;
          const need = num(named("count")) ?? 1;
          cur.classList.add("sui-tappable");
          if (need === 2) cur.ondblclick = (e) => { e.stopPropagation(); this.act(f); };
          else cur.onclick = (e) => { e.stopPropagation(); this.act(f); };
          break;
        }
        case "gesture": case "simultaneousGesture": case "highPriorityGesture": {
          if (!(a0 instanceof SSym) || a0.path[0] !== "__gesture") break;
          const g = /** @type {any} */ (a0);
          const { onChanged, onEnded } = g.on;
          if (g.kind === "TapGesture" || g.kind === "SpatialTapGesture") {
            cur.classList.add("sui-tappable");
            const run = (e) => {
              e.stopPropagation();
              const r = cur.getBoundingClientRect(), sc = r.width / (cur.offsetWidth || r.width) || 1;
              const val = Object.assign(new SSym(["__dragValue"]), { x0: (e.clientX - r.left) / sc, y0: (e.clientY - r.top) / sc, dx: 0, dy: 0, vx: 0, vy: 0, t: Date.now() });
              this.act(onEnded, g.kind === "SpatialTapGesture" ? [val] : []);
            };
            if (g.count === 2) cur.ondblclick = run; else cur.onclick = run;
            break;
          }
          if (g.kind === "LongPressGesture") { cur.oncontextmenu = (e) => { e.preventDefault(); this.act(onEnded, [true]); }; break; }
          // DragGesture: the app redraws on every move and this element is replaced, so the drag follows the window
          cur.style.touchAction = "none";
          cur.classList.add("sui-draggable");
          cur.addEventListener("pointerdown", (e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            const r = cur.getBoundingClientRect(), sc = r.width / (cur.offsetWidth || r.width) || 1;
            const d = Object.assign(new SSym(["__dragValue"]), { x0: (e.clientX - r.left) / sc, y0: (e.clientY - r.top) / sc, dx: 0, dy: 0, vx: 0, vy: 0, t: Date.now() });
            const sx = e.clientX, sy = e.clientY;
            let started = false, last = { x: 0, y: 0, t: performance.now() };
            const value = (ev) => {
              const dx = (ev.clientX - sx) / sc, dy = (ev.clientY - sy) / sc, now = performance.now(), dt = Math.max(1, now - last.t) / 1000;
              const v = Object.assign(new SSym(["__dragValue"]), { x0: d.x0, y0: d.y0, dx, dy, vx: (dx - last.x) / dt, vy: (dy - last.y) / dt, t: Date.now() });
              last = { x: dx, y: dy, t: now };
              return v;
            };
            const move = (ev) => {
              if (!started && Math.hypot(ev.clientX - sx, ev.clientY - sy) / sc < g.min) return;
              started = true;
              ev.preventDefault();
              const val = value(ev);
              for (const u of g.updates ?? []) {
                const ref = new SRef(() => u.box.get(), (nv) => u.box.set(nv), null);
                if (!this.exec(u.f, [val, ref, new SSym(["Transaction"])])) { this.showError(this.error); return; }
              }
              if (onChanged) this.act(onChanged, [val]);
              else if (g.updates?.length) this.render();
            };
            const up = (ev) => {
              window.removeEventListener("pointermove", move);
              window.removeEventListener("pointerup", up);
              window.removeEventListener("pointercancel", up);
              if (!started) return;
              for (const u of g.updates ?? []) /** @type {any} */ (u.box).reset?.();
              // a drag isn't also a tap on what's under it
              const swallow = (c) => { c.stopPropagation(); c.preventDefault(); };
              window.addEventListener("click", swallow, { capture: true, once: true });
              setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 50);
              if (onEnded) this.act(onEnded, [value(ev)]);
              else this.render();
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
            window.addEventListener("pointercancel", up);
          });
          break;
        }
        case "onLongPressGesture": { const f = m.args.find((x) => x.v instanceof SFunc)?.v; cur.oncontextmenu = (e) => { e.preventDefault(); this.act(f); }; break; }
        case "onAppear": case "task": {
          const f = m.args.find((x) => x.v instanceof SFunc)?.v;
          // .task(id:) starts again whenever the id changes, so the id is part of what has 'appeared'
          const id = m.name === "task" ? named("id") : undefined;
          const path = `${ctx.path}:${m.name}${id !== undefined ? `#${str(id, this)}` : ""}`;
          const disappear = v.mods.find((x) => x.name === "onDisappear")?.args[0]?.v ?? null;
          if (!this.appeared.has(path) && f) this.pending.push(() => this.exec(f));
          this.appearNow.set(path, disappear);
          break;
        }
        case "onDisappear": {
          const path = `${ctx.path}:onAppear`;
          if (!this.appearNow.has(path)) { if (!this.appeared.has(path)) this.pending.push(() => {}); this.appearNow.set(path, a0); }
          break;
        }
        case "onChange": {
          const val = named("of") ?? a0;
          const f = m.args.find((x) => x.v instanceof SFunc)?.v;
          const key = `${ctx.path}:onChange:${m.args.length}`;
          const had = this.changes.has(key);
          const old = this.changes.get(key);
          const now = this.api.copyVal(val);
          this.changes.set(key, now);
          if (had && f && !this.api.equals(old, now)) {
            const n = f.params?.length ?? (f.node?.maxDollar ?? -1) + 1;
            this.pending.push(() => this.exec(f, n >= 2 ? [old, now] : n === 1 ? [now] : []));
          }
          break;
        }
        case "onSubmit": {
          const f = m.args.find((x) => x.v instanceof SFunc)?.v;
          cur.querySelectorAll("input").forEach((inp) => { inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); this.act(f); } }; });
          break;
        }
        case "focused": {
          const box = a0, eq = m.args[1]?.v;
          const input = cur.querySelector("input, textarea");
          if (input && box instanceof SBox) {
            const want = eq !== undefined ? this.api.equals(box.get(), eq) : truthy(box.get());
            input.addEventListener("focus", () => { const cv = box.get(); const nv = eq !== undefined ? eq : true; if (!this.api.equals(cv, nv)) { box.set(nv); } });
            input.addEventListener("blur", () => { setTimeout(() => { if (!this.appEl.contains(document.activeElement)) { box.set(eq !== undefined ? NIL : false); } }, 0); });
            if (want) this.focusKey = input.dataset.k;
          }
          break;
        }
        case "navigationTitle": if (ctx.page && !ctx.page.title) ctx.page.title = str(a0, this); break;
        case "navigationBarTitleDisplayMode": case "toolbarTitleDisplayMode": if (ctx.page) ctx.page.display = symName(a0) === "inline" ? "inline" : symName(a0) === "large" ? "large" : ctx.page.display; break;
        case "navigationBarBackButtonHidden": if (ctx.page) ctx.page.hideBack = a0 !== false; break;
        case "toolbar": if (ctx.page && a0 instanceof SFunc) this.toolbar(a0, ctx); break;
        case "searchable": if (ctx.page) ctx.page.search = this.searchField(named("text"), str(named("prompt") ?? "Search", this), ctx); break;
        case "sheet": case "fullScreenCover": case "popover": case "inspector": this.sheetMod(m, ctx); break;
        case "alert": case "confirmationDialog": this.alertMod(m, ctx); break;
        case "swipeActions": {
          const f = m.args.find((x) => x.v instanceof SFunc)?.v;
          const btns = this.flat(this.builder(f)).filter((b) => b instanceof SView && b.kind === "Button");
          cur.__swipe = btns.map((b) => ({ label: (typeof arg(b, null, 0) === "string" ? arg(b, null, 0) : arg(b, "label") ? this.children(arg(b, "label"), ctx, "h").map((e) => e.textContent).join(" ").trim() : "") || "Action", role: symName(arg(b, "role")), tint: colorOf(b.mods.find((x) => x.name === "tint")?.args[0]?.v, this), run: () => this.act(buttonAction(b)) }));
          break;
        }
        case "contextMenu": {
          const f = m.args.find((x) => x.v instanceof SFunc)?.v;
          cur.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); this.openMenu = { path: `${ctx.path}:ctx` }; this.render(); };
          if (this.openMenu?.path === `${ctx.path}:ctx`) this.presented.push({ kind: "menu", content: f, ctx });
          break;
        }
        case "listRowBackground": cur.__rowBg = colorOf(a0, this) ?? ""; break;
        case "listRowSeparator": cur.__noSeparator = symName(a0) === "hidden"; break;
        case "badge": if (a0 !== undefined && a0 !== NIL && !(typeof a0 === "bigint" && a0 === 0n)) { const w = wrap("sui-hstack sui-grow-w sui-badged"); w.append(h("span", { class: "sui-row-badge", text: str(a0, this) })); } break;
        case "accessibilityLabel": case "accessibilityHint": cur.setAttribute("aria-label", str(a0, this)); break;
        case "help": cur.title = str(a0, this); break;
        case "preferredColorScheme": if (symName(a0)) this.screen.classList.toggle("dark", symName(a0) === "dark"); break;
        case "scrollContentBackground": if (symName(a0) === "hidden") cur.classList.add("sui-no-bg"); break;
        case "animation": {
          // .animation(.spring, value: x): this view animates when x changes; .animation(.default) on any change
          if (a0 === NIL || a0 === undefined) break;
          cur.dataset.anim = JSON.stringify(animTiming(a0), (k, x) => (x === Infinity ? "Infinity" : x));
          const val = named("value");
          cur.dataset.animv = val === undefined ? "*" : this.api.describe(val);
          break;
        }
        case "transition": cur.dataset.tr = transitionSpec(a0); break;
        case "matchedGeometryEffect": cur.dataset.mg = `${this.api.describe(named("id") ?? a0)}@${this.api.describe(named("in") ?? "")}`; break;
        case "contentTransition": break;
        default: if (!KNOWN_MODS.has(m.name)) this.unsupported.add(`.${m.name}`); break; // keyboardType… are known and have no effect
      }
    }
    // animation marks set on an inner wrapper belong to the whole modified view
    if (cur !== el) for (let x = el; x && x !== cur; x = x.parentElement) {
      for (const k of ["anim", "animv", "tr", "mg"]) if (x.dataset[k] !== undefined && cur.dataset[k] === undefined) { cur.dataset[k] = x.dataset[k]; delete x.dataset[k]; }
    }
    return cur;
  }

  toolbar(f, ctx) {
    const items = this.flat(this.builder(f));
    const place = (p) => {
      const n = symName(p);
      if (/Leading|cancellationAction|navigation$/.test(n ?? "")) return "left";
      if (n === "principal") return "principal";
      if (/bottomBar|status/.test(n ?? "")) return "bottom";
      return "right";
    };
    for (const [i, it] of items.entries()) {
      const tctx = { ...ctx, inToolbar: true, path: `${ctx.path}.tb${i}`, axis: "h" };
      if (it instanceof SView && (it.kind === "ToolbarItem" || it.kind === "ToolbarItemGroup")) {
        const p = place(arg(it, "placement"));
        const els = this.children(arg(it, null, "closure") ?? arg(it, "content"), { ...tctx, inToolbar: p !== "bottom" }, "h");
        for (const el of els) (p === "bottom" ? ctx.page.bottom : ctx.page.toolbar).push(p === "bottom" ? el : { el: barItem(el), placement: p });
      } else {
        const el = this.view(it, tctx);
        ctx.page.toolbar.push({ el: barItem(el), placement: "right" });
      }
    }
  }

  searchField(box, prompt, ctx) {
    const input = h("input", { class: "ios-field", placeholder: prompt, "aria-label": prompt, "data-k": `${ctx.path}:search` });
    input.value = str(box?.get() ?? "", this);
    input.oninput = () => { box?.set(input.value); this.render(); };
    return h("label", { class: "sui-search" }, icon("magnifyingglass", { size: 17 }), input);
  }

  // ------------------------------------------------------------------ sheets, alerts, menus
  sheetMod(m, ctx) {
    const isP = m.args.find((x) => x.label === "isPresented")?.v;
    const item = m.args.find((x) => x.label === "item")?.v;
    const content = m.args.find((x) => x.v instanceof SFunc && x.label !== "onDismiss")?.v;
    const onDismiss = m.args.find((x) => x.label === "onDismiss")?.v;
    if (isP instanceof SBox && truthy(isP.get())) this.presented.push({ kind: m.name === "fullScreenCover" ? "cover" : "sheet", content, args: [], close: () => { isP.set(false); if (onDismiss) this.exec(onDismiss); }, ctx, key: `${ctx.path}:${m.name}` });
    if (item instanceof SBox) { const v = item.get(); if (v !== NIL && v !== undefined) this.presented.push({ kind: m.name === "fullScreenCover" ? "cover" : "sheet", content, args: [v instanceof SOpt ? v.v : v], close: () => { item.set(NIL); if (onDismiss) this.exec(onDismiss); }, ctx, key: `${ctx.path}:${m.name}` }); }
  }
  alertMod(m, ctx) {
    const title = m.args[0]?.v;
    const isP = m.args.find((x) => x.label === "isPresented")?.v;
    const actions = m.args.find((x) => x.label === "actions")?.v ?? m.args.find((x) => x.v instanceof SFunc && x.label !== "message")?.v;
    const message = m.args.find((x) => x.label === "message")?.v;
    const presenting = m.args.find((x) => x.label === "presenting")?.v;
    if (!(isP instanceof SBox) || !truthy(isP.get())) return;
    const pv = presenting instanceof SOpt ? presenting.v : presenting;
    const args = presenting !== undefined ? [pv] : [];
    this.presented.push({ kind: m.name === "alert" ? "alert" : "dialog", title: str(title, this), actions, message, args, close: () => isP.set(false), ctx });
  }

  drawPresentations() {
    const out = [];
    for (let i = 0; i < this.presented.length; i++) { // presenting a sheet can add more (a sheet with its own alert)
      const p = this.presented[i];
      if (p.kind === "sheet" || p.kind === "cover") {
        const sctx = { ...this.rootCtx(), env: p.ctx.env, tint: p.ctx.tint, dismiss: () => { p.close(); this.render(); }, path: `${p.key}>` };
        const kids = this.flat(this.builder(p.content, p.args));
        const inner = h("div", { class: "sui-root" });
        const els = kids.map((k, j) => this.view(k, { ...sctx, path: `${sctx.path}.${j}`, axis: "z" }));
        if (els.some((e) => e.classList.contains("sui-fullscreen"))) inner.append(...els);
        else inner.append(h("div", { class: "sui-safe sheet" }, ...els));
        // presentation modifiers on the sheet's content: the smallest detent is where it opens
        const pmod = (n) => kids.map((k) => (k instanceof SView ? k.mods.find((x) => x.name === n) : null)).find(Boolean);
        const screenH = this.screen?.clientHeight || 852;
        const detentH = (d) => {
          const s = /** @type {any} */ (d);
          const nm = symName(s);
          if (nm === "medium") return screenH * 0.5;
          if (s instanceof SSym && s.path.at(-1) === "fraction") return screenH * (num(s.args?.[0]?.v) ?? 1);
          if (s instanceof SSym && s.path.at(-1) === "height") return num(s.args?.[0]?.v);
          return null;
        };
        const det = pmod("presentationDetents")?.args[0]?.v;
        const heights = det instanceof SArray || det instanceof SSet ? (det instanceof SArray ? det.items : [...det.map.values()]).map(detentH) : [];
        const smallest = heights.length ? Math.min(...heights.map((x) => x ?? screenH - 48)) : null; // .large (or unknown) is the full sheet
        const indicator = symName(pmod("presentationDragIndicator")?.args[0]?.v);
        const showGrab = p.kind === "sheet" && (indicator === "visible" || (indicator !== "hidden" && heights.length > 1));
        const sheet = h("div", { class: `sui-sheet ${p.kind}` }, showGrab ? h("div", { class: "sui-grab", "aria-hidden": "true" }) : null, inner);
        if (p.kind === "sheet" && smallest !== null) { sheet.style.height = `${Math.min(smallest, screenH - 48)}px`; sheet.classList.add("sui-detent"); }
        const radius = num(pmod("presentationCornerRadius")?.args[0]?.v);
        if (radius !== null) sheet.style.borderRadius = `${radius}px ${radius}px 0 0`;
        const bg = pmod("presentationBackground")?.args[0]?.v;
        if (bg !== undefined) { const c = colorOf(bg, this); if (c) sheet.style.background = c; }
        const scrim = h("div", { class: "sui-scrim", onclick: (e) => { if (e.target === scrim && p.kind === "sheet") { p.close(); this.render(); } } }, sheet);
        if (!this.shown?.has(p.key)) sheet.classList.add("enter");
        out.push(scrim);
      } else if (p.kind === "alert" || p.kind === "dialog") {
        const actx = { ...p.ctx, list: false, inToolbar: false, buttonStyle: null, alertClose: () => p.close(), path: `${p.ctx.path}:alert` };
        let btns = p.actions ? this.flat(this.builder(p.actions, p.args)) : [];
        const fields = btns.filter((b) => b instanceof SView && (b.kind === "TextField" || b.kind === "SecureField"));
        btns = btns.filter((b) => b instanceof SView && b.kind === "Button");
        if (!btns.length) btns = [new SView("Button", [{ label: null, v: "OK" }])];
        const msg = p.message ? this.flat(this.builder(p.message, p.args)) : [];
        const box = h("div", { class: `alert lg sui-alert ${p.kind}`, role: "alertdialog" },
          h("p", { text: p.title }),
          msg.length ? h("div", { class: "sui-alert-msg" }, ...msg.map((k, j) => this.view(k, { ...actx, path: `${actx.path}.m${j}` }))) : null,
          ...fields.map((f, j) => this.view(f, { ...actx, path: `${actx.path}.f${j}` })),
          h("div", { class: "sui-alert-btns" }, ...btns.map((b, j) => {
            const el = this.view(b, { ...actx, path: `${actx.path}.b${j}` });
            el.classList.add("sui-alert-btn");
            return el;
          })));
        out.push(h("div", { class: `alert-scrim sui-alert-scrim ${p.kind}` }, box));
      } else if (p.kind === "menu") {
        const mctx = { ...p.ctx, list: false, inToolbar: false, buttonStyle: null, alertClose: () => { this.openMenu = null; }, path: `${p.ctx.path}:menu` };
        const items = this.flat(this.builder(p.content));
        const menu = h("div", { class: "sui-menu-pop lg" }, ...items.map((k, j) => { const el = this.view(k, { ...mctx, path: `${mctx.path}.${j}` }); el.classList.add("sui-menu-item"); return el; }));
        const scrim = h("div", { class: "sui-menu-scrim", onclick: (e) => { if (e.target === scrim) { this.openMenu = null; this.render(); } } }, menu);
        out.push(scrim);
      }
    }
    this.shown = new Set(this.presented.filter((p) => p.key).map((p) => p.key));
    // a menu stays open only while it's being shown
    if (this.openMenu && !this.presented.some((p) => p.kind === "menu")) this.openMenu = null;
    return out;
  }

  // ------------------------------------------------------------------ charts
  chart(v, ctx) {
    const marks = [];
    const collect = (vals) => {
      for (const k of vals) {
        if (k instanceof SView && k.kind === "ForEach") {
          const data = listOf(arg(k, null, 0), this);
          const f = arg(k, null, "closure");
          for (const item of data) collect(this.flat(this.builder(f, [item])));
        } else if (k instanceof SView && /Mark$/.test(k.kind)) {
          const val = (l) => { const s = arg(k, l); return s instanceof SSym && s.args ? { label: str(s.args[0]?.v, this), v: s.args[1]?.v } : s !== undefined ? { label: l, v: s } : null; };
          const fg = k.mods.find((m) => m.name === "foregroundStyle")?.args[0]?.v;
          const ann = k.mods.find((m) => m.name === "annotation");
          const annText = ann ? this.flat(this.builder(ann.args.find((x) => x.v instanceof SFunc)?.v)).map((t) => t instanceof SView && t.kind === "Text" ? str(arg(t, null, 0), this) : "").join(" ") : "";
          marks.push({ kind: k.kind, x: val("x"), y: val("y"), angle: val("angle"), color: colorOf(fg, this), byName: fg instanceof SSym && fg.args ? str(fg.args[1]?.v, this) : null, ann: annText });
        }
      }
    };
    const data = arg(v, null, 0);
    if (data !== undefined && !(data instanceof SFunc)) { for (const item of listOf(data, this)) collect(this.flat(this.builder(arg(v, null, "closure"), [item]))); }
    else collect(this.flat(this.builder(arg(v, null, "closure"))));
    const W = 320, H = 200, pad = 28;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("class", "sui-chart");
    const ns = (tag, attrs) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, x] of Object.entries(attrs)) e.setAttribute(k, String(x)); return e; };
    const palette = ["#007aff", "#34c759", "#ff9500", "#af52de", "#ff2d55", "#30b0c7"];
    const series = [...new Set(marks.map((m) => m.byName ?? ""))];
    const colorFor = (m) => m.color ?? palette[series.indexOf(m.byName ?? "") % palette.length];
    if (marks.some((m) => m.kind === "SectorMark")) {
      const total = marks.reduce((s, m) => s + Number(m.angle?.v ?? 0), 0) || 1;
      let a = -Math.PI / 2;
      marks.forEach((m, i) => {
        const frac = Number(m.angle?.v ?? 0) / total, a2 = a + frac * Math.PI * 2;
        const cx = W / 2, cy = H / 2, r = 85;
        const p = `M${cx},${cy} L${cx + r * Math.cos(a)},${cy + r * Math.sin(a)} A${r},${r} 0 ${frac > 0.5 ? 1 : 0} 1 ${cx + r * Math.cos(a2)},${cy + r * Math.sin(a2)} Z`;
        svg.append(ns("path", { d: p, fill: m.color ?? palette[i % palette.length] }));
        a = a2;
      });
      return h("div", { class: "sui-chart-wrap sui-grow-w" }, svg);
    }
    const xs = [...new Set(marks.map((m) => str(m.x?.v, this)))];
    const ys = marks.map((m) => Number(m.y?.v ?? 0));
    // y range: chartYScale(domain: a...b) when given, else 0…max (like Charts' default for bars and lines)
    const dom = v.mods?.find((m) => m.name === "chartYScale")?.args.find((x) => x.label === "domain")?.v;
    const minY = dom instanceof SRange ? Number(dom.lo) : 0;
    const maxY = dom instanceof SRange ? Number(dom.hi) : Math.max(1, ...ys) * 1.1;
    const X = (label) => pad + (xs.indexOf(label) + 0.5) * ((W - pad - 6) / Math.max(1, xs.length));
    const Y = (n) => H - 22 - ((Math.min(maxY, Math.max(minY, n)) - minY) / (maxY - minY || 1)) * (H - 34);
    for (let g = 0; g <= 4; g++) { const yv = minY + ((maxY - minY) / 4) * g; svg.append(ns("line", { x1: pad, x2: W - 4, y1: Y(yv), y2: Y(yv), stroke: "currentColor", "stroke-opacity": 0.12 })); const t = ns("text", { x: pad - 4, y: Y(yv) + 3, "text-anchor": "end", "font-size": 9, fill: "currentColor", opacity: 0.6 }); t.textContent = String(Math.round(yv)); svg.append(t); }
    xs.forEach((l) => { const t = ns("text", { x: X(l), y: H - 6, "text-anchor": "middle", "font-size": 9, fill: "currentColor", opacity: 0.7 }); t.textContent = l; svg.append(t); });
    const bw = Math.max(4, ((W - pad - 6) / Math.max(1, xs.length)) * 0.6 / Math.max(1, series.length));
    for (const s of series) {
      const ms = marks.filter((m) => (m.byName ?? "") === s);
      const si = series.indexOf(s);
      const line = ms.filter((m) => m.kind === "LineMark" || m.kind === "AreaMark");
      if (line.length) {
        const pts = line.map((m) => `${X(str(m.x?.v, this))},${Y(Number(m.y?.v ?? 0))}`).join(" ");
        if (line[0].kind === "AreaMark") svg.append(ns("polygon", { points: `${X(str(line[0].x?.v, this))},${Y(0)} ${pts} ${X(str(line[line.length - 1].x?.v, this))},${Y(0)}`, fill: colorFor(line[0]), opacity: 0.3 }));
        svg.append(ns("polyline", { points: pts, fill: "none", stroke: colorFor(line[0]), "stroke-width": 2.5, "stroke-linejoin": "round" }));
      }
      for (const m of ms) {
        const x = X(str(m.x?.v, this)), y = Y(Number(m.y?.v ?? 0));
        if (m.kind === "BarMark") svg.append(ns("rect", { x: x - (bw * series.length) / 2 + si * bw, y, width: bw, height: Y(0) - y, rx: 3, fill: colorFor(m) }));
        if (m.kind === "PointMark") svg.append(ns("circle", { cx: x, cy: y, r: 4, fill: colorFor(m) }));
        if (m.kind === "RuleMark") {
          svg.append(ns("line", { x1: pad, x2: W - 4, y1: y, y2: y, stroke: colorFor(m), "stroke-dasharray": "4 3" }));
          if (m.ann) { const t = ns("text", { x: (pad + W) / 2, y: y - 5, "text-anchor": "middle", "font-size": 9, "font-weight": 600, fill: colorFor(m) }); t.textContent = m.ann; svg.append(t); }
        }
      }
    }
    return h("div", { class: "sui-chart-wrap sui-grow-w" }, svg);
  }
}

// ------------------------------------------------------------------ helpers
/** `#Preview { … }` becomes a function the host calls; the rest of the file is left as written. */
/** #if / #elseif / #else / #endif, as a debug build on an iPhone: DEBUG, os(iOS), canImport(…) and the simulator
 *  are true. Dropped lines become blank, so error line numbers still match the editor. */
export function resolveConditionals(code) {
  if (!/^[ \t]*#if\b/m.test(code)) return code;
  const truth = (cond) => {
    const c = cond.trim()
      .replace(/\bDEBUG\b|\bos\(\s*iOS\s*\)|\bcanImport\(\s*\w+\s*\)|\btargetEnvironment\(\s*simulator\s*\)|\bswift\(\s*>=?[\d.\s]+\)|\bcompiler\(\s*>=?[\d.\s]+\)/g, "true")
      .replace(/\b(?!true\b)[A-Za-z_]\w*(\([^)]*\))?/g, "false");
    if (!/^[truefals!&|()\s]*$/.test(c)) return false;
    try { return Boolean(Function(`return (${c})`)()); } catch { return false; }
  };
  /** @type {{ on: boolean, taken: boolean, outer: boolean }[]} */
  const stack = [];
  const live = () => stack.every((f) => f.on);
  return code.split("\n").map((line) => {
    const m = /^[ \t]*#(if|elseif|else|endif)\b(.*)$/.exec(line);
    if (!m) return live() ? line : "";
    const [, kw, rest] = m;
    if (kw === "if") { const outer = live(); const on = truth(rest); stack.push({ on, taken: on, outer }); }
    else if (stack.length) {
      const top = stack[stack.length - 1];
      if (kw === "endif") stack.pop();
      else if (kw === "else") { top.on = !top.taken; top.taken = true; }
      else { top.on = !top.taken && truth(rest); top.taken ||= top.on; }
    }
    return "";
  }).join("\n");
}

function prepareSource(src) {
  let code = resolveConditionals(src), preview = false;
  code = code.replace(/^[ \t]*let _ = Self\._print\w*\(\)[^\n]*$/gm, ""); // a debugging aid: nothing to print here
  const re = /#Preview(\s*\([^)]*\))?\s*\{/g;
  let m;
  while ((m = re.exec(code))) {
    const open = m.index + m[0].length - 1;
    let depth = 0, close = -1;
    for (let i = open; i < code.length; i++) {
      const c = code[i];
      if (c === '"') { const j = code.indexOf('"', i + 1); if (j < 0) break; i = j; continue; }
      if (c === "{") depth++; else if (c === "}" && --depth === 0) { close = i; break; }
    }
    if (close < 0) break;
    const body = code.slice(open + 1, close);
    const fn = preview ? "" : `@ViewBuilder func __preview() -> some View {${body}}`;
    code = code.slice(0, m.index) + fn + code.slice(close + 1);
    preview = true;
    re.lastIndex = m.index + fn.length;
  }
  code = code.replace(/^\s*@main\s*$/m, "");
  return { code, preview };
}

function arg(v, label, i) {
  if (!v?.args) return undefined;
  if (i === "closure") { // the last unlabelled closure (trailing closure), or a labelled one
    for (let j = v.args.length - 1; j >= 0; j--) if (v.args[j].label === label && (v.args[j].v instanceof SFunc || v.args[j].v instanceof SBuiltin)) return v.args[j].v;
    return undefined;
  }
  if (label !== null) return v.args.find((a) => a.label === label)?.v;
  const unl = v.args.filter((a) => a.label === null && !(a.v instanceof SFunc));
  return unl[i ?? 0]?.v;
}
const truthy = (v) => v === true || (v instanceof SOpt && truthy(v.v));
/** The timing of a SwiftUI Animation value (.easeInOut(duration: 1).repeatForever(), .spring, Animation.linear …). */
function animTiming(v) {
  const chain = [];
  const argMap = (args) => {
    const m = new Map();
    (args ?? []).forEach((a, i) => { const x = a.v === true ? 1 : a.v === false ? 0 : num(a.v); if (x !== null) m.set(a.label ?? `_${i}`, x); });
    return m;
  };
  const walk = (s) => {
    if (!(s instanceof SSym)) return;
    if (s.base) walk(s.base);
    s.path.forEach((n, i) => { if (n !== "Animation") chain.push([n, i === s.path.length - 1 ? argMap(s.args) : new Map()]); });
  };
  walk(v);
  return chain.length ? timingOf(chain) : { ...DEFAULT_TIMING };
}
function parseTiming(json) {
  try { const t = JSON.parse(json ?? "{}"); if (t.iterations === "Infinity" || t.iterations === null) t.iterations = Infinity; return t; } catch { return { ...DEFAULT_TIMING }; }
}
/** A .transition(…) value as a short spec for the animator: "opacity", "scale", "slide", "move:bottom", "asym:a|b", "a+b". */
function transitionSpec(v) {
  if (!(v instanceof SSym)) return "opacity";
  const last = v.path[v.path.length - 1];
  const rest = () => { if (v.path.length > 1) { const r = new SSym(v.path.slice(0, -1)); r.base = v.base; return r; } return v.base; };
  const named = (l) => v.args?.find((a) => a.label === l)?.v;
  switch (last) {
    case "combined": return `${transitionSpec(rest())}+${transitionSpec(named("with") ?? v.args?.[0]?.v)}`;
    case "asymmetric": return `asym:${transitionSpec(named("insertion"))}|${transitionSpec(named("removal"))}`;
    case "move": return `move:${symName(named("edge") ?? v.args?.[0]?.v) ?? "bottom"}`;
    case "push": return `push:${symName(named("from") ?? v.args?.[0]?.v) ?? "trailing"}`;
    case "scale": { const k = num(named("scale") ?? v.args?.[0]?.v); return k !== null ? `scale:${k}` : "scale"; }
    case "offset": return `offset:${num(named("x")) ?? 0},${num(named("y")) ?? 0}`;
    case "slide": case "opacity": case "identity": return last;
    case "AnyTransition": return "opacity";
    default: return v.base ? transitionSpec(v.base) : "opacity";
  }
}
const SHAPE_KINDS = new Set(["Rectangle", "RoundedRectangle", "Circle", "Ellipse", "Capsule", "UnevenRoundedRectangle"]);
/** Circle().path(in: rect) and friends as a Path value. */
function shapePath(v, r) {
  const p = newPath();
  const rect = (x, y, w, hh) => makeRect(x, y, w, hh);
  if (v.kind === "Circle") { const d = Math.min(r.w, r.h); p.cmds.push(["addEllipse", [{ label: "in", v: rect(r.x + (r.w - d) / 2, r.y + (r.h - d) / 2, d, d) }]]); }
  else if (v.kind === "Ellipse") p.cmds.push(["addEllipse", [{ label: "in", v: r }]]);
  else if (v.kind === "Capsule") p.cmds.push(["addRoundedRect", [{ label: "in", v: r }, { label: "cornerRadius", v: Math.min(r.w, r.h) / 2 }]]);
  else if (v.kind === "RoundedRectangle") p.cmds.push(["addRoundedRect", [{ label: "in", v: r }, { label: "cornerRadius", v: num(arg(v, "cornerRadius")) ?? 10 }]]);
  else p.cmds.push(["addRect", [{ label: null, v: r }]]);
  return p;
}
/** A CSS colour (maybe a var() or color-mix()) as something a 2D canvas understands. */
function canvasColor(css, el) {
  if (!css) return "#000";
  if (!/var\(|color-mix/.test(css)) return css;
  const probe = document.createElement("span");
  probe.style.color = css; probe.style.display = "none";
  el.append(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c || "#000";
}
/** GraphicsContext.Shading: .color(.red), a Color, .linearGradient(…), .radialGradient(…), .conicGradient(…) */
function canvasShading(sh, gx) {
  const { c, el, live } = gx;
  if (sh instanceof SSym) {
    const last = sh.path[sh.path.length - 1];
    const a = (l) => sh.args?.find((x) => x.label === l)?.v;
    const stopsOf = (gv) => {
      const g = gv ?? sh.args?.[0]?.v;
      const cols = g instanceof SView || g instanceof SSym ? listOf(arg(/** @type {any} */ (g), "colors") ?? /** @type {any} */ (g).args?.find((x) => x.label === "colors")?.v, live) : listOf(g, live);
      return cols.map((col) => canvasColor(colorOf(col, live), el));
    };
    if (last === "color" && sh.args) return canvasColor(colorOf(sh.args[0]?.v, live), el);
    if (last === "linearGradient" || last === "radialGradient" || last === "conicGradient") {
      const cs = stopsOf(null);
      let grad;
      if (last === "linearGradient") { const [x0, y0] = ptOf(a("startPoint")) ?? [0, 0], [x1, y1] = ptOf(a("endPoint")) ?? [0, 100]; grad = c.createLinearGradient(x0, y0, x1, y1); }
      else if (last === "radialGradient") { const [cx, cy] = ptOf(a("center")) ?? [0, 0]; grad = c.createRadialGradient(cx, cy, num(a("startRadius")) ?? 0, cx, cy, num(a("endRadius")) ?? 100); }
      else { const [cx, cy] = ptOf(a("center")) ?? [0, 0]; grad = c.createConicGradient((angleDeg(a("angle")) * Math.PI) / 180, cx, cy); }
      cs.forEach((col, i) => grad.addColorStop(cs.length > 1 ? i / (cs.length - 1) : 0, col));
      return grad;
    }
  }
  return canvasColor(colorOf(sh, live) ?? "var(--label)", el);
}
function toPath2D(p) {
  if (p instanceof SSym && p.path[0] === "__path") return new Path2D(pathD(p.cmds ?? []));
  if (p instanceof SView && SHAPE_KINDS.has(p.kind)) return null;
  return new Path2D();
}
/** The members of a Canvas's GraphicsContext. */
function gctxMember(g, name, host) {
  const gx = g.gx, c = gx.c, live = gx.live;
  const A = (args, l) => args.find((x) => x.label === l)?.v;
  const fnOf = (f) => new SBuiltin(name, f);
  switch (name) {
    case "fill": return fnOf((args) => { c.save(); c.fillStyle = canvasShading(A(args, "with"), gx); const st = A(args, "style"); c.fill(toPath2D(args[0]?.v) ?? new Path2D(), st instanceof SSym && /eoFill|evenOdd/.test(st.path.join(".")) ? "evenodd" : "nonzero"); c.restore(); return undefined; });
    case "stroke": return fnOf((args) => {
      c.save();
      c.strokeStyle = canvasShading(A(args, "with"), gx);
      const st = A(args, "style");
      c.lineWidth = num(A(args, "lineWidth")) ?? (st instanceof SView ? num(arg(st, "lineWidth")) : null) ?? 1;
      if (st instanceof SView) {
        const cap = symName(arg(st, "lineCap")), join = symName(arg(st, "lineJoin"));
        if (cap) c.lineCap = cap === "round" ? "round" : cap === "square" ? "square" : "butt";
        if (join) c.lineJoin = join === "round" ? "round" : join === "bevel" ? "bevel" : "miter";
        const dash = listOf(arg(st, "dash"), live).map((x) => num(x) ?? 0); if (dash.length) c.setLineDash(dash);
      }
      c.stroke(toPath2D(args[0]?.v) ?? new Path2D());
      c.restore();
      return undefined;
    });
    case "draw": return fnOf((args) => { drawOnCanvas(gx, args[0]?.v, A(args, "at"), A(args, "in"), A(args, "anchor")); return undefined; });
    case "translateBy": return fnOf((args) => { c.translate(num(A(args, "x")) ?? 0, num(A(args, "y")) ?? 0); return undefined; });
    case "scaleBy": return fnOf((args) => { c.scale(num(A(args, "x")) ?? 1, num(A(args, "y")) ?? 1); return undefined; });
    case "rotate": return fnOf((args) => { c.rotate((angleDeg(A(args, "by") ?? args[0]?.v) * Math.PI) / 180); return undefined; });
    case "clip": return fnOf((args) => { c.clip(toPath2D(A(args, "to") ?? args[0]?.v) ?? new Path2D()); return undefined; });
    case "addFilter": return fnOf((args) => {
      const f = args[0]?.v;
      if (f instanceof SSym) {
        const k = f.path[f.path.length - 1], fa = (l) => f.args?.find((x) => x.label === l)?.v;
        if (k === "blur") c.filter = `blur(${num(fa("radius")) ?? 0}px)`;
        if (k === "shadow") { c.shadowColor = canvasColor(colorOf(fa("color"), live) ?? "rgba(0,0,0,.33)", gx.el); c.shadowBlur = num(fa("radius")) ?? 0; c.shadowOffsetX = num(fa("x")) ?? 0; c.shadowOffsetY = num(fa("y")) ?? 0; }
      }
      return undefined;
    });
    case "drawLayer": return fnOf((args) => { const f = args.find((x) => x.v instanceof SFunc)?.v; c.save(); if (f) host.api?.call?.(f, [g]); c.restore(); return undefined; });
    case "resolve": return fnOf((args) => args[0]?.v);
    case "opacity": return c.globalAlpha;
    case "size": return geoSize(gx.el.clientWidth, gx.el.clientHeight);
  }
  return undefined;
}
/** context.draw(Text(…) / Image(systemName:), at: point, anchor:) or in: rect */
function drawOnCanvas(gx, view, at, inRect, anchor) {
  const { c, el, live } = gx;
  if (!(view instanceof SView)) { if (typeof view === "string") view = new SView("Text", [{ label: null, v: view }]); else return; }
  const mod = (n) => view.mods.find((m) => m.name === n)?.args[0]?.v;
  const col = canvasColor(colorOf(mod("foregroundStyle") ?? mod("foregroundColor"), live) ?? "var(--label)", el);
  const r = rectOf(inRect);
  const [px, py] = r ? [r.x + r.w / 2, r.y + r.h / 2] : ptOf(at) ?? [0, 0];
  const an = symName(anchor) ?? "center";
  if (view.kind === "Text") {
    const text = str(arg(view, null, 0), live);
    let font = fontCss(mod("font"), live) ?? "17px -apple-system, system-ui, sans-serif";
    if (view.mods.some((m) => m.name === "bold")) font = font.replace(/^(\d{3} )?/, "700 ");
    c.save();
    c.font = font.replace(/\/[\d.]+px/, "");
    c.fillStyle = col;
    c.textAlign = /eading/.test(an) ? "left" : /railing/.test(an) ? "right" : "center";
    c.textBaseline = /^top/.test(an) ? "top" : /^bottom/.test(an) ? "bottom" : "middle";
    c.fillText(text, px, py);
    c.restore();
    return;
  }
  if (view.kind === "Image" && arg(view, "systemName") !== undefined) {
    const size = r ? Math.min(r.w, r.h) : 24;
    const svg = icon(str(arg(view, "systemName"), live), { size });
    svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    svg.setAttribute("color", col);
    const src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.outerHTML.replace(/currentColor/g, col));
    const put = (img) => c.drawImage(img, px - size / 2, py - size / 2, size, size);
    const ready = CANVAS_IMAGES.get(src);
    if (ready?.complete) { put(ready); return; } // drawn before: no wait, so a ticking TimelineView does not flash it
    const img = ready ?? new Image();
    const tr = c.getTransform(), alpha = c.globalAlpha;
    img.addEventListener("load", () => { c.save(); c.setTransform(tr); c.globalAlpha = alpha; put(img); c.restore(); }, { once: true });
    if (!ready) { if (CANVAS_IMAGES.size > 200) CANVAS_IMAGES.clear(); CANVAS_IMAGES.set(src, img); img.src = src; }
  }
}
/** Symbol images already loaded for Canvas drawing, by data URL. */
const CANVAS_IMAGES = new Map();
/** Inline Markdown as DOM nodes (the subset SwiftUI's Text renders). */
function markdown(src) {
  const out = [];
  const re = /\*\*(.+?)\*\*|__(.+?)__|\*(.+?)\*|\b_(.+?)_\b|`(.+?)`|~~(.+?)~~|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0, m;
  while ((m = re.exec(src))) {
    if (m.index > last) out.push(src.slice(last, m.index));
    if (m[1] ?? m[2]) out.push(h("b", {}, ...markdown(m[1] ?? m[2])));
    else if (m[3] ?? m[4]) out.push(h("i", {}, ...markdown(m[3] ?? m[4])));
    else if (m[5]) out.push(h("code", { class: "sui-code", text: m[5] }));
    else if (m[6]) out.push(h("s", {}, ...markdown(m[6])));
    else out.push(h("a", { class: "sui-link", href: /^https?:/.test(m[8]) ? m[8] : "#", target: "_blank", rel: "noopener" }, ...markdown(m[7])));
    last = re.lastIndex;
  }
  if (last < src.length) out.push(src.slice(last));
  return out;
}
const PATH_METHODS = new Set(["move", "addLine", "addLines", "addQuadCurve", "addCurve", "addArc", "addRect", "addRects", "addEllipse", "addRoundedRect", "closeSubpath", "addPath"]);
function newPath() { const p = new SSym(["__path"]); p.cmds = []; return p; }
/** CGRect values: our own __rect, or CGRect(x:y:width:height:) / CGRect(origin:size:) */
function makeRect(x, y, w, hh) { const r = new SSym(["__rect"]); r.x = x; r.y = y; r.w = w; r.h = hh; return r; }
function rectOf(v) {
  if (v instanceof SSym && v.path[0] === "__rect") return v;
  if (v instanceof SSym && v.path[0] === "CGRect" && v.args) {
    const g = (l) => num(v.args.find((a) => a.label === l)?.v);
    const o = v.args.find((a) => a.label === "origin")?.v, sz = v.args.find((a) => a.label === "size")?.v;
    if (o || sz) { const po = ptOf(o) ?? [0, 0]; const sa = sz instanceof SSym && sz.args ? sz.args : []; return makeRect(po[0], po[1], num(sa.find((a) => a.label === "width")?.v) ?? 0, num(sa.find((a) => a.label === "height")?.v) ?? 0); }
    return makeRect(g("x") ?? 0, g("y") ?? 0, g("width") ?? 0, g("height") ?? 0);
  }
  return null;
}
function ptOf(v) {
  if (v instanceof SSym && v.path[0] === "CGPoint" && v.args) return [num(v.args.find((a) => a.label === "x")?.v) ?? 0, num(v.args.find((a) => a.label === "y")?.v) ?? 0];
  if (v instanceof SSym && v.path[0] === "CGPoint" && v.path[1] === "zero") return [0, 0];
  return null;
}
function point(x, y) { return new SSym(["CGPoint"], [{ label: "x", v: x }, { label: "y", v: y }]); }
function rectMember(r, name) {
  switch (name) {
    case "minX": return r.x; case "midX": return r.x + r.w / 2; case "maxX": return r.x + r.w;
    case "minY": return r.y; case "midY": return r.y + r.h / 2; case "maxY": return r.y + r.h;
    case "width": return r.w; case "height": return r.h;
    case "size": return geoSize(r.w, r.h);
    case "origin": return point(r.x, r.y);
    case "insetBy": return new SBuiltin(name, (args) => { const dx = num(args.find((a) => a.label === "dx")?.v) ?? 0, dy = num(args.find((a) => a.label === "dy")?.v) ?? 0; return makeRect(r.x + dx, r.y + dy, r.w - 2 * dx, r.h - 2 * dy); });
  }
  return 0;
}
/** SVG path data from recorded Path commands (SwiftUI's y axis points down, like SVG's). */
function pathD(cmds) {
  const out = [];
  let cur = null, start = null;
  const P = (v) => ptOf(v) ?? [0, 0];
  const A = (args, l) => args.find((a) => a.label === l)?.v;
  const f = (n) => Math.round(n * 100) / 100;
  for (const [name, args] of cmds) {
    switch (name) {
      case "move": { const [x, y] = P(A(args, "to")); out.push(`M${f(x)} ${f(y)}`); cur = start = [x, y]; break; }
      case "addLine": { const [x, y] = P(A(args, "to")); out.push(`${cur ? "L" : "M"}${f(x)} ${f(y)}`); if (!cur) start = [x, y]; cur = [x, y]; break; }
      case "addLines": { const pts = (A(args, null) ?? args[0]?.v)?.items ?? []; pts.forEach((pt, i) => { const [x, y] = P(pt); out.push(`${i === 0 ? "M" : "L"}${f(x)} ${f(y)}`); if (i === 0) start = [x, y]; cur = [x, y]; }); break; }
      case "addQuadCurve": { const [x, y] = P(A(args, "to")), [cx, cy] = P(A(args, "control")); out.push(`Q${f(cx)} ${f(cy)} ${f(x)} ${f(y)}`); cur = [x, y]; break; }
      case "addCurve": { const [x, y] = P(A(args, "to")), [ax, ay] = P(A(args, "control1")), [bx, by] = P(A(args, "control2")); out.push(`C${f(ax)} ${f(ay)} ${f(bx)} ${f(by)} ${f(x)} ${f(y)}`); cur = [x, y]; break; }
      case "addArc": {
        const [cx, cy] = P(A(args, "center")), r = num(A(args, "radius")) ?? 0;
        const a0 = angleDeg(A(args, "startAngle")), a1 = angleDeg(A(args, "endAngle"));
        const cw = A(args, "clockwise") === true;
        // SwiftUI's "clockwise" is in flipped coordinates: on screen, clockwise: false sweeps clockwise
        let sweep = cw ? a0 - a1 : a1 - a0;
        sweep = ((sweep % 360) + 360) % 360;
        if (sweep === 0 && a0 !== a1) sweep = 360;
        const pt = (deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
        const [sx, sy] = pt(a0);
        out.push(`${cur ? "L" : "M"}${f(sx)} ${f(sy)}`);
        if (!cur) start = [sx, sy];
        const dir = cw ? -1 : 1, flag = cw ? 0 : 1;
        let done = 0, at = a0;
        while (done < sweep) { const step = Math.min(180, sweep - done); at += dir * step; done += step; const [ex, ey] = pt(at); out.push(`A${f(r)} ${f(r)} 0 0 ${flag} ${f(ex)} ${f(ey)}`); }
        cur = pt(a0 + dir * sweep);
        break;
      }
      case "addRect": case "addRects": {
        const rs = name === "addRects" ? (args[0]?.v?.items ?? []) : [args[0]?.v];
        for (const rv of rs) { const r = rectOf(rv); if (r) { out.push(`M${f(r.x)} ${f(r.y)}h${f(r.w)}v${f(r.h)}h${f(-r.w)}Z`); cur = start = [r.x, r.y]; } }
        break;
      }
      case "addEllipse": { const r = rectOf(A(args, "in")); if (r) { const rx = r.w / 2, ry = r.h / 2, cx = r.x + rx; out.push(`M${f(cx)} ${f(r.y)}A${f(rx)} ${f(ry)} 0 1 1 ${f(cx)} ${f(r.y + r.h)}A${f(rx)} ${f(ry)} 0 1 1 ${f(cx)} ${f(r.y)}Z`); cur = start = [cx, r.y]; } break; }
      case "addRoundedRect": {
        const r = rectOf(A(args, "in"));
        if (!r) break;
        const cs = A(args, "cornerSize");
        let k = num(A(args, "cornerRadius")) ?? (cs instanceof SSym && cs.args ? num(cs.args.find((a) => a.label === "width")?.v) : null) ?? 0;
        k = Math.min(k, r.w / 2, r.h / 2);
        out.push(`M${f(r.x + k)} ${f(r.y)}H${f(r.x + r.w - k)}A${f(k)} ${f(k)} 0 0 1 ${f(r.x + r.w)} ${f(r.y + k)}V${f(r.y + r.h - k)}A${f(k)} ${f(k)} 0 0 1 ${f(r.x + r.w - k)} ${f(r.y + r.h)}H${f(r.x + k)}A${f(k)} ${f(k)} 0 0 1 ${f(r.x)} ${f(r.y + r.h - k)}V${f(r.y + k)}A${f(k)} ${f(k)} 0 0 1 ${f(r.x + k)} ${f(r.y)}Z`);
        cur = start = [r.x + k, r.y];
        break;
      }
      case "addPath": { const q = args[0]?.v; if (q?.cmds) out.push(pathD(q.cmds)); break; }
      case "closeSubpath": out.push("Z"); cur = start; break;
    }
  }
  return out.join("");
}
/** .fill / .stroke on a Path or custom Shape. A gradient fill becomes an SVG gradient. */
function paintPath(el, live, paint, stroke) {
  const pe = el.__svgPath, svg = pe.ownerSVGElement;
  let col = colorOf(paint, live);
  if (!col && paint instanceof SView && /Gradient$/.test(paint.kind)) {
    const id = "g" + Math.random().toString(36).slice(2, 9);
    const svgNS = "http://www.w3.org/2000/svg";
    const radial = paint.kind !== "LinearGradient";
    const g = document.createElementNS(svgNS, radial ? "radialGradient" : "linearGradient");
    g.setAttribute("id", id);
    if (!radial) {
      const pts = { top: [0.5, 0], bottom: [0.5, 1], leading: [0, 0.5], trailing: [1, 0.5], topLeading: [0, 0], topTrailing: [1, 0], bottomLeading: [0, 1], bottomTrailing: [1, 1], center: [0.5, 0.5] };
      const s0 = pts[symName(arg(paint, "startPoint"))] ?? [0.5, 0], s1 = pts[symName(arg(paint, "endPoint"))] ?? [0.5, 1];
      g.setAttribute("x1", s0[0]); g.setAttribute("y1", s0[1]); g.setAttribute("x2", s1[0]); g.setAttribute("y2", s1[1]);
    }
    const cs = listOf(arg(paint, "colors"), live).map((c) => colorOf(c, live) ?? "transparent");
    cs.forEach((c, i) => { const st = document.createElementNS(svgNS, "stop"); st.setAttribute("offset", String(cs.length > 1 ? i / (cs.length - 1) : 0)); st.setAttribute("stop-color", c); g.append(st); });
    const defs = document.createElementNS(svgNS, "defs"); defs.append(g); svg.prepend(defs);
    col = `url(#${id})`;
  }
  col ??= "currentColor";
  if (!stroke) { pe.setAttribute("fill", col); return; }
  pe.setAttribute("fill", "none");
  pe.setAttribute("stroke", col);
  pe.setAttribute("stroke-width", String(stroke.lw ?? 1));
  if (stroke.cap) pe.setAttribute("stroke-linecap", { round: "round", square: "square", butt: "butt" }[stroke.cap] ?? "butt");
  if (stroke.join) pe.setAttribute("stroke-linejoin", { round: "round", bevel: "bevel", miter: "miter" }[stroke.join] ?? "miter");
  if (stroke.dash?.length && !pe.getAttribute("pathLength")) pe.setAttribute("stroke-dasharray", stroke.dash.join(" "));
}
function num(v) {
  if (v === undefined || v === null || v === NIL) return null;
  if (v instanceof SOpt) return num(v.v);
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "number") return v;
  return null;
}
const isInf = (v) => v === Infinity || (v instanceof SSym && v.path[v.path.length - 1] === "infinity");
function unwrapOpt(v) { return v instanceof SOpt ? v.v : v; }
function flagOn(fl) { const v = fl.box.get(); return fl.item ? v !== NIL && v !== undefined && v !== null : truthy(v); }
function symName(v) { return v instanceof SSym ? v.path[v.path.length - 1] : typeof v === "string" ? v : null; }
function typeName(v) { if (v instanceof SType) return v.name; if (v instanceof SSym) return v.path[0]; return null; }
function str(v, live) {
  if (v === undefined || v === null) return "";
  if (typeof v === "string") return v;
  if (v instanceof SBox) return str(v.get(), live);
  if (v instanceof SView && v.kind === "Text") return str(arg(v, null, 0), live);
  if (v instanceof SSym && v.path[0] === "Date" && v.t !== undefined) return dateFormat(v);
  return live?.api ? live.api.describe(v) : String(v);
}
function listOf(v, live) {
  if (v instanceof SBox) return listOf(v.get(), live);
  if (v instanceof SArray) return v.items;
  if (v instanceof SRange) { const out = []; const lo = Number(v.lo), hi = Number(v.hi) + (v.closed ? 1 : 0); for (let i = lo; i < hi && out.length < 500; i++) out.push(BigInt(i)); return out; }
  if (v instanceof SOpt) return listOf(v.v, live);
  if (v && typeof v === "object" && v.map instanceof Map) return [...v.map.values()].map((e) => (Array.isArray(e) ? new STuple([e[0], e[1]], ["key", "value"]) : e));
  return [];
}
function colorOf(v, live) {
  if (v === undefined || v === null || v === NIL) return null;
  if (v instanceof SView && v.kind === "Color") {
    const a0 = arg(v, null, 0);
    const r = num(arg(v, "red")), g = num(arg(v, "green")), b = num(arg(v, "blue"));
    const hue = num(arg(v, "hue")), white = num(arg(v, "white"));
    let c = typeof a0 === "string" ? (a0 === "AccentColor" ? "var(--tint)" : "var(--label)")
      : a0 instanceof SSym ? colorOf(a0, live) ?? "var(--label)"
      : r !== null ? `rgba(${r * 255},${(g ?? 0) * 255},${(b ?? 0) * 255},${num(arg(v, "opacity")) ?? 1})`
      : hue !== null ? `hsl(${hue * 360} ${(num(arg(v, "saturation")) ?? 1) * 100}% ${(num(arg(v, "brightness")) ?? 1) * 50}%)`
      : white !== null ? `rgb(${white * 255},${white * 255},${white * 255})`
      : "var(--label)";
    // .opacity(_:) on any colour (Color(red:green:blue:).opacity(0.5), a let constant's .opacity, …)
    for (const m of v.mods) if (m.name === "opacity") c = `color-mix(in srgb, ${c} ${(num(m.args[0]?.v) ?? 1) * 100}%, transparent)`;
    return c;
  }
  if (v instanceof SSym) {
    if (v.path[0] === "__hex") return String(v.args?.[0]?.v ?? "#000");
    const last = v.path[v.path.length - 1];
    if (last === "opacity" && v.base) return `color-mix(in srgb, ${colorOf(v.base, live) ?? "var(--label)"} ${(num(v.args?.[0]?.v) ?? 1) * 100}%, transparent)`;
    if (last === "gradient" && v.base) return colorOf(v.base, live);
    if (["secondary", "tertiary", "primary"].includes(last) && v.base) return COLORS[last];
    const name = v.path.find((p) => p in COLORS);
    if (name) {
      let c = COLORS[name];
      if (v.args && last === "opacity") c = `color-mix(in srgb, ${c} ${(num(v.args[0]?.v) ?? 1) * 100}%, transparent)`;
      return c;
    }
    if (last === "tint") return "var(--tint)";
    // materials: the page colour, translucent (frosted white in light mode, smoky in dark)
    const mat = { ultraThinMaterial: 0.4, thinMaterial: 0.55, regularMaterial: 0.7, thickMaterial: 0.82, ultraThickMaterial: 0.9, bar: 0.8 }[last];
    if (mat) return `color-mix(in srgb, var(--bg-cell) ${Math.round(mat * 100)}%, transparent)`;
    return null;
  }
  if (v instanceof SView && /Gradient$/.test(v.kind)) return null;
  return null;
}
/** The CSS corner radius of a shape view (for background(_:in:), clipShape and the like). */
function shapeRadius(sh) {
  if (!(sh instanceof SView)) return null;
  if (sh.kind === "Capsule") return "9999px";
  if (sh.kind === "Circle" || sh.kind === "Ellipse") return "50%";
  if (sh.kind === "RoundedRectangle") return `${num(arg(sh, "cornerRadius")) ?? 10}px`;
  return null;
}
function gradientCss(v, live) {
  // stops: [.init(color: …, location: 0.5), Gradient.Stop(color:location:)]
  const stops = listOf(arg(v, "stops"), live).map((st) => {
    const sa = st instanceof SSym || st instanceof SView ? st.args : null;
    const col = sa?.find((x) => x.label === "color")?.v;
    const loc = num(sa?.find((x) => x.label === "location")?.v);
    return col !== undefined ? `${colorOf(col, live) ?? "transparent"}${loc !== null ? ` ${Math.round(loc * 1000) / 10}%` : ""}` : null;
  }).filter(Boolean);
  const colors = stops.length ? stops : listOf(arg(v, "colors"), live).map((c) => colorOf(c, live) ?? "transparent");
  const g = arg(v, "gradient");
  const cs = colors.length ? colors : g instanceof SView ? listOf(arg(g, "colors"), live).map((c) => colorOf(c, live)) : ["#007aff", "#5856d6"];
  const dir = { top: "to top", bottom: "to bottom", leading: "to left", trailing: "to right", topLeading: "to top left", topTrailing: "to top right", bottomLeading: "to bottom left", bottomTrailing: "to bottom right" };
  if (v.kind === "LinearGradient") return `linear-gradient(${dir[symName(arg(v, "endPoint"))] ?? "to bottom"}, ${cs.join(", ")})`;
  if (v.kind === "AngularGradient") return `conic-gradient(${cs.join(", ")})`;
  return `radial-gradient(circle, ${cs.join(", ")})`;
}
function fontCss(v, live) {
  if (!(v instanceof SSym)) return null;
  let size = 17, weight = 400, line = 22, family = "", style = "";
  for (let s = v; s; s = s.base) {
    for (const p of s.path) if (FONTS[p]) [size, weight, line] = FONTS[p];
    const last = s.path[s.path.length - 1];
    if (last === "system" && s.args) {
      const sz = num(s.args.find((a) => a.label === "size")?.v ?? s.args[0]?.v);
      if (sz !== null) { size = sz; line = Math.round(sz * 1.25); }
      const w = s.args.find((a) => a.label === "weight")?.v; if (w) weight = WEIGHTS[symName(w)] ?? weight;
      const d = s.args.find((a) => a.label === "design")?.v; if (d) family = designFont(symName(d));
    }
    if (last === "weight" && s.args) weight = WEIGHTS[symName(s.args[0]?.v)] ?? weight;
    if (last === "bold") weight = 700;
    if (last === "italic") style = "italic ";
    if (last === "monospaced") family = designFont("monospaced");
  }
  return `${style}${weight} ${size}px/${line}px ${family && family !== "inherit" ? family : SYSTEM_FONT}`;
}
const SYSTEM_FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Text', InterVariable, Inter, system-ui, sans-serif";
function designFont(d) { return d === "rounded" ? "ui-rounded, 'SF Pro Rounded', system-ui, sans-serif" : d === "monospaced" ? "ui-monospace, SFMono-Regular, Menlo, monospace" : d === "serif" ? "ui-serif, 'New York', Georgia, serif" : "inherit"; }
function zAlign(a) {
  const m = { center: ["center", "center"], top: ["start", "center"], bottom: ["end", "center"], leading: ["center", "start"], trailing: ["center", "end"],
    topLeading: ["start", "start"], topTrailing: ["start", "end"], bottomLeading: ["end", "start"], bottomTrailing: ["end", "end"] };
  return m[a] ?? m.center;
}
function angleDeg(v) {
  if (!(v instanceof SSym)) return num(v) ?? 0;
  const n = num(v.args?.[0]?.v) ?? 0;
  return v.path[v.path.length - 1] === "radians" ? (n * 180) / Math.PI : n;
}
function urlOf(v) {
  if (v instanceof SOpt) return urlOf(v.v);
  if (v instanceof SSym) { const s = v.args?.find((a) => a.label === "string")?.v ?? v.args?.[0]?.v; return typeof s === "string" && /^https?:/.test(s) ? s : "#"; }
  return typeof v === "string" && /^https?:/.test(v) ? v : "#";
}
function barItem(el) {
  el.classList.add("bar-btn", "lg");
  if (!el.textContent.trim()) el.classList.add("icon-only");
  return el;
}
function sfIcon(name, size = 22) { const s = icon(name, { size }); s.classList.add("sui-sf"); return s; }
function numberFormat(n, fmt) {
  const x = Number(n);
  const name = fmt instanceof SSym ? fmt.path[fmt.path.length - 1] : "";
  const root = fmt instanceof SSym ? fmt.path[0] : "";
  if (root === "currency" || name === "currency") {
    const code = String(fmt.args?.find((a) => a.label === "code")?.v ?? "USD");
    try { return new Intl.NumberFormat(code === "INR" ? "en-IN" : undefined, { style: "currency", currency: code }).format(x); } catch { return x.toFixed(2); }
  }
  if (name === "percent" || root === "percent") return `${Math.round(x * 100)}%`;
  if (name === "precision" || /fractionLength/.test(JSON.stringify(fmt?.args?.map((a) => a.label) ?? []))) {
    const fl = fmt.args?.[0]?.v instanceof SSym ? num(fmt.args[0].v.args?.[0]?.v) : null;
    return fl !== null ? x.toFixed(fl) : String(x);
  }
  return Number.isInteger(x) ? x.toLocaleString() : x.toLocaleString(undefined, { maximumFractionDigits: 3 });
}
function dateVal(ms) { const d = new SSym(["Date"]); d.t = ms; return d; }
function dateMember(d, name) {
  const t = d.t;
  switch (name) {
    case "timeIntervalSince1970": return t / 1000;
    case "formatted": return new SBuiltin("formatted", (args) => dateFormat(d, args[0]?.v, args[1]?.v));
    case "timeIntervalSinceReferenceDate": return t / 1000 - 978307200;
    case "addingTimeInterval": return new SBuiltin(name, (args) => dateVal(t + Number(args[0]?.v ?? 0) * 1000));
    case "timeIntervalSince": return new SBuiltin(name, (args) => (t - (args[0]?.v?.t ?? 0)) / 1000);
    case "description": return new Date(t).toISOString();
    default: return undefined;
  }
}
/** A Button's action: Button("Title") { … }, Button(action: …), Button { … } label: { … }, Button(role: …) { … } label: { … }. */
function buttonAction(v) {
  const named = arg(v, "action");
  if (named !== undefined) return named;
  // the unlabelled closures in order: Button("Title") { action }, Button { action } label: { … }, Button(action) { label }
  const fns = (v.args ?? []).filter((x) => x.label === null && (x.v instanceof SFunc || x.v instanceof SBuiltin)).map((x) => x.v);
  return fns[0] ?? null;
}

/** Duration.seconds(125).formatted(.time(pattern: .minuteSecond)) → "2:05"; plain .formatted() → "2 min, 5 sec" */
function durationText(v, style) {
  const n = Number(v.args?.[0]?.v ?? 0), unit = v.path[1];
  const secs = n * ({ seconds: 1, milliseconds: 0.001, microseconds: 1e-6, nanoseconds: 1e-9 }[unit] ?? 1);
  const pat = style instanceof SSym ? style.args?.find((x) => x.label === "pattern")?.v : null;
  const p = pat instanceof SSym ? pat.path[pat.path.length - 1] : null;
  const s = Math.round(secs), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60, two = (x) => String(x).padStart(2, "0");
  if (p === "minuteSecond") return `${Math.floor(s / 60)}:${two(r)}`;
  if (p === "hourMinute") return `${h}:${two(Math.round((s % 3600) / 60))}`;
  if (p === "hourMinuteSecond") return `${h}:${two(m)}:${two(r)}`;
  return [h && `${h} hr`, m && `${m} min`, (r || !s) && `${r} sec`].filter(Boolean).join(", ");
}

function dateFormat(d, a, b) {
  const dt = new Date(d.t);
  const n = (v) => (v instanceof SSym ? v.path[v.path.length - 1] : null);
  const da = n(a), tb = n(b);
  // .formatted(.dateTime.year().month()): only the fields asked for, as Foundation's en_US style writes them
  if (a instanceof SSym && a.path[0] === "dateTime") {
    const parts = a.path.slice(1), o = /** @type {Intl.DateTimeFormatOptions} */ ({});
    for (const p of parts) {
      if (p === "year") o.year = "numeric"; else if (p === "month") o.month = "short"; else if (p === "day") o.day = "numeric";
      else if (p === "weekday") o.weekday = "short"; else if (p === "hour") o.hour = "numeric"; else if (p === "minute") o.minute = "2-digit"; else if (p === "second") o.second = "2-digit";
    }
    return parts.length ? dt.toLocaleString("en-US", o) : dt.toLocaleString("en-US", { dateStyle: "short", timeStyle: "short" });
  }
  // .formatted(date: .abbreviated, time: .shortened) and friends
  const DS = { numeric: "short", abbreviated: "medium", long: "long", complete: "full" }, TS = { shortened: "short", standard: "medium", complete: "long" };
  if (DS[da] || TS[tb] || (da === "omitted" && TS[tb]) || (tb === "omitted" && DS[da])) {
    const o = /** @type {Intl.DateTimeFormatOptions} */ ({});
    if (DS[da]) o.dateStyle = /** @type {any} */ (DS[da]);
    if (TS[tb]) o.timeStyle = /** @type {any} */ (TS[tb]);
    return dt.toLocaleString("en-US", o);
  }
  if (da === "time" || da === "shortened" && !b) return dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (da === "date") return dt.toLocaleDateString();
  if (da === "relative") return "now";
  if (da === "omitted" || tb === "omitted") return dt.toLocaleDateString(undefined, { dateStyle: "medium" });
  if (tb === "omitted") return dt.toLocaleDateString();
  return dt.toLocaleString([], { dateStyle: "short", timeStyle: "short" });
}
function geoSize(w, hh) { const s = new SSym(["__geo"]); s.w = w; s.h = hh; return s; }
