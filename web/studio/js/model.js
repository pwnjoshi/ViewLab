// Project model: component catalog, templates, factories and import validation.
import { iconNames } from "./icons.js";

export const FORMAT = "webui-studio-project";
export const FORMAT_VERSION = 1;

export const uid = (p = "c") => `${p}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
export const clone = (x) => structuredClone(x);

export const ACCENTS = [
  ["Blue", "#0a84ff"], ["Indigo", "#5e5ce6"], ["Purple", "#bf5af2"], ["Pink", "#ff375f"],
  ["Red", "#ff453a"], ["Orange", "#ff9f0a"], ["Yellow", "#ffd60a"], ["Green", "#30d158"],
  ["Mint", "#63e6e2"], ["Teal", "#40c8e0"], ["Brown", "#ac8e68"], ["Graphite", "#8e8e93"],
];
export const TEXT_STYLES = ["largeTitle", "title", "title2", "title3", "headline", "body", "callout", "subheadline", "footnote", "caption"];
export const WEIGHTS = ["regular", "medium", "semibold", "bold", "heavy"];
export const COLORS = ["primary", "secondary", "accent", "red", "orange", "yellow", "green", "mint", "teal", "blue", "indigo", "purple", "pink", "white"];
// Shapes, Color views and gradients also take these standard SwiftUI colours.
export const SHAPE_COLORS = [...COLORS, "cyan", "brown", "gray", "black", "clear"];
export const UNIT_POINTS = ["top", "bottom", "leading", "trailing", "center", "topLeading", "topTrailing", "bottomLeading", "bottomTrailing"];
// Sizes are in points (the screen in CSS pixels at 1x). chrome: island (Dynamic Island), notch,
// home (Touch ID home button) or ipad (thin even bezels, no cutout). Radii and inches are approximate.
export const DEVICES = {
  "iphone-16-pro":     { name: "iPhone 16 Pro",     family: "iPhone", inch: 6.3, w: 402, h: 874, chrome: "island", island: true, radius: 62 },
  "iphone-16-pro-max": { name: "iPhone 16 Pro Max", family: "iPhone", inch: 6.9, w: 440, h: 956, chrome: "island", island: true, radius: 66 },
  "iphone-16":         { name: "iPhone 16",         family: "iPhone", inch: 6.1, w: 393, h: 852, chrome: "island", island: true, radius: 55 },
  "iphone-16-plus":    { name: "iPhone 16 Plus",    family: "iPhone", inch: 6.7, w: 430, h: 932, chrome: "island", island: true, radius: 55 },
  "iphone-16e":        { name: "iPhone 16e",        family: "iPhone", inch: 6.1, w: 390, h: 844, chrome: "notch",  island: false, radius: 47 },
  "iphone-se":         { name: "iPhone SE",         family: "iPhone", inch: 4.7, w: 375, h: 667, chrome: "home",   island: false, radius: 0 },
  "ipad-mini":         { name: "iPad mini",         family: "iPad",   inch: 8.3, w: 744, h: 1133, chrome: "ipad",  island: false, radius: 22 },
  "ipad-air-11":       { name: "iPad Air 11-inch",  family: "iPad",   inch: 11,  w: 820, h: 1180, chrome: "ipad",  island: false, radius: 18 },
  "ipad-pro-13":       { name: "iPad Pro 13-inch",  family: "iPad",   inch: 13,  w: 1032, h: 1376, chrome: "ipad", island: false, radius: 18 },
};

/// ---- component catalog ----
// container: holds children; row: fits in lists; state: the @State type it binds; minOS: the iOS
// version the SwiftUI API needs (a newer one than the project's target is wrapped in `if #available`);
// swift: the SwiftUI type name; import: the module it needs besides SwiftUI; group: library section.
export const GROUPS = ["Layout", "Lists & Grids", "Content", "Controls", "Pickers", "Indicators", "Shapes & Color", "Media & Web", "Charts", "Advanced"];
const SHAPE = (extra = {}) => ({ color: "accent", mode: "fill", lineWidth: 2, width: 0, height: 80, ...extra });
export const CATALOG = {
  // Layout
  vstack:     { name: "VStack", icon: "rectangle.split.1x3", group: "Layout", container: true, minOS: "13.0", swift: "VStack",
                props: { spacing: 12, alignment: "leading", padding: 0, background: "none" } },
  hstack:     { name: "HStack", icon: "rectangle.split.3x1", group: "Layout", container: true, row: true, minOS: "13.0", swift: "HStack",
                props: { spacing: 12, alignment: "center", padding: 0, background: "none" } },
  zstack:     { name: "ZStack", icon: "square.on.square", group: "Layout", container: true, row: true, minOS: "13.0", swift: "ZStack",
                props: { alignment: "center", padding: 0, background: "none" } },
  lazyvstack: { name: "LazyVStack", icon: "rectangle.split.1x3", group: "Layout", container: true, minOS: "14.0", swift: "LazyVStack",
                props: { spacing: 12, alignment: "leading", padding: 0, background: "none" } },
  lazyhstack: { name: "LazyHStack", icon: "rectangle.split.3x1", group: "Layout", container: true, row: true, minOS: "14.0", swift: "LazyHStack",
                props: { spacing: 12, alignment: "center", padding: 0, background: "none" } },
  scrollview: { name: "ScrollView", icon: "arrow.up.and.down", group: "Layout", container: true, row: true, minOS: "13.0", swift: "ScrollView",
                props: { axis: "horizontal", spacing: 12, indicators: true } },
  group:      { name: "Group", icon: "square.dashed", group: "Layout", container: true, row: true, minOS: "13.0", swift: "Group", props: {} },
  groupbox:   { name: "GroupBox", icon: "rectangle.on.rectangle", group: "Layout", container: true, row: true, minOS: "14.0", swift: "GroupBox",
                props: { title: "Group" } },
  controlgroup: { name: "ControlGroup", icon: "rectangle.3.group", group: "Layout", container: true, row: true, minOS: "15.0", swift: "ControlGroup", props: {} },
  labeledcontent: { name: "LabeledContent", icon: "list.bullet.rectangle", group: "Layout", row: true, minOS: "16.0", swift: "LabeledContent",
                props: { title: "Name", value: "Value" } },
  viewthatfits: { name: "ViewThatFits", icon: "arrow.up.left.and.arrow.down.right", group: "Layout", container: true, row: true, minOS: "16.0", swift: "ViewThatFits",
                props: { axes: "horizontal" } },
  section:    { name: "Section", icon: "list.bullet.rectangle", group: "Layout", container: true, listOnly: true, minOS: "13.0", swift: "Section",
                props: { header: "Section", footer: "" } },
  spacer:     { name: "Spacer", icon: "arrow.left.and.right", group: "Layout", minOS: "13.0", swift: "Spacer", props: {} },
  divider:    { name: "Divider", icon: "line.horizontal", group: "Layout", row: true, minOS: "13.0", swift: "Divider", props: {} },
  emptyview:  { name: "EmptyView", icon: "square.dashed", group: "Layout", row: true, minOS: "13.0", swift: "EmptyView", props: {} },
  // Lists & Grids
  list:       { name: "List", icon: "list.bullet", group: "Lists & Grids", container: true, minOS: "13.0", swift: "List",
                props: { kind: "List", style: "insetGrouped", height: 0 } },
  foreach:    { name: "ForEach", icon: "rectangle.stack", group: "Lists & Grids", container: true, row: true, minOS: "13.0", swift: "ForEach",
                props: { mode: "count", count: 3, items: "Apple, Banana, Cherry", variable: "index" } },
  disclosure: { name: "DisclosureGroup", icon: "chevron.down", group: "Lists & Grids", container: true, row: true, state: "Bool", minOS: "14.0", swift: "DisclosureGroup",
                props: { title: "Details", binding: "isExpanded", initial: false } },
  outline:    { name: "OutlineGroup", icon: "list.bullet.indent", group: "Lists & Grids", row: true, minOS: "14.0", swift: "OutlineGroup",
                props: { items: "Fruits\n  Apple\n  Banana\nVegetables\n  Carrot" } },
  table:      { name: "Table", icon: "tablecells", group: "Lists & Grids", row: true, minOS: "16.0", swift: "Table",
                props: { columns: "Name, Role", rows: "Ada, Engineer\nGrace, Admiral" } },
  grid:       { name: "Grid", icon: "square.grid.3x3", group: "Lists & Grids", container: true, minOS: "16.0", swift: "Grid",
                props: { alignment: "center", hspacing: 8, vspacing: 8 } },
  gridrow:    { name: "GridRow", icon: "rectangle.3.group", group: "Lists & Grids", container: true, minOS: "16.0", swift: "GridRow", onlyIn: "grid",
                props: { alignment: "center" } },
  lazyvgrid:  { name: "LazyVGrid", icon: "square.grid.2x2", group: "Lists & Grids", container: true, minOS: "14.0", swift: "LazyVGrid",
                props: { kind: "flexible", count: 2, size: 100, spacing: 12 } },
  lazyhgrid:  { name: "LazyHGrid", icon: "square.grid.2x2", group: "Lists & Grids", container: true, row: true, minOS: "14.0", swift: "LazyHGrid",
                props: { kind: "fixed", count: 2, size: 60, spacing: 12 } },
  // Content
  text:       { name: "Text", icon: "textformat", group: "Content", row: true, minOS: "13.0", swift: "Text",
                props: { text: "Hello, world!", style: "body", weight: "regular", color: "primary", align: "leading" } },
  label:      { name: "Label", icon: "list.bullet", group: "Content", row: true, minOS: "14.0", swift: "Label",
                props: { title: "Label", symbol: "star", tint: "#0a84ff", detail: "" } },
  image:      { name: "Image", icon: "photo", group: "Content", row: true, minOS: "13.0", swift: "Image",
                props: { symbol: "star", size: 48, color: "accent" } },
  unavailable: { name: "ContentUnavailableView", icon: "magnifyingglass", group: "Content", row: true, minOS: "17.0", swift: "ContentUnavailableView",
                props: { title: "No Results", symbol: "magnifyingglass", description: "Try a different search." } },
  // Controls
  button:     { name: "Button", icon: "capsule", group: "Controls", row: true, minOS: "13.0", swift: "Button",
                props: { label: "Continue", symbol: "", style: "borderedProminent", action: "none", target: "", message: "" } },
  navlink:    { name: "Navigation Link", icon: "chevron.right", group: "Controls", row: true, minOS: "13.0", swift: "NavigationLink",
                props: { title: "Details", symbol: "", tint: "#0a84ff", detail: "", target: "" } },
  link:       { name: "Link", icon: "link", group: "Controls", row: true, minOS: "14.0", swift: "Link",
                props: { title: "Visit website", url: "https://www.apple.com" } },
  sharelink:  { name: "ShareLink", icon: "square.and.arrow.up", group: "Controls", row: true, minOS: "16.0", swift: "ShareLink",
                props: { title: "", url: "https://www.apple.com" } },
  menu:       { name: "Menu", icon: "ellipsis.circle", group: "Controls", row: true, minOS: "14.0", swift: "Menu",
                props: { title: "Options", symbol: "", items: "Copy, Duplicate, Delete" } },
  textfield:  { name: "Text Field", icon: "character.cursor.ibeam", group: "Controls", row: true, state: "String", minOS: "13.0", swift: "TextField",
                props: { placeholder: "Name", binding: "name", initial: "", secure: false } },
  texteditor: { name: "TextEditor", icon: "text.alignleft", group: "Controls", row: true, state: "String", minOS: "14.0", swift: "TextEditor",
                props: { binding: "notes", initial: "", height: 120 } },
  toggle:     { name: "Toggle", icon: "switch.2", group: "Controls", row: true, state: "Bool", minOS: "13.0", swift: "Toggle",
                props: { label: "Enabled", binding: "isOn", initial: true } },
  slider:     { name: "Slider", icon: "slider.horizontal.3", group: "Controls", row: true, state: "Double", minOS: "13.0", swift: "Slider",
                props: { binding: "value", initial: 0.5, min: 0, max: 1 } },
  stepper:    { name: "Stepper", icon: "plus.forwardslash.minus", group: "Controls", row: true, state: "Int", minOS: "13.0", swift: "Stepper",
                props: { label: "Quantity", binding: "quantity", initial: 1, min: 0, max: 10 } },
  editbutton: { name: "EditButton", icon: "pencil", group: "Controls", row: true, minOS: "13.0", swift: "EditButton", props: {} },
  pastebutton: { name: "PasteButton", icon: "doc.on.clipboard", group: "Controls", row: true, state: "String", minOS: "16.0", swift: "PasteButton",
                props: { binding: "pasted", initial: "" } },
  signin:     { name: "Sign in with Apple", icon: "person.crop.circle", group: "Controls", row: true, minOS: "14.0", swift: "SignInWithAppleButton", import: "AuthenticationServices",
                props: { label: "signIn", style: "black", height: 50 } },
  // Pickers
  picker:     { name: "Picker", icon: "rectangle.split.3x1", group: "Pickers", row: true, state: "String", minOS: "13.0", swift: "Picker",
                props: { binding: "selection", options: "Day, Week, Month", initial: "Day", label: "", style: "segmented" } },
  datepicker: { name: "DatePicker", icon: "calendar", group: "Pickers", row: true, state: "Date", minOS: "13.0", swift: "DatePicker",
                props: { label: "Date", binding: "date", components: "date", style: "compact" } },
  multidatepicker: { name: "MultiDatePicker", icon: "calendar", group: "Pickers", row: true, state: "Set<DateComponents>", minOS: "16.0", swift: "MultiDatePicker",
                props: { label: "Dates", binding: "dates" } },
  colorpicker: { name: "ColorPicker", icon: "eyedropper", group: "Pickers", row: true, state: "Color", minOS: "14.0", swift: "ColorPicker",
                props: { label: "Colour", binding: "color", initial: "#0a84ff", opacity: true } },
  // Indicators
  progress:   { name: "Progress", icon: "gauge", group: "Indicators", row: true, minOS: "14.0", swift: "ProgressView",
                props: { value: 0.6, label: "", style: "linear" } },
  gauge:      { name: "Gauge", icon: "dial.min", group: "Indicators", row: true, minOS: "16.0", swift: "Gauge",
                props: { label: "Battery", value: 0.4, min: 0, max: 1, valueLabel: "", style: "automatic" } },
  // Shapes & Color
  rectangle:  { name: "Rectangle", icon: "rectangle", group: "Shapes & Color", row: true, minOS: "13.0", swift: "Rectangle", shape: true, props: SHAPE() },
  roundedrect: { name: "RoundedRectangle", icon: "app", group: "Shapes & Color", row: true, minOS: "13.0", swift: "RoundedRectangle", shape: true, props: SHAPE({ cornerRadius: 16 }) },
  unevenrect: { name: "UnevenRoundedRectangle", icon: "app", group: "Shapes & Color", row: true, minOS: "16.0", swift: "UnevenRoundedRectangle", shape: true,
                props: SHAPE({ topLeading: 24, bottomLeading: 0, bottomTrailing: 24, topTrailing: 0 }) },
  circle:     { name: "Circle", icon: "circle", group: "Shapes & Color", row: true, minOS: "13.0", swift: "Circle", shape: true, props: SHAPE() },
  ellipse:    { name: "Ellipse", icon: "oval", group: "Shapes & Color", row: true, minOS: "13.0", swift: "Ellipse", shape: true, props: SHAPE() },
  capsule:    { name: "Capsule", icon: "capsule", group: "Shapes & Color", row: true, minOS: "13.0", swift: "Capsule", shape: true, props: SHAPE({ height: 50 }) },
  containershape: { name: "ContainerRelativeShape", icon: "rectangle.portrait", group: "Shapes & Color", row: true, minOS: "14.0", swift: "ContainerRelativeShape", shape: true, props: SHAPE() },
  color:      { name: "Color", icon: "paintpalette", group: "Shapes & Color", row: true, minOS: "13.0", swift: "Color",
                props: { color: "blue", width: 0, height: 80 } },
  lineargradient: { name: "LinearGradient", icon: "circle.lefthalf.filled", group: "Shapes & Color", row: true, minOS: "13.0", swift: "LinearGradient", gradient: true,
                props: { colors: "blue, purple", start: "top", end: "bottom", width: 0, height: 120 } },
  radialgradient: { name: "RadialGradient", icon: "circle.lefthalf.filled", group: "Shapes & Color", row: true, minOS: "13.0", swift: "RadialGradient", gradient: true,
                props: { colors: "yellow, orange", center: "center", startRadius: 0, endRadius: 100, width: 0, height: 120 } },
  angulargradient: { name: "AngularGradient", icon: "circle.lefthalf.filled", group: "Shapes & Color", row: true, minOS: "13.0", swift: "AngularGradient", gradient: true,
                props: { colors: "red, yellow, green, blue, purple, red", center: "center", startAngle: 0, endAngle: 360, width: 0, height: 120 } },
  ellipticalgradient: { name: "EllipticalGradient", icon: "circle.lefthalf.filled", group: "Shapes & Color", row: true, minOS: "15.0", swift: "EllipticalGradient", gradient: true,
                props: { colors: "teal, indigo", center: "center", startFraction: 0, endFraction: 0.5, width: 0, height: 120 } },
  meshgradient: { name: "MeshGradient", icon: "sparkles", group: "Shapes & Color", row: true, minOS: "18.0", swift: "MeshGradient", gradient: true,
                props: { colors: "red, purple, indigo, orange, white, blue, yellow, green, mint", width: 0, height: 200 } },
  // Media & Web
  asyncimage: { name: "AsyncImage", icon: "photo", group: "Media & Web", row: true, minOS: "15.0", swift: "AsyncImage",
                props: { url: "", mode: "fit", height: 200 } },
  videoplayer: { name: "VideoPlayer", icon: "play.rectangle", group: "Media & Web", row: true, minOS: "14.0", swift: "VideoPlayer", import: "AVKit",
                props: { url: "", height: 220 } },
  map:        { name: "Map", icon: "map", group: "Media & Web", row: true, minOS: "17.0", swift: "Map", import: "MapKit",
                props: { latitude: 51.5007, longitude: -0.1246, meters: 1000, marker: "Big Ben", height: 240 } },
  webview:    { name: "WebView", icon: "globe", group: "Media & Web", row: true, minOS: "26.0", swift: "WebView", import: "WebKit",
                props: { url: "https://www.apple.com", height: 400 } },
  // Charts
  chart:      { name: "Chart", icon: "chart.bar", group: "Charts", row: true, minOS: "16.0", swift: "Chart", import: "Charts",
                props: { mark: "bar", data: "Mon: 5\nTue: 8\nWed: 3\nThu: 9\nFri: 6", color: "accent", xLabel: "Day", yLabel: "Value", height: 200 } },
  // Advanced
  custom:     { name: "Custom SwiftUI", icon: "chevron.left.forwardslash.chevron.right", group: "Advanced", row: true, minOS: "13.0", swift: "View",
                props: { code: "Canvas { context, size in\n    context.fill(Path(ellipseIn: CGRect(origin: .zero, size: size)), with: .color(.blue))\n}\n.frame(height: 120)", imports: "" } },
};

/** Lowest iOS version a component needs (some options raise it). */
export function minOSOf(c) {
  if (c.type === "chart" && c.props.mark === "sector") return "17.0"; // SectorMark
  return CATALOG[c.type]?.minOS ?? "13.0";
}
/** True when version a is older than version b ("17.0" < "18.0"). */
export function versionLess(a, b) {
  const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d < 0;
  }
  return false;
}
/** The view a Custom SwiftUI component starts with, e.g. "Canvas" (for labels). */
export function customViewName(code) {
  return /^\s*([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)/.exec(String(code))?.[1] ?? "View";
}
/** Comma/newline separated list → trimmed items. */
export const splitList = (s) => String(s ?? "").split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
/** "Label: value" lines (chart data) → [{label, value}] */
export function parseData(s) {
  return String(s ?? "").split("\n").map((l) => {
    const m = /^(.*?)(?::\s*(-?[0-9.]+))?\s*$/.exec(l.trim());
    return m && m[1] ? { label: m[1].trim(), value: Number(m[2] ?? 0) || 0 } : null;
  }).filter(Boolean);
}
/** Indented text (two spaces or a tab per level) → [{name, children}] */
export function parseTree(s) {
  const root = { children: [] };
  const stack = [{ depth: -1, node: root }];
  for (const line of String(s ?? "").split("\n")) {
    if (!line.trim()) continue;
    const depth = /^[\t ]*/.exec(line)[0].replace(/\t/g, "  ").length;
    const node = { name: line.trim(), children: [] };
    while (stack.length > 1 && stack[stack.length - 1].depth >= depth) stack.pop();
    stack[stack.length - 1].node.children.push(node);
    stack.push({ depth, node });
  }
  return root.children;
}
export function treeText(nodes, depth = 0) {
  return nodes.map((n) => "  ".repeat(depth) + n.name + (n.children.length ? "\n" + treeText(n.children, depth + 1) : "")).join("\n");
}

export function makeComponent(type, overrides = {}) {
  const def = CATALOG[type];
  const c = { id: uid("c"), type, props: { ...clone(def.props), ...overrides } };
  if (def.container) c.children = [];
  return c;
}

export function makeScreen(name = "NewScreen", title = "Title", layout = "list") {
  return { id: uid("s"), name, title, titleDisplay: "large", layout, toolbar: [], children: [], source: null };
}

// ---- templates ----
const C = makeComponent;
function withChildren(c, kids) { c.children = kids; return c; }

export const TEMPLATES = {
  app: {
    name: "App", icon: "swift", blurb: "Xcode's App template: ContentView and the app file. Write SwiftUI.",
    build(name = "MyApp") {
      // the model still needs a screen (the Design view); a code-only project hides it and runs its files
      const home = makeScreen("HomeView", "Home", "scroll");
      const app = swiftTypeName(name) || "MyApp";
      return {
        navigation: "stack", rootScreenId: home.id, tabs: [], screens: [home], codeOnly: true,
        files: {
          "@app": `//\n//  ${app}App.swift\n//  ${app}\n//\n\nimport SwiftUI\n\n@main\nstruct ${app}App: App {\n    var body: some Scene {\n        WindowGroup {\n            ContentView()\n        }\n    }\n}\n`,
          "@content": `//\n//  ContentView.swift\n//  ${app}\n//\n\nimport SwiftUI\n\nstruct ContentView: View {\n    var body: some View {\n        VStack {\n            Image(systemName: "globe")\n                .imageScale(.large)\n                .foregroundStyle(.tint)\n            Text("Hello, world!")\n        }\n        .padding()\n    }\n}\n\n#Preview {\n    ContentView()\n}\n`,
        },
      };
    },
  },
  blank: {
    name: "Blank", icon: "app", blurb: "One screen in a navigation stack.",
    build() {
      const home = makeScreen("HomeView", "Home", "scroll");
      home.children = [
        C("image", { symbol: "sparkles", size: 64, color: "accent" }),
        C("text", { text: "Hello, world!", style: "title", weight: "bold" }),
        C("text", { text: "Start adding views from the library.", style: "body", color: "secondary" }),
      ];
      return { navigation: "stack", rootScreenId: home.id, tabs: [], screens: [home] };
    },
  },
  tabs: {
    name: "Tabbed App", icon: "square.grid.2x2", blurb: "Home, Search and Profile tabs with a floating glass tab bar.",
    build() {
      const detail = makeScreen("DetailView", "Detail", "scroll");
      detail.titleDisplay = "inline";
      detail.children = [
        C("image", { symbol: "photo", size: 96, color: "accent" }),
        C("text", { text: "Featured story", style: "title2", weight: "bold" }),
        C("text", { text: "Push navigation, back buttons and titles all come from the navigation stack.", color: "secondary" }),
        C("button", { label: "Show alert", action: "alert", message: "Hello from your app!" }),
      ];
      const home = makeScreen("HomeView", "Home", "list");
      home.toolbar = [{ id: uid("t"), placement: "trailing", symbol: "plus", label: "Add", target: "" }];
      home.children = [
        withChildren(C("section", { header: "Featured", footer: "" }), [
          C("navlink", { title: "Featured story", symbol: "star", tint: "#ff9f0a", target: detail.id }),
          C("navlink", { title: "Trending", symbol: "chart.bar", tint: "#30d158", detail: "12", target: detail.id }),
        ]),
        withChildren(C("section", { header: "Recent", footer: "Updated just now" }), [
          C("label", { title: "Morning run", symbol: "leaf", tint: "#30d158", detail: "5.2 km" }),
          C("label", { title: "Team sync", symbol: "calendar", tint: "#ff375f", detail: "10:00" }),
          C("label", { title: "Flight to Tokyo", symbol: "airplane", tint: "#0a84ff", detail: "Fri" }),
        ]),
      ];
      const search = makeScreen("SearchView", "Search", "list");
      search.children = [
        C("textfield", { placeholder: "Search", binding: "query" }),
        withChildren(C("section", { header: "Suggestions" }), [
          C("label", { title: "Photos", symbol: "photo", tint: "#5e5ce6" }),
          C("label", { title: "Places", symbol: "map", tint: "#30d158" }),
          C("label", { title: "Music", symbol: "music.note", tint: "#ff375f" }),
        ]),
      ];
      const profile = makeScreen("ProfileView", "Profile", "list");
      profile.children = [
        withChildren(C("section", { header: "" }), [
          withChildren(C("hstack", { spacing: 14 }), [
            C("image", { symbol: "person.crop.circle", size: 56, color: "accent" }),
            withChildren(C("vstack", { spacing: 2 }), [
              C("text", { text: "Alex Appleseed", style: "headline" }),
              C("text", { text: "alex@example.com", style: "subheadline", color: "secondary" }),
            ]),
          ]),
        ]),
        withChildren(C("section", { header: "Preferences" }), [
          C("toggle", { label: "Notifications", binding: "notifications", initial: true }),
          C("toggle", { label: "Dark Mode", binding: "darkMode", initial: false }),
          C("stepper", { label: "Daily goal", binding: "goal", initial: 3, min: 1, max: 10 }),
        ]),
      ];
      return {
        navigation: "tabs", rootScreenId: home.id,
        tabs: [
          { id: uid("t"), title: "Home", symbol: "house", screenId: home.id },
          { id: uid("t"), title: "Search", symbol: "magnifyingglass", screenId: search.id },
          { id: uid("t"), title: "Profile", symbol: "person.crop.circle", screenId: profile.id },
        ],
        screens: [home, search, profile, detail],
      };
    },
  },
  settings: {
    name: "Settings", icon: "gearshape", blurb: "Grouped list with toggles, pickers and drill-down pages.",
    build() {
      const about = makeScreen("AboutView", "About", "list");
      about.titleDisplay = "inline";
      about.children = [withChildren(C("section", { header: "" }), [
        C("label", { title: "Version", symbol: "info.circle", tint: "#8e8e93", detail: "1.0" }),
        C("label", { title: "Build", symbol: "number", tint: "#8e8e93", detail: "42" }),
      ])];
      const general = makeScreen("SettingsView", "Settings", "list");
      general.children = [
        withChildren(C("section", { header: "" }), [
          C("toggle", { label: "Airplane Mode", binding: "airplane", initial: false }),
          C("navlink", { title: "Wi-Fi", symbol: "wifi", tint: "#0a84ff", detail: "Home", target: about.id }),
          C("navlink", { title: "Notifications", symbol: "bell", tint: "#ff453a", target: about.id }),
        ]),
        withChildren(C("section", { header: "Display", footer: "Choose how the app looks." }), [
          C("picker", { binding: "appearance", options: "Light, Dark, Auto", initial: "Auto" }),
          C("slider", { binding: "brightness", initial: 0.7 }),
        ]),
        withChildren(C("section", { header: "" }), [
          C("navlink", { title: "About", symbol: "info.circle", tint: "#8e8e93", target: about.id }),
        ]),
      ];
      return { navigation: "stack", rootScreenId: general.id, tabs: [], screens: [general, about] };
    },
  },
  onboarding: {
    name: "Onboarding", icon: "sparkles", blurb: "Welcome screen that pushes into a sign-up form.",
    build() {
      const form = makeScreen("SignUpView", "Create Account", "list");
      form.titleDisplay = "inline";
      form.children = [
        withChildren(C("section", { header: "Your details" }), [
          C("textfield", { placeholder: "Full name", binding: "fullName" }),
          C("textfield", { placeholder: "Email", binding: "email" }),
          C("textfield", { placeholder: "Password", binding: "password", secure: true }),
        ]),
        withChildren(C("section", { header: "" }), [
          C("toggle", { label: "Email me updates", binding: "updates", initial: true }),
        ]),
        C("button", { label: "Create account", action: "alert", message: "Account created (demo)." }),
      ];
      const welcome = makeScreen("WelcomeView", "", "scroll");
      welcome.titleDisplay = "inline";
      welcome.children = [
        C("spacer"),
        C("image", { symbol: "sparkles", size: 88, color: "accent" }),
        C("text", { text: "Welcome", style: "largeTitle", weight: "bold", align: "center" }),
        C("text", { text: "Everything you need, beautifully organised.", color: "secondary", align: "center" }),
        C("spacer"),
        C("button", { label: "Get started", action: "navigate", target: form.id }),
      ];
      return { navigation: "stack", rootScreenId: welcome.id, tabs: [], screens: [welcome, form] };
    },
  },
};

export function makeProject({ name = "My App", organization = "com.example", accent = "#0a84ff",
                              symbol = "app", template = "tabs" } = {}) {
  const t = TEMPLATES[template] ?? TEMPLATES.blank;
  const now = Date.now();
  return {
    format: FORMAT, version: FORMAT_VERSION,
    id: uid("p"), name, organization, bundleId: bundleIdFor(organization, name),
    accent, icon: { symbol, color: accent }, template, deploymentTarget: "17.0",
    appearance: "system", device: "iphone-16-pro",
    created: now, modified: now,
    ...t.build(name),
  };
}

export function bundleIdFor(org, name) {
  const part = (s) => String(s).toLowerCase().replace(/[^a-z0-9.-]+/g, "").replace(/^\.+|\.+$/g, "");
  return `${part(org) || "com.example"}.${part(name.replace(/\s+/g, "-")) || "app"}`;
}

// ---- tree helpers ----
export function walk(list, fn, parent = null) {
  for (const c of list) {
    if (fn(c, parent, list) === false) return false;
    if (c.children && walk(c.children, fn, c) === false) return false;
  }
}
export function findComponent(screen, id) {
  let hit = null;
  walk(screen.children, (c, parent, list) => { if (c.id === id) { hit = { node: c, parent, list }; return false; } });
  return hit;
}
export const screenById = (p, id) => p.screens.find((s) => s.id === id);

// ---- import validation: accept only known shapes; never trust strings as markup ----
const isHex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const str = (v, d = "", max = 400) => (typeof v === "string" ? v.slice(0, max) : d);
const num = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const sym = (v, d = "app") => (iconNames.includes(v) ? v : d);
const oneOf = (v, list, d) => (list.includes(v) ? v : d);

function cleanComponent(c, depth = 0) {
  if (!c || typeof c !== "object" || !CATALOG[c.type] || depth > 12) return null;
  const def = CATALOG[c.type];
  const props = {};
  for (const [k, dv] of Object.entries(def.props)) {
    const v = c.props?.[k];
    if (typeof dv === "number") props[k] = num(v, dv);
    else if (typeof dv === "boolean") props[k] = typeof v === "boolean" ? v : dv;
    else if (k === "symbol") props[k] = v === "" ? "" : sym(v, dv || "star");
    else if (k === "tint" || (c.type === "colorpicker" && k === "initial")) props[k] = isHex(v) ? v : dv;
    else props[k] = str(v, dv, k === "code" ? 20000 : 2000); // Custom SwiftUI code can be long
  }
  if (c.type === "slider" || c.type === "stepper" || c.type === "progress") { /* numeric ranges kept */ }
  const out = { id: str(c.id, uid("c"), 40) || uid("c"), type: c.type, props };
  if (def.container) out.children = (Array.isArray(c.children) ? c.children : []).map((k) => cleanComponent(k, depth + 1)).filter(Boolean);
  return out;
}

export function validateProject(raw) {
  if (!raw || typeof raw !== "object") throw new Error("Not a project file.");
  if (raw.format !== FORMAT) throw new Error("This file isn't a ViewLab project.");
  if (num(raw.version, 0) > FORMAT_VERSION) throw new Error("This project was made by a newer version of ViewLab.");
  const screens = (Array.isArray(raw.screens) ? raw.screens : []).slice(0, 100).map((s) => ({
    id: str(s?.id, "", 40) || uid("s"),
    name: swiftTypeName(str(s?.name, "Screen", 60)),
    title: str(s?.title, "", 80),
    titleDisplay: oneOf(s?.titleDisplay, ["large", "inline"], "large"),
    layout: oneOf(s?.layout, ["list", "scroll"], "list"),
    toolbar: (Array.isArray(s?.toolbar) ? s.toolbar : []).slice(0, 6).map((t) => ({
      id: str(t?.id, "", 40) || uid("t"), placement: oneOf(t?.placement, ["leading", "trailing"], "trailing"),
      symbol: sym(t?.symbol, "plus"), label: str(t?.label, "", 40), target: str(t?.target, "", 40),
    })),
    children: (Array.isArray(s?.children) ? s.children : []).map((c) => cleanComponent(c)).filter(Boolean),
    // Hand-written SwiftUI for this screen (Code editor). Exported as-is; null = generated from the design.
    source: typeof s?.source === "string" && s.source.length <= 200000 ? s.source : null,
  }));
  if (!screens.length) throw new Error("The project has no screens.");
  const ids = new Set(screens.map((s) => s.id));
  const accent = isHex(raw.accent) ? raw.accent : "#0a84ff";
  const p = {
    format: FORMAT, version: FORMAT_VERSION,
    id: uid("p"),
    name: str(raw.name, "Imported App", 60) || "Imported App",
    organization: str(raw.organization, "com.example", 80),
    bundleId: str(raw.bundleId, "", 120) || bundleIdFor("com.example", "app"),
    accent, icon: { symbol: sym(raw.icon?.symbol, "app"), color: isHex(raw.icon?.color) ? raw.icon.color : accent },
    template: str(raw.template, "blank", 20), deploymentTarget: str(raw.deploymentTarget, "17.0", 8),
    appearance: oneOf(raw.appearance, ["system", "light", "dark"], "system"),
    device: oneOf(raw.device, Object.keys(DEVICES), "iphone-16-pro"),
    created: num(raw.created, Date.now()), modified: Date.now(),
    navigation: oneOf(raw.navigation, ["stack", "tabs"], "stack"),
    rootScreenId: ids.has(raw.rootScreenId) ? raw.rootScreenId : screens[0].id,
    tabs: (Array.isArray(raw.tabs) ? raw.tabs : []).slice(0, 5)
      .filter((t) => ids.has(t?.screenId))
      .map((t) => ({ id: str(t.id, "", 40) || uid("t"), title: str(t.title, "Tab", 30), symbol: sym(t.symbol, "app"), screenId: t.screenId })),
    screens,
  };
  if (raw.codeOnly === true) p.codeOnly = true;
  // Hand-edited generated files (@app, @content, @components) and the user's own Swift files.
  if (raw.files && typeof raw.files === "object") {
    const files = {};
    for (const [k, v] of Object.entries(raw.files).slice(0, MAX_FILES)) {
      if (typeof v === "string" && v.length <= 200000 && isUserFileKey(k)) files[k] = v;
    }
    if (Object.keys(files).length) p.files = files;
  }
  // Image sets in Assets.xcassets: name → data URL (PNG, JPEG, GIF, WebP or SVG)
  if (raw.images && typeof raw.images === "object") {
    const images = {};
    let total = 0;
    for (const [k, v] of Object.entries(raw.images).slice(0, MAX_IMAGES)) {
      if (isImageName(k) && isImageData(v) && v.length <= MAX_IMAGE_BYTES && (total += v.length) <= MAX_IMAGES_TOTAL) images[k] = v;
    }
    if (Object.keys(images).length) p.images = images;
  }
  if (p.navigation === "tabs" && !p.tabs.length) p.navigation = "stack";
  return p;
}

export const MAX_FILES = 200; // Swift files in one project
export const MAX_IMAGES = 100, MAX_IMAGE_BYTES = 2_000_000, MAX_IMAGES_TOTAL = 8_000_000;
/** An image set name as Xcode allows it and Image("…") can use: letters, digits, _ and -. */
export function isImageName(k) { return typeof k === "string" && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(k); }
export function isImageData(v) { return typeof v === "string" && /^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(v); }
/** File extension for an image data URL. */
export function imageExt(v) { const t = /^data:image\/([a-z+]+);/.exec(v)?.[1] ?? "png"; return t === "svg+xml" ? "svg" : t === "jpeg" ? "jpg" : t; }

/** Keys allowed in project.files: the three generated files, or a Swift file at most five folders deep (an imported Xcode project keeps its folders). */
export function isUserFileKey(k) {
  return k === "@app" || k === "@content" || k === "@components" || /^(?:[A-Za-z0-9][A-Za-z0-9 _+.-]{0,40}\/){0,5}[A-Za-z_][A-Za-z0-9_+-]{0,60}\.swift$/.test(k);
}

// Swift identifiers: UpperCamelCase type names, lowerCamelCase variables.
export function swiftTypeName(s) {
  const words = String(s).replace(/[^A-Za-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
  let n = words.map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  if (!n) n = "Screen";
  if (/^[0-9]/.test(n)) n = "S" + n;
  return n;
}
const RESERVED = new Set(("associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private " +
  "protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in " +
  "repeat return switch where while as catch false is nil super self throw throws true try body some any").split(" "));
export function swiftVarName(s) {
  const t = swiftTypeName(s);
  const v = t[0].toLowerCase() + t.slice(1);
  return RESERVED.has(v) ? v + "Value" : v;
}
