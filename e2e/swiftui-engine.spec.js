// The live SwiftUI engine (web/studio/js/swiftui/live.js on top of the Playground interpreter).
// Each case types a program into a lesson's live preview, taps / types in the phone, and checks what it shows.
// Add a case whenever a SwiftUI feature is fixed or added.
import { test, expect } from "@playwright/test";
import { watchErrors } from "./helpers.js";
import { readFileSync } from "node:fs";

/** @type {{ name: string, code: string, steps?: any[], see: string[], notSee?: string[], error?: string }[]} */
const CASES = [
  {
    name: "a task waits at Task.sleep, then runs the rest",
    code: `struct ContentView: View {
    @State private var ready = false
    var body: some View {
        Text(ready ? "Ready now" : "Loading")
            .task {
                try? await Task.sleep(for: .milliseconds(400))
                ready = true
            }
    }
}`,
    steps: [{ see: "Loading" }],
    see: ["Ready now"],
  },
  {
    name: "switch and if as expressions, statics in scope, #if DEBUG",
    code: `enum Page: Int, CaseIterable { case one, two
    var title: String {
        switch self {
        case .one: "First"
        case .two: "Second"
        }
    }
}
enum Demo {
    static let base = 40
    static let total = base + 2
}
struct ContentView: View {
    var body: some View {
        VStack {
            Text(Page.two.title)
            Text("Total \\(Demo.total)")
            #if DEBUG
            Text("Debug build")
            #else
            Text("Release build")
            #endif
        }
    }
}`,
    see: ["Second", "Total 42", "Debug build"], notSee: ["Release build"],
  },
  {
    name: "custom ButtonStyle, ViewModifier and extension View modifiers",
    code: `struct Pill: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.padding().background(.indigo, in: Capsule())
    }
}
struct Boxed: ViewModifier {
    func body(content: Content) -> some View {
        content.padding().border(.gray)
    }
}
extension View {
    func boxed() -> some View { modifier(Boxed()) }
}
struct ContentView: View {
    @State private var n = 0
    var body: some View {
        VStack {
            Text("Taps \\(n)").boxed()
            Button("Tap me") { n += 1 }.buttonStyle(Pill())
        }
    }
}`,
    steps: [{ tap: "Tap me" }],
    see: ["Taps 1"],
  },
  {
    name: "navigationDestination(item:) and a paged TabView",
    code: `struct ContentView: View {
    @State private var picked: String?
    @State private var page = 0
    var body: some View {
        NavigationStack {
            VStack {
                TabView(selection: $page) {
                    Text("Page A").tag(0)
                    Text("Page B").tag(1)
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                Button("Next page") { page = 1 }
                Button("Open") { picked = "Detail X" }
            }
            .navigationDestination(item: $picked) { Text($0) }
        }
    }
}`,
    steps: [{ see: "Page A" }, { tap: "Next page" }, { see: "Page B" }, { tap: "Open" }],
    see: ["Detail X"],
  },
  {
    name: "a misspelt view is an error, not an empty box",
    code: `struct ContentView: View {
    var body: some View {
        Buttosadsn("Flip it") { }
    }
}`,
    see: [], error: "Cannot find 'Buttosadsn' in scope",
  },
  {
    name: "a property declared twice is an error",
    code: `struct ContentView: View {
    @State private var isOn = false
    @State private var isOn = true
    var body: some View { Text("Hi") }
}`,
    see: [], error: "Invalid redeclaration of 'isOn'",
  },
  {
    name: "if / else in body follows @State",
    code: `struct ContentView: View {
    @State private var on = false
    var body: some View {
        VStack {
            if on { Text("Now ON") } else { Text("Now OFF") }
            Button("Flip") { on.toggle() }
        }
    }
}`,
    steps: [{ see: "Now OFF" }, { tap: "Flip" }],
    see: ["Now ON"], notSee: ["Now OFF"],
  },
  {
    name: "switch on an enum picks the view",
    code: `enum Mode { case a, b }
struct ContentView: View {
    @State private var mode = Mode.a
    var body: some View {
        VStack {
            switch mode {
            case .a: Text("Mode A")
            case .b: Text("Mode B")
            }
            Button("Next") { mode = .b }
        }
    }
}`,
    steps: [{ tap: "Next" }],
    see: ["Mode B"],
  },
  {
    name: "helper functions, guard and computed properties",
    code: `struct ContentView: View {
    @State private var marks = [40, 70]
    var average: Int { marks.reduce(0, +) / marks.count }
    func grade(_ m: Int) -> String {
        guard m >= 50 else { return "Fail" }
        return m >= 75 ? "Distinction" : "Pass"
    }
    var body: some View {
        VStack {
            Text("Average \\(average): \\(grade(average))")
            Button("Add 100") { marks.append(100) }
        }
    }
}`,
    steps: [{ see: "Average 55: Pass" }, { tap: "Add 100" }],
    see: ["Average 70: Pass"],
  },
  {
    name: "@Binding passes state to a child view",
    code: `struct Counter: View {
    @Binding var value: Int
    var body: some View { Button("Plus") { value += 1 } }
}
struct ContentView: View {
    @State private var total = 0
    var body: some View {
        VStack { Text("Total \\(total)"); Counter(value: $total) }
    }
}`,
    steps: [{ tap: "Plus" }, { tap: "Plus" }],
    see: ["Total 2"],
  },
  {
    name: "an @Observable object shared by two views",
    code: `import Observation
@Observable class Cart { var items: [String] = [] }
struct AddButton: View {
    var cart: Cart
    var body: some View { Button("Add apple") { cart.items.append("apple") } }
}
struct ContentView: View {
    @State private var cart = Cart()
    var body: some View {
        VStack { Text("Items: \\(cart.items.count)"); AddButton(cart: cart) }
    }
}`,
    steps: [{ tap: "Add apple" }, { tap: "Add apple" }],
    see: ["Items: 2"],
  },
  {
    name: "@Environment object injected by a parent",
    code: `import Observation
@Observable class Profile { var name = "Asha" }
struct Badge: View {
    @Environment(Profile.self) private var profile
    var body: some View { Text("Hi \\(profile.name)") }
}
struct ContentView: View {
    @State private var profile = Profile()
    var body: some View { Badge().environment(profile) }
}`,
    see: ["Hi Asha"],
  },
  {
    name: "Binding(get:set:) built by hand",
    code: `struct ContentView: View {
    @State private var picked: String? = nil
    func isOn(_ name: String) -> Binding<Bool> {
        Binding(get: { picked == name }, set: { picked = $0 ? name : nil })
    }
    var body: some View {
        VStack {
            Toggle("Room A", isOn: isOn("A"))
            Text("Picked: \\(picked ?? "none")")
        }
    }
}`,
    steps: [{ toggle: 0 }],
    see: ["Picked: A"],
  },
  {
    name: "TextField typing updates Text",
    code: `struct ContentView: View {
    @State private var name = ""
    var body: some View {
        VStack { TextField("Name", text: $name); Text("Hello, \\(name)!") }
    }
}`,
    steps: [{ type: [0, "Ravi"] }],
    see: ["Hello, Ravi!"],
  },
  {
    name: "Stepper changes a number",
    code: `struct ContentView: View {
    @State private var qty = 1
    var body: some View { Stepper("Qty: \\(qty)", value: $qty, in: 1...5) }
}`,
    steps: [{ tapLabel: "Increment" }, { tapLabel: "Increment" }],
    see: ["Qty: 3"],
  },
  {
    name: "List with ForEach over Identifiable structs and onDelete",
    code: `struct Item: Identifiable { let id = UUID(); var name: String }
struct ContentView: View {
    @State private var items = [Item(name: "Milk"), Item(name: "Bread")]
    var body: some View {
        List {
            ForEach(items) { Text($0.name) }
                .onDelete { items.remove(atOffsets: $0) }
        }
    }
}`,
    steps: [{ see: "Milk" }, { swipeDelete: 0 }],
    see: ["Bread"], notSee: ["Milk"],
  },
  {
    name: "NavigationStack pushes a NavigationLink destination",
    code: `struct ContentView: View {
    var body: some View {
        NavigationStack {
            List(["Pune", "Goa"], id: \\.self) { city in
                NavigationLink(city) { Text("About \\(city)") }
            }
            .navigationTitle("Cities")
        }
    }
}`,
    steps: [{ tap: "Goa" }],
    see: ["About Goa"],
  },
  {
    name: "navigationDestination(for:) with a value link",
    code: `struct ContentView: View {
    var body: some View {
        NavigationStack {
            NavigationLink("Open 7", value: 7)
                .navigationDestination(for: Int.self) { n in Text("Number \\(n)") }
        }
    }
}`,
    steps: [{ tap: "Open 7" }],
    see: ["Number 7"],
  },
  {
    name: "sheet with @Binding and dismiss",
    code: `struct Editor: View {
    @Binding var title: String
    @Environment(\\.dismiss) private var dismiss
    var body: some View { Button("Save") { title = "Saved"; dismiss() } }
}
struct ContentView: View {
    @State private var show = false
    @State private var title = "Draft"
    var body: some View {
        VStack { Text(title); Button("Edit") { show = true } }
            .sheet(isPresented: $show) { Editor(title: $title) }
    }
}`,
    steps: [{ tap: "Edit" }, { tap: "Save" }],
    see: ["Saved"], notSee: ["Draft"],
  },
  {
    name: "alert with a destructive button runs its action",
    code: `struct ContentView: View {
    @State private var ask = false
    @State private var gone = false
    var body: some View {
        VStack { Text(gone ? "Deleted" : "Here"); Button("Delete") { ask = true } }
            .alert("Sure?", isPresented: $ask) {
                Button("Delete", role: .destructive) { gone = true }
                Button("Cancel", role: .cancel) { }
            }
    }
}`,
    steps: [{ tap: "Delete" }, { see: "Sure?" }, { tapIn: [".sui-alert", "Delete"] }],
    see: ["Deleted"],
  },
  {
    name: "TabView switches tabs",
    code: `struct ContentView: View {
    var body: some View {
        TabView {
            Text("Home screen").tabItem { Label("Home", systemImage: "house") }
            Text("Profile screen").tabItem { Label("Profile", systemImage: "person") }
        }
    }
}`,
    steps: [{ tap: "Profile" }],
    see: ["Profile screen"],
  },
  {
    name: "onAppear runs once and changes state",
    code: `struct ContentView: View {
    @State private var status = "Loading"
    var body: some View { Text(status).onAppear { status = "Ready" } }
}`,
    see: ["Ready"],
  },
  {
    name: "onChange reacts to a new value",
    code: `struct ContentView: View {
    @State private var n = 0
    @State private var log = "none"
    var body: some View {
        VStack { Text("Changed to \\(log)"); Button("Bump") { n += 1 } }
            .onChange(of: n) { _, new in log = "\\(new)" }
    }
}`,
    steps: [{ tap: "Bump" }],
    see: ["Changed to 1"],
  },
  {
    name: "a view that needs data gets sample values",
    code: `struct Row: View {
    let title: String
    let count: Int
    var body: some View { Text("\\(title) has \\(count)") }
}`,
    see: ["Title 1 has 1"],
  },
  {
    name: "#Preview picks the screen",
    code: `struct Big: View { var body: some View { Text("Big view") } }
struct Small: View { var body: some View { Text("Small view") } }
#Preview { Small() }`,
    see: ["Small view"], notSee: ["Big view"],
  },
  {
    name: "print output shows under the phone",
    code: `struct ContentView: View {
    var body: some View { Button("Log") { print("tapped!") } }
}`,
    steps: [{ tap: "Log" }],
    see: [], log: "tapped!",
  },
  {
    name: "a missing name is reported with its line",
    code: `struct ContentView: View {
    var body: some View {
        Text(nme)
    }
}`,
    see: [], error: "Line 5: Cannot find 'nme' in scope",
  },
  {
    name: "a runtime crash is reported, not hidden",
    code: `struct ContentView: View {
    @State private var list: [Int] = []
    var body: some View { Button("Crash") { print(list[3]) } }
}`,
    steps: [{ tap: "Crash" }],
    see: [], error: "Index out of range",
  },
];

for (const c of CASES) {
  test(`SwiftUI engine: ${c.name}`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/studio/learn/s0/how");
    const fig = page.locator(".lr-pv").first();
    await fig.locator("textarea").evaluate((ta, code) => {
      /** @type {HTMLTextAreaElement} */ (ta).value = `import SwiftUI\n\n${code}`;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }, c.code);
    const phone = fig.locator(".lr-pv-phone");
    const status = fig.locator(".lr-pv-status");
    if (!c.error) await expect(status).toHaveClass(/ok/);
    for (const s of c.steps ?? []) {
      if (s.see) await expect(phone).toContainText(s.see);
      else if (s.tap) await phone.locator("button, [role=tab]").filter({ hasText: new RegExp(`^\\s*${s.tap}\\s*$`) }).last().click();
      else if (s.tapIn) await phone.locator(s.tapIn[0]).getByRole("button", { name: s.tapIn[1] }).click();
      else if (s.tapLabel) await phone.getByRole("button", { name: s.tapLabel }).first().click();
      else if (s.type) await phone.locator("input:not([type=checkbox])").nth(s.type[0]).fill(s.type[1]);
      else if (s.toggle !== undefined) await phone.getByRole("switch").nth(s.toggle).click();
      else if (s.swipeDelete !== undefined) await phone.locator(".sui-swipe-btn").nth(s.swipeDelete).evaluate((b) => /** @type {HTMLElement} */ (b).click());
    }
    for (const t of c.see) await expect(phone).toContainText(t);
    for (const t of c.notSee ?? []) await expect(phone).not.toContainText(t);
    if (c.log) await expect(fig.locator(".lr-pv-log")).toContainText(c.log);
    if (c.error) await expect(status).toContainText(c.error);
    expect(errors).toEqual([]);
  });
}

test("every lesson's live previews start without an error", async ({ page }) => {
  const errors = watchErrors(page);
  let total = 0;
  for (const id of ["s0", "s3", "s4", "s5", "s6", "s7", "s8"]) {
    await page.goto(`/studio/learn/${id}`);
    await expect(page.locator(".lr-sec").first()).toBeVisible();
    total += await page.locator(".lr-pv").count();
    await expect(page.locator(".lr-pv-status.err")).toHaveCount(0);
  }
  expect(total).toBeGreaterThan(50);
  expect(errors).toEqual([]);
});

test("image sets: Image(\"Name\") draws the project's image, the catalog lists it and the source export has it", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio");
  // builds the project with the studio's own modules, which a bundled (deployed) build doesn't serve one by one
  test.skip((await page.request.get("/studio/js/model.js")).status() !== 200, "needs the unbundled studio modules");
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5" fill="red"/></svg>';
  const json = await page.evaluate(async (svg) => {
    const { makeProject, validateProject } = await import("/studio/js/model.js");
    const p = makeProject({ name: "Pictures", organization: "com.example", accent: "#4D40E0", symbol: "photo", template: "app" });
    p.files = { "@content": 'import SwiftUI\n\nstruct ContentView: View {\n    var body: some View {\n        VStack {\n            Image("RedDot").resizable().scaledToFit().frame(width: 80)\n            Text("Pictures ready")\n        }\n    }\n}\n' };
    p.images = { RedDot: "data:image/svg+xml;base64," + btoa(svg), "bad name": "data:image/png;base64,AAAA" };
    return JSON.stringify(validateProject(JSON.parse(JSON.stringify(p))));
  }, svg);
  expect(Object.keys(JSON.parse(json).images)).toEqual(["RedDot"]); // invalid names are dropped on load
  await page.getByRole("button", { name: "Import" }).first().click(); // the Import sheet: a drop zone and Choose Files…
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose Files…" }).click();
  await (await chooser).setFiles({ name: "Pictures.webui", mimeType: "application/json", buffer: Buffer.from(json) });
  await page.getByText("Pictures", { exact: true }).first().click();
  const stage = page.locator(".code-stage");
  await expect(stage).toContainText("Pictures ready");
  await expect(stage.locator("img.sui-img")).toHaveCount(1);
  await page.locator(".nav-tree").getByText("Assets.xcassets").click();
  await expect(page.locator(".asset-list")).toContainText("RedDot");
  const dl = page.waitForEvent("download");
  await page.evaluate(async (json) => (await import("/studio/js/share.js")).exportSource(JSON.parse(json)), json);
  const bytes = readFileSync(await (await dl).path());
  expect(bytes.includes(Buffer.from("Assets.xcassets/RedDot.imageset/RedDot.svg"))).toBe(true);
  expect(bytes.includes(Buffer.from("Assets.xcassets/RedDot.imageset/Contents.json"))).toBe(true);
  expect(errors).toEqual([]);
});

test("live app: the chosen appearance, .opacity on RGB colours, Label icons in the foreground colour, apple.logo and mic symbols", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio");
  test.skip((await page.request.get("/studio/js/swiftui/live.js")).status() !== 200, "needs the unbundled studio modules");
  const out = await page.evaluate(async () => {
    const { LiveSwiftUI } = await import("/studio/js/swiftui/live.js");
    const host = document.createElement("div"); host.style.cssText = "position:fixed;inset:0;z-index:99999"; document.body.append(host);
    let dark = false;
    const live = new LiveSwiftUI(host, { maxScale: 1, dark: () => dark });
    live.load(`import SwiftUI
let brand = Color(red: 0.3, green: 0.25, blue: 0.9)
struct ContentView: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        VStack {
            Text(scheme == .dark ? "Dark now" : "Light now")
            Capsule().fill(brand.opacity(0.5)).frame(width: 6, height: 20)
            Label("Continue with Apple", systemImage: "apple.logo").foregroundStyle(.white)
            Image(systemName: "mic.fill")
        }
    }
}`, { keepState: false });
    const light = host.innerText.includes("Light now") && !host.querySelector(".ios.dark");
    dark = true; live.render();
    const darkOk = host.innerText.includes("Dark now") && !!host.querySelector(".ios.dark");
    const bar = getComputedStyle(host.querySelector(".sui-shape")).backgroundColor;
    const iconColor = getComputedStyle(host.querySelector(".sui-label-icon")).color;
    const paths = [...host.querySelectorAll(".sui-sf path")].map((p) => p.getAttribute("d") ?? "");
    return { light, darkOk, bar, iconColor, symbols: paths.filter((d) => d.length > 60).length };
  });
  expect(out.light).toBe(true);
  expect(out.darkOk).toBe(true);
  expect(out.bar).toContain("/ 0.5");
  expect(out.iconColor).toBe("rgb(255, 255, 255)");
  expect(out.symbols).toBeGreaterThanOrEqual(2); // apple.logo and mic drawn, not the fallback square
  expect(errors).toEqual([]);
});

test("live app: fixedSize(horizontal: false, vertical: true) wraps text in its frame; underline and strikethrough together", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio");
  test.skip((await page.request.get("/studio/js/swiftui/live.js")).status() !== 200, "needs the unbundled studio modules");
  const out = await page.evaluate(async () => {
    const { LiveSwiftUI } = await import("/studio/js/swiftui/live.js");
    const host = document.createElement("div"); host.style.cssText = "position:fixed;inset:0;z-index:99999"; document.body.append(host);
    const live = new LiveSwiftUI(host, { maxScale: 1 });
    live.load(`import SwiftUI
struct ContentView: View {
    var body: some View {
        VStack {
            Text("Not yet. It is waiting for the Finance estimate.").fixedSize(horizontal: false, vertical: true).frame(width: 150)
            Text("Both").underline().strikethrough()
            Text("One line").fixedSize()
        }
    }
}`, { keepState: false });
    const t = [...host.querySelectorAll(".sui-text")];
    const s = (i) => getComputedStyle(t[i]);
    return { wrap: s(0).whiteSpace, lines: t[0].getBoundingClientRect().height / parseFloat(s(0).lineHeight), deco: s(1).textDecorationLine, fixed: s(2).whiteSpace };
  });
  expect(out.wrap).not.toBe("nowrap");
  expect(out.lines).toBeGreaterThan(1.5);
  expect(out.deco).toContain("underline");
  expect(out.deco).toContain("line-through");
  expect(out.fixed).toBe("nowrap");
  expect(errors).toEqual([]);
});

test("live app: interpolation with specifier/format, Double(text) ?? 0, UUID.self, OutlineGroup, DisclosureGroup label, Sections from ForEach", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio");
  test.skip((await page.request.get("/studio/js/swiftui/live.js")).status() !== 200, "needs the unbundled studio modules");
  const out = await page.evaluate(async () => {
    const { LiveSwiftUI } = await import("/studio/js/swiftui/live.js");
    const host = document.createElement("div"); host.style.cssText = "position:fixed;inset:0;z-index:99999"; document.body.append(host);
    const live = new LiveSwiftUI(host, { maxScale: 1 });
    const r = live.load(`import SwiftUI
struct Node: Identifiable { let id = UUID(); var name: String; var children: [Node]? = nil }
struct ContentView: View {
    @State private var text = ""
    let tree = [Node(name: "Campus", children: [Node(name: "Library")])]
    private var amount: Double { max(Double(text) ?? 0, 0) }
    var body: some View {
        NavigationStack {
            List {
                Text("Price \\(2.5, specifier: "%.2f") and \\(1200, format: .number)")
                Text("Amount \\(amount)")
                OutlineGroup(tree, children: \\.children) { n in Text(n.name) }
                DisclosureGroup { Text("inside") } label: { Text("Unit 1") }
                ForEach(["A", "B"], id: \\.self) { g in
                    Section { } header: { Text("Head \\(g)") }
                }
            }
            .navigationDestination(for: UUID.self) { _ in Text("x") }
        }
    }
}`, { keepState: false });
    return { ok: r.ok, err: r.error?.message, text: host.innerText };
  });
  expect(out.err).toBeUndefined();
  expect(out.text).toContain("Price 2.50 and 1,200");
  expect(out.text).toContain("Amount 0.0");
  expect(out.text).toContain("Campus");
  expect(out.text).toContain("Unit 1");
  expect(out.text).toMatch(/Head A[\s\S]*Head B/i);
  expect(errors).toEqual([]);
});

test("live app: Color.x.frame in a ZStack, round Circle in a wide frame, dashed and trimmed strokes, custom Shape and Path, Grid columns, ViewThatFits, overlay(alignment:), safeAreaInset, Text + Text, markdown links, Status?.none, URL!, Int.formatted, truncationMode", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio");
  test.skip((await page.request.get("/studio/js/swiftui/live.js")).status() !== 200, "needs the unbundled studio modules");
  const out = await page.evaluate(async () => {
    const { LiveSwiftUI } = await import("/studio/js/swiftui/live.js");
    const host = document.createElement("div"); host.style.cssText = "position:fixed;inset:0;z-index:99999"; document.body.append(host);
    const live = new LiveSwiftUI(host, { maxScale: 1 });
    const r = live.load(`import SwiftUI
enum Status: String, CaseIterable { case todo, done }
struct Triangle: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: rect.midX, y: rect.minY))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        p.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
        p.closeSubpath()
        return p
    }
}
struct ContentView: View {
    @State private var filter: Status? = Status?.none
    let site = URL(string: "https://example.com")!
    var body: some View {
        ScrollView {
            VStack {
                ZStack(alignment: .bottomTrailing) { Color.gray.frame(width: 200, height: 120); Text("corner") }
                Circle().fill(.orange).frame(width: 120, height: 200)
                RoundedRectangle(cornerRadius: 8).stroke(.green, style: StrokeStyle(lineWidth: 4, dash: [6, 4])).frame(width: 80, height: 40)
                Circle().trim(from: 0, to: 0.5).stroke(.purple, lineWidth: 6).frame(width: 50, height: 50)
                Triangle().fill(.blue).frame(width: 60, height: 50)
                Path { p in p.move(to: CGPoint(x: 0, y: 0)); p.addLine(to: CGPoint(x: 40, y: 40)) }.stroke(.red, lineWidth: 2).frame(width: 40, height: 40)
                Grid(alignment: .leading) {
                    GridRow { Text("Name"); Text("Age") }
                    GridRow { Text("Annabelle"); Text("31") }
                }
                ViewThatFits { Text("A very long line that cannot possibly fit in eighty points"); Text("Short") }.frame(width: 80)
                Image(systemName: "bell").overlay(alignment: .topTrailing) { Circle().fill(.red).frame(width: 8, height: 8) }
                Text("Hello ") + Text("World").bold()
                Text("Visit [the site](https://example.com) **now**")
                Text(verbatim: "**as typed**")
                Text(filter == nil ? "no filter" : "filter")
                Text(1234567.formatted())
                Text("The quick brown fox jumps over the lazy dog").lineLimit(1).truncationMode(.middle).frame(width: 120)
            }
        }
        .safeAreaInset(edge: .bottom) { Button("Checkout") {} }
    }
}`, { keepState: false });
    await new Promise((res) => setTimeout(res, 400));
    const box = (sel) => { const e = host.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; };
    const gray = [...host.querySelectorAll('[data-shape="Color"]')].find((e) => e.style.background.includes("142"));
    const circle = host.querySelector('[data-shape="Circle"]');
    const cells = [...host.querySelectorAll(".sui-tgrid > .sui-text")].map((e) => e.offsetLeft);
    return {
      ok: r.ok, err: r.error?.message, text: host.innerText,
      gray: gray ? { w: gray.offsetWidth, h: gray.offsetHeight } : null, // layout size: the phone itself may be drawn scaled
      circleClip: circle?.style.clipPath,
      dashed: [...host.querySelectorAll('[data-shape="RoundedRectangle"]')].some((e) => e.style.borderStyle === "dashed" || e.style.border.includes("dashed")),
      trimmed: [...host.querySelectorAll('[data-shape="Circle"]')].some((e) => !!e.dataset.trim),
      paths: [...host.querySelectorAll(".sui-path path")].map((p) => p.getAttribute("d")),
      gridCols: cells,
      badge: !!host.querySelector(".sui-overlay [data-shape='Circle']"),
      link: host.querySelector("a.sui-link")?.textContent,
      bold: [...host.querySelectorAll(".sui-text b, .sui-textcat > .sui-text")].filter((b) => b.tagName === "B" || b.style.fontWeight === "700").map((b) => b.textContent),
      checkout: box(".sui-inset-bar"),
    };
  });
  expect(out.err).toBeUndefined();
  expect(out.gray).toEqual({ w: 200, h: 120 });
  expect(out.circleClip).toContain("circle");
  expect(out.dashed).toBe(true);
  expect(out.trimmed).toBe(true);
  expect(out.paths.length).toBe(2);
  expect(out.paths.every((d) => d && d.startsWith("M"))).toBe(true);
  // Grid: "Name" and "Annabelle" share a left edge, "Age" and "31" share another
  expect(out.gridCols[0]).toBe(out.gridCols[2]);
  expect(out.gridCols[1]).toBe(out.gridCols[3]);
  expect(out.text).toContain("Short");
  expect(out.text).not.toContain("cannot possibly fit");
  expect(out.badge).toBe(true);
  expect(out.text).toContain("Hello World");
  expect(out.link).toBe("the site");
  expect(out.bold).toEqual(expect.arrayContaining(["World", "now"]));
  expect(out.text).toContain("**as typed**");
  expect(out.text).toContain("no filter");
  expect(out.text).toContain("1,234,567");
  expect(out.text).toMatch(/The q[^\n]*…[^\n]*dog/); // cut in the middle: start and end kept
  expect(out.text).not.toContain("brown fox jumps");
  expect(out.text).toContain("Checkout");
  expect(errors).toEqual([]);
});

test("live app: withAnimation moves, recolours and grows views; .animation(value:), transitions, matchedGeometryEffect, trimmed rings and custom Shapes animate; Canvas draws; TimelineView ticks", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio");
  test.skip((await page.request.get("/studio/js/swiftui/live.js")).status() !== 200, "needs the unbundled studio modules");
  const out = await page.evaluate(async () => {
    const { LiveSwiftUI } = await import("/studio/js/swiftui/live.js");
    const host = document.createElement("div"); host.style.cssText = "position:fixed;inset:0;z-index:99999"; document.body.append(host);
    const live = new LiveSwiftUI(host, { maxScale: 1 });
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const tap = (t) => /** @type {HTMLElement} */ ([...host.querySelectorAll("button")].find((b) => b.textContent.trim() === t)).click();
    const props = () => [...new Set(document.getAnimations().filter((a) => host.contains(/** @type {any} */ (a.effect)?.target)).flatMap((a) => /** @type {any} */ (a.effect).getKeyframes().flatMap((k) => Object.keys(k))))];
    const r = live.load(`import SwiftUI
struct Pie: Shape {
    var end: Double
    func path(in rect: CGRect) -> Path {
        var p = Path()
        let c = CGPoint(x: rect.midX, y: rect.midY)
        p.move(to: c)
        p.addArc(center: c, radius: rect.width / 2, startAngle: .degrees(-90), endAngle: .degrees(end - 90), clockwise: false)
        p.closeSubpath()
        return p
    }
}
struct ContentView: View {
    @State private var on = false
    @State private var n = 0
    @State private var end = 30.0
    var body: some View {
        VStack {
            Circle().fill(on ? Color.pink : Color.blue).frame(width: on ? 80 : 40, height: on ? 80 : 40).offset(x: on ? 40 : -40)
            Rectangle().fill(.green).frame(width: CGFloat(40 + n * 40), height: 20).animation(.spring(duration: 1), value: n)
            if on { Text("Hello").transition(.slide) }
            Circle().trim(from: 0, to: on ? 0.9 : 0.1).stroke(.blue, lineWidth: 6).frame(width: 40, height: 40)
            Pie(end: end).fill(.purple).frame(width: 40, height: 40)
            Button("Go") { withAnimation(.easeInOut(duration: 1)) { on.toggle(); end = 330 } }
            Button("More") { n += 1 }
            Canvas { context, size in
                context.opacity = 0.8
                context.fill(Path(ellipseIn: CGRect(x: 0, y: 0, width: 30, height: 30)), with: .color(.orange))
                context.draw(Text("Hi"), at: CGPoint(x: 50, y: 15))
            }.frame(width: 80, height: 30)
            TimelineView(.animation) { tl in
                Canvas { context, size in
                    let a = tl.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1) * 360
                    context.translateBy(x: size.width / 2, y: size.height / 2)
                    context.rotate(by: .degrees(a))
                    context.fill(Rectangle().path(in: CGRect(x: 0, y: 0, width: 30, height: 4)), with: .color(.red))
                }.frame(width: 40, height: 40)
            }
        }
    }
}`, { keepState: false });
    await wait(300);
    const canvases = [...host.querySelectorAll("canvas")];
    const painted = (c) => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; };
    const drawn = canvases.map(painted);
    const t0 = canvases[1]?.toDataURL();
    const pie = () => [...host.querySelectorAll("svg path")].map((p) => p.getAttribute("d") ?? "").find((d) => d.startsWith("M20 20")); // the Pie, not a status-bar icon
    const pie0 = pie();
    tap("Go");
    await wait(400);
    const goProps = props();
    const pieMid = await new Promise((res) => requestAnimationFrame(() => res(pie()))); // after the morph's own frame
    const hello = host.textContent.includes("Hello");
    await wait(900);
    tap("More");
    await wait(100);
    const moreProps = props();
    const t1 = host.querySelectorAll("canvas")[1]?.toDataURL();
    return { err: r.error?.message, canvases: canvases.length, drawn, ticked: t0 !== t1, goProps, moreProps, hello, pieMoved: pie0 !== pieMid, errs: [...host.querySelectorAll("[data-err]")].map((e) => /** @type {HTMLElement} */ (e).dataset.err) };
  });
  expect(out.err).toBeUndefined();
  expect(out.errs).toEqual([]);
  expect(out.goProps).toEqual(expect.arrayContaining(["translate", "scale", "backgroundColor"])); // moved, grew, recoloured
  expect(out.hello).toBe(true);
  expect(out.pieMoved).toBe(true); // the custom Shape is redrawn part-way
  expect(out.moreProps).toContain("scale"); // .animation(_, value:) without withAnimation
  expect(out.canvases).toBe(2);
  expect(out.drawn.every((n) => n > 50), JSON.stringify(out.drawn)).toBe(true);
  expect(out.ticked).toBe(true);
  expect(errors).toEqual([]);
});

test("live app: a spring interrupted mid-move keeps its speed and turns back smoothly; .offset moves a view once, not twice", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio");
  test.skip((await page.request.get("/studio/js/swiftui/live.js")).status() !== 200, "needs the unbundled studio modules");
  const out = await page.evaluate(async () => {
    const { LiveSwiftUI } = await import("/studio/js/swiftui/live.js");
    const host = document.createElement("div"); host.style.cssText = "position:fixed;inset:0;z-index:99999"; document.body.append(host);
    const live = new LiveSwiftUI(host, { maxScale: 1 });
    const r = live.load(`import SwiftUI
struct ContentView: View {
    @State private var on = false
    var body: some View {
        VStack(alignment: .leading) {
            Circle().fill(.blue).frame(width: 30, height: 30).offset(x: on ? 200 : 0)
            Button("Go") { withAnimation(.spring(response: 0.6, dampingFraction: 0.8)) { on.toggle() } }
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}`, { keepState: false });
    await new Promise((res) => setTimeout(res, 500));
    const circle = () => /** @type {HTMLElement} */ (host.querySelector("[data-p*='Circle']"));
    const x = () => circle().getBoundingClientRect().left;
    const go = () => /** @type {HTMLElement} */ ([...host.querySelectorAll("button")].find((b) => b.textContent.trim() === "Go")).click();
    const rest = x(), scale = circle().getBoundingClientRect().width / 30;
    const xs = [], ts = []; go(); const t0 = performance.now(); let tap = -1;
    while (performance.now() - t0 < 1400) {
      // the frame time is the clock the animations follow; performance.now() after a slow redraw is not
      const frame = await new Promise((res) => requestAnimationFrame(res));
      if (tap < 0 && performance.now() - t0 > 160) { tap = xs.length; go(); }
      xs.push(x()); ts.push(frame);
    }
    // again, but read the new animation itself right after the second tap (frame timing under load cannot hide it):
    // paused at 0ms and 40ms it must still be heading right, as the first move was
    await new Promise((res) => setTimeout(res, 300));
    // the second tap comes once the view is visibly on its way (a tap before its first frame rightly leaves it at rest)
    go();
    for (let i = 0; i < 200 && x() - rest < 40 * scale; i++) await new Promise((res) => requestAnimationFrame(res));
    go();
    const anims = host.getAnimations({ subtree: true });
    anims.forEach((a) => { a.pause(); a.currentTime = 0; });
    const p0 = x();
    anims.forEach((a) => { a.currentTime = 40; });
    const p40 = x();
    anims.forEach((a) => a.play());
    return { err: r.error?.message, rest, scale, xs, ts, tap, p0, p40 };
  });
  expect(out.err).toBeUndefined();
  const { xs, ts, tap, rest, scale } = out;
  const before = xs.slice(0, tap);
  expect(Math.max(...before) - rest).toBeLessThan(200 * scale); // the first move never goes past the target (it used to travel twice the offset)
  expect(out.p40).toBeGreaterThan(out.p0 + 0.5); // still heading right just after the second tap: the speed was kept
  // no jump anywhere: the fastest this spring moves is under 1.2pt/ms; a jump (the old snap back) is ten times that
  const speeds = xs.slice(1).map((v, i) => Math.abs(v - xs[i]) / scale / Math.max(1, ts[i + 1] - ts[i]));
  expect(Math.max(...speeds), JSON.stringify(speeds.map((v) => +v.toFixed(2)))).toBeLessThan(2);
  expect(Math.abs(xs.at(-1) - rest)).toBeLessThan(2); // settles back where it started
  expect(errors).toEqual([]);
});

test("live app: views and modifiers the preview cannot show are reported, known no-op modifiers are not", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio");
  test.skip((await page.request.get("/studio/js/swiftui/live.js")).status() !== 200, "needs the unbundled studio modules");
  const out = await page.evaluate(async () => {
    const { LiveSwiftUI } = await import("/studio/js/swiftui/live.js");
    const host = document.createElement("div"); document.body.append(host);
    let status = /** @type {any} */ (null);
    const live = new LiveSwiftUI(host, { maxScale: 1, onStatus: (s) => { status = s; } });
    live.load(`import SwiftUI
struct ContentView: View {
    @State private var name = ""
    var body: some View {
        VStack {
            TextField("Name", text: $name).keyboardType(.default).textContentType(.name)
            Text("Hi").hoverEffect(.lift)
            FancyNewMark { Text("Inside") }
        }
    }
}`, { keepState: false });
    await new Promise((r) => setTimeout(r, 200));
    const unsupported = status?.unsupported ?? null, inside = host.textContent.includes("Inside");
    // a view that is neither SwiftUI's nor defined anywhere (its file was emptied, say) is Xcode's error, not an empty box
    const missing = live.load(`import SwiftUI
struct ContentView: View {
    var body: some View { List { RowLabel(title: "Photos") } }
}`, { keepState: false });
    return { unsupported, inside, missing: missing?.error?.message ?? null };
  });
  expect(out.missing).toBe("Cannot find 'RowLabel' in scope");
  expect(out.unsupported).toEqual(expect.arrayContaining([".hoverEffect", "FancyNewMark"]));
  expect(out.unsupported).not.toContain(".keyboardType");
  expect(out.unsupported).not.toContain(".textContentType");
  expect(out.inside).toBe(true); // an unknown container still shows what it holds
  expect(errors).toEqual([]);
});
