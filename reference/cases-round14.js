// A fourteenth set of reference cases: waits inside every kind of loop, property wrappers' _name and $name,
// and more of what app screens and models do.
// Same rules as cases.js: each expectation is documented SwiftUI (or Swift) behaviour, not how ViewLab draws it.

const V = (body, extra = "") => `import SwiftUI\n${extra}\nstruct ContentView: View {\n${body}\n}\n`;

const LOGGED = `@propertyWrapper struct Logged {
    private(set) var history: [Int] = []
    private var value: Int
    init(wrappedValue: Int) { value = wrappedValue }
    var wrappedValue: Int { get { value } set { history.append(newValue); value = newValue } }
    var projectedValue: [Int] { history }
}`;

/** @type {{ id: string, area: string, title: string, code: string, checks: any[] }[]} */
export const ROUND14 = [
  // ---------------------------------------------------------------- Waits in loops
  { id: "sleep-for-in-steps", area: "Async", title: "a for-in loop that waits each step runs the steps, then what follows the loop",
    code: V(`    @State private var shown = ""\n    var body: some View { Text("seen \\(shown)").task { for c in ["a", "b", "c"] { try? await Task.sleep(for: .milliseconds(300)); shown += c }; shown += "!" } }`),
    checks: [{ wait: 1400 }, { see: ["seen abc!"] }] },
  { id: "sleep-for-range-break", area: "Async", title: "break out of a waiting for-in loop",
    code: V(`    @State private var n = 0\n    var body: some View { Text("n \\(n)").task { for i in 1...10 { if i > 3 { break }; try? await Task.sleep(for: .milliseconds(60)); n = i } } }`),
    checks: [{ wait: 900 }, { see: ["n 3"] }] },
  { id: "sleep-repeat-while", area: "Async", title: "repeat-while with a wait",
    code: V(`    @State private var k = 0\n    var body: some View { Text("k \\(k)").task { repeat { try? await Task.sleep(for: .milliseconds(60)); k += 1 } while k < 4 } }`),
    checks: [{ wait: 900 }, { see: ["k 4"] }] },
  { id: "sleep-nested-loops", area: "Async", title: "nested waiting loops run every pair in order",
    code: V(`    @State private var log = ""\n    var body: some View { Text("log \\(log)").task { for a in 1...2 { for b in ["x", "y"] { try? await Task.sleep(for: .milliseconds(40)); log += "\\(a)\\(b)" } } } }`),
    checks: [{ wait: 900 }, { see: ["log 1x1y2x2y"] }] },
  { id: "sleep-progress-bar", area: "Async", title: "a ProgressView filled by a waiting loop",
    code: V(`    @State private var p = 0.0\n    var body: some View { VStack { ProgressView(value: p); Text(p >= 1 ? "Complete" : "Loading") }.task { while p < 1 { try? await Task.sleep(for: .milliseconds(50)); p += 0.25 } } }`),
    checks: [{ wait: 900 }, { see: ["Complete"] }] },

  // ---------------------------------------------------------------- Property wrappers
  { id: "wrapper-projected-dollar", area: "Swift", title: "a property wrapper's $name is its projectedValue",
    code: V(`    var body: some View { var s = Score(); s.points = 3; s.points = 8; return Text("history \\(s.$points.map(String.init).joined(separator: ","))") }`, LOGGED + `\nstruct Score { @Logged var points = 0 }`),
    checks: [{ see: ["history 3,8"] }] },
  { id: "wrapper-underscore", area: "Swift", title: "_name inside the type is the wrapper itself",
    code: V(`    var body: some View { var s = Score(); s.points = 5; return Text(s.summary) }`, LOGGED + `\nstruct Score { @Logged var points = 0; var summary: String { "\\(points) after \\(_points.projectedValue.count) change" } }`),
    checks: [{ see: ["5 after 1 change"] }] },
  { id: "wrapper-trimmed-string", area: "Swift", title: "a String property wrapper (Trimmed)",
    code: V(`    var body: some View { var f = Form2(); f.name = "  Ann  "; return Text("[\\(f.name)]") }`, `@propertyWrapper struct Trimmed { private var v = ""; var wrappedValue: String { get { v } set { v = newValue.trimmingCharacters(in: .whitespaces) } }; init(wrappedValue: String) { self.wrappedValue = wrappedValue } }\nstruct Form2 { @Trimmed var name = "" }`),
    checks: [{ see: ["[Ann]"] }] },
  { id: "wrapper-in-class", area: "Swift", title: "a property wrapper on a class property",
    code: V(`    let p = Player()\n    var body: some View { p.hp = -20; return Text("hp \\(p.hp)") }`, `@propertyWrapper struct NonNegative { private var v = 0; var wrappedValue: Int { get { v } set { v = max(0, newValue) } }; init(wrappedValue: Int) { v = max(0, wrappedValue) } }\nfinal class Player { @NonNegative var hp = 100 }`),
    checks: [{ see: ["hp 0"] }] },

  // ---------------------------------------------------------------- Screens
  { id: "onboarding-pages", area: "Screens", title: "onboarding with Next and Get Started",
    code: V(`    @State private var page = 0\n    let titles = ["Welcome", "Plan", "Ready"]\n    var body: some View { VStack { Text(titles[page]).font(.largeTitle); if page < titles.count - 1 { Button("Next") { page += 1 } } else { Button("Get Started") {} } } }`),
    checks: [{ tap: "Next" }, { tap: "Next" }, { see: ["Ready", "Get Started"] }, { notSee: ["Next"] }] },
  { id: "settings-sections-toggles", area: "Screens", title: "settings with dependent toggles",
    code: V(`    @State private var notify = false\n    @State private var sound = true\n    var body: some View { Form { Toggle("Notifications", isOn: $notify); if notify { Toggle("Sound", isOn: $sound) } } }`),
    checks: [{ notSee: ["Sound"] }, { toggle: "Notifications" }, { see: ["Sound"] }] },
  { id: "rating-stars", area: "Screens", title: "a tappable star rating",
    code: V(`    @State private var rating = 2\n    var body: some View { VStack { HStack { ForEach(1...5, id: \\.self) { i in Image(systemName: i <= rating ? "star.fill" : "star").onTapGesture { rating = i } } }; Text("\\(rating) of 5") } }`),
    checks: [{ see: ["2 of 5"] }] },
  { id: "master-detail-edit-back", area: "Screens", title: "edit on a pushed page, the list updates on return",
    code: V(`    @State private var notes = [Note(text: "Milk")]\n    var body: some View { NavigationStack { List($notes) { $n in NavigationLink(n.text) { TextField("Text", text: $n.text) } } } }`, `struct Note: Identifiable { let id = UUID(); var text: String }`),
    checks: [{ tap: "Milk" }, { wait: 400 }, { type: { into: "Text", text: "Eggs" } }, { back: true }, { wait: 400 }, { see: ["Eggs"] }] },
  { id: "badge-count-tab", area: "Screens", title: "a tab badge that follows state",
    code: V(`    @State private var unread = 3\n    var body: some View { TabView { Button("Read one") { unread -= 1 }.tabItem { Label("Inbox", systemImage: "tray") }.badge(unread) } }`),
    checks: [{ tap: "Read one" }, { see: ["2"] }] },

  // ---------------------------------------------------------------- Models and Swift
  { id: "enum-caseiterable-next", area: "Models", title: "cycling through CaseIterable cases",
    code: V(`    @State private var s = Season.spring\n    var body: some View { Button(s.rawValue) { s = s.next } }`, `enum Season: String, CaseIterable { case spring, summer, autumn, winter\n    var next: Season { let all = Self.allCases; return all[(all.firstIndex(of: self)! + 1) % all.count] } }`),
    checks: [{ tap: "spring" }, { tap: "summer" }, { see: ["autumn"] }] },
  { id: "struct-equatable-contains", area: "Models", title: "contains on an array of Equatable structs",
    code: V(`    let tags = [Tag(name: "a"), Tag(name: "b")]\n    var body: some View { Text(tags.contains(Tag(name: "b")) ? "has b" : "no b") }`, `struct Tag: Equatable { let name: String }`),
    checks: [{ see: ["has b"] }] },
  { id: "hashable-set-of-structs", area: "Models", title: "a Set of Hashable structs removes duplicates",
    code: V(`    var body: some View { Text("unique \\(Set([Pt(x: 1), Pt(x: 1), Pt(x: 2)]).count)") }`, `struct Pt: Hashable { let x: Int }`),
    checks: [{ see: ["unique 2"] }] },
  { id: "dictionary-mapvalues-sorted", area: "Models", title: "a dictionary's totals sorted by value",
    code: V(`    let spend = ["food": [5, 7], "bus": [2], "books": [20]]\n    var body: some View { VStack { ForEach(spend.mapValues { $0.reduce(0, +) }.sorted { $0.value > $1.value }, id: \\.key) { Text("\\($0.key) \\($0.value)") } } }`),
    checks: [{ order: ["books 20", "food 12", "bus 2"] }] },
  { id: "string-split-words-count", area: "Swift", title: "word count with split(separator:)",
    code: V(`    var body: some View { Text("words \\("the quick  brown fox".split(separator: " ").count)") }`),
    checks: [{ see: ["words 4"] }] },
  { id: "int-random-in-range", area: "Swift", title: "Int.random(in:) stays inside its range",
    code: V(`    var body: some View { let r = Int.random(in: 5...5); return Text("r \\(r)") }`),
    checks: [{ see: ["r 5"] }] },
  { id: "optional-chaining-method", area: "Swift", title: "optional chaining through a method call",
    code: V(`    let names: [String] = []\n    var body: some View { Text(names.first?.uppercased() ?? "empty") }`),
    checks: [{ see: ["empty"] }] },
  { id: "tuple-return-destructure", area: "Swift", title: "a function returning a named tuple, destructured",
    code: V(`    func stats(_ xs: [Int]) -> (min: Int, max: Int) { (xs.min()!, xs.max()!) }\n    var body: some View { let (lo, hi) = stats([4, 1, 9]); return Text("\\(lo)-\\(hi) \\(stats([2, 3]).max)") }`),
    checks: [{ see: ["1-9 3"] }] },
];
