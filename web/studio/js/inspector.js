// Inspector panels: component properties, screen settings and app settings.
import { h, icon } from "./icons.js";
import { ACCENTS, CATALOG, COLORS, DEVICES, TEXT_STYLES, WEIGHTS, SHAPE_COLORS, UNIT_POINTS, bundleIdFor, swiftTypeName, swiftVarName, uid,
  minOSOf, versionLess, parseData } from "./model.js";
import { symbolPickerButton } from "./ui.js";

const cap = (s) => s.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

// --- field builders (each calls set(value) on change) ---
const text = (label, value, set, { multiline = false, placeholder = "", max = 400, hint = "" } = {}) => {
  const input = multiline
    ? h("textarea", { class: "textarea", maxLength: max, placeholder, text: value, oninput: (e) => set(e.target.value) })
    : h("input", { class: "input", value, maxLength: max, placeholder, oninput: (e) => set(e.target.value) });
  return h("label", { class: "field" }, h("span", { text: label }), input, hint ? h("div", { class: "hint", text: hint }) : null);
};
/** @param {string} label @param {any} value @param {(v: number) => void} set @param {{ min?: number, max?: number, step?: number }} [opts] */
const number = (label, value, set, { min, max, step = 1 } = {}) =>
  h("label", { class: "field" }, h("span", { text: label }),
    h("input", { class: "input", type: "number", value: String(value), min, max, step,
      oninput: (e) => { const v = Number(e.target.value); if (Number.isFinite(v)) set(v); } }));
const select = (label, value, options, set) =>
  h("label", { class: "field" }, h("span", { text: label }),
    h("select", { class: "select", onchange: (e) => set(e.target.value) },
      ...options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, cap(o)]; return h("option", { value: v, selected: v === value, text: l }); })));
const toggle = (label, value, set) =>
  h("label", { class: "switch-row" }, h("span", { text: label }),
    h("input", { type: "checkbox", class: "switch", role: "switch", checked: !!value, onchange: (e) => set(e.target.checked) }));
const segmented = (label, value, options, set) => {
  const seg = h("div", { class: "segmented", role: "group", "aria-label": label, style: { display: "flex" } });
  const draw = (cur) => seg.replaceChildren(...options.map(([v, l]) =>
    h("button", { type: "button", style: { flex: 1 }, "aria-pressed": String(v === cur), text: l, onclick: () => { set(v); draw(v); } })));
  draw(value);
  return h("div", { class: "field" }, h("span", { text: label }), seg);
};
const colorField = (label, value, set) => {
  const wrap = h("div", { class: "field" }, h("span", { text: label }));
  const row = h("div", { class: "hstack", style: { flexWrap: "wrap", gap: "6px" } });
  const draw = (cur) => row.replaceChildren(
    ...ACCENTS.map(([n, c]) => h("button", { type: "button", class: "swatch", title: n, "aria-label": n, "aria-pressed": String(cur === c),
      style: { background: c, color: c, width: "24px", height: "24px" }, onclick: () => { set(c); draw(c); } })),
    h("input", { type: "color", class: "color-input", value: cur, "aria-label": "Custom colour",
      oninput: (e) => { set(e.target.value); } }));
  draw(value);
  wrap.append(row);
  return wrap;
};
const symbolField = (label, value, set, opts) =>
  h("div", { class: "field" }, h("span", { text: label }), symbolPickerButton(value, set, opts));
const screenSelect = (label, value, project, set, { none = "None" } = {}) =>
  select(label, value, [["", none], ...project.screens.map((s) => [s.id, `${s.title || s.name} (${s.name})`])], set);

/** Inspector for one component. edit(fn) commits a change to the project. */
export function componentInspector(project, screen, c, edit, actions) {
  const def = CATALOG[c.type];
  const p = c.props;
  const setP = (k, opts = {}) => (v) => edit((proj) => { find(proj, screen.id, c.id).props[k] = v; }, `${c.id}.${k}`, opts);
  const f = [];
  const listLayout = screen.layout === "list";

  switch (c.type) {
    case "text":
      f.push(text("Text", p.text, setP("text"), { multiline: true, max: 2000 }),
        h("div", { class: "row2" }, select("Font", p.style, TEXT_STYLES, setP("style")), select("Weight", p.weight, WEIGHTS, setP("weight"))),
        select("Colour", p.color, COLORS, setP("color")),
        segmented("Alignment", p.align, [["leading", "Leading"], ["center", "Center"], ["trailing", "Trailing"]], setP("align")));
      break;
    case "label":
      f.push(text("Title", p.title, setP("title")), text("Detail", p.detail, setP("detail"), { placeholder: "Optional, shown on the right" }),
        symbolField("Symbol", p.symbol, setP("symbol", { rerender: true }), { allowNone: true }), colorField("Tile colour", p.tint, setP("tint")));
      break;
    case "navlink":
      f.push(text("Title", p.title, setP("title")), text("Detail", p.detail, setP("detail"), { placeholder: "Optional" }),
        screenSelect("Destination", p.target, project, setP("target"), { none: "Choose a screen…" }),
        h("button", { class: "btn btn-sm", onclick: () => actions.newDestination(c) }, icon("plus"), "New destination screen"),
        symbolField("Symbol", p.symbol, setP("symbol", { rerender: true }), { allowNone: true }), colorField("Tile colour", p.tint, setP("tint")));
      break;
    case "image":
      f.push(symbolField("Symbol", p.symbol, setP("symbol", { rerender: true })),
        h("div", { class: "row2" }, number("Size", p.size, setP("size"), { min: 8, max: 300 }), select("Colour", p.color, COLORS, setP("color"))));
      break;
    case "button":
      f.push(text("Label", p.label, setP("label")),
        symbolField("Symbol", p.symbol, setP("symbol", { rerender: true }), { allowNone: true }),
        listLayout ? h("div", { class: "hint", text: "Inside a List, buttons show as tinted rows." }) : null,
        select("Style", p.style, [["borderedProminent", "Prominent"], ["bordered", "Bordered"], ["plain", "Plain"], ["glass", "Glass"]], setP("style")),
        select("Action", p.action, [["none", "None"], ["navigate", "Navigate to screen"], ["alert", "Show alert"]], setP("action", { rerender: true })));
      if (p.action === "navigate") f.push(screenSelect("Destination", p.target, project, setP("target"), { none: "Choose a screen…" }),
        h("button", { class: "btn btn-sm", onclick: () => actions.newDestination(c) }, icon("plus"), "New destination screen"));
      if (p.action === "alert") f.push(text("Alert message", p.message, setP("message")));
      break;
    case "textfield":
      f.push(text("Placeholder", p.placeholder, setP("placeholder")), bindingField(p, setP),
        text("Initial value", p.initial, setP("initial")), toggle("Secure (password)", p.secure, setP("secure")));
      break;
    case "toggle":
      f.push(text("Label", p.label, setP("label")), bindingField(p, setP), toggle("Initially on", p.initial, setP("initial")));
      break;
    case "slider":
      f.push(bindingField(p, setP), h("div", { class: "row2" }, number("Minimum", p.min, setP("min"), { step: 0.1 }), number("Maximum", p.max, setP("max"), { step: 0.1 })),
        number("Initial value", p.initial, setP("initial"), { step: 0.05 }));
      break;
    case "stepper":
      f.push(text("Label", p.label, setP("label")), bindingField(p, setP),
        h("div", { class: "row2" }, number("Minimum", p.min, setP("min")), number("Maximum", p.max, setP("max"))),
        number("Initial value", p.initial, setP("initial")));
      break;
    case "picker":
      f.push(text("Label", p.label, setP("label"), { placeholder: "Defaults to the @State name" }),
        text("Options", p.options, setP("options"), { hint: "Separate options with commas." }), bindingField(p, setP),
        text("Initial selection", p.initial, setP("initial")),
        select("Style", p.style, [["segmented", "Segmented"], ["menu", "Menu"], ["wheel", "Wheel"], ["inline", "Inline"], ["navigationLink", "Navigation link"]], setP("style")),
        p.style === "navigationLink" ? hint("In the preview the options open as a menu; on iPhone they push a list.") : null);
      break;
    case "progress":
      f.push(text("Label", p.label, setP("label"), { placeholder: "Optional" }),
        segmented("Style", p.style, [["linear", "Linear"], ["circular", "Circular"], ["spinner", "Spinner"]], setP("style", { rerender: true })),
        p.style === "spinner" ? hint("An indeterminate ProgressView() with no value.") : number("Value (0–1)", p.value, setP("value"), { min: 0, max: 1, step: 0.05 }),
        p.style === "circular" ? hint("On iPhone a circular ProgressView shows a spinner even with a value, so the preview does too.") : null);
      break;
    // ---- layout ----
    case "lazyvstack":
    case "lazyhstack":
      f.push(h("div", { class: "row2" }, number("Spacing", p.spacing, setP("spacing"), { min: 0, max: 100 }), number("Padding", p.padding, setP("padding"), { min: 0, max: 100 })),
        segmented("Alignment", p.alignment, c.type === "lazyvstack"
          ? [["leading", "Leading"], ["center", "Center"], ["trailing", "Trailing"]]
          : [["top", "Top"], ["center", "Center"], ["bottom", "Bottom"]], setP("alignment")),
        select("Background", p.background, [["none", "None"], ["card", "Card"], ["glass", "Glass"], ["accent", "Accent"]], setP("background")),
        hint("Lazy stacks create their views as they scroll into view; put them in a ScrollView."));
      break;
    case "scrollview":
      f.push(segmented("Axis", p.axis, [["vertical", "Vertical"], ["horizontal", "Horizontal"]], setP("axis")),
        number("Spacing", p.spacing, setP("spacing"), { min: 0, max: 100 }), toggle("Show scroll indicators", p.indicators, setP("indicators")),
        hint("The content is placed in a VStack (vertical) or HStack (horizontal)."));
      break;
    case "group":
      f.push(hint("Group applies modifiers to several views at once; it doesn't change the layout."));
      break;
    case "groupbox":
      f.push(text("Title", p.title, setP("title"), { placeholder: "Optional" }));
      break;
    case "controlgroup":
      f.push(hint("Put Buttons inside. On iPhone they're shown side by side as one control."));
      break;
    case "labeledcontent":
      f.push(text("Label", p.title, setP("title")), text("Value", p.value, setP("value")));
      break;
    case "viewthatfits":
      f.push(segmented("Fit in", p.axes, [["horizontal", "Width"], ["vertical", "Height"], ["both", "Both"]], setP("axes")),
        hint("Add the largest option first. The preview picks the first child whose width fits; for height it shows the first child."));
      break;
    case "unavailable":
      f.push(text("Title", p.title, setP("title")), symbolField("Symbol", p.symbol, setP("symbol", { rerender: true })),
        text("Description", p.description, setP("description"), { placeholder: "Optional" }));
      break;
    case "emptyview":
      f.push(hint("EmptyView shows nothing. It's outlined only while selecting."));
      break;
    // ---- lists & grids ----
    case "list":
      f.push(segmented("Kind", p.kind, [["List", "List"], ["Form", "Form"]], setP("kind", { rerender: true })),
        p.kind === "List" ? select("Style", p.style, [["insetGrouped", "Inset grouped"], ["plain", "Plain"], ["grouped", "Grouped"], ["inset", "Inset"], ["sidebar", "Sidebar"]], setP("style")) : null,
        number("Height (0 = flexible)", p.height, setP("height"), { min: 0, max: 2000 }),
        hint(listLayout ? "A List inside a List isn't useful: use Sections instead."
          : "A List inside a ScrollView has no height of its own in SwiftUI: set a height. Add Sections and rows inside it."));
      break;
    case "foreach":
      f.push(segmented("Data", p.mode, [["count", "Count (0..<n)"], ["items", "Items"]], setP("mode", { rerender: true })),
        p.mode === "count" ? number("Count", p.count, setP("count"), { min: 0, max: 50 }) : text("Items", p.items, setP("items"), { hint: "Separate items with commas." }),
        text("Loop variable", p.variable, setP("variable"), { max: 30, hint: `Use \\(${p.variable || "item"}) in a Text inside to show the current item.` }));
      break;
    case "disclosure":
      f.push(text("Title", p.title, setP("title")), bindingField(p, setP), toggle("Initially expanded", p.initial, setP("initial")));
      break;
    case "outline":
      f.push(text("Items", p.items, setP("items"), { multiline: true, max: 2000, hint: "One item per line; indent children with two spaces." }),
        hint("Exported with an OutlineItem type in Components.swift."));
      break;
    case "table":
      f.push(text("Columns", p.columns, setP("columns"), { hint: "Separate column titles with commas." }),
        text("Rows", p.rows, setP("rows"), { multiline: true, max: 2000, hint: "One row per line, values separated by commas." }),
        hint("On iPhone (compact width) SwiftUI shows only the first column of a Table, without headers, so the preview does too. iPad shows all columns."));
      break;
    case "grid":
      f.push(select("Alignment", p.alignment, ["center", "leading", "trailing", "top", "bottom"], setP("alignment")),
        h("div", { class: "row2" }, number("Column spacing", p.hspacing, setP("hspacing"), { min: 0, max: 100 }), number("Row spacing", p.vspacing, setP("vspacing"), { min: 0, max: 100 })),
        hint("Add GridRows inside; views outside a GridRow span the whole row."));
      break;
    case "gridrow":
      f.push(segmented("Alignment", p.alignment, [["top", "Top"], ["center", "Center"], ["bottom", "Bottom"]], setP("alignment")), hint("Each view inside is one cell."));
      break;
    case "lazyvgrid":
    case "lazyhgrid": {
      const what = c.type === "lazyvgrid" ? "Columns" : "Rows";
      f.push(segmented(what, p.kind, [["flexible", "Flexible"], ["fixed", "Fixed"], ["adaptive", "Adaptive"]], setP("kind", { rerender: true })),
        p.kind !== "adaptive" ? number(`Number of ${what.toLowerCase()}`, p.count, setP("count"), { min: 1, max: 12 }) : null,
        p.kind !== "flexible" ? number(p.kind === "adaptive" ? "Minimum size" : "Size", p.size, setP("size"), { min: 10, max: 600 }) : null,
        number("Spacing", p.spacing, setP("spacing"), { min: 0, max: 100 }),
        c.type === "lazyhgrid" ? hint("Put a LazyHGrid in a horizontal ScrollView so it can scroll.") : null);
      break;
    }
    // ---- controls ----
    case "texteditor":
      f.push(bindingField(p, setP), text("Initial text", p.initial, setP("initial"), { multiline: true }), number("Height", p.height, setP("height"), { min: 0, max: 1000 }));
      break;
    case "link":
      f.push(text("Title", p.title, setP("title")), urlField("URL", p.url, setP("url")), hint("Opens in Safari. In the preview it opens a new browser tab (http and https only)."));
      break;
    case "sharelink":
      f.push(text("Title", p.title, setP("title"), { placeholder: "Share" }), urlField("URL to share", p.url, setP("url")), hint("The share sheet isn't simulated in the preview."));
      break;
    case "menu":
      f.push(text("Title", p.title, setP("title")), symbolField("Symbol", p.symbol, setP("symbol", { rerender: true }), { allowNone: true }),
        text("Items", p.items, setP("items"), { hint: "Separate items with commas. Each becomes a Button; add its action in Xcode." }));
      break;
    case "editbutton":
      f.push(hint("Toggles the List's edit mode. The preview only switches the title between Edit and Done."));
      break;
    case "pastebutton":
      f.push(bindingField(p, setP), hint("Pastes text from the clipboard into this @State String. The preview doesn't read your clipboard."));
      break;
    case "signin":
      f.push(select("Label", p.label, [["signIn", "Sign in with Apple"], ["continue", "Continue with Apple"], ["signUp", "Sign up with Apple"]], setP("label")),
        segmented("Style", p.style, [["black", "Black"], ["white", "White"], ["whiteOutline", "Outline"]], setP("style")),
        number("Height", p.height, setP("height"), { min: 30, max: 64 }),
        hint("Exports SignInWithAppleButton with stub onRequest/onCompletion closures. Needs the Sign in with Apple capability in Xcode. The preview leaves out Apple's logo."));
      break;
    // ---- pickers ----
    case "datepicker":
      f.push(text("Label", p.label, setP("label")), bindingField(p, setP),
        select("Shows", p.components, [["date", "Date"], ["hourAndMinute", "Time"], ["both", "Date and time"]], setP("components")),
        select("Style", p.style, [["automatic", "Automatic"], ["compact", "Compact"], ["graphical", "Graphical"], ["wheel", "Wheel"]], setP("style")),
        hint("Starts at the current date (Date.now)."));
      break;
    case "multidatepicker":
      f.push(text("Label", p.label, setP("label")), bindingField(p, setP), hint("Binds to a Set<DateComponents>, initially empty."));
      break;
    case "colorpicker":
      f.push(text("Label", p.label, setP("label")), bindingField(p, setP), colorField("Initial colour", p.initial, setP("initial")),
        toggle("Supports opacity", p.opacity, setP("opacity")));
      break;
    case "gauge":
      f.push(text("Label", p.label, setP("label")),
        h("div", { class: "row2" }, number("Minimum", p.min, setP("min"), { step: 0.1 }), number("Maximum", p.max, setP("max"), { step: 0.1 })),
        number("Value", p.value, setP("value"), { step: 0.05 }), text("Current value label", p.valueLabel, setP("valueLabel"), { placeholder: "Optional, e.g. 40%" }),
        select("Style", p.style, [["automatic", "Automatic"], ["linearCapacity", "Linear capacity"], ["accessoryLinear", "Accessory linear"],
          ["accessoryLinearCapacity", "Accessory linear capacity"], ["accessoryCircular", "Accessory circular"], ["accessoryCircularCapacity", "Accessory circular capacity"]], setP("style")));
      break;
    // ---- shapes & colour ----
    case "rectangle": case "roundedrect": case "unevenrect": case "circle": case "ellipse": case "capsule": case "containershape":
      f.push(select("Colour", p.color, SHAPE_COLORS, setP("color")),
        segmented("Paint", p.mode, [["fill", "Fill"], ["stroke", "Stroke"]], setP("mode", { rerender: true })),
        p.mode === "stroke" ? number("Line width", p.lineWidth, setP("lineWidth"), { min: 0.5, max: 50, step: 0.5 }) : null,
        c.type === "roundedrect" ? number("Corner radius", p.cornerRadius, setP("cornerRadius"), { min: 0, max: 200 }) : null,
        c.type === "unevenrect" ? h("div", { class: "row2" },
          number("Top leading", p.topLeading, setP("topLeading"), { min: 0, max: 200 }), number("Top trailing", p.topTrailing, setP("topTrailing"), { min: 0, max: 200 }),
          number("Bottom leading", p.bottomLeading, setP("bottomLeading"), { min: 0, max: 200 }), number("Bottom trailing", p.bottomTrailing, setP("bottomTrailing"), { min: 0, max: 200 })) : null,
        frameFields(p, setP),
        c.type === "containershape" ? hint("Takes the shape of its container (e.g. a widget's corners). In an app screen it's a plain rectangle, as in the preview.") : null);
      break;
    case "color":
      f.push(select("Colour", p.color, SHAPE_COLORS, setP("color")), frameFields(p, setP));
      break;
    case "lineargradient": case "radialgradient": case "angulargradient": case "ellipticalgradient": case "meshgradient":
      f.push(text("Colours", p.colors, setP("colors"), { hint: c.type === "meshgradient" ? "Nine colours, row by row (3 × 3 grid)." : `Comma separated: ${SHAPE_COLORS.join(", ")}.` }));
      if (c.type === "lineargradient") f.push(h("div", { class: "row2" }, select("Start", p.start, UNIT_POINTS, setP("start")), select("End", p.end, UNIT_POINTS, setP("end"))));
      if (c.type !== "lineargradient" && c.type !== "meshgradient") f.push(select("Centre", p.center, UNIT_POINTS, setP("center")));
      if (c.type === "radialgradient") f.push(h("div", { class: "row2" }, number("Start radius", p.startRadius, setP("startRadius"), { min: 0 }), number("End radius", p.endRadius, setP("endRadius"), { min: 0 })));
      if (c.type === "angulargradient") f.push(h("div", { class: "row2" }, number("Start angle (°)", p.startAngle, setP("startAngle")), number("End angle (°)", p.endAngle, setP("endAngle"))));
      if (c.type === "ellipticalgradient") f.push(h("div", { class: "row2" }, number("Start fraction", p.startFraction, setP("startFraction"), { min: 0, max: 1, step: 0.05 }), number("End fraction", p.endFraction, setP("endFraction"), { min: 0, max: 1, step: 0.05 })));
      if (c.type === "meshgradient") f.push(hint("The preview approximates a mesh gradient with blended radial gradients."));
      f.push(frameFields(p, setP));
      break;
    // ---- media & web ----
    case "asyncimage":
      f.push(urlField("Image URL", p.url, setP("url")), select("Content mode", p.mode, [["fit", "Fit"], ["fill", "Fill"], ["original", "Original size"]], setP("mode")),
        number("Height", p.height, setP("height"), { min: 0, max: 1000 }), hint("The preview loads the image from this URL (http/https only) and shows a spinner until it arrives."));
      break;
    case "videoplayer":
      f.push(urlField("Video URL", p.url, setP("url")), number("Height", p.height, setP("height"), { min: 0, max: 1000 }),
        hint("Needs import AVKit (added for you). The preview plays the URL with the browser's video player."));
      break;
    case "map":
      f.push(h("div", { class: "row2" }, number("Latitude", p.latitude, setP("latitude"), { min: -90, max: 90, step: 0.0001 }), number("Longitude", p.longitude, setP("longitude"), { min: -180, max: 180, step: 0.0001 })),
        number("Span (metres)", p.meters, setP("meters"), { min: 10 }), text("Marker title", p.marker, setP("marker"), { placeholder: "Optional" }),
        number("Height", p.height, setP("height"), { min: 0, max: 1000 }),
        hint("The preview shows a static stand-in, not a real map: no map service is contacted. MapKit draws the map on iPhone."));
      break;
    case "webview":
      f.push(urlField("URL", p.url, setP("url")), number("Height", p.height, setP("height"), { min: 0, max: 2000 }),
        hint("WebKit for SwiftUI (iOS 26). The preview shows the page in a sandboxed frame; many sites refuse to be framed."));
      break;
    // ---- charts ----
    case "chart":
      f.push(select("Mark", p.mark, [["bar", "Bar"], ["line", "Line"], ["point", "Point"], ["area", "Area"], ["sector", "Sector (pie, iOS 17)"]], setP("mark", { rerender: true })),
        p.mark === "sector" ? hint("Sectors are coloured automatically per label.") : select("Colour", p.color, SHAPE_COLORS, setP("color")),
        h("div", { class: "row2" }, text("Label axis", p.xLabel, setP("xLabel"), { max: 40 }), text("Value axis", p.yLabel, setP("yLabel"), { max: 40 })),
        dataTable(p.data, setP("data", { rerender: true })),
        number("Height", p.height, setP("height"), { min: 0, max: 1000 }));
      break;
    // ---- advanced ----
    case "custom":
      f.push(text("SwiftUI code", p.code, setP("code"), { multiline: true, max: 20000, hint: "Exported exactly as written. The preview shows a placeholder: the Studio can't run arbitrary SwiftUI." }),
        text("Extra imports", p.imports, setP("imports"), { placeholder: "e.g. RealityKit", hint: "Modules this code needs besides SwiftUI, separated by commas." }));
      break;
    case "vstack":
    case "hstack":
      f.push(h("div", { class: "row2" }, number("Spacing", p.spacing, setP("spacing"), { min: 0, max: 100 }), number("Padding", p.padding, setP("padding"), { min: 0, max: 100 })),
        segmented("Alignment", p.alignment, c.type === "vstack"
          ? [["leading", "Leading"], ["center", "Center"], ["trailing", "Trailing"]]
          : [["top", "Top"], ["center", "Center"], ["bottom", "Bottom"]], setP("alignment")),
        select("Background", p.background, [["none", "None"], ["card", "Card"], ["glass", "Glass"], ["accent", "Accent"]], setP("background")),
        h("div", { class: "hint", text: "Select the stack, then add views from the library to put them inside." }));
      break;
    case "zstack":
      f.push(select("Alignment", p.alignment, [["topLeading", "Top leading"], ["top", "Top"], ["topTrailing", "Top trailing"], ["leading", "Leading"],
          ["center", "Center"], ["trailing", "Trailing"], ["bottomLeading", "Bottom leading"], ["bottom", "Bottom"], ["bottomTrailing", "Bottom trailing"]], setP("alignment")),
        number("Padding", p.padding, setP("padding"), { min: 0, max: 100 }),
        select("Background", p.background, [["none", "None"], ["card", "Card"], ["glass", "Glass"], ["accent", "Accent"]], setP("background")),
        h("div", { class: "hint", text: "Views inside a ZStack are layered on top of each other; the last one is in front." }));
      break;
    case "section":
      f.push(text("Header", p.header, setP("header")), text("Footer", p.footer, setP("footer")),
        h("div", { class: "hint", text: "Select the section, then add rows from the library." }));
      break;
    default:
      f.push(h("p", { class: "muted", text: "This view has no settings." }));
  }

  const need = minOSOf(c), target = project.deploymentTarget || "17.0";
  return h("div", { class: "insp" },
    h("h3", {}, icon(def.icon), def.name),
    versionLess(target, need) ? h("div", { class: "insp-warn", role: "note" }, icon("exclamationmark.triangle"),
      h("span", { text: `${def.swift} needs iOS ${need}; this project targets iOS ${target}. The export wraps it in if #available(iOS ${need}, *), so older iOS versions show nothing here. Raise the iOS target in App settings to avoid this.` })) : null,
    ...f.filter(Boolean),
    h("div", { class: "danger-zone" },
      h("button", { class: "btn btn-sm", onclick: actions.duplicate }, icon("doc.on.doc"), "Duplicate"),
      h("button", { class: "btn btn-sm btn-danger", onclick: actions.remove }, icon("trash"), "Delete")));
}

const hint = (t) => h("div", { class: "hint", text: t });
const urlField = (label, value, set) => text(label, value, set, { placeholder: "https://…", max: 2000,
  hint: /^https?:\/\/\S+$/i.test(value) || !value ? "" : "Use a full http:// or https:// address." });
const frameFields = (p, set) => h("div", { class: "row2" },
  number("Width (0 = fill)", p.width, set("width"), { min: 0, max: 2000 }), number("Height (0 = fill)", p.height, set("height"), { min: 0, max: 2000 }));

/** Chart data: rows of label + value, stored as "Label: value" lines. */
function dataTable(value, set) {
  const rows = parseData(value);
  const save = () => set(rows.map((r) => `${r.label.replace(/[:\n]/g, " ")}: ${Number(r.value) || 0}`).join("\n"));
  return h("div", { class: "field" }, h("span", { text: "Data" }),
    h("div", { class: "data-table" }, ...rows.map((r, i) => h("div", { class: "data-row" },
      h("input", { class: "input", value: r.label, "aria-label": `Label ${i + 1}`, maxLength: 40, onchange: (e) => { r.label = e.target.value || "Item"; save(); } }),
      h("input", { class: "input", type: "number", value: String(r.value), step: "any", "aria-label": `Value ${i + 1}`, onchange: (e) => { r.value = Number(e.target.value) || 0; save(); } }),
      h("button", { class: "btn btn-icon btn-sm btn-ghost", "aria-label": "Remove row", disabled: rows.length < 2, onclick: () => { rows.splice(i, 1); save(); } }, icon("trash"))))),
    h("button", { class: "btn btn-sm", onclick: () => { rows.push({ label: `Item ${rows.length + 1}`, value: 1 }); save(); } }, icon("plus"), "Add row"));
}

function bindingField(p, setP) {
  const set = setP("binding");
  const input = h("input", { class: "input", value: p.binding, maxLength: 40, spellcheck: false,
    oninput: (e) => set(e.target.value),
    onblur: (e) => { const v = swiftVarName(e.target.value || "value"); e.target.value = v; set(v); } });
  return h("label", { class: "field" }, h("span", { text: "@State variable" }), input,
    h("div", { class: "hint", text: "Controls with the same name on a screen share their value." }));
}

function find(project, screenId, id) {
  const s = project.screens.find((x) => x.id === screenId);
  let hit = null;
  const walk = (list) => { for (const c of list) { if (c.id === id) { hit = c; return; } if (c.children) walk(c.children); if (hit) return; } };
  walk(s.children);
  return hit;
}

/** Inspector for a screen (shown when nothing is selected). */
export function screenInspector(project, screen, edit, actions) {
  const setS = (k, opts) => (v) => edit((proj) => { proj.screens.find((s) => s.id === screen.id)[k] = v; }, `${screen.id}.${k}`, opts);
  const isRoot = project.navigation === "stack" ? project.rootScreenId === screen.id : project.tabs.some((t) => t.screenId === screen.id);
  const toolbar = h("div", { class: "mini-list" });
  screen.toolbar.forEach((t, i) => {
    const setT = (k, opts) => (v) => edit((proj) => { proj.screens.find((s) => s.id === screen.id).toolbar[i][k] = v; }, `${t.id}.${k}`, opts);
    toolbar.append(h("div", { class: "mini-card" },
      h("div", { class: "hstack" },
        symbolPickerButton(t.symbol, setT("symbol", { rerender: true }), { allowNone: true }),
        h("button", { class: "btn btn-icon btn-sm btn-ghost", "aria-label": "Remove toolbar item",
          onclick: () => edit((proj) => { proj.screens.find((s) => s.id === screen.id).toolbar.splice(i, 1); }, "toolbar", { rerender: true }) }, icon("trash"))),
      h("div", { class: "row2" },
        text("Label", t.label, setT("label"), { max: 40 }),
        select("Side", t.placement, [["leading", "Leading"], ["trailing", "Trailing"]], setT("placement"))),
      screenSelect("Opens", t.target, project, setT("target"))));
  });

  return h("div", { class: "insp" },
    h("h3", {}, icon("iphone"), "Screen"),
    text("Navigation title", screen.title, setS("title"), { max: 80 }),
    text("Swift type name", screen.name, (v) => setS("name")(swiftTypeName(v)), { max: 60, hint: "e.g. HomeView. Used for the generated file." }),
    segmented("Title display", screen.titleDisplay, [["large", "Large"], ["inline", "Inline"]], setS("titleDisplay")),
    segmented("Layout", screen.layout, [["list", "List"], ["scroll", "Scroll"]], setS("layout")),
    h("div", { class: "hint", text: screen.layout === "list" ? "Inset-grouped List: use Sections for groups." : "ScrollView with a VStack. Add a Spacer to pin content to the edges." }),
    h("div", { class: "group-title" }, h("span", { text: "Toolbar" }),
      h("button", { class: "btn btn-sm", disabled: screen.toolbar.length >= 4,
        onclick: () => edit((proj) => { proj.screens.find((s) => s.id === screen.id).toolbar.push({ id: uid("t"), placement: "trailing", symbol: "plus", label: "Add", target: "" }); }, "toolbar", { rerender: true }) },
        icon("plus"), "Add item")),
    toolbar,
    h("div", { class: "danger-zone" },
      project.navigation === "stack" && !isRoot ? h("button", { class: "btn btn-sm", onclick: () => edit((proj) => { proj.rootScreenId = screen.id; }, "root", { rerender: true }) }, icon("house"), "Make root") : null,
      h("button", { class: "btn btn-sm", onclick: actions.duplicateScreen }, icon("doc.on.doc"), "Duplicate"),
      h("button", { class: "btn btn-sm btn-danger", disabled: project.screens.length < 2, onclick: actions.deleteScreen }, icon("trash"), "Delete")));
}

/** App-wide settings: identity, navigation structure, appearance. */
export function appInspector(project, edit) {
  const set = (k, opts) => (v) => edit((proj) => { proj[k] = v; }, `app.${k}`, opts);
  const tabs = h("div", { class: "mini-list" });
  project.tabs.forEach((t, i) => {
    const setT = (k, opts) => (v) => edit((proj) => { proj.tabs[i][k] = v; }, `${t.id}.${k}`, opts);
    tabs.append(h("div", { class: "mini-card" },
      h("div", { class: "hstack" },
        symbolPickerButton(t.symbol, setT("symbol", { rerender: true })),
        h("button", { class: "btn btn-icon btn-sm btn-ghost", "aria-label": "Move tab up", disabled: i === 0,
          onclick: () => edit((proj) => { const [x] = proj.tabs.splice(i, 1); proj.tabs.splice(i - 1, 0, x); }, "tabs", { rerender: true }) }, icon("arrow.up")),
        h("button", { class: "btn btn-icon btn-sm btn-ghost", "aria-label": "Remove tab", disabled: project.tabs.length < 2,
          onclick: () => edit((proj) => { proj.tabs.splice(i, 1); }, "tabs", { rerender: true }) }, icon("trash"))),
      text("Title", t.title, setT("title"), { max: 30 }),
      screenSelect("Screen", t.screenId, project, (v) => v && setT("screenId", { rerender: true })(v), { none: "Choose…" })));
  });

  return h("div", { class: "insp" },
    h("h3", {}, icon("app"), "App"),
    text("Name", project.name, set("name", { rerender: true }), { max: 60 }),
    h("div", { class: "row2" },
      text("Organization", project.organization, (v) => edit((proj) => { proj.organization = v; proj.bundleId = bundleIdFor(v, proj.name); }, "app.org"), { max: 80 }),
      select("iOS target", project.deploymentTarget, ["17.0", "18.0", "26.0"], set("deploymentTarget"))),
    text("Bundle identifier", project.bundleId, set("bundleId"), { max: 120 }),
    colorField("Accent colour", project.accent, (v) => edit((proj) => { proj.accent = v; proj.icon.color = v; }, "app.accent", { rerender: true })),
    symbolField("App icon", project.icon.symbol, (v) => edit((proj) => { proj.icon.symbol = v; }, "app.icon", { rerender: true })),
    h("div", { class: "row2" },
      select("Appearance", project.appearance, [["system", "System"], ["light", "Light"], ["dark", "Dark"]], set("appearance", { rerender: true })),
      select("Device", project.device, Object.entries(DEVICES).map(([k, d]) => [k, d.name]), set("device", { rerender: true }))),
    // a code-only project (Xcode's App template) is laid out by its own Swift code: no designed navigation to choose
    project.codeOnly ? null : segmented("Navigation", project.navigation, [["stack", "Stack"], ["tabs", "Tab Bar"]], (v) => edit((proj) => {
      proj.navigation = v;
      if (v === "tabs" && !proj.tabs.length) proj.tabs = [{ id: uid("t"), title: "Home", symbol: "house", screenId: proj.rootScreenId }];
    }, "app.nav", { rerender: true })),
    !project.codeOnly && project.navigation === "tabs" ? h("div", { class: "group-title" }, h("span", { text: "Tabs" }),
      h("button", { class: "btn btn-sm", disabled: project.tabs.length >= 5,
        onclick: () => edit((proj) => {
          const free = proj.screens.find((s) => !proj.tabs.some((t) => t.screenId === s.id)) ?? proj.screens[0];
          proj.tabs.push({ id: uid("t"), title: free.title || "Tab", symbol: "star", screenId: free.id });
        }, "tabs", { rerender: true }) }, icon("plus"), "Add tab")) : null,
    project.codeOnly ? h("div", { class: "hint", text: "This project runs its Swift files: navigation, tabs and screens come from your code." })
      : project.navigation === "tabs" ? tabs : h("div", { class: "hint", text: "Root screen: choose a screen and use “Make root” in its inspector." }));
}
