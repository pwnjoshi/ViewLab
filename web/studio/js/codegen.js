// SwiftUI source generation. Output targets Apple's SwiftUI (iOS 17+) so the files can be
// dropped into an Xcode "App" project; the same subset is the goal for the WebUI runtime.
import { CATALOG, swiftTypeName, swiftVarName, walk, screenById, minOSOf, versionLess, splitList, parseData, parseTree, imageExt } from "./model.js";

const q = (s) => `"${String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "")}"`;
const hexToSwift = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => (v / 255).toFixed(3).replace(/0+$/, "").replace(/\.$/, ".0");
  return `Color(red: ${f(n >> 16)}, green: ${f((n >> 8) & 255)}, blue: ${f(n & 255)})`;
};
const STYLE = (c) =>
  c === "primary" ? null : c === "secondary" ? ".secondary" : c === "accent" ? ".tint" : c === "white" ? ".white" : `.${c}`;
const oneLine = (s) => String(s).replace(/[\r\n]+/g, " ");
const num = (v) => (Number.isInteger(Number(v)) ? String(Number(v)) : String(Number(Number(v).toFixed(4))));
/** A string literal that keeps the "\(name)" interpolations of the enclosing ForEach's loop variable. */
const qs = (s, ctx) => {
  let lit = q(s);
  for (const v of ctx?.loopVars ?? []) lit = lit.split(`\\\\(${v})`).join(`\\(${v})`);
  return lit;
};
const isHexColor = (v) => /^#[0-9a-f]{6}$/i.test(String(v));
/** A colour name as a ShapeStyle (.fill(…), .foregroundStyle(…)). */
const shapeStyle = (c) => (c === "accent" ? ".tint" : isHexColor(c) ? hexToSwift(c) : `.${c || "primary"}`);
/** A colour name as a Color value (gradient stops, Color views). */
const colorValue = (c) => (c === "accent" ? ".accentColor" : isHexColor(c) ? hexToSwift(c) : `.${c || "primary"}`);
const colorList = (s) => `[${(splitList(s).length ? splitList(s) : ["blue"]).map(colorValue).join(", ")}]`;
const urlExpr = (u) => `URL(string: ${q(u)})`;
/** .frame(width:height:) from a width/height pair (0 = not fixed). */
const frameMod = (p) => {
  const w = Number(p.width) > 0 ? `width: ${num(p.width)}` : "", hh = Number(p.height) > 0 ? `height: ${num(p.height)}` : "";
  return w || hh ? [`.frame(${[w, hh].filter(Boolean).join(", ")})`] : [];
};

class Out {
  constructor() { this.lines = []; this.depth = 0; }
  line(s = "") { this.lines.push(s ? "    ".repeat(this.depth) + s : ""); return this; }
  open(s) { this.line(s); this.depth++; return this; }
  close(s = "}") { this.depth--; this.line(s); return this; }
  /** Modifiers: aligned with a closing brace (Xcode style), indented after a one-line view. */
  mods(list) {
    if (!list.length) return;
    const afterBrace = this.lines[this.lines.length - 1].trim().endsWith("}");
    if (!afterBrace) this.depth++;
    list.forEach((m) => this.line(m));
    if (!afterBrace) this.depth--;
  }
  toString() { return this.lines.join("\n") + "\n"; }
}

export function typeNames(project) {
  const used = new Set(["ContentView", "RowLabel", "IconTile", swiftTypeName(project.name) + "App"]);
  const map = new Map();
  for (const s of project.screens) {
    let base = swiftTypeName(s.name || "Screen");
    if (!/View$/.test(base)) base += "View";
    let n = base, i = 2;
    while (used.has(n)) n = base.replace(/View$/, "") + i++ + "View";
    used.add(n);
    map.set(s.id, n);
  }
  return map;
}

/** Returns { "<App>/<File>.swift": source, ... } */
export function generate(project) {
  const app = swiftTypeName(project.name) || "MyApp";
  const names = typeNames(project);
  const files = {};
  // project.files: "@app", "@content", "@components" are hand-edited versions of the generated files;
  // other keys ("Models/Item.swift") are the user's own files, relative to the app folder.
  const own = project.files ?? {};
  files[`${app}/${app}App.swift`] = own["@app"] ?? appFile(project, app);
  files[`${app}/ContentView.swift`] = own["@content"] ?? contentView(project, names);
  // A screen edited in the Code editor keeps the user's exact source. A code-only project (the App
  // template) has no design screens or helper views: just the app file, ContentView and the user's files.
  if (!project.codeOnly) for (const s of project.screens) files[`${app}/Views/${names.get(s.id)}.swift`] = s.source ?? screenFile(project, s, names);
  if (!project.codeOnly) files[`${app}/Views/Components.swift`] = own["@components"] ?? componentsFile(project);
  for (const [k, v] of Object.entries(own)) if (!k.startsWith("@") && !files[`${app}/${k}`]) files[`${app}/${k}`] = v;
  Object.assign(files, assetCatalog(project, app));
  return files;
}

/** Assets.xcassets: AccentColor (the project's accent) and an AppIcon slot, as Xcode lays them out. */
function assetCatalog(project, app) {
  const hex = /^#[0-9a-f]{6}$/i.test(project.accent ?? "") ? project.accent : "#0a84ff";
  const c = (i) => (parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255).toFixed(3);
  const info = { author: "xcode", version: 1 };
  const json = (o) => JSON.stringify(o, null, 2) + "\n";
  const dir = `${app}/Assets.xcassets`;
  return {
    [`${dir}/Contents.json`]: json({ info }),
    [`${dir}/AccentColor.colorset/Contents.json`]: json({ colors: [{ color: { "color-space": "srgb", components: { red: c(0), green: c(1), blue: c(2), alpha: "1.000" } }, idiom: "universal" }], info }),
    [`${dir}/AppIcon.appiconset/Contents.json`]: json({ images: [{ idiom: "universal", platform: "ios", size: "1024x1024" }], info }),
    // image sets (the image files themselves are binary: the .zip export adds them)
    ...Object.fromEntries(Object.entries(project.images ?? {}).map(([n, data]) => {
      const ext = imageExt(data);
      return [`${dir}/${n}.imageset/Contents.json`, json({ images: [{ filename: `${n}.${ext}`, idiom: "universal" }], info,
        ...(ext === "svg" ? { properties: { "preserves-vector-representation": true } } : {}) })];
    })),
  };
}

function header(name, imports = []) {
  const extra = [...new Set(imports)].filter((m) => m && m !== "SwiftUI").sort().map((m) => `import ${m}\n`).join("");
  return `//\n//  ${name}\n//  Generated by ViewLab. Edit freely.\n//\n\nimport SwiftUI\n${extra}\n`;
}

/** Modules a screen needs besides SwiftUI (Charts, MapKit, …), from the components it uses. */
export function importsFor(children) {
  const out = new Set();
  walk(children, (c) => {
    const def = CATALOG[c.type];
    if (def?.import) out.add(def.import);
    if (c.type === "custom") for (const m of String(c.props.imports ?? "").split(/[\s,]+/)) if (/^[A-Za-z_][\w.]*$/.test(m)) out.add(m);
  });
  return [...out];
}

function appFile(p, app) {
  const o = new Out();
  o.line("@main");
  o.open(`struct ${app}App: App {`);
  o.open("var body: some Scene {");
  o.open("WindowGroup {");
  o.line("ContentView()");
  o.depth++;
  o.line(`.tint(${hexToSwift(p.accent)})`);
  if (p.appearance !== "system") o.line(`.preferredColorScheme(.${p.appearance})`);
  o.depth--;
  o.close().close().close();
  return header(`${app}App.swift`) + o;
}

function contentView(p, names) {
  const o = new Out();
  o.open("struct ContentView: View {");
  o.open("var body: some View {");
  if (p.navigation === "tabs" && p.tabs.length) {
    o.open("TabView {");
    for (const t of p.tabs) {
      o.open("NavigationStack {").line(`${names.get(t.screenId)}()`).close();
      o.open(".tabItem {").line(`Label(${q(t.title)}, systemImage: ${q(t.symbol)})`).close();
    }
    o.close();
  } else {
    o.open("NavigationStack {").line(`${names.get(p.rootScreenId) ?? names.values().next().value}()`).close();
  }
  o.close().close();
  o.line().open("#Preview {").line("ContentView()").close();
  return header("ContentView.swift") + o;
}

function screenFile(p, s, names) {
  const name = names.get(s.id);
  const ctx = { p, s, names, vars: new Map(), alerts: new Map(), usedVars: new Set(), target: p.deploymentTarget || "17.0" };
  // @State for every bound control (deduplicated), and one flag per alert button.
  walk(s.children, (c) => {
    const def = CATALOG[c.type];
    if (def.state) {
      let v = swiftVarName(c.props.binding || c.type);
      if (ctx.usedVars.has(v)) { let i = 2; while (ctx.usedVars.has(v + i)) i++; v += i; }
      ctx.vars.set(c.id, { v, c });
      ctx.usedVars.add(v);
    }
    if (c.type === "button" && c.props.action === "alert") {
      let v = "showAlert", i = 1;
      while (ctx.usedVars.has(v + (i > 1 ? i : ""))) i++;
      v += i > 1 ? i : "";
      ctx.alerts.set(c.id, v); ctx.usedVars.add(v);
    }
  });

  const o = new Out();
  o.open(`struct ${name}: View {`);
  for (const { v, c } of ctx.vars.values()) o.line(`@State private var ${v}${stateInit(c)}`);
  for (const v of ctx.alerts.values()) o.line(`@State private var ${v} = false`);
  if (ctx.vars.size || ctx.alerts.size) o.line();
  o.open("var body: some View {");

  const hasSpacer = s.children.some((c) => c.type === "spacer");
  if (s.layout === "list") {
    o.open("List {");
    for (const c of s.children) {
      if (c.type === "section") section(o, c, ctx);
      else if (c.type !== "spacer") row(o, c, ctx);
    }
    o.close();
  } else if (hasSpacer) {
    o.open("VStack(alignment: .leading, spacing: 16) {");
    for (const c of s.children) block(o, c, ctx, "block");
    o.close();
    o.mods([".padding()", ".frame(maxWidth: .infinity, maxHeight: .infinity)"]);
  } else {
    o.open("ScrollView {");
    o.open("VStack(alignment: .leading, spacing: 16) {");
    for (const c of s.children) block(o, c, ctx, "block");
    o.close();
    o.mods([".padding()", ".frame(maxWidth: .infinity, alignment: .leading)"]);
    o.close();
  }
  if (s.title) o.line(`.navigationTitle(${q(s.title)})`);
  if (s.titleDisplay === "inline") o.line(".navigationBarTitleDisplayMode(.inline)");
  if (s.toolbar?.length) {
    o.open(".toolbar {");
    for (const t of s.toolbar) {
      o.open(`ToolbarItem(placement: .${t.placement === "leading" ? "topBarLeading" : "topBarTrailing"}) {`);
      const label = t.symbol ? `Image(systemName: ${q(t.symbol)})` : `Text(${q(t.label)})`;
      if (t.target && screenById(p, t.target)) {
        o.open(`NavigationLink {`).line(`${names.get(t.target)}()`).close(`} label: {`);
        o.depth++; o.line(label); o.close();
      } else {
        o.open(`Button {`).line(`// TODO: ${oneLine(t.label || t.symbol)}`).close(`} label: {`);
        o.depth++; o.line(label); o.close();
        if (t.label) o.mods([`.accessibilityLabel(${q(t.label)})`]);
      }
      o.close();
    }
    o.close();
  }
  o.close().close();
  o.line().open("#Preview {").open("NavigationStack {").line(`${name}()`).close().close();
  return header(`${name}.swift`, importsFor(s.children)) + o;
}

function stateInit(c) {
  const p = c.props;
  switch (CATALOG[c.type].state) {
    case "Bool": return ` = ${p.initial ? "true" : "false"}`;
    case "Double": return `: Double = ${num(Number(p.initial))}`;
    case "Int": return ` = ${Math.round(Number(p.initial))}`;
    case "Date": return " = Date.now";
    case "Set<DateComponents>": return ": Set<DateComponents> = []";
    case "Color": return ` = ${hexToSwift(isHexColor(p.initial) ? p.initial : "#0a84ff")}`;
    default: return ` = ${q(p.initial ?? "")}`;
  }
}

/**
 * Wraps a view whose API is newer than the project's deployment target in `if #available(iOS X, *)`,
 * so the project still builds; on older iOS versions the view is left out.
 */
function available(o, c, ctx, emit) {
  const need = minOSOf(c);
  if (!versionLess(ctx.target, need) || (ctx.avail && !versionLess(ctx.avail, need))) return emit();
  const prev = ctx.avail;
  o.open(`if #available(iOS ${need}, *) {`);
  ctx.avail = need;
  emit();
  ctx.avail = prev;
  o.close();
}

function section(o, c, ctx) {
  const { header: hd, footer: ft } = c.props;
  if (hd && !ft) o.open(`Section(${q(hd)}) {`);
  else o.open("Section {");
  for (const k of c.children) row(o, k, ctx);
  if (ft) {
    if (hd) { o.close("} header: {"); o.depth++; o.line(`Text(${q(hd)})`); }
    o.close("} footer: {");
    o.depth++; o.line(`Text(${q(ft)})`); o.close();
  } else o.close();
}

const dest = (ctx, target) => (target && screenById(ctx.p, target) ? `${ctx.names.get(target)}()` : `Text("Destination")`);

/** A row inside a List. */
function row(o, c, ctx) {
  available(o, c, ctx, () => row0(o, c, ctx));
}
function row0(o, c, ctx) {
  const p = c.props;
  switch (c.type) {
    case "label":
      o.line(`RowLabel(title: ${qs(p.title, ctx)}${p.symbol ? `, systemImage: ${q(p.symbol)}, tint: ${hexToSwift(p.tint)}` : ""}${p.detail ? `, detail: ${qs(p.detail, ctx)}` : ""})`);
      return;
    case "navlink":
      o.open("NavigationLink {").line(dest(ctx, p.target)).close("} label: {");
      o.depth++;
      o.line(`RowLabel(title: ${q(p.title)}${p.symbol ? `, systemImage: ${q(p.symbol)}, tint: ${hexToSwift(p.tint)}` : ""}${p.detail ? `, detail: ${q(p.detail)}` : ""})`);
      o.close();
      return;
    case "button":
      button(o, c, ctx, true);
      return;
    case "divider":
      return;
    default:
      block(o, c, ctx, "row");
  }
}

function button(o, c, ctx, inList) {
  const p = c.props;
  const label = p.symbol ? `Label(${qs(p.label, ctx)}, systemImage: ${q(p.symbol)})` : `Text(${qs(p.label, ctx)})`;
  const wide = !inList && p.style === "borderedProminent";
  const labelLine = wide ? `${label}\n${"    ".repeat(o.depth + 2)}.frame(maxWidth: .infinity)` : label;
  if (p.action === "navigate") {
    o.open("NavigationLink {").line(dest(ctx, p.target)).close("} label: {");
    o.depth++; o.line(labelLine); o.close();
  } else {
    const alert = ctx.alerts.get(c.id);
    o.open("Button {").line(alert ? `${alert} = true` : `// TODO: ${oneLine(p.label)}`).close("} label: {");
    o.depth++; o.line(labelLine); o.close();
  }
  if (!inList) {
    if (p.style === "glass") o.line(".buttonStyle(.bordered) // on iOS 26 you can use .buttonStyle(.glass)");
    else o.line(`.buttonStyle(.${p.style})`);
    if (p.style !== "plain") o.line(".controlSize(.large)");
  }
  const alert = ctx.alerts.get(c.id);
  if (alert) {
    o.open(`.alert(${q(p.message || p.label)}, isPresented: $${alert}) {`).line(`Button("OK", role: .cancel) {}`).close();
  }
}

/** A view in free layout (stack / scroll screen / list row content). */
function block(o, c, ctx, where) {
  available(o, c, ctx, () => block0(o, c, ctx, where));
}
/** Children of a container: List rows inside a List, free layout elsewhere. */
function kids(o, list, ctx, where) {
  for (const k of list) {
    if (where === "row") row(o, k, ctx);
    else block(o, k, ctx, "inner");
  }
}
function block0(o, c, ctx, where) {
  const p = c.props;
  const mods = [];
  const v = ctx.vars.get(c.id)?.v;
  switch (c.type) {
    case "text": {
      o.line(`Text(${qs(p.text, ctx)})`);
      if (p.style !== "body") mods.push(`.font(.${p.style})`);
      if (p.weight !== "regular") mods.push(`.fontWeight(.${p.weight})`);
      const st = STYLE(p.color);
      if (st) mods.push(`.foregroundStyle(${st})`);
      if (p.align !== "leading") {
        mods.push(`.multilineTextAlignment(.${p.align})`);
        if (where === "block") mods.push(`.frame(maxWidth: .infinity, alignment: .${p.align})`);
      }
      break;
    }
    case "label":
      o.line(`Label(${qs(p.title, ctx)}, systemImage: ${q(p.symbol || "app")})`);
      break;
    case "image":
      o.line(`Image(systemName: ${q(p.symbol)})`);
      mods.push(`.font(.system(size: ${num(p.size)}))`);
      { const st = STYLE(p.color); if (st) mods.push(`.foregroundStyle(${st})`); }
      if (where === "block") mods.push(".frame(maxWidth: .infinity)");
      break;
    case "button":
      button(o, c, ctx, where === "row");
      return;
    case "navlink":
      o.open("NavigationLink {").line(dest(ctx, p.target)).close("} label: {");
      o.depth++; o.line(p.symbol ? `Label(${q(p.title)}, systemImage: ${q(p.symbol)})` : `Text(${q(p.title)})`); o.close();
      mods.push(".buttonStyle(.bordered)");
      break;
    case "textfield":
      o.line(`${p.secure ? "SecureField" : "TextField"}(${q(p.placeholder)}, text: $${v})`);
      if (where !== "row") mods.push(".padding(12)", ".background(.fill.tertiary, in: .rect(cornerRadius: 12))");
      break;
    case "toggle":
      o.line(`Toggle(${q(p.label)}, isOn: $${v})`);
      break;
    case "slider":
      o.line(`Slider(value: $${v}, in: ${num(p.min)}...${num(p.max)})`);
      break;
    case "stepper": {
      const label = `"${String(p.label).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}: \\(${v})"`;
      o.line(`Stepper(${label}, value: $${v}, in: ${Math.round(p.min)}...${Math.round(p.max)})`);
      break;
    }
    case "picker": {
      const opts = p.options.split(",").map((s) => s.trim()).filter(Boolean);
      o.open(`Picker(${q(p.label || p.binding)}, selection: $${v}) {`);
      for (const opt of opts) o.line(`Text(${q(opt)}).tag(${q(opt)})`);
      o.close();
      mods.push(`.pickerStyle(.${p.style || "segmented"})`);
      break;
    }
    case "progress":
      if (p.style === "spinner") { o.line(p.label ? `ProgressView(${q(p.label)})` : "ProgressView()"); break; }
      o.line(p.label ? `ProgressView(${q(p.label)}, value: ${num(p.value)})` : `ProgressView(value: ${num(p.value)})`);
      if (p.style === "circular") mods.push(".progressViewStyle(.circular)");
      break;
    case "vstack":
    case "hstack":
    case "lazyvstack":
    case "lazyhstack": {
      const isV = c.type === "vstack" || c.type === "lazyvstack";
      const al = isV ? (p.alignment === "center" ? "" : `alignment: .${p.alignment}, `)
                     : (p.alignment === "center" ? "" : `alignment: .${p.alignment}, `);
      o.open(`${CATALOG[c.type].swift}(${al}spacing: ${num(p.spacing)}) {`);
      for (const k of c.children) block(o, k, ctx, "inner");
      o.close();
      if (p.padding) mods.push(`.padding(${num(p.padding)})`);
      if (where === "block") mods.push(`.frame(maxWidth: .infinity, alignment: .${isV ? p.alignment : "leading"})`);
      if (p.background === "card") mods.push(".background(.background.secondary, in: .rect(cornerRadius: 22))");
      if (p.background === "glass") mods.push(".background(.ultraThinMaterial, in: .rect(cornerRadius: 22))");
      if (p.background === "accent") mods.push(".background(.tint, in: .rect(cornerRadius: 22))", ".foregroundStyle(.white)");
      break;
    }
    case "zstack": {
      o.open(`ZStack${p.alignment === "center" ? "" : `(alignment: .${p.alignment})`} {`);
      for (const k of c.children) block(o, k, ctx, "inner");
      o.close();
      if (p.padding) mods.push(`.padding(${num(p.padding)})`);
      if (where === "block") mods.push(".frame(maxWidth: .infinity)");
      if (p.background === "card") mods.push(".background(.background.secondary, in: .rect(cornerRadius: 22))");
      if (p.background === "glass") mods.push(".background(.ultraThinMaterial, in: .rect(cornerRadius: 22))");
      if (p.background === "accent") mods.push(".background(.tint, in: .rect(cornerRadius: 22))", ".foregroundStyle(.white)");
      break;
    }
    case "section":
      o.open(`GroupBox${c.props.header ? `(${q(c.props.header)})` : ""} {`);
      o.open("VStack(alignment: .leading, spacing: 12) {");
      for (const k of c.children) block(o, k, ctx, "inner");
      o.close().close();
      break;
    case "spacer":
      o.line("Spacer()");
      break;
    case "divider":
      o.line("Divider()");
      break;
    // ---- layout ----
    case "scrollview": {
      const hz = p.axis === "horizontal";
      o.open(hz ? "ScrollView(.horizontal) {" : "ScrollView {");
      o.open(hz ? `HStack(spacing: ${num(p.spacing)}) {` : `VStack(alignment: .leading, spacing: ${num(p.spacing)}) {`);
      for (const k of c.children) block(o, k, ctx, "inner");
      o.close().close();
      if (!p.indicators) mods.push(".scrollIndicators(.hidden)");
      break;
    }
    case "group":
      o.open("Group {");
      kids(o, c.children, ctx, where);
      o.close();
      break;
    case "groupbox":
      o.open(p.title ? `GroupBox(${q(p.title)}) {` : "GroupBox {");
      kids(o, c.children, ctx, "inner");
      o.close();
      break;
    case "controlgroup":
      o.open("ControlGroup {");
      kids(o, c.children, ctx, "inner");
      o.close();
      break;
    case "labeledcontent":
      o.line(`LabeledContent(${qs(p.title, ctx)}, value: ${qs(p.value, ctx)})`);
      break;
    case "viewthatfits":
      o.open(p.axes === "both" ? "ViewThatFits {" : `ViewThatFits(in: .${p.axes === "vertical" ? "vertical" : "horizontal"}) {`);
      kids(o, c.children, ctx, "inner");
      o.close();
      break;
    case "unavailable":
      o.line(`ContentUnavailableView(${q(p.title)}, systemImage: ${q(p.symbol || "exclamationmark.triangle")}${p.description ? `, description: Text(${q(p.description)})` : ""})`);
      break;
    case "emptyview":
      o.line("EmptyView()");
      break;
    // ---- lists & grids ----
    case "list":
      o.open(p.kind === "Form" ? "Form {" : "List {");
      for (const k of c.children) {
        if (k.type === "section") section(o, k, ctx);
        else if (k.type !== "spacer") row(o, k, ctx);
      }
      o.close();
      if (p.kind !== "Form" && p.style && p.style !== "insetGrouped") mods.push(`.listStyle(.${p.style})`);
      if (p.height > 0) mods.push(`.frame(height: ${num(p.height)})`);
      break;
    case "foreach": {
      const name = swiftVarName(p.variable || "item");
      const data = p.mode === "items" ? `[${splitList(p.items).map(q).join(", ")}], id: \\.self` : `0..<${Math.max(0, Math.round(Number(p.count)))}`;
      o.open(`ForEach(${data}) { ${name} in`);
      const prev = ctx.loopVars;
      ctx.loopVars = [...(prev ?? []), name];
      kids(o, c.children, ctx, where);
      ctx.loopVars = prev;
      o.close();
      break;
    }
    case "disclosure":
      o.open(`DisclosureGroup(${q(p.title)}, isExpanded: $${v}) {`);
      kids(o, c.children, ctx, where);
      o.close();
      break;
    case "outline": {
      const tree = parseTree(p.items);
      const emit = (n, last) => {
        if (!n.children.length) { o.line(`OutlineItem(${q(n.name)})${last ? "" : ","}`); return; }
        o.open(`OutlineItem(${q(n.name)}, children: [`);
        n.children.forEach((k, i) => emit(k, i === n.children.length - 1));
        o.close(`])${last ? "" : ","}`);
      };
      o.open("OutlineGroup([");
      (tree.length ? tree : [{ name: "Item", children: [] }]).forEach((n, i, all) => emit(n, i === all.length - 1));
      o.close("], children: \\.children) { item in");
      o.depth++;
      o.line("Text(item.name)");
      o.close();
      break;
    }
    case "table": {
      const cols = splitList(p.columns);
      if (!cols.length) cols.push("Name");
      let rows = String(p.rows).split("\n").map((l) => l.split(",").map((x) => x.trim())).filter((r) => r.some(Boolean));
      if (!rows.length) rows = [[]];
      o.open("Table([");
      rows.forEach((r, i) => o.line(`TableRowItem(${cols.map((_, j) => q(r[j] ?? "")).join(", ")})${i < rows.length - 1 ? "," : ""}`));
      o.close("]) {");
      o.depth++;
      cols.forEach((name, i) => o.line(`TableColumn(${q(name)}, value: \\.values[${i}])`));
      o.close();
      break;
    }
    case "grid":
      o.open(`Grid(alignment: .${p.alignment}, horizontalSpacing: ${num(p.hspacing)}, verticalSpacing: ${num(p.vspacing)}) {`);
      kids(o, c.children, ctx, "inner");
      o.close();
      break;
    case "gridrow":
      o.open(p.alignment === "center" ? "GridRow {" : `GridRow(alignment: .${p.alignment}) {`);
      kids(o, c.children, ctx, "inner");
      o.close();
      break;
    case "lazyvgrid":
    case "lazyhgrid": {
      const item = p.kind === "fixed" ? `GridItem(.fixed(${num(p.size)}))` : p.kind === "adaptive" ? `GridItem(.adaptive(minimum: ${num(p.size)}))` : "GridItem(.flexible())";
      const n = p.kind === "adaptive" ? 1 : Math.max(1, Math.round(Number(p.count)));
      o.open(`${CATALOG[c.type].swift}(${c.type === "lazyvgrid" ? "columns" : "rows"}: [${Array(n).fill(item).join(", ")}], spacing: ${num(p.spacing)}) {`);
      kids(o, c.children, ctx, "inner");
      o.close();
      break;
    }
    // ---- content & controls ----
    case "texteditor":
      o.line(`TextEditor(text: $${v})`);
      if (p.height > 0) mods.push(`.frame(height: ${num(p.height)})`);
      break;
    case "link":
      o.line(`Link(${qs(p.title, ctx)}, destination: ${urlExpr(p.url)}!)`);
      break;
    case "sharelink":
      o.line(p.title ? `ShareLink(${q(p.title)}, item: ${urlExpr(p.url)}!)` : `ShareLink(item: ${urlExpr(p.url)}!)`);
      break;
    case "menu":
      o.open(p.symbol ? "Menu {" : `Menu(${q(p.title)}) {`);
      for (const it of splitList(p.items)) o.line(`Button(${q(it)}) {}`);
      if (p.symbol) {
        o.close("} label: {");
        o.depth++; o.line(`Label(${q(p.title)}, systemImage: ${q(p.symbol)})`); o.close();
      } else o.close();
      break;
    case "editbutton":
      o.line("EditButton()");
      break;
    case "pastebutton":
      o.open("PasteButton(payloadType: String.self) { strings in");
      o.open("if let first = strings.first {").line(`${v} = first`).close();
      o.close();
      break;
    case "signin":
      o.open(`SignInWithAppleButton(.${p.label}) { request in`);
      o.line("request.requestedScopes = [.fullName, .email]");
      o.close("} onCompletion: { result in");
      o.depth++; o.line("// TODO: handle the ASAuthorization result"); o.close();
      mods.push(`.signInWithAppleButtonStyle(.${p.style})`);
      if (p.height > 0) mods.push(`.frame(height: ${num(p.height)})`);
      break;
    // ---- pickers & indicators ----
    case "datepicker":
      o.line(`DatePicker(${q(p.label)}, selection: $${v}${p.components === "both" ? "" : `, displayedComponents: .${p.components}`})`);
      if (p.style !== "automatic") mods.push(`.datePickerStyle(.${p.style})`);
      break;
    case "multidatepicker":
      o.line(`MultiDatePicker(${q(p.label)}, selection: $${v})`);
      break;
    case "colorpicker":
      o.line(`ColorPicker(${q(p.label)}, selection: $${v}${p.opacity ? "" : ", supportsOpacity: false"})`);
      break;
    case "gauge":
      o.open(`Gauge(value: ${num(p.value)}, in: ${num(p.min)}...${num(p.max)}) {`);
      o.line(`Text(${q(p.label)})`);
      if (p.valueLabel) { o.close("} currentValueLabel: {"); o.depth++; o.line(`Text(${q(p.valueLabel)})`); }
      o.close();
      if (p.style !== "automatic") mods.push(`.gaugeStyle(.${p.style})`);
      break;
    // ---- shapes & colour ----
    case "rectangle": case "roundedrect": case "unevenrect": case "circle": case "ellipse": case "capsule": case "containershape": {
      let base = `${CATALOG[c.type].swift}()`;
      if (c.type === "roundedrect") base = `RoundedRectangle(cornerRadius: ${num(p.cornerRadius)})`;
      if (c.type === "unevenrect") {
        const radii = [["topLeadingRadius", p.topLeading], ["bottomLeadingRadius", p.bottomLeading], ["bottomTrailingRadius", p.bottomTrailing], ["topTrailingRadius", p.topTrailing]];
        base = `UnevenRoundedRectangle(${radii.filter(([, r]) => Number(r) > 0).map(([k, r]) => `${k}: ${num(r)}`).join(", ")})`;
      }
      o.line(base);
      mods.push(p.mode === "stroke" ? `.stroke(${shapeStyle(p.color)}, lineWidth: ${num(p.lineWidth)})` : `.fill(${shapeStyle(p.color)})`);
      mods.push(...frameMod(p));
      break;
    }
    case "color":
      o.line(p.color === "accent" ? "Color.accentColor" : `Color.${p.color || "blue"}`);
      mods.push(...frameMod(p));
      break;
    case "lineargradient":
      o.line(`LinearGradient(colors: ${colorList(p.colors)}, startPoint: .${p.start}, endPoint: .${p.end})`);
      mods.push(...frameMod(p));
      break;
    case "radialgradient":
      o.line(`RadialGradient(colors: ${colorList(p.colors)}, center: .${p.center}, startRadius: ${num(p.startRadius)}, endRadius: ${num(p.endRadius)})`);
      mods.push(...frameMod(p));
      break;
    case "angulargradient":
      o.line(`AngularGradient(colors: ${colorList(p.colors)}, center: .${p.center}, startAngle: .degrees(${num(p.startAngle)}), endAngle: .degrees(${num(p.endAngle)}))`);
      mods.push(...frameMod(p));
      break;
    case "ellipticalgradient":
      o.line(`EllipticalGradient(colors: ${colorList(p.colors)}, center: .${p.center}, startRadiusFraction: ${num(p.startFraction)}, endRadiusFraction: ${num(p.endFraction)})`);
      mods.push(...frameMod(p));
      break;
    case "meshgradient": {
      const cols = splitList(p.colors).slice(0, 9);
      while (cols.length < 9) cols.push("white");
      o.open("MeshGradient(width: 3, height: 3, points: [");
      o.line("[0, 0], [0.5, 0], [1, 0],").line("[0, 0.5], [0.5, 0.5], [1, 0.5],").line("[0, 1], [0.5, 1], [1, 1]");
      o.close("], colors: [");
      o.depth++;
      for (let r = 0; r < 3; r++) o.line(cols.slice(r * 3, r * 3 + 3).map(colorValue).join(", ") + (r < 2 ? "," : ""));
      o.close("])");
      mods.push(...frameMod(p));
      break;
    }
    // ---- media & web ----
    case "asyncimage":
      if (p.mode === "original") o.line(`AsyncImage(url: ${urlExpr(p.url)})`);
      else {
        o.open(`AsyncImage(url: ${urlExpr(p.url)}) { image in`);
        o.line("image");
        o.depth++; o.line(".resizable()").line(p.mode === "fill" ? ".scaledToFill()" : ".scaledToFit()"); o.depth--;
        o.close("} placeholder: {");
        o.depth++; o.line("ProgressView()"); o.close();
      }
      if (p.height > 0) mods.push(`.frame(height: ${num(p.height)})`);
      if (p.mode === "fill") mods.push(".clipped()");
      break;
    case "videoplayer":
      o.line(p.url ? `VideoPlayer(player: AVPlayer(url: ${urlExpr(p.url)}!))` : "VideoPlayer(player: nil)");
      if (p.height > 0) mods.push(`.frame(height: ${num(p.height)})`);
      break;
    case "map": {
      const coord = `CLLocationCoordinate2D(latitude: ${num(p.latitude)}, longitude: ${num(p.longitude)})`;
      const pos = `.region(MKCoordinateRegion(center: ${coord}, latitudinalMeters: ${num(p.meters)}, longitudinalMeters: ${num(p.meters)}))`;
      if (p.marker) o.open(`Map(initialPosition: ${pos}) {`).line(`Marker(${q(p.marker)}, coordinate: ${coord})`).close();
      else o.line(`Map(initialPosition: ${pos})`);
      if (p.height > 0) mods.push(`.frame(height: ${num(p.height)})`);
      break;
    }
    case "webview":
      o.line(`WebView(url: ${urlExpr(p.url)})`);
      if (p.height > 0) mods.push(`.frame(height: ${num(p.height)})`);
      break;
    // ---- charts ----
    case "chart": {
      let data = parseData(p.data);
      if (!data.length) data = [{ label: "A", value: 0 }];
      const frac = data.some((d) => !Number.isInteger(d.value));
      const val = (n) => (frac && Number.isInteger(n) ? `${n}.0` : num(n));
      o.open("Chart {");
      for (const d of data) {
        if (p.mark === "sector") {
          o.line(`SectorMark(angle: .value(${q(p.yLabel)}, ${val(d.value)}))`);
          o.depth++; o.line(`.foregroundStyle(by: .value(${q(p.xLabel)}, ${q(d.label)}))`); o.depth--;
        } else {
          const mark = { bar: "BarMark", line: "LineMark", point: "PointMark", area: "AreaMark" }[p.mark] ?? "BarMark";
          o.line(`${mark}(x: .value(${q(p.xLabel)}, ${q(d.label)}), y: .value(${q(p.yLabel)}, ${val(d.value)}))`);
          o.depth++; o.line(`.foregroundStyle(${shapeStyle(p.color)})`); o.depth--;
        }
      }
      o.close();
      if (p.height > 0) mods.push(`.frame(height: ${num(p.height)})`);
      break;
    }
    // ---- advanced: hand-written SwiftUI, kept verbatim ----
    case "custom":
      for (const line of String(p.code).replace(/\r/g, "").split("\n")) o.line(line.trimEnd());
      break;
  }
  o.mods(mods);
}

function componentsFile(project) {
  const used = new Set();
  for (const s of project?.screens ?? []) walk(s.children, (c) => { used.add(c.type); });
  return header("Components.swift") + `/// Settings-style row: coloured icon tile, title and optional trailing detail.
struct RowLabel: View {
    var title: String
    var systemImage: String? = nil
    var tint: Color = .accentColor
    var detail: String? = nil

    var body: some View {
        HStack(spacing: 12) {
            if let systemImage {
                IconTile(systemName: systemImage, color: tint)
            }
            Text(title)
            Spacer()
            if let detail {
                Text(detail)
                    .foregroundStyle(.secondary)
            }
        }
    }
}

struct IconTile: View {
    var systemName: String
    var color: Color

    var body: some View {
        Image(systemName: systemName)
            .font(.system(size: 15, weight: .semibold))
            .foregroundStyle(.white)
            .frame(width: 30, height: 30)
            .background(color, in: .rect(cornerRadius: 8))
    }
}
` + (used.has("outline") ? OUTLINE_ITEM : "") + (used.has("table") ? TABLE_ROW : "");
}

const OUTLINE_ITEM = `
/// A node for OutlineGroup: a name and optional children.
struct OutlineItem: Identifiable {
    let id = UUID()
    var name: String
    var children: [OutlineItem]? = nil

    init(_ name: String, children: [OutlineItem]? = nil) {
        self.name = name
        self.children = children
    }
}
`;

const TABLE_ROW = `
/// A row for Table: one string per column (on iPhone only the first column is shown).
struct TableRowItem: Identifiable {
    let id = UUID()
    var values: [String]

    init(_ values: String...) {
        self.values = values
    }
}
`;

function readme(p, app) {
  return `# ${p.name}

Generated by ViewLab on ${new Date().toISOString().slice(0, 10)}.

- Bundle identifier: \`${p.bundleId}\`
- Minimum iOS: ${p.deploymentTarget}
- Screens: ${p.screens.length}${p.navigation === "tabs" ? ` (${p.tabs.length} tabs)` : ""}

## Open in Xcode (needs a Mac)

1. Xcode → File → New → Project → iOS **App** (Interface: SwiftUI). Name it \`${app}\`
   and use the bundle identifier above.
2. Delete the template's \`ContentView.swift\` and \`${app}App.swift\`.
3. Drag the \`${app}/\` folder from this zip into the project navigator ("Copy items if needed").
4. Run on a simulator or your iPhone.

Icons use SF Symbols names (\`Image(systemName:)\`); Xcode shows Apple's artwork for them.

## Re-open in ViewLab

Import \`${app}.webui\` (included in this zip) from the Projects screen.
`;
}
