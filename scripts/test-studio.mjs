// Round-trip tests for the Studio's component catalog: node scripts/test-studio.mjs
// For every component type: model (non-default props) → SwiftUI (codegen.js) → model (swiftparse.js),
// then check the type and props survive. Also checks that views the Studio can't model (Canvas,
// GeometryReader…) round-trip verbatim as Custom SwiftUI, and that newer views get `if #available`.
// The modules are plain ES modules in web/ (no package.json "type"), so they're copied to a temp folder.
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "studio-test-"));
let pass = 0, fail = 0;
const problems = [];
const ok = (cond, msg) => { if (cond) pass++; else { fail++; problems.push(msg); } };
try {
  writeFileSync(join(dir, "package.json"), '{"type":"module"}');
  for (const f of ["icons.js", "model.js", "codegen.js", "swiftparse.js"]) cpSync(join(root, "web/studio/js", f), join(dir, f));
  const M = await import(pathToFileURL(join(dir, "model.js")));
  const { generate, typeNames } = await import(pathToFileURL(join(dir, "codegen.js")));
  const { parseScreen } = await import(pathToFileURL(join(dir, "swiftparse.js")));
  const { CATALOG, makeComponent, makeProject, makeScreen } = M;

  // non-default props for every type (types without props just round-trip their type)
  const OVER = {
    vstack: { spacing: 6, alignment: "trailing", padding: 10 }, hstack: { spacing: 4, alignment: "top" }, zstack: { alignment: "bottomTrailing" },
    lazyvstack: { spacing: 20, alignment: "center" }, lazyhstack: { spacing: 3, alignment: "bottom" },
    scrollview: { axis: "vertical", spacing: 5, indicators: false }, groupbox: { title: "Box" }, labeledcontent: { title: "Version", value: "2.1" },
    viewthatfits: { axes: "vertical" }, section: { header: "Head", footer: "Foot" },
    list: { kind: "List", style: "plain", height: 300 }, foreach: { mode: "items", items: "Red, Green", variable: "fruit" },
    disclosure: { title: "More", binding: "showMore", initial: true }, outline: { items: "A\n  A1\n    A1a\nB" },
    table: { columns: "City, Country", rows: "Oslo, Norway\nLima, Peru" }, grid: { alignment: "leading", hspacing: 4, vspacing: 6 },
    gridrow: { alignment: "top" }, lazyvgrid: { kind: "fixed", count: 3, size: 70, spacing: 5 }, lazyhgrid: { kind: "adaptive", count: 1, size: 44, spacing: 9 },
    text: { text: "Hi \"there\"", style: "title2", weight: "bold", color: "red", align: "center" },
    label: { title: "Star", symbol: "heart", tint: "#0a84ff" }, image: { symbol: "heart", size: 30, color: "red" },
    unavailable: { title: "Empty", symbol: "tray.and.arrow.down", description: "" },
    button: { label: "Go", style: "bordered" }, navlink: { title: "Next" },
    link: { title: "Docs", url: "https://example.com/a?b=1" }, sharelink: { title: "Share it", url: "https://example.com" },
    menu: { title: "More", symbol: "ellipsis.circle", items: "One, Two" },
    textfield: { placeholder: "Email", binding: "email", initial: "a@b.c", secure: true }, texteditor: { binding: "bio", initial: "Hello", height: 90 },
    toggle: { label: "Wi-Fi", binding: "wifi", initial: false }, slider: { binding: "level", initial: 3, min: 1, max: 9 },
    stepper: { label: "Count", binding: "count", initial: 4, min: 2, max: 8 }, pastebutton: { binding: "clip", initial: "x" },
    signin: { label: "continue", style: "whiteOutline", height: 44 },
    picker: { binding: "size", options: "S, M, L", initial: "M", label: "Size", style: "wheel" },
    datepicker: { label: "When", binding: "when", components: "both", style: "graphical" },
    multidatepicker: { label: "Days", binding: "days" }, colorpicker: { label: "Tint", binding: "tint", initial: "#ff0000", opacity: false },
    progress: { value: 0.25, label: "Upload", style: "circular" },
    gauge: { label: "Speed", value: 30, min: 0, max: 120, valueLabel: "30", style: "accessoryCircular" },
    rectangle: { color: "green", mode: "stroke", lineWidth: 3, width: 100, height: 40 }, roundedrect: { cornerRadius: 9, color: "black", height: 60 },
    unevenrect: { topLeading: 5, bottomLeading: 6, bottomTrailing: 7, topTrailing: 8, color: "pink" }, circle: { color: "accent", width: 50, height: 50 },
    ellipse: { color: "cyan", height: 30 }, capsule: { mode: "stroke", lineWidth: 1.5, color: "orange" }, containershape: { color: "gray", height: 20 },
    color: { color: "indigo", width: 10, height: 20 },
    lineargradient: { colors: "red, accent, white", start: "leading", end: "bottomTrailing", height: 50 },
    radialgradient: { colors: "blue, black", center: "topLeading", startRadius: 5, endRadius: 50 },
    angulargradient: { colors: "red, blue", center: "bottom", startAngle: 90, endAngle: 270 },
    ellipticalgradient: { colors: "mint, clear", center: "top", startFraction: 0.1, endFraction: 0.8 },
    meshgradient: { colors: "red, red, red, blue, blue, blue, green, green, green", height: 150 },
    asyncimage: { url: "https://example.com/i.png", mode: "fill", height: 120 }, videoplayer: { url: "https://example.com/v.mp4", height: 200 },
    map: { latitude: -33.8568, longitude: 151.2153, meters: 500, marker: "Opera House", height: 200 }, webview: { url: "https://swift.org", height: 300 },
    chart: { mark: "line", data: "Jan: 1.5\nFeb: 4\nMar: 2", color: "green", xLabel: "Month", yLabel: "Sales", height: 150 },
    custom: { code: "GeometryReader { proxy in\n    Text(\"\\(proxy.size.width)\")\n}", imports: "" },
  };

  const project = makeProject({ template: "blank" });
  project.deploymentTarget = "26.0"; // no availability wrappers for the per-type checks
  const roundTrip = (screen, proj = project) => {
    proj.screens = [screen]; proj.rootScreenId = screen.id;
    const path = Object.keys(generate(proj)).find((f) => f.endsWith(`/${typeNames(proj).get(screen.id)}.swift`));
    const code = generate(proj)[path];
    return { code, res: parseScreen(code, { screen, project: proj }) };
  };
  const strip = (c) => ({ type: c.type, props: c.props, children: c.children?.map(strip) });

  for (const type of Object.keys(CATALOG)) {
    const c = makeComponent(type, OVER[type] ?? {});
    if (CATALOG[type].container) c.children = type === "grid" ? [makeComponent("gridrow", { alignment: "bottom" })] : [makeComponent("text", { text: type === "foreach" ? "Item \\(fruit)" : "Inside" })];
    if (type === "grid") c.children[0].children = [makeComponent("text", { text: "Cell" })];
    const screen = makeScreen("TestView", "Test", type === "section" ? "list" : "scroll");
    screen.children = [c];
    const { code, res } = roundTrip(screen);
    const errs = res.diags.filter((d) => d.severity === "error");
    ok(!errs.length, `${type}: parse errors: ${errs.map((d) => `line ${d.line}: ${d.message}`).join("; ")}\n${code}`);
    const got = res.screen?.children?.[0];
    ok(got && JSON.stringify(strip(got)) === JSON.stringify(strip(c)),
      `${type}: round-trip mismatch\n  want ${JSON.stringify(strip(c))}\n  got  ${JSON.stringify(got && strip(got))}\n${code}`);
    if (CATALOG[type].import) ok(code.includes(`import ${CATALOG[type].import}\n`), `${type}: missing import ${CATALOG[type].import}`);
  }

  // Imports only when used
  { const s = makeScreen("PlainView", "Plain", "scroll"); s.children = [makeComponent("text")];
    const { code } = roundTrip(s);
    ok(!/import (Charts|MapKit|AVKit|AuthenticationServices|WebKit)/.test(code), "plain screen should only import SwiftUI"); }

  // Custom SwiftUI fallback: unsupported views round-trip verbatim
  const src = `import SwiftUI

struct DrawView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Top")
                Canvas { context, size in
                    // a comment survives too
                    context.fill(Path(ellipseIn: CGRect(origin: .zero, size: size)), with: .color(.green))
                }
                .frame(height: 100)
                GeometryReader { proxy in
                    Text("Width: \\(proxy.size.width)")
                        .foregroundStyle(.secondary)
                }
                TimelineView(.everyMinute) { context in
                    Text(context.date, style: .time)
                }
            }
            .padding()
        }
        .navigationTitle("Draw")
    }
}
`;
  const p2 = makeProject({ template: "blank" });
  const s2 = makeScreen("DrawView", "Draw", "scroll");
  p2.screens = [s2]; p2.rootScreenId = s2.id;
  const r1 = parseScreen(src, { screen: s2, project: p2 });
  const kinds = r1.screen?.children.map((c) => c.type).join(",");
  ok(kinds === "text,custom,custom,custom", `fallback: expected text + 3 custom, got ${kinds}; ${r1.diags.map((d) => d.message).join("; ")}`);
  const canvas = r1.screen?.children[1]?.props.code ?? "";
  ok(canvas.startsWith("Canvas { context, size in\n    // a comment survives too") && canvas.endsWith("}\n.frame(height: 100)"), `fallback: Canvas code not verbatim:\n${canvas}`);
  ok((r1.screen?.children[2]?.props.code ?? "") === 'GeometryReader { proxy in\n    Text("Width: \\(proxy.size.width)")\n        .foregroundStyle(.secondary)\n}', `fallback: GeometryReader code not verbatim:\n${r1.screen?.children[2]?.props.code}`);
  s2.children = r1.screen.children;
  const { code: gen2, res: r2 } = roundTrip(s2, p2);
  ok(JSON.stringify(r2.screen.children.map(strip)) === JSON.stringify(r1.screen.children.map(strip)), "fallback: second round trip changed the model");
  for (const piece of ["Canvas { context, size in", "                    // a comment survives too", "GeometryReader { proxy in", "TimelineView(.everyMinute)"])
    ok(gen2.includes(piece), `fallback: generated code lacks “${piece}”\n${gen2}`);

  // Root view the Studio can't model keeps the screen title out of the custom code
  { const r = parseScreen(`struct RootView: View {\n    var body: some View {\n        GeometryReader { proxy in\n            Text("x")\n        }\n        .navigationTitle("Root")\n    }\n}\n`, { screen: s2, project: p2 });
    ok(r.screen?.title === "Root" && r.screen.children[0]?.props.code === 'GeometryReader { proxy in\n    Text("x")\n}', `root fallback: ${JSON.stringify(r.screen?.children[0]?.props)}`); }

  // Availability: a view newer than the target is wrapped, warned about and parsed back
  { const p3 = makeProject({ template: "blank" }); p3.deploymentTarget = "17.0";
    const s3 = makeScreen("MeshView", "Mesh", "scroll");
    s3.children = [makeComponent("meshgradient"), makeComponent("text")];
    const { code, res } = roundTrip(s3, p3);
    ok(code.includes("if #available(iOS 18.0, *) {"), "availability: MeshGradient not wrapped in if #available");
    ok(res.screen?.children.map((c) => c.type).join(",") === "meshgradient,text", `availability: parsed ${res.screen?.children.map((c) => c.type)}`);
    ok(res.diags.some((d) => d.severity === "warning" && d.availability && /iOS 18\.0/.test(d.message)), "availability: no warning for MeshGradient on iOS 17"); }
  { const p4 = makeProject({ template: "blank" }); p4.deploymentTarget = "18.0";
    const s4 = makeScreen("MeshView", "Mesh", "scroll"); s4.children = [makeComponent("meshgradient")];
    const { code, res } = roundTrip(s4, p4);
    ok(!code.includes("#available") && !res.diags.some((d) => d.availability), "availability: no wrapper/warning needed on iOS 18"); }

  // Existing templates still round-trip
  for (const t of Object.keys(M.TEMPLATES)) {
    const p = makeProject({ template: t });
    if (p.codeOnly) { const f = generate(p); ok(Object.keys(f).filter((k) => k.endsWith(".swift")).length === 2 && !f["README.md"], "app template: only the App file and ContentView"); continue; }
    for (const s of p.screens) {
      const code = generate(p)[Object.keys(generate(p)).find((f) => f.endsWith(`/${typeNames(p).get(s.id)}.swift`))];
      const r = parseScreen(code, { screen: s, project: p });
      ok(!r.diags.some((d) => d.severity === "error") && r.screen.children.length === s.children.length, `template ${t}/${s.name}: ${r.diags.map((d) => d.message).join("; ")}`);
    }
  }
} finally { rmSync(dir, { recursive: true, force: true }); }

for (const p of problems) console.log("FAIL " + p + "\n");
console.log(`studio round-trip: ${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
