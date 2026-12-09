// A tenth set of reference cases: what a real multi-file app leans on, found by importing a 35-file Xcode-style
// project (e2e/fixtures/StudyPlanner): extensions on SwiftUI types, Scanner, and the patterns its screens use.
// Same rules as cases.js: each expectation is documented SwiftUI (or Swift) behaviour, not how ViewLab draws it.

const V = (body, extra = "") => `import SwiftUI\n${extra}\nstruct ContentView: View {\n${body}\n}\n`;

const HEX = `extension Color {
    init(hex: String) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        var value: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&value)
        let r = Double((value >> 16) & 0xFF) / 255
        let g = Double((value >> 8) & 0xFF) / 255
        let b = Double(value & 0xFF) / 255
        self.init(red: r, green: g, blue: b)
    }
}`;

/** @type {{ id: string, area: string, title: string, code: string, checks: any[] }[]} */
export const ROUND10 = [
  { id: "color-ext-hex-init", area: "Extensions", title: "extension Color { init(hex:) } with Scanner",
    code: V(`    var body: some View { Text("Brand").foregroundStyle(Color(hex: "#3366CC")) }`, HEX),
    checks: [{ color: { of: "Brand", is: "rgb(51, 102, 204)" } }] },
  { id: "color-ext-hex-stored", area: "Extensions", title: "a Color(hex:) kept in a model's computed property",
    code: V(`    let c = Course(hex: "CC6633")\n    var body: some View { Text("Tint").foregroundStyle(c.tint) }`, HEX + `\nstruct Course { var hex: String; var tint: Color { Color(hex: hex) } }`),
    checks: [{ color: { of: "Tint", is: "rgb(204, 102, 51)" } }] },
  { id: "color-ext-static", area: "Extensions", title: "extension Color { static let brand }",
    code: V(`    var body: some View { VStack { Text("A").foregroundStyle(Color.brand); Text("B").foregroundColor(.brand) } }`, `extension Color { static let brand = Color(red: 0, green: 0.5, blue: 0) }`),
    checks: [{ color: { of: "A", is: "rgb(0, 128, 0)" } }, { color: { of: "B", is: "rgb(0, 128, 0)" } }] },
  { id: "shapestyle-ext-static", area: "Extensions", title: "extension ShapeStyle where Self == Color { static var … }",
    code: V(`    var body: some View { Text("Warm").foregroundStyle(.warm) }`, `extension ShapeStyle where Self == Color { static var warm: Color { Color(red: 1, green: 0.5, blue: 0) } }`),
    checks: [{ color: { of: "Warm", is: "rgb(255, 128, 0)" } }] },
  { id: "font-ext-static", area: "Extensions", title: "extension Font { static let … }",
    code: V(`    var body: some View { Text("Big").font(.hero) }`, `extension Font { static let hero = Font.system(size: 40, weight: .bold) }`),
    checks: [{ see: ["Big"] }, { unsupportedNone: true }] },
  { id: "scanner-int", area: "Swift", title: "Scanner(string:).scanInt()",
    code: V(`    var body: some View { Text("n=\\(Scanner(string: "42 apples").scanInt() ?? 0)") }`),
    checks: [{ see: ["n=42"] }] },
  { id: "string-localized-contains", area: "Swift", title: "localizedCaseInsensitiveContains in a search filter",
    code: V(`    let names = ["Linear Algebra", "Physics", "Data Structures"]\n    var body: some View { VStack { ForEach(names.filter { $0.localizedCaseInsensitiveContains("ALG") }, id: \\.self) { Text($0) } } }`),
    checks: [{ see: ["Linear Algebra"] }, { notSee: ["Physics", "Data Structures"] }] },
  { id: "string-localized-standard-contains", area: "Swift", title: "localizedStandardContains ignores accents",
    code: V(`    var body: some View { Text("Café".localizedStandardContains("cafe") ? "match" : "none") }`),
    checks: [{ see: ["match"] }] },
  { id: "tab-reselect-pops", area: "Navigation", title: "tapping the selected tab again goes back to its first page",
    code: V(`    var body: some View {\n        TabView {\n            NavigationStack { List { NavigationLink("Physics") { Text("Physics page") } }.navigationTitle("Courses") }\n                .tabItem { Label("Courses", systemImage: "books.vertical") }\n            Text("Other").tabItem { Label("Other", systemImage: "star") }\n        }\n    }`),
    checks: [{ tap: "Physics" }, { wait: 400 }, { see: ["Physics page"] }, { tapLast: "Courses" }, { wait: 500 }, { notSee: ["Physics page"] }] },
  { id: "app-env-store-tabs", area: "Composition", title: "an @Observable store from the App, read by every tab",
    code: `import SwiftUI\nimport Observation\n@Observable final class Store { var items = ["a", "b", "c"]; var pending: [String] { items.filter { $0 != "b" } } }\n@main\nstruct DemoApp: App {\n    @State private var store = Store()\n    var body: some Scene { WindowGroup { ContentView().environment(store) } }\n}\nstruct ContentView: View {\n    var body: some View { TabView { First().tabItem { Label("One", systemImage: "1.circle") }; Second().tabItem { Label("Two", systemImage: "2.circle") } } }\n}\nstruct First: View { @Environment(Store.self) private var store; var body: some View { Text("Pending \\(store.pending.count)") } }\nstruct Second: View { @Environment(Store.self) private var store; var body: some View { Button("Add") { store.items.append("d") } } }\n`,
    checks: [{ see: ["Pending 2"] }, { tapLast: "Two" }, { tap: "Add" }, { tapLast: "One" }, { see: ["Pending 3"] }] },
];
