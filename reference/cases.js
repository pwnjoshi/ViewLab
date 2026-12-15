// The ViewLab reference set: real SwiftUI programs, each with what a real iPhone shows for it.
//
// Every expectation states documented SwiftUI behaviour (what text is on screen, in what order, which views share
// a row, sizes given explicitly by frame/padding/spacing or reported by GeometryReader, what a tap changes), not how
// ViewLab draws it, so the same checks hold for a screenshot from Xcode. Sizes are in points.
// No case here was checked on a real device yet: see reference/README.md for adding simulator screenshots.
//
// checks run in order:
//   { see: [text…] }  { notSee: [text…] }      visible text (an exact match of a text element)
//   { order: [a, b, c] }                       top to bottom
//   { row: [a, b] }                            same line, left to right
//   { size: { of, w?, h?, tol? } }             of: a text, or "~Kind" for a view of that kind with all its modifiers
//                                              (Color, Rectangle, a struct name…); "~Kind#1" is the second one on screen
//   { gap: { a, b, axis: "x"|"y", value, tol?, min? } }  space between a's far edge and b's near edge
//   { inside: [a, b] }                         a is drawn within b's bounds
//   { centre: { of, in, x, y, tol? } }         of's centre, measured from in's top-left corner
//   { seeAnyCase: [text…] }                    visible text, ignoring upper/lower case (section headers)
//   { unsupportedNone: true }                  the preview reports no unsupported view or modifier
//   { bigger: [a, b, ratio] }                  a's text is at least ratio × b's height
//   { drag: { of, dx, dy, hold? } }            press in the middle, move dx, dy points, release (hold: until { release: true })
//   { tap: text }  { toggle: label }  { type: { into: placeholder, text } }  { wait: ms }
//
// area is one of the groups the score is reported by.

import { HARD } from "./cases-hard.js";
import { HARDER } from "./cases-harder.js";
import { ROUND4 } from "./cases-round4.js";
import { ROUND5 } from "./cases-round5.js";
import { ROUND6 } from "./cases-round6.js";
import { ROUND7 } from "./cases-round7.js";
import { ROUND8 } from "./cases-round8.js";
import { ROUND9 } from "./cases-round9.js";
import { ROUND10 } from "./cases-round10.js";
import { ROUND11 } from "./cases-round11.js";
import { ROUND12 } from "./cases-round12.js";
import { ROUND13 } from "./cases-round13.js";
import { ROUND14 } from "./cases-round14.js";

const V = (body, extra = "") => `import SwiftUI\n${extra}\nstruct ContentView: View {\n${body}\n}\n`;

/** @type {{ id: string, area: string, title: string, code: string, checks: any[] }[]} */
export const CASES = [
  // ---------------------------------------------------------------- Text
  { id: "text-basic", area: "Text", title: "Text and string interpolation",
    code: V(`    let name = "Ada"\n    var body: some View { Text("Hello, \\(name)!") }`),
    checks: [{ see: ["Hello, Ada!"] }] },
  { id: "text-format", area: "Text", title: "Number formatting with specifier",
    code: V(`    let pi = 3.14159\n    var body: some View { Text("Pi is \\(pi, specifier: "%.2f")") }`),
    checks: [{ see: ["Pi is 3.14"] }] },
  { id: "text-case", area: "Text", title: ".textCase(.uppercase)",
    code: V(`    var body: some View { Text("Shout").textCase(.uppercase) }`),
    checks: [{ see: ["SHOUT"] }] },
  { id: "text-fonts", area: "Text", title: "Dynamic Type styles: .largeTitle is about twice .body",
    code: V(`    var body: some View { VStack { Text("Big").font(.largeTitle); Text("Small").font(.body) } }`),
    checks: [{ order: ["Big", "Small"] }, { bigger: ["Big", "Small", 1.6] }] },
  { id: "text-concat", area: "Text", title: "Text + Text",
    code: V(`    var body: some View { Text("Hello ") + Text("World").bold() }`),
    checks: [{ see: ["Hello World"] }] },
  { id: "text-markdown", area: "Text", title: "Markdown in a string literal",
    code: V(`    var body: some View { Text("This is **bold** text") }`),
    checks: [{ see: ["This is bold text"] }, { notSee: ["This is **bold** text"] }] },
  { id: "text-verbatim", area: "Text", title: "Text(verbatim:) keeps the asterisks",
    code: V(`    var body: some View { Text(verbatim: "**not bold**") }`),
    checks: [{ see: ["**not bold**"] }] },
  { id: "label", area: "Text", title: "Label shows its title",
    code: V(`    var body: some View { Label("Favourites", systemImage: "star") }`),
    checks: [{ see: ["Favourites"] }] },

  // ---------------------------------------------------------------- Layout
  { id: "vstack-order", area: "Layout", title: "VStack puts views top to bottom",
    code: V(`    var body: some View { VStack { Text("One"); Text("Two"); Text("Three") } }`),
    checks: [{ order: ["One", "Two", "Three"] }] },
  { id: "hstack-row", area: "Layout", title: "HStack puts views left to right",
    code: V(`    var body: some View { HStack { Text("Left"); Text("Middle"); Text("Right") } }`),
    checks: [{ row: ["Left", "Middle", "Right"] }] },
  { id: "stack-spacing", area: "Layout", title: "VStack(spacing: 30) leaves exactly 30 points",
    code: V(`    var body: some View { VStack(spacing: 30) { Color.red.frame(width: 50, height: 50); Color.blue.frame(width: 50, height: 50) } }`),
    checks: [{ gap: { a: "~Color", b: "~Color#1", axis: "y", value: 30, tol: 1 } }] },
  { id: "hstack-spacing", area: "Layout", title: "HStack(spacing: 12)",
    code: V(`    var body: some View { HStack(spacing: 12) { Color.red.frame(width: 40, height: 40); Color.green.frame(width: 40, height: 40) } }`),
    checks: [{ gap: { a: "~Color", b: "~Color#1", axis: "x", value: 12, tol: 1 } }] },
  { id: "frame-exact", area: "Layout", title: ".frame(width:height:) sets the size",
    code: V(`    var body: some View { Color.orange.frame(width: 120, height: 80) }`),
    checks: [{ size: { of: "~Color", w: 120, h: 80, tol: 1 } }] },
  { id: "padding-exact", area: "Layout", title: ".padding(10) adds 10 points on each side",
    code: V(`    var body: some View { Color.purple.frame(width: 60, height: 40).padding(10).background(Color.yellow) }`),
    checks: [{ size: { of: "~Color", w: 80, h: 60, tol: 1 } }] },
  { id: "spacer-push", area: "Layout", title: "Spacer pushes views to the edges",
    code: V(`    var body: some View { HStack { Text("Start"); Spacer(); Text("End") }.frame(width: 300) }`),
    checks: [{ row: ["Start", "End"] }, { gap: { a: "Start", b: "End", axis: "x", value: 300, tol: 300, min: 150 } }] },
  { id: "zstack-layers", area: "Layout", title: "ZStack layers views on top of each other",
    code: V(`    var body: some View { ZStack { Color.blue.frame(width: 200, height: 100); Text("On top") } }`),
    checks: [{ see: ["On top"] }, { inside: ["On top", "~Color"] }] },
  { id: "geometry", area: "Layout", title: "GeometryReader reports the size it is given",
    code: V(`    var body: some View { GeometryReader { geo in Text("\\(Int(geo.size.width))x\\(Int(geo.size.height))") }.frame(width: 120, height: 80) }`),
    checks: [{ see: ["120x80"] }] },
  { id: "lazy-grid", area: "Layout", title: "LazyVGrid with three columns",
    code: V(`    let cols = Array(repeating: GridItem(.flexible()), count: 3)\n    var body: some View { LazyVGrid(columns: cols) { ForEach(1...6, id: \\.self) { n in Text("Item \\(n)") } } }`),
    checks: [{ row: ["Item 1", "Item 2", "Item 3"] }, { row: ["Item 4", "Item 5", "Item 6"] }, { order: ["Item 1", "Item 4"] }] },
  { id: "grid", area: "Layout", title: "Grid rows and columns line up",
    code: V(`    var body: some View { Grid { GridRow { Text("Name"); Text("Age") }; GridRow { Text("Annabelle"); Text("31") } } }`),
    checks: [{ row: ["Name", "Age"] }, { row: ["Annabelle", "31"] }, { order: ["Name", "Annabelle"] }] },
  { id: "scroll-h", area: "Layout", title: "Horizontal ScrollView keeps one row",
    code: V(`    var body: some View { ScrollView(.horizontal) { HStack { ForEach(1...4, id: \\.self) { Text("Card \\($0)") } } } }`),
    checks: [{ row: ["Card 1", "Card 2", "Card 3", "Card 4"] }] },
  { id: "view-that-fits", area: "Layout", title: "ViewThatFits picks the one that fits",
    code: V(`    var body: some View { ViewThatFits { Text("A very long line that cannot possibly fit in eighty points"); Text("Short") }.frame(width: 80) }`),
    checks: [{ see: ["Short"] }, { notSee: ["A very long line that cannot possibly fit in eighty points"] }] },
  { id: "position", area: "Layout", title: ".position places a view's centre",
    // with .position the view's own frame fills the parent, so the check finds the positioned content by its text
    code: V(`    var body: some View { ZStack { Color.clear; Text("P").frame(width: 20, height: 20).background(Color.red).position(x: 50, y: 50) }.frame(width: 200, height: 200) }`),
    checks: [{ centre: { of: "P", in: "~ZStack", x: 50, y: 50, tol: 2 } }] },
  { id: "clipped", area: "Layout", title: ".clipped() cuts off what spills over",
    code: V(`    var body: some View { Color.red.frame(width: 200, height: 200).frame(width: 50, height: 50).clipped() }`),
    checks: [{ unsupportedNone: true }] },

  // ---------------------------------------------------------------- Lists
  { id: "list-foreach", area: "Lists", title: "List with ForEach shows every row in order",
    code: V(`    let fruits = ["Apple", "Banana", "Cherry"]\n    var body: some View { List(fruits, id: \\.self) { Text($0) } }`),
    checks: [{ order: ["Apple", "Banana", "Cherry"] }] },
  { id: "list-sections", area: "Lists", title: "Sections with headers",
    code: V(`    var body: some View { List { Section("Fruit") { Text("Apple") }; Section("Veg") { Text("Carrot") } } }`),
    checks: [{ order: ["Apple", "Carrot"] }, { seeAnyCase: ["Fruit", "Veg"] }] },
  { id: "list-identifiable", area: "Lists", title: "Identifiable model in a List",
    code: V(`    @State private var people = [Person(name: "Ann"), Person(name: "Ben")]\n    var body: some View { List(people) { p in Text(p.name) } }`, `struct Person: Identifiable { let id = UUID(); let name: String }`),
    checks: [{ order: ["Ann", "Ben"] }] },
  { id: "list-delete", area: "Lists", title: "onDelete is accepted",
    code: V(`    @State private var items = ["A", "B"]\n    var body: some View { List { ForEach(items, id: \\.self) { Text($0) }.onDelete { items.remove(atOffsets: $0) } } }`),
    checks: [{ order: ["A", "B"] }, { unsupportedNone: true }] },
  { id: "list-swipe", area: "Lists", title: "swipeActions on a row",
    code: V(`    var body: some View { List { Text("Mail").swipeActions { Button("Archive") { } } } }`),
    checks: [{ see: ["Mail"] }, { unsupportedNone: true }] },
  { id: "list-search", area: "Lists", title: ".searchable shows a search field that filters",
    code: V(`    @State private var q = ""\n    let all = ["Apple", "Banana"]\n    var body: some View { NavigationStack { List(all.filter { q.isEmpty || $0.contains(q) }, id: \\.self) { Text($0) }.searchable(text: $q) } }`),
    checks: [{ see: ["Apple", "Banana"] }, { type: { into: "Search", text: "Ban" } }, { see: ["Banana"] }, { notSee: ["Apple"] }] },
  { id: "list-refresh", area: "Lists", title: ".refreshable is accepted",
    code: V(`    var body: some View { List { Text("Feed") }.refreshable { } }`),
    checks: [{ see: ["Feed"] }, { unsupportedNone: true }] },

  // ---------------------------------------------------------------- Navigation
  { id: "nav-title", area: "Navigation", title: "navigationTitle shows in the bar",
    code: V(`    var body: some View { NavigationStack { Text("Body").navigationTitle("Inbox") } }`),
    checks: [{ see: ["Inbox", "Body"] }] },
  { id: "nav-link", area: "Navigation", title: "NavigationLink pushes its destination",
    code: V(`    var body: some View { NavigationStack { NavigationLink("Open") { Text("Detail screen") } } }`),
    checks: [{ see: ["Open"] }, { tap: "Open" }, { wait: 500 }, { see: ["Detail screen"] }] },
  { id: "nav-path", area: "Navigation", title: "NavigationStack(path:) with navigationDestination(for:)",
    code: V(`    @State private var path: [Int] = []\n    var body: some View { NavigationStack(path: $path) { Button("Go to 7") { path.append(7) }.navigationDestination(for: Int.self) { n in Text("Number \\(n)") } } }`),
    checks: [{ tap: "Go to 7" }, { wait: 500 }, { see: ["Number 7"] }] },
  { id: "tabview", area: "Navigation", title: "TabView shows its tab labels",
    code: V(`    var body: some View { TabView { Text("Home screen").tabItem { Label("Home", systemImage: "house") }; Text("Settings screen").tabItem { Label("Settings", systemImage: "gear") } } }`),
    checks: [{ see: ["Home", "Settings", "Home screen"] }, { tap: "Settings" }, { see: ["Settings screen"] }] },
  { id: "sheet", area: "Navigation", title: "sheet(isPresented:) presents its content",
    code: V(`    @State private var show = false\n    var body: some View { Button("Show") { show = true }.sheet(isPresented: $show) { Text("In the sheet") } }`),
    checks: [{ notSee: ["In the sheet"] }, { tap: "Show" }, { wait: 500 }, { see: ["In the sheet"] }] },
  { id: "alert", area: "Navigation", title: "alert shows its title and message",
    code: V(`    @State private var show = false\n    var body: some View { Button("Delete") { show = true }.alert("Are you sure?", isPresented: $show) { Button("Cancel", role: .cancel) { } } message: { Text("This cannot be undone.") } }`),
    checks: [{ tap: "Delete" }, { wait: 400 }, { see: ["Are you sure?", "This cannot be undone."] }] },
  { id: "confirmation", area: "Navigation", title: "confirmationDialog shows its buttons",
    code: V(`    @State private var show = false\n    var body: some View { Button("Options") { show = true }.confirmationDialog("Pick one", isPresented: $show) { Button("Rename") { } } }`),
    checks: [{ tap: "Options" }, { wait: 400 }, { see: ["Rename"] }] },
  { id: "detents", area: "Navigation", title: "presentationDetents on a sheet",
    code: V(`    @State private var show = true\n    var body: some View { Text("Back").sheet(isPresented: $show) { Text("Half sheet").presentationDetents([.medium]) } }`),
    checks: [{ wait: 400 }, { see: ["Half sheet"] }, { unsupportedNone: true }] },

  // ---------------------------------------------------------------- Controls
  { id: "button-tap", area: "Controls", title: "Button action changes @State",
    code: V(`    @State private var count = 0\n    var body: some View { VStack { Text("Count: \\(count)"); Button("Add") { count += 1 } } }`),
    checks: [{ see: ["Count: 0"] }, { tap: "Add" }, { tap: "Add" }, { see: ["Count: 2"] }] },
  { id: "toggle", area: "Controls", title: "Toggle flips a Bool",
    code: V(`    @State private var on = false\n    var body: some View { Form { Toggle("Wi-Fi", isOn: $on); Text(on ? "On" : "Off") } }`),
    checks: [{ see: ["Wi-Fi", "Off"] }, { toggle: "Wi-Fi" }, { see: ["On"] }] },
  { id: "textfield", area: "Controls", title: "TextField writes to its binding",
    code: V(`    @State private var name = ""\n    var body: some View { VStack { TextField("Your name", text: $name); Text("Hi \\(name)") } }`),
    checks: [{ type: { into: "Your name", text: "Ann" } }, { see: ["Hi Ann"] }] },
  { id: "stepper", area: "Controls", title: "Stepper shows its label",
    code: V(`    @State private var n = 3\n    var body: some View { Stepper("Cups: \\(n)", value: $n, in: 0...10) }`),
    checks: [{ see: ["Cups: 3"] }] },
  { id: "picker", area: "Controls", title: "Segmented Picker shows every option",
    code: V(`    @State private var pick = 0\n    var body: some View { Picker("Size", selection: $pick) { Text("S").tag(0); Text("M").tag(1); Text("L").tag(2) }.pickerStyle(.segmented) }`),
    checks: [{ row: ["S", "M", "L"] }] },
  { id: "slider", area: "Controls", title: "Slider with a value label",
    code: V(`    @State private var v = 0.5\n    var body: some View { VStack { Slider(value: $v); Text("\\(Int(v * 100))%") } }`),
    checks: [{ see: ["50%"] }] },
  { id: "progress", area: "Controls", title: "ProgressView with a label",
    code: V(`    var body: some View { ProgressView("Loading", value: 0.3) }`),
    checks: [{ see: ["Loading"] }] },
  { id: "datepicker", area: "Controls", title: "DatePicker shows its label",
    code: V(`    @State private var d = Date()\n    var body: some View { DatePicker("Due", selection: $d, displayedComponents: .date) }`),
    checks: [{ see: ["Due"] }] },
  { id: "menu", area: "Controls", title: "Menu shows its label",
    code: V(`    var body: some View { Menu("Actions") { Button("Copy") { } } }`),
    checks: [{ see: ["Actions"] }] },
  { id: "disclosure", area: "Controls", title: "DisclosureGroup opens on tap",
    code: V(`    var body: some View { DisclosureGroup("More") { Text("Hidden detail") } }`),
    checks: [{ see: ["More"] }, { notSee: ["Hidden detail"] }, { tap: "More" }, { see: ["Hidden detail"] }] },

  // ---------------------------------------------------------------- Data flow
  { id: "binding", area: "Data flow", title: "@Binding lets a child change the parent's state",
    code: V(`    @State private var on = false\n    var body: some View { VStack { Text(on ? "Lit" : "Dark"); Switch(on: $on) } }`, `struct Switch: View {\n    @Binding var on: Bool\n    var body: some View { Button("Flip") { on.toggle() } }\n}`),
    checks: [{ see: ["Dark"] }, { tap: "Flip" }, { see: ["Lit"] }] },
  { id: "observable", area: "Data flow", title: "@Observable model",
    code: V(`    @State private var model = Counter()\n    var body: some View { VStack { Text("Total \\(model.total)"); Button("Up") { model.total += 1 } } }`, `@Observable class Counter { var total = 0 }`),
    checks: [{ tap: "Up" }, { see: ["Total 1"] }] },
  { id: "observable-object", area: "Data flow", title: "ObservableObject with @Published and @StateObject",
    code: V(`    @StateObject private var store = Store()\n    var body: some View { VStack { Text(store.status); Button("Load") { store.status = "Loaded" } } }`, `class Store: ObservableObject { @Published var status = "Idle" }`),
    checks: [{ see: ["Idle"] }, { tap: "Load" }, { see: ["Loaded"] }] },
  { id: "environment-object", area: "Data flow", title: "@Environment with an @Observable model",
    code: V(`    @State private var settings = Settings()\n    var body: some View { Child().environment(settings) }`, `@Observable class Settings { var name = "Shared" }\nstruct Child: View {\n    @Environment(Settings.self) var settings\n    var body: some View { Text(settings.name) }\n}`),
    checks: [{ see: ["Shared"] }] },
  { id: "appstorage", area: "Data flow", title: "@AppStorage gives a default value",
    code: V(`    @AppStorage("visits") private var visits = 5\n    var body: some View { Text("Visits \\(visits)") }`),
    checks: [{ see: ["Visits 5"] }] },
  { id: "onchange", area: "Data flow", title: "onChange runs when a value changes",
    code: V(`    @State private var n = 0\n    @State private var log = "none"\n    var body: some View { VStack { Text(log); Button("Bump") { n += 1 } }.onChange(of: n) { _, new in log = "changed to \\(new)" } }`),
    checks: [{ tap: "Bump" }, { see: ["changed to 1"] }] },
  { id: "task", area: "Data flow", title: ".task with async/await",
    code: V(`    @State private var msg = "Waiting"\n    var body: some View { Text(msg).task { msg = await load() } }\n    func load() async -> String { "Done" }`),
    checks: [{ wait: 300 }, { see: ["Done"] }] },

  // ---------------------------------------------------------------- Shapes & style
  { id: "shape-frame", area: "Shapes & style", title: "Rectangle fills its frame",
    code: V(`    var body: some View { Rectangle().fill(.green).frame(width: 90, height: 30) }`),
    checks: [{ size: { of: "~Rectangle", w: 90, h: 30, tol: 1 } }] },
  { id: "overlay", area: "Shapes & style", title: "overlay draws on top, background behind",
    code: V(`    var body: some View { Text("Badge").padding().background(Color.yellow).overlay(alignment: .topTrailing) { Circle().fill(.red).frame(width: 10, height: 10) } }`),
    checks: [{ see: ["Badge"] }, { unsupportedNone: true }] },
  { id: "custom-shape", area: "Shapes & style", title: "A custom Shape draws its path",
    code: V(`    var body: some View { Triangle().fill(.blue).frame(width: 80, height: 60) }`, `struct Triangle: Shape {\n    func path(in rect: CGRect) -> Path {\n        var p = Path()\n        p.move(to: CGPoint(x: rect.midX, y: rect.minY))\n        p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))\n        p.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))\n        p.closeSubpath()\n        return p\n    }\n}`),
    checks: [{ size: { of: "~Triangle", w: 80, h: 60, tol: 1 } }, { unsupportedNone: true }] },
  { id: "gesture", area: "Shapes & style", title: "onTapGesture runs on tap",
    code: V(`    @State private var taps = 0\n    var body: some View { Text("Tapped \\(taps)").onTapGesture { taps += 1 } }`),
    checks: [{ tap: "Tapped 0" }, { see: ["Tapped 1"] }] },
  { id: "drag-gesture", area: "Shapes & style", title: "DragGesture reports the translation and ends",
    code: V(`    @State private var x = 0.0\n    @State private var state = "idle"\n    var body: some View {\n        VStack {\n            Text(state)\n            Circle().frame(width: 40, height: 40).offset(x: x)\n                .gesture(DragGesture().onChanged { x = $0.translation.width; state = "dragging" }.onEnded { v in state = "ended at \\(Int(v.translation.width))" })\n        }\n    }`),
    checks: [{ see: ["idle"] }, { unsupportedNone: true }, { drag: { of: "~Circle", dx: 100, dy: 0 } }, { see: ["ended at 100"] }] },
  { id: "gesture-state", area: "Shapes & style", title: "@GestureState follows the drag and resets when it ends",
    code: V(`    @GestureState private var drag = CGSize.zero
    @State private var total = 0
    var body: some View {
        VStack {
            Text("drag \\(Int(drag.width)) total \\(total)")
            Rectangle().fill(.blue).frame(width: 60, height: 60).offset(drag)
                .gesture(DragGesture().updating($drag) { value, state, _ in state = value.translation }.onEnded { total += Int($0.translation.width) })
        }
    }`),
    checks: [{ see: ["drag 0 total 0"] }, { drag: { of: "~Rectangle", dx: 50, hold: true } }, { see: ["drag 50 total 0"] }, { release: true }, { see: ["drag 0 total 50"] }, { unsupportedNone: true }] },
  { id: "chart", area: "Shapes & style", title: "Swift Charts BarMark",
    code: `import SwiftUI\nimport Charts\nstruct ContentView: View {\n    var body: some View {\n        Chart {\n            BarMark(x: .value("Day", "Mon"), y: .value("Steps", 4000))\n            BarMark(x: .value("Day", "Tue"), y: .value("Steps", 6000))\n        }.frame(height: 200)\n    }\n}\n`,
    checks: [{ see: ["Mon", "Tue"] }, { unsupportedNone: true }] },

  // ---------------------------------------------------------------- Swift language
  { id: "swift-enum", area: "Swift language", title: "enum with associated values and switch",
    code: V(`    let r = Result.success(42)\n    var body: some View { Text(describe(r)) }\n    func describe(_ r: Result) -> String { switch r { case .success(let n): return "Got \\(n)"; case .failure(let m): return m } }`, `enum Result { case success(Int); case failure(String) }`),
    checks: [{ see: ["Got 42"] }] },
  { id: "swift-protocol", area: "Swift language", title: "protocol with a default implementation",
    code: V(`    var body: some View { Text(Dog().greet()) }`, `protocol Greeter { var name: String { get } }\nextension Greeter { func greet() -> String { "Hi from \\(name)" } }\nstruct Dog: Greeter { let name = "Rex" }`),
    checks: [{ see: ["Hi from Rex"] }] },
  { id: "swift-generics", area: "Swift language", title: "generic function",
    code: V(`    var body: some View { Text(first(["x", "y"]) ?? "none") }\n    func first<T>(_ items: [T]) -> T? { items.first }`),
    checks: [{ see: ["x"] }] },
  { id: "swift-closures", area: "Swift language", title: "map, filter and reduce",
    code: V(`    let total = [1, 2, 3, 4].filter { $0 % 2 == 0 }.map { $0 * 10 }.reduce(0, +)\n    var body: some View { Text("Total \\(total)") }`),
    checks: [{ see: ["Total 60"] }] },
  { id: "swift-codable", area: "Swift language", title: "Codable decodes JSON",
    code: V(`    var body: some View { Text(decode()) }\n    func decode() -> String {\n        let json = #"{"title": "Swift"}"#\n        let b = try? JSONDecoder().decode(Book.self, from: Data(json.utf8))\n        return b?.title ?? "failed"\n    }`, `struct Book: Codable { let title: String }`),
    checks: [{ see: ["Swift"] }] },
  { id: "swift-extension", area: "Swift language", title: "extension on a standard type",
    code: V(`    var body: some View { Text("\\(4.squared)") }`, `extension Int { var squared: Int { self * self } }`),
    checks: [{ see: ["16"] }] },
  { id: "swift-optional", area: "Swift language", title: "optional binding with if let and guard",
    code: V(`    var body: some View { Text(check(Int("12"))) }\n    func check(_ n: Int?) -> String { guard let n else { return "no" }; return "n is \\(n)" }`),
    checks: [{ see: ["n is 12"] }] },
  { id: "swift-struct-mutating", area: "Swift language", title: "mutating method on a struct",
    code: V(`    @State private var c = Tally()\n    var body: some View { Button("Count \\(c.n)") { c.add() } }`, `struct Tally { var n = 0; mutating func add() { n += 1 } }`),
    checks: [{ tap: "Count 0" }, { see: ["Count 1"] }] },
  ...HARD,
  ...HARDER,
  ...ROUND4,
  ...ROUND5,
  ...ROUND6,
  ...ROUND7,
  ...ROUND8,
  ...ROUND9,
  ...ROUND10,
  ...ROUND11,
  ...ROUND12,
  ...ROUND13,
  ...ROUND14,
];
