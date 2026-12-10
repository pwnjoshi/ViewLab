// A twelfth set of reference cases: harder patterns from real apps — generic views, view builders passed
// around, environment values, preference-free layout tricks, model logic and Swift details.
// Same rules as cases.js: each expectation is documented SwiftUI (or Swift) behaviour, not how ViewLab draws it.

const V = (body, extra = "") => `import SwiftUI\n${extra}\nstruct ContentView: View {\n${body}\n}\n`;

/** @type {{ id: string, area: string, title: string, code: string, checks: any[] }[]} */
export const ROUND12 = [
  // ---------------------------------------------------------------- Extensions on SwiftUI types
  { id: "color-ext-implicit-self", area: "Extensions", title: "a Color method calling opacity(_:) without self",
    code: V(`    var body: some View { Text("Dim").foregroundStyle(Color.blue.dimmed()) }`, `extension Color { func dimmed() -> Color { opacity(0.5) } }`),
    checks: [{ see: ["Dim"] }, { unsupportedNone: true }] },
  { id: "font-ext-func", area: "Extensions", title: "a static func on Font",
    code: V(`    var body: some View { Text("Big").font(.brand(size: 30)) }`, `extension Font { static func brand(size: CGFloat) -> Font { .system(size: size, weight: .heavy) } }`),
    checks: [{ see: ["Big"] }, { unsupportedNone: true }] },

  // ---------------------------------------------------------------- Generic and builder views
  { id: "generic-card-content", area: "Composition", title: "a generic container view with @ViewBuilder content",
    code: V(`    var body: some View { Card(title: "Stats") { Text("42 items") } }`, `struct Card<Content: View>: View {\n    let title: String\n    @ViewBuilder let content: Content\n    var body: some View { VStack(alignment: .leading) { Text(title).font(.headline); content } }\n}`),
    checks: [{ order: ["Stats", "42 items"] }] },
  { id: "generic-card-init", area: "Composition", title: "a generic view with an explicit init(@ViewBuilder content:)",
    code: V(`    var body: some View { Box { Text("A"); Text("B") } }`, `struct Box<Content: View>: View {\n    let content: Content\n    init(@ViewBuilder content: () -> Content) { self.content = content() }\n    var body: some View { VStack { content }.padding() }\n}`),
    checks: [{ order: ["A", "B"] }] },
  { id: "generic-list-row", area: "Composition", title: "a generic list over any Identifiable item with a row builder",
    code: V(`    let fruits = [Fruit(id: 1, name: "Fig"), Fruit(id: 2, name: "Kiwi")]\n    var body: some View { ItemList(items: fruits) { Text($0.name) } }`, `struct Fruit: Identifiable { let id: Int; let name: String }\nstruct ItemList<Item: Identifiable, Row: View>: View {\n    let items: [Item]\n    let row: (Item) -> Row\n    var body: some View { VStack { ForEach(items) { row($0) } } }\n}`),
    checks: [{ order: ["Fig", "Kiwi"] }] },
  { id: "viewbuilder-func-switch", area: "Composition", title: "a @ViewBuilder function with a switch",
    code: V(`    @State private var s = 0\n    var body: some View { VStack { label(for: s); Button("Next") { s += 1 } } }\n    @ViewBuilder func label(for s: Int) -> some View { switch s { case 0: Text("zero"); case 1: Text("one").bold(); default: Image(systemName: "star") } }`),
    checks: [{ see: ["zero"] }, { tap: "Next" }, { see: ["one"] }] },
  { id: "closure-prop-callback", area: "Composition", title: "a child reports back through a closure property",
    code: V(`    @State private var picked = "none"\n    var body: some View { VStack { Chooser(onPick: { picked = $0 }); Text("picked \\(picked)") } }`, `struct Chooser: View { var onPick: (String) -> Void; var body: some View { Button("Pick red") { onPick("red") } } }`),
    checks: [{ tap: "Pick red" }, { see: ["picked red"] }] },
  { id: "anyview-array", area: "Composition", title: "views chosen from an enum in a computed property",
    code: V(`    enum Kind { case a, b }\n    let kinds: [Kind] = [.a, .b, .a]\n    var body: some View { HStack { ForEach(kinds.indices, id: \\.self) { i in view(for: kinds[i]) } } }\n    func view(for k: Kind) -> some View { Text(k == .a ? "A" : "B") }`),
    checks: [{ see: ["A", "B"] }] },

  // ---------------------------------------------------------------- Environment
  { id: "env-colorscheme", area: "Environment", title: "@Environment(\\.colorScheme) on a light phone",
    code: V(`    @Environment(\\.colorScheme) private var scheme\n    var body: some View { Text(scheme == .dark ? "dark" : "light") }`),
    checks: [{ see: ["light"] }] },
  { id: "env-custom-key-entry", area: "Environment", title: "a custom environment value set with .environment",
    code: V(`    var body: some View { VStack { Badge(); Badge().environment(\\.badgeText, "VIP") } }`, `private struct BadgeKey: EnvironmentKey { static let defaultValue = "Guest" }\nextension EnvironmentValues { var badgeText: String { get { self[BadgeKey.self] } set { self[BadgeKey.self] = newValue } } }\nstruct Badge: View { @Environment(\\.badgeText) var text; var body: some View { Text(text) } }`),
    checks: [{ order: ["Guest", "VIP"] }] },
  { id: "env-isenabled", area: "Environment", title: "@Environment(\\.isEnabled) inside a disabled view",
    code: V(`    var body: some View { VStack { Status(); Status().disabled(true) } }`, `struct Status: View { @Environment(\\.isEnabled) var on; var body: some View { Text(on ? "enabled" : "disabled") } }`),
    checks: [{ order: ["enabled", "disabled"] }] },

  // ---------------------------------------------------------------- State and models
  { id: "observable-nested-objects", area: "Models", title: "an @Observable object holding another @Observable",
    code: V(`    @State private var app = AppModel()\n    var body: some View { VStack { Text("cart \\(app.cart.count)"); Button("Buy") { app.cart.add() } } }`, `@Observable class Cart { var count = 0; func add() { count += 1 } }\n@Observable class AppModel { var cart = Cart() }`),
    checks: [{ tap: "Buy" }, { tap: "Buy" }, { see: ["cart 2"] }] },
  { id: "state-array-of-structs-edit", area: "Models", title: "editing a struct in an array by index from a button",
    code: V(`    @State private var todos = [Todo(title: "Read"), Todo(title: "Write")]\n    var body: some View { VStack { ForEach(todos.indices, id: \\.self) { i in Button(todos[i].title + (todos[i].done ? " ✓" : "")) { todos[i].done.toggle() } } } }`, `struct Todo { var title: String; var done = false }`),
    checks: [{ tap: "Write" }, { see: ["Write ✓"] }] },
  { id: "class-inheritance-override", area: "Models", title: "a subclass overriding a method used in a view",
    code: V(`    let animals: [Animal] = [Animal(), Cat()]\n    var body: some View { VStack { ForEach(animals.indices, id: \\.self) { Text(animals[$0].sound()) } } }`, `class Animal { func sound() -> String { "..." } }\nclass Cat: Animal { override func sound() -> String { "meow" } }`),
    checks: [{ order: ["...", "meow"] }] },
  { id: "codable-decode-in-view", area: "Models", title: "decoding JSON into models shown in a list",
    code: V(`    var users: [User] { (try? JSONDecoder().decode([User].self, from: Data(json.utf8))) ?? [] }\n    let json = #"[{"name":"Asha","age":20},{"name":"Ravi","age":22}]"#\n    var body: some View { VStack { ForEach(users, id: \\.name) { Text("\\($0.name) \\($0.age)") } } }`, `struct User: Codable { let name: String; let age: Int }`),
    checks: [{ order: ["Asha 20", "Ravi 22"] }] },
  { id: "result-type-switch", area: "Models", title: "Result<Value, Error> switched in a view",
    code: V(`    let r: Result<Int, Oops> = .failure(.bad)\n    var body: some View { switch r { case .success(let n): Text("got \\(n)"); case .failure: Text("failed") } }`, `enum Oops: Error { case bad }`),
    checks: [{ see: ["failed"] }] },
  { id: "dictionary-foreach-sorted", area: "Models", title: "ForEach over a dictionary's sorted keys",
    code: V(`    let stock = ["pears": 3, "apples": 5]\n    var body: some View { VStack { ForEach(stock.keys.sorted(), id: \\.self) { k in Text("\\(k): \\(stock[k]!)") } } }`),
    checks: [{ order: ["apples: 5", "pears: 3"] }] },

  // ---------------------------------------------------------------- Swift details
  { id: "lazy-var-struct", area: "Swift", title: "a guard with multiple conditions and early return text",
    code: V(`    func check(_ a: Int?, _ b: Int?) -> String { guard let a, let b, a < b else { return "bad" }; return "ok \\(a)<\\(b)" }\n    var body: some View { VStack { Text(check(1, 2)); Text(check(3, 2)) } }`),
    checks: [{ order: ["ok 1<2", "bad"] }] },
  { id: "where-clause-switch", area: "Swift", title: "switch with where and tuple patterns",
    code: V(`    func grade(_ p: (Int, Bool)) -> String { switch p { case (let s, true) where s >= 90: return "A*"; case (let s, _) where s >= 90: return "A"; case (_, true): return "pass+"; default: return "pass" } }\n    var body: some View { VStack { Text(grade((95, true))); Text(grade((95, false))); Text(grade((50, true))) } }`),
    checks: [{ order: ["A*", "A", "pass+"] }] },
  { id: "string-index-ops", area: "Swift", title: "String.Index arithmetic: first word",
    code: V(`    var body: some View { let s = "Hello world"; let i = s.firstIndex(of: " ") ?? s.endIndex; return Text(String(s[..<i])) }`),
    checks: [{ see: ["Hello"] }] },
  { id: "stride-by", area: "Swift", title: "stride(from:to:by:) in ForEach",
    code: V(`    var body: some View { VStack { ForEach(Array(stride(from: 0, to: 10, by: 3)), id: \\.self) { Text("\\($0)") } } }`),
    checks: [{ order: ["0", "3", "6", "9"] }] },
  { id: "closure-capture-list", area: "Swift", title: "a closure with a capture list",
    code: V(`    var body: some View { var n = 1; let f = { [n] in "captured \\(n)" }; n = 5; return Text(f() + " now \\(n)") }`),
    checks: [{ see: ["captured 1 now 5"] }] },
  { id: "optional-map-flatmap", area: "Swift", title: "Optional.map and flatMap with Int(_:)",
    code: V(`    let s: String? = "7"\n    var body: some View { Text("v=\\(s.flatMap { Int($0) }.map { $0 * 2 } ?? 0)") }`),
    checks: [{ see: ["v=14"] }] },
  { id: "enum-associated-computed", area: "Swift", title: "a computed property switching associated values",
    code: V(`    let shapes: [Shape2] = [.circle(r: 1), .rect(w: 2, h: 3)]\n    var body: some View { VStack { ForEach(shapes.indices, id: \\.self) { Text(String(format: "%.1f", shapes[$0].area)) } } }`, `enum Shape2 { case circle(r: Double), rect(w: Double, h: Double)\n    var area: Double { switch self { case .circle(let r): return .pi * r * r; case let .rect(w, h): return w * h } } }`),
    checks: [{ order: ["3.1", "6.0"] }] },
];
