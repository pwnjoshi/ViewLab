// Session 5: Lists, observation and environment. Format reference: see learn/README.md and s1.js.
const S = String.raw;

export default {
  id: "s5", n: 5, minutes: 40,
  title: "Lists, observation and environment",
  covers: "List, DisclosureGroup, OutlineGroup, @Observable, @Bindable, @Environment",
  summary: "Scrolling lists with sections, editing, swipe actions and search; tree data; and how iOS 17's Observation framework shares a model between views, compared with the older ObservableObject API that exams still ask about.",
  goals: [
    "Build static and dynamic Lists from Identifiable data, with sections and list styles",
    "Add delete, move, swipe actions, search and pull to refresh",
    "Show tree data with DisclosureGroup, OutlineGroup and `List(children:)`",
    "Share a model with @Observable, @State, @Bindable and @Environment",
    "Compare Observation with ObservableObject, @StateObject, @ObservedObject and @EnvironmentObject",
  ],
  sections: [
    { id: "lists", title: "List basics", blocks: [
      { p: "`List` shows rows in a scrolling, system-styled table. It loads rows lazily, so it handles thousands of items. Rows can be **static** (written out) or **dynamic** (built from a collection)." },
      { code: S`
// Static rows
List {
    Text("Wi-Fi")
    Text("Bluetooth")
    Label("Battery", systemImage: "battery.100")
}

// Dynamic rows from Identifiable data
struct Student: Identifiable {
    let id = UUID()
    var name: String
}

List(students) { student in
    Text(student.name)
}

// Values without an id: use the value itself as the id
List(["Asha", "Ravi", "Meera"], id: \.self) { name in
    Text(name)
}`, caption: "Dynamic rows need a stable, unique identity for each element." },
      { p: "SwiftUI must know **which row is which** to animate inserts and deletes and keep state attached to the right row. It gets that from `Identifiable` (a property called `id`) or from an explicit `id:` key path." },
      { run: S`
struct Student: Identifiable {
    let id: Int
    var name: String
}

let students = [
    Student(id: 1, name: "Asha"),
    Student(id: 2, name: "Ravi"),
    Student(id: 3, name: "Asha"),     // same name, different student
]
print(students.map { $0.id })

let names = students.map { $0.name }
print(names.count, Set(names).count)  // with id: \.self two rows share an id`, out: "[1, 2, 3]\n3 2" },
      { trap: "`id: \\.self` is only safe when every value is **unique** and never changes. Duplicate names give two rows the same identity: rows can show the wrong data or animate oddly. Use an `Identifiable` struct with a real `id` instead." },
      { h: "Sections, ForEach and list styles" },
      { code: S`
List {
    Section("Toppers") {
        ForEach(toppers) { student in
            Text(student.name)
        }
    }
    Section {
        ForEach(others) { student in
            Text(student.name)
        }
    } header: {
        Text("Others")
    } footer: {
        Text("\(others.count) students")
    }
}
.listStyle(.insetGrouped)`, caption: "Use `ForEach` inside a List to mix sections, static rows and dynamic rows." },
      { table: [["List style", "Looks like"],
        ["`.automatic`", "The default: the system picks a style for the context"],
        ["`.plain`", "Edge-to-edge rows, no grouped background"],
        ["`.grouped`", "Grey background, sections as full-width blocks"],
        ["`.insetGrouped`", "Rounded section cards with margins: the Settings look"],
        ["`.inset`", "Plain rows with side margins"],
        ["`.sidebar`", "Collapsible sections, for a sidebar in a split view"]] },
      { table: [["", "`List(items) { }`", "`ForEach(items) { }`"],
        ["What it is", "A scrolling container with rows", "A view builder that repeats content; no scrolling or style"],
        ["Mix static and dynamic rows", "No (use `List { ForEach }`)", "Yes, inside a List, VStack or Section"],
        ["`onDelete` / `onMove`", "Not available", "Available"]] },
      { trap: "`ForEach` is **not a loop**. It is a view that produces one view per element. You can't `break` out of it or use it in a function that isn't building views." },
      { h: "Trap: an id key path that isn't unique" },
      { code: S`
struct Club {
    var name: String
    var members: Int
}

let clubs = [
    Club(name: "Chess", members: 12),
    Club(name: "Robotics", members: 30),
    Club(name: "Chess", members: 5),      // a second club with the same name
]

List(clubs, id: \.name) { club in          // two rows claim the id "Chess"
    Text("\(club.name): \(club.members)")
}`, caption: "Compiles fine. The bug only shows when names repeat." },
      { p: "`id: \\.name` promises SwiftUI that no two clubs share a name. The compiler can't check that promise. With a duplicate, SwiftUI may show the wrong row's data, drop a row, animate the wrong row on delete, or log a warning about duplicate IDs, and the effect can differ between runs and iOS versions. Choose an id that is unique **by construction** (a `UUID` or a database key), not one that is unique only in today's data." },
    ] },

    { id: "editing", title: "Delete, move and swipe actions", blocks: [
      { p: "`onDelete` and `onMove` are modifiers on **ForEach**, not on List. SwiftUI hands you the row positions; you change the array, and the List updates." },
      { code: S`
struct ShoppingView: View {
    @State private var items = ["Milk", "Bread", "Eggs", "Rice"]

    var body: some View {
        NavigationStack {
            List {
                ForEach(items, id: \.self) { item in
                    Text(item)
                }
                .onDelete { offsets in
                    items.remove(atOffsets: offsets)          // swipe left, or edit mode
                }
                .onMove { source, destination in
                    items.move(fromOffsets: source, toOffset: destination)
                }
            }
            .navigationTitle("Shopping")
            .toolbar { EditButton() }                         // toggles edit mode
        }
    }
}`, caption: "`offsets` and `source` are `IndexSet`s: several rows can be deleted or moved at once." },
      { list: [
        "`onDelete` alone gives swipe-to-delete. With `EditButton`, edit mode also shows red delete buttons.",
        "`onMove` shows drag handles in edit mode.",
        "`remove(atOffsets:)` and `move(fromOffsets:toOffset:)` are array helpers that come with SwiftUI.",
      ] },
      { p: "In plain Swift (no `IndexSet`), deleting several positions has one classic bug: removing from the front shifts every later index. Remove from the **highest** index down:" },
      { run: S`
func removeWrong(_ items: [String], at offsets: [Int]) -> [String] {
    var result = items
    for i in offsets.sorted() { result.remove(at: i) }      // ascending: indexes shift
    return result
}

func remove(_ items: [String], at offsets: [Int]) -> [String] {
    var result = items
    for i in offsets.sorted(by: >) { result.remove(at: i) } // descending: safe
    return result
}

let list = ["A", "B", "C", "D"]
print(removeWrong(list, at: [1, 2]))
print(remove(list, at: [1, 2]))`, out: `["A", "C"]\n["A", "D"]` },
      { p: "`toOffset` in `onMove` is the position in the **original** array that the moved rows go in front of. Moving the first row to the end gives `toOffset` = `count`, not `count - 1`. This model behaves the same way:" },
      { run: S`
func move(_ items: [String], from offsets: [Int], to destination: Int) -> [String] {
    let moving = offsets.sorted().map { items[$0] }
    var rest: [String] = []
    for (i, item) in items.enumerated() where !offsets.contains(i) {
        rest.append(item)
    }
    let insertAt = destination - offsets.filter { $0 < destination }.count
    for (k, item) in moving.enumerated() {
        rest.insert(item, at: insertAt + k)
    }
    return rest
}

let list = ["A", "B", "C", "D"]
print(move(list, from: [0], to: 2))
print(move(list, from: [0], to: 4))
print(move(list, from: [3], to: 0))`, out: `["B", "A", "C", "D"]\n["B", "C", "D", "A"]\n["D", "A", "B", "C"]` },
      { h: "Swipe actions" },
      { code: S`
ForEach(tasks) { task in
    Text(task.title)
        .swipeActions(edge: .trailing, allowsFullSwipe: true) {
            Button(role: .destructive) {
                delete(task)
            } label: {
                Label("Delete", systemImage: "trash")
            }
            Button {
                pin(task)
            } label: {
                Label("Pin", systemImage: "pin")
            }
            .tint(.orange)
        }
        .swipeActions(edge: .leading) {
            Button("Done") { complete(task) }
                .tint(.green)
        }
}`, caption: "The first button is the full-swipe action. `.tint` colours a button." },
      { trap: "Once a row has `.swipeActions`, SwiftUI stops adding the automatic delete swipe from `onDelete`. Add your own destructive button inside `swipeActions`." },
      { predict: S`
struct Chore {
    var title: String
    var done = false
}
var tasks = [Chore(title: "Read"), Chore(title: "Code")]
for var task in tasks {
    task.done = true
}
print(tasks.map { $0.done })`, out: "[false, false]", options: ["[false, false]", "[true, true]", "[true, false]", "Compile error"] },
      { p: "Structs are copied: `task` is a copy, so the array never changes. Change the array element itself, found by its id. (In SwiftUI, `ForEach($tasks) { $task in Toggle(task.title, isOn: $task.done) }` gives each row a binding to the real element.)" },
      { run: S`
struct Chore {
    let id: Int
    var title: String
    var done = false
}
var tasks = [Chore(id: 1, title: "Read"), Chore(id: 2, title: "Code")]

func toggle(id: Int) {
    if let i = tasks.firstIndex(where: { $0.id == id }) {
        tasks[i].done.toggle()
    }
}
toggle(id: 2)
print(tasks.map { $0.done })`, out: "[false, true]" },
    ] },

    { id: "search", title: "Search and refresh", blocks: [
      { p: "`.searchable(text:)` adds a search field (in the navigation bar when inside a `NavigationStack`). It only gives you the text. **You** filter the data, usually with a computed property." },
      { code: S`
struct StudentListView: View {
    let names = ["Asha", "Ravi", "Meera", "Kabir", "Ananya"]
    @State private var query = ""

    private var results: [String] {
        if query.isEmpty { return names }
        return names.filter { $0.localizedCaseInsensitiveContains(query) }
    }

    var body: some View {
        NavigationStack {
            List(results, id: \.self) { name in
                Text(name)
            }
            .navigationTitle("Students")
            .searchable(text: $query, prompt: "Search names")
            .overlay {
                if results.isEmpty {
                    ContentUnavailableView.search(text: query)   // iOS 17
                }
            }
        }
    }
}` },
      { run: S`
func filtered(_ items: [String], by query: String) -> [String] {
    if query.isEmpty { return items }
    let q = query.lowercased()
    return items.filter { $0.lowercased().contains(q) }
}

let fruits = ["Apple", "Mango", "Banana", "Grapes"]
print(filtered(fruits, by: ""))
print(filtered(fruits, by: "AN"))
print(filtered(fruits, by: "z"))`, out: `["Apple", "Mango", "Banana", "Grapes"]\n["Mango", "Banana"]\n[]` },
      { tip: "Keep the full array as the source of truth and filter in a computed property. Never overwrite the array with the filtered result, or clearing the search can't bring the rows back." },
      { trap: "With search active, the row positions in `onDelete` refer to the **filtered** array, not the full one. Map them to items first (`offsets.map { results[$0] }`) and delete by id." },
      { p: "`.refreshable { await store.reload() }` adds pull-to-refresh. SwiftUI shows the spinner until the async closure finishes." },
    ] },

    { id: "trees", title: "DisclosureGroup, OutlineGroup and tree data", blocks: [
      { p: "`DisclosureGroup` shows a label with an arrow that expands or collapses its content. Pass `isExpanded:` a binding to control it from code." },
      { code: S`
struct AdvancedSettings: View {
    @State private var showAdvanced = false
    @State private var debugMode = false
    @State private var betaFeatures = false

    var body: some View {
        Form {
            DisclosureGroup("Advanced", isExpanded: $showAdvanced) {
                Toggle("Debug mode", isOn: $debugMode)
                Toggle("Beta features", isOn: $betaFeatures)
            }
            Button(showAdvanced ? "Collapse" : "Expand") {
                withAnimation { showAdvanced.toggle() }
            }
        }
    }
}` },
      { p: "**Tree data** (folders inside folders) needs a type that contains an optional array of itself. `OutlineGroup` and `List(_:children:)` walk it for you and nest DisclosureGroups as deep as the data goes." },
      { code: S`
struct FileItem: Identifiable {
    let id = UUID()
    let name: String
    var children: [FileItem]? = nil       // nil = file, [] = empty folder
}

// 1. A List that shows the whole tree
List(items, children: \.children) { item in
    Label(item.name, systemImage: item.children == nil ? "doc" : "folder")
}

// 2. OutlineGroup inside a List, so it can sit in a Section
List {
    Section("My files") {
        OutlineGroup(items, children: \.children) { item in
            Text(item.name)
        }
    }
}`, caption: "The `children` key path must point to an optional array of the same type." },
      { trap: "`children` must be **optional**: `[FileItem]?`. `nil` means 'leaf: no arrow'. An empty array `[]` means 'folder with nothing inside' and still shows an arrow. A non-optional `[FileItem]` doesn't match the initializer." },
      { p: "Tree code is recursive: a function calls itself for each child. That is how OutlineGroup works, and how you count or measure a tree:" },
      { run: S`
struct Node {
    let name: String
    var children: [Node]? = nil
}

let root = Node(name: "Documents", children: [
    Node(name: "Swift", children: [
        Node(name: "Lab1.swift"),
        Node(name: "Lab2.swift"),
    ]),
    Node(name: "Empty", children: []),
    Node(name: "Resume.pdf"),
])

func depth(_ node: Node) -> Int {
    1 + (node.children ?? []).map { depth($0) }.reduce(0) { max($0, $1) }
}

func fileCount(_ node: Node) -> Int {
    guard let children = node.children else { return 1 }   // a file
    return children.map { fileCount($0) }.reduce(0, +)
}

func show(_ node: Node, level: Int = 0) {
    let mark = node.children == nil ? "-" : "+"
    print(String(repeating: "  ", count: level) + mark + " " + node.name)
    for child in node.children ?? [] {
        show(child, level: level + 1)
    }
}

show(root)
print("depth:", depth(root), "files:", fileCount(root))`, out: "+ Documents\n  + Swift\n    - Lab1.swift\n    - Lab2.swift\n  + Empty\n  - Resume.pdf\ndepth: 3 files: 3" },
      { tip: "A struct can contain an **array** of its own type (the array stores its elements separately). It can't contain a plain optional of its own type, `var parent: Node?`, because the struct would have infinite size." },
      { h: "One expansion state per row" },
      { p: "A list of DisclosureGroups, one per row, needs **one open/closed flag per row**. A single `@State` Bool shared by every row means every row reads and writes the same value." },
      { code: S`
struct Topic: Identifiable {
    let id: Int
    let title: String
    let notes: [String]
}

struct TopicList: View {
    let topics: [Topic]
    @State private var isExpanded = false          // ONE flag for ALL rows

    var body: some View {
        List(topics) { topic in
            DisclosureGroup(topic.title, isExpanded: $isExpanded) {
                ForEach(topic.notes, id: \.self) { Text($0) }
            }
        }
    }
}`, caption: "Bug: tapping any row opens (or closes) every row." },
      { reveal: "The user taps the arrow on the second topic only. What happens to the other rows?", answer: "They all open too. Every DisclosureGroup is bound to the same `isExpanded`, so tapping one sets the shared Bool to true and every row redraws expanded. Tapping any row again closes all of them." },
      { p: "**Fix:** store *which* rows are open. A `Set` of ids allows any number of open rows. Each row gets its own `Binding` built with `Binding(get:set:)`: the getter asks whether this row's id is in the set, the setter inserts or removes it." },
      { code: S`
struct TopicList: View {
    let topics: [Topic]
    @State private var openIDs: Set<Topic.ID> = []

    var body: some View {
        List(topics) { topic in
            DisclosureGroup(topic.title, isExpanded: isOpen(topic.id)) {
                ForEach(topic.notes, id: \.self) { Text($0) }
            }
        }
    }

    // A Binding<Bool> for one row, backed by the shared Set
    private func isOpen(_ id: Topic.ID) -> Binding<Bool> {
        Binding(
            get: { openIDs.contains(id) },
            set: { open in
                if open { openIDs.insert(id) } else { openIDs.remove(id) }
            }
        )
    }
}`, caption: "Many rows open at once: Set<ID> plus a custom Binding." },
      { p: "**Accordion** (only one open at a time): store a single optional id. Opening a row replaces the id, which closes whichever row was open before. `nil` means all closed." },
      { code: S`
struct TopicAccordion: View {
    let topics: [Topic]
    @State private var openID: Topic.ID? = nil

    var body: some View {
        List(topics) { topic in
            DisclosureGroup(
                topic.title,
                isExpanded: Binding(
                    get: { openID == topic.id },
                    set: { open in openID = open ? topic.id : nil }
                )
            ) {
                ForEach(topic.notes, id: \.self) { Text($0) }
            }
        }
    }
}`, caption: "One open row: ID? plus a custom Binding." },
      { p: "The logic behind both bindings is plain Swift, so you can test it in the Playground:" },
      { run: S`
var openIDs: Set<Int> = []
func setOpen(_ id: Int, _ open: Bool) {
    if open { openIDs.insert(id) } else { openIDs.remove(id) }
}
setOpen(2, true)
setOpen(3, true)
setOpen(2, false)
print("set:", openIDs.sorted())

var openID: Int? = nil
func setAccordion(_ id: Int, _ open: Bool) {
    openID = open ? id : nil
}
setAccordion(2, true)
setAccordion(3, true)        // opening 3 closes 2
print("accordion:", openID ?? -1, openID == 2)`, out: "set: [3]\naccordion: 3 false" },
      { tip: "The accordion setter `openID = open ? topic.id : nil` is called with `false` only for the row being **closed**. It never runs for the other rows, so it can't close a row that isn't the open one by mistake." },
    ] },

    { id: "observable", title: "Observation: @Observable, @State, @Bindable", blocks: [
      { p: "@State is perfect for small values owned by one view. When **several screens** share the same data (a task list, a cart, a user profile), put it in a **model class** and share that one object. Classes are reference types: every view holding it sees the same instance." },
      { run: S`
final class Counter {
    var value = 0
}
let owner = Counter()
let child = owner            // same object, two references
child.value += 5
print(owner.value, owner === child)

struct CounterValue {
    var value = 0
}
let a = CounterValue()
var b = a                    // a copy
b.value += 5
print(a.value, b.value)`, out: "5 true\n0 5" },
      { p: "iOS 17's **Observation** framework makes a class observable with one macro: `@Observable`. SwiftUI then tracks which properties each `body` **reads** and redraws only the views that read a property that changed." },
      { code: S`
import SwiftUI

@Observable
final class Profile {
    var name = "Asha"
    var score = 0
    @ObservationIgnored var cache: [String] = []   // not tracked
}

struct ProfileScreen: View {
    @State private var profile = Profile()        // this view creates and owns it

    var body: some View {
        VStack(spacing: 16) {
            ScoreCard(profile: profile)            // pass it as a plain property
            NameEditor(profile: profile)
        }
        .padding()
    }
}

struct ScoreCard: View {
    let profile: Profile                           // no wrapper needed to read or call methods

    var body: some View {
        VStack {
            Text("\(profile.name): \(profile.score)")
            Button("Add point") { profile.score += 1 }   // fine: it's a class
        }
    }
}

struct NameEditor: View {
    @Bindable var profile: Profile                 // needed only for $ bindings

    var body: some View {
        TextField("Name", text: $profile.name)
    }
}`, caption: "Own with @State, pass as a plain property, use @Bindable when a control needs a binding." },
      { list: [
        "`@Observable` works on **classes** only. All stored properties are tracked unless marked `@ObservationIgnored`.",
        "The view that **creates** the model stores it in `@State`, so it is created once and survives redraws.",
        "Child views take it as a plain `let` or `var`. Reading `profile.score` in `body` is enough for SwiftUI to watch it.",
        "`@Bindable` gives `$profile.name`, a `Binding<String>` for a TextField or Toggle. Without it, `$profile` doesn't exist.",
      ] },
      { fails: S`
struct Profile {
    var name = "Asha"
}
let profile = Profile()
profile.name = "Ravi"`, why: "A struct held in a `let` can't change. A class instance can, even through a `let`, because `let` only fixes **which object** the name refers to. That is why `ScoreCard` can write `profile.score += 1` with a plain `let`." },
      { trap: "`@State private var profile = Profile()` in the owner is right. Writing `let profile = Profile()` (no @State) in a view that creates it means a **new** Profile every time the view struct is recreated, losing the data." },
      { h: "@ObservationIgnored" },
      { p: "Every stored property of an `@Observable` class is tracked. Mark a property `@ObservationIgnored` when changing it should **never** redraw a view: a cache, a formatter, a counter used only for logging, a reference to a service. Views can still read it; they just aren't told when it changes." },
      { code: S`
@Observable
final class Inbox {
    var messages: [String] = []                    // tracked: drives the list
    var unreadCount = 0                            // tracked: drives a badge
    @ObservationIgnored var fetchCount = 0         // bookkeeping only
    @ObservationIgnored private var lastError: String?

    func refresh() {
        fetchCount += 1                            // no view redraws for this
        messages.append("Message \(fetchCount)")   // this one redraws the list
    }
}` },
      { reveal: "A view shows `Text(\"Fetched \\(inbox.fetchCount) times\")`. Tapping a button calls `inbox.fetchCount += 1` and nothing else. Does the number on screen change?", answer: "No. `fetchCount` is `@ObservationIgnored`, so the write isn't reported and the Text keeps the old number. It only catches up when the view redraws for some other reason, such as a change to a tracked property it also reads. That stale-UI effect is exactly why you ignore only properties no view should display." },
      { h: "Wrappers that don't mix" },
      { code: S`
@Observable
final class Inbox { var messages: [String] = [] }

struct InboxScreen: View {
    @StateObject private var inbox = Inbox()   // error
    var body: some View { Text("\(inbox.messages.count)") }
}`, caption: "Compile error: @StateObject requires a type that conforms to ObservableObject." },
      { p: "`@StateObject`, `@ObservedObject` and `@EnvironmentObject` belong to the **old** `ObservableObject` world. An `@Observable` class doesn't conform to `ObservableObject`, so the compiler rejects them. Use `@State` to own it, a plain property to pass it, and `@Environment(Inbox.self)` to read it from the environment." },
      { p: "**`@Bindable` is only for `$`.** A child that reads `inbox.messages` or calls `inbox.refresh()` needs no wrapper at all: Observation tracks the read anyway. Add `@Bindable` only when you write `$inbox.something` to hand a `Binding` to a TextField, Toggle, Stepper or Picker. Adding it everywhere \"just in case\" works but tells the reader the view edits the model when it doesn't." },
    ] },

    { id: "observation-debug", title: "Seeing what redraws: _printChanges and tracking", blocks: [
      { p: "\"Which views redraw when this property changes?\" is a favourite viva question. You can watch the answer yourself with a debugging helper SwiftUI ships: `Self._printChanges()`. Call it inside `body`; each time `body` runs, it prints the view's name and what caused the redraw." },
      { code: S`
@Observable
final class Match {
    var homeGoals = 0
    var awayGoals = 0
}

struct MatchScreen: View {
    @State private var match = Match()

    var body: some View {
        let _ = Self._printChanges()          // debug only: remove before shipping
        VStack(spacing: 12) {
            HomeLabel(match: match)
            AwayLabel(match: match)
            Button("Home scores") { match.homeGoals += 1 }
        }
    }
}

struct HomeLabel: View {
    let match: Match
    var body: some View {
        let _ = Self._printChanges()
        Text("Home \(match.homeGoals)")       // reads homeGoals only
    }
}

struct AwayLabel: View {
    let match: Match
    var body: some View {
        let _ = Self._printChanges()
        Text("Away \(match.awayGoals)")       // reads awayGoals only
    }
}`, caption: "let _ = ... is how you run a statement inside a view builder." },
      { list: [
        "The leading underscore marks it as **not public API**: it is meant for debugging, may change, and shouldn't stay in shipped code.",
        "The **output format isn't documented or guaranteed**. Typical lines look like `MatchScreen: @self changed.` or mention `@dependencies`, `@identity` or a property name, but don't write exam answers or code that depend on the exact text.",
        "It prints to Xcode's console when `body` runs, so it works in the Simulator and on a device, not in a static preview screenshot.",
      ] },
      { reveal: "With the `@Observable` Match above, the user taps **Home scores** once. Which of the three bodies run again?", answer: "Only `HomeLabel`. It is the only body that read `homeGoals`. `AwayLabel` read only `awayGoals`, and `MatchScreen`'s body read neither property (it only passed the object along and wrote `homeGoals` inside a button action, and writes in actions aren't tracked reads). So only one line is printed." },
      { code: S`
final class OldMatch: ObservableObject {
    @Published var homeGoals = 0
    @Published var awayGoals = 0
}

struct OldHomeLabel: View {
    @ObservedObject var match: OldMatch
    var body: some View {
        let _ = Self._printChanges()
        Text("Home \(match.homeGoals)")
    }
}

struct OldAwayLabel: View {
    @ObservedObject var match: OldMatch
    var body: some View {
        let _ = Self._printChanges()
        Text("Away \(match.awayGoals)")
    }
}`, caption: "The same experiment with ObservableObject." },
      { reveal: "Same tap, but with `OldMatch` (ObservableObject). Which label bodies run again?", answer: "Both `OldHomeLabel` and `OldAwayLabel`. Any `@Published` change fires the object's single `objectWillChange` publisher, and every view observing the object is invalidated, whether or not it reads `homeGoals`. The parent that owns it with `@StateObject` is invalidated too. Observation tracks per property per body; ObservableObject notifies per object." },
      { reveal: "Back to the `@Observable` version. You add `Text(\"Total \\(match.homeGoals + match.awayGoals)\")` to `MatchScreen`'s body. Now which bodies run when Home scores?", answer: "`MatchScreen` and `HomeLabel`. `MatchScreen`'s body now reads both properties, so it depends on `homeGoals`. When a parent body re-runs, SwiftUI builds new `HomeLabel` and `AwayLabel` values, but it only re-runs a child's body if the child's inputs or tracked properties changed. `AwayLabel`'s input is the same object and `awayGoals` didn't change, so typically it isn't re-run. Check with `_printChanges` rather than trusting a rule of thumb." },
      { tip: "Practical rule: to make a big screen redraw less, move reads of fast-changing properties **down** into small child views. With Observation the child that reads the property is the one that redraws." },
    ] },

    { id: "environment", title: "@Environment", blocks: [
      { p: "Passing a model through five layers of views gets tedious. The **environment** is a set of values SwiftUI passes down the view tree automatically. Put a model in with `.environment(model)`; read it anywhere below with `@Environment(Model.self)`." },
      { code: S`
@main
struct ScoresApp: App {
    @State private var profile = Profile()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(profile)        // available to every view inside
        }
    }
}

struct BadgeView: View {
    @Environment(Profile.self) private var profile

    var body: some View {
        @Bindable var profile = profile      // local @Bindable for $ bindings (iOS 17)
        VStack {
            Text("Score: \(profile.score)")
            TextField("Name", text: $profile.name)
        }
    }
}

#Preview {
    BadgeView()
        .environment(Profile())              // previews need it too
}`, caption: "Reading a model that was never put in the environment crashes at runtime." },
      { trap: "`@Environment(Profile.self)` crashes if no ancestor called `.environment(profile)`, including in `#Preview`. If it may be missing, declare it optional: `@Environment(Profile.self) private var profile: Profile?`." },
      { h: "Optional environment objects" },
      { code: S`
struct SyncBadge: View {
    @Environment(Profile.self) private var profile: Profile?   // optional: nil if not injected

    var body: some View {
        if let profile {
            Text("Signed in as \(profile.name)")
        } else {
            Text("Not signed in")
        }
    }
}

#Preview("No profile") {
    SyncBadge()          // fine: shows "Not signed in" instead of crashing
}`, caption: "Declaring the property type as Profile? selects the optional form of @Environment(Type.self)." },
      { table: [["Declaration", "Not injected", "Use when"],
        ["`@Environment(Profile.self) private var profile`", "Runtime crash on first read", "The app always injects it; a crash finds the missing `.environment` early"],
        ["`@Environment(Profile.self) private var profile: Profile?`", "`nil`", "The view also works without it: reusable components, previews, optional features"]] },
      { h: "Built-in environment values" },
      { code: S`
struct DetailView: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.horizontalSizeClass) private var sizeClass

    var body: some View {
        VStack {
            Text(colorScheme == .dark ? "Dark mode" : "Light mode")
            if sizeClass == .compact {
                Text("iPhone portrait layout")
            } else {
                Text("Wide layout")
            }
            Button("Close") { dismiss() }    // closes a sheet or pops a pushed view
        }
    }
}

#Preview {
    DetailView()
        .environment(\.colorScheme, .dark)   // override a value for a subtree
}` },
      { table: [["Key path", "Type", "Use"],
        ["`\\.dismiss`", "`DismissAction`", "Call `dismiss()` to close a sheet or go back"],
        ["`\\.colorScheme`", "`ColorScheme` (`.light`, `.dark`)", "Adapt colours or images"],
        ["`\\.horizontalSizeClass`", "`UserInterfaceSizeClass?` (`.compact`, `.regular`)", "Choose a layout for narrow or wide screens"],
        ["`\\.editMode`", "`Binding<EditMode>?`", "Know whether the List is in edit mode"],
        ["`\\.locale`", "`Locale`", "Format text for the user's region"]] },
      { trap: "Two different `@Environment` forms: `@Environment(\\.dismiss)` takes a **key path** for a system value; `@Environment(Profile.self)` takes a **type** for your own @Observable model." },
    ] },

    { id: "old-vs-new", title: "ObservableObject: the older API", blocks: [
      { p: "Before iOS 17, models used the **Combine**-based `ObservableObject` protocol. Most existing apps, tutorials and exam papers still use it, so learn both." },
      { code: S`
final class ScoreStore: ObservableObject {
    @Published var score = 0           // each @Published change notifies observers
    @Published var name = "Asha"
}

struct OldRoot: View {
    @StateObject private var store = ScoreStore()    // creates and owns it

    var body: some View {
        VStack {
            OldScoreView(store: store)
            OldBadge()
        }
        .environmentObject(store)
    }
}

struct OldScoreView: View {
    @ObservedObject var store: ScoreStore            // passed in, not owned

    var body: some View {
        TextField("Name", text: $store.name)         // bindings come built in
    }
}

struct OldBadge: View {
    @EnvironmentObject var store: ScoreStore         // read from the environment

    var body: some View {
        Text("Score: \(store.score)")
    }
}`, caption: "The same app in the pre-iOS 17 style." },
      { table: [["Job", "Before iOS 17 (ObservableObject)", "iOS 17+ (Observation)"],
        ["Make a class observable", "Conform to `ObservableObject`; mark each property `@Published`", "Add the `@Observable` macro; every stored property is tracked"],
        ["Create and own it in a view", "`@StateObject`", "`@State`"],
        ["Pass it to a child", "`@ObservedObject var store`", "Plain `let store` / `var store`"],
        ["Get `$` bindings in a child", "`@ObservedObject` already gives them", "`@Bindable var store`"],
        ["Share through the hierarchy", "`.environmentObject(store)` + `@EnvironmentObject`", "`.environment(store)` + `@Environment(Store.self)`"],
        ["What redraws a view", "Any `@Published` change, even ones the view doesn't show", "Only properties the view's `body` read"],
        ["Missing from environment", "Runtime crash", "Runtime crash (unless declared optional)"],
        ["Needs", "Combine", "Observation (iOS 17)"]] },
      { trap: "`@ObservedObject var store = ScoreStore()` creates a **new** store whenever the parent redraws, so data resets. A view that creates the object must use `@StateObject` (old) or `@State` (new)." },
      { trap: "Forgetting `@Published` on an `ObservableObject` property: the value changes but the screen doesn't update. With `@Observable` there's nothing to forget." },
      { h: "Which wrapper when?" },
      { table: [["Situation", "Use"],
        ["A simple value only this view changes (text, toggle, selection)", "`@State private var`"],
        ["A child must change a value its parent owns", "`@Binding`"],
        ["This view creates an `@Observable` model", "`@State private var model = Model()`"],
        ["A child only reads the model or calls its methods", "Plain `let model: Model`"],
        ["A child needs `$model.property` for a control", "`@Bindable var model: Model`"],
        ["Many distant views need the same model", "`.environment(model)` + `@Environment(Model.self)`"],
        ["A system value: dismiss, colour scheme, size class", "`@Environment(\\.key)`"],
        ["A preference that survives relaunch", "`@AppStorage`"]] },
    ] },

    { id: "bughunt-observation", title: "Bug hunt: Observation", blocks: [
      { p: "A small shop screen with five planted mistakes, each marked with a letter. For each one, write down what goes wrong (compile error, crash or wrong behaviour) and the fix, then reveal the key." },
      { bughunt: S`
import SwiftUI

@Observable
final class Basket {
    var items: [String] = []
    var note = ""
}

struct ShopRoot: View {
    @StateObject private var basket = Basket()                   // [A]

    var body: some View {
        NavigationStack {
            ShelfView(basket: basket)
        }                                                         // [B]
    }
}

struct ShelfView: View {
    let basket: Basket
    let products = ["Pen", "Notebook", "Pen"]

    var body: some View {
        List {
            TextField("Gift note", text: $basket.note)          // [C]
            ForEach(products, id: \.self) { product in          // [D]
                Button("Add \(product)") { basket.items.append(product) }
            }
            BasketSummary()
        }
        .toolbar { BasketBadge() }
    }
}

struct BasketBadge: View {
    @Environment(Basket.self) private var basket
    var body: some View { Text("\(basket.items.count)") }
}

struct BasketSummary: View {
    @State private var basket = Basket()                         // [E]
    var body: some View { Text("Items: \(basket.items.count)") }
}`, bugs: [
        ["A", "Compile error: `@StateObject` needs an `ObservableObject`; `Basket` is `@Observable`.", "`@State private var basket = Basket()`."],
        ["B", "Nothing calls `.environment(basket)`, so `BasketBadge`'s `@Environment(Basket.self)` crashes at runtime when it is first read.", "Add `.environment(basket)` to the `NavigationStack` (or any ancestor of the badge)."],
        ["C", "Compile error: `$basket` doesn't exist on a plain `let` holding an `@Observable` object.", "Declare `@Bindable var basket: Basket`, or create a local `@Bindable var basket = basket` inside `body`."],
        ["D", "\"Pen\" appears twice, so `id: \\.self` gives two rows the same identity: wrong or missing rows and a duplicate-ID warning.", "Use an `Identifiable` product struct with a unique id, or make the data unique."],
        ["E", "`BasketSummary` creates its **own** second Basket, which is always empty: it never sees items added to the shared one.", "Don't create it here: read `@Environment(Basket.self)` or take `let basket: Basket` from the parent."],
      ], caption: "Five defects: two compile errors, one crash, two silent wrong-behaviour bugs." },
    ] },
  ],

  projects: [
    { id: "todo", title: "Todo list with an @Observable store", level: "Lab",
      goal: "A complete todo app: add, complete, delete, reorder and search tasks. The data lives in one @Observable store shared through the environment.",
      concepts: ["@Observable", "@State in the App", ".environment / @Environment", "@Bindable", "List, Section, ForEach", "onDelete, onMove, EditButton", "swipeActions", "searchable with a computed property", "@FocusState"],
      steps: [
        "Write `TodoStore.swift`: a `TodoItem` struct and an `@Observable` class with add, delete, move and toggle methods. Test the logic first in the Playground project below.",
        "In the App, create the store with `@State` and inject it with `.environment(store)`.",
        "In `ContentView`, read it with `@Environment(TodoStore.self)`. Add a TextField and Add button in the first Section.",
        "Show the tasks with `ForEach` plus `onDelete`, `onMove` and an `EditButton`. Add leading and trailing swipe actions.",
        "Add `.searchable` and a `results` computed property. Disable moving while searching, and delete by id.",
        "Add a 'Hide completed' Toggle bound to the store through `@Bindable var store = store`.",
      ],
      files: [
        { name: "TodoStore.swift", code: S`
import SwiftUI          // also provides remove(atOffsets:) and move(fromOffsets:toOffset:)

struct TodoItem: Identifiable {
    let id = UUID()
    var title: String
    var isDone = false
}

@Observable
final class TodoStore {
    var items: [TodoItem] = [
        TodoItem(title: "Revise closures"),
        TodoItem(title: "Finish lab record"),
        TodoItem(title: "Practise viva questions"),
    ]
    var hideCompleted = false

    var remaining: Int { items.filter { !$0.isDone }.count }

    func add(_ title: String) {
        let trimmed = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        items.append(TodoItem(title: trimmed))
    }

    func toggle(_ item: TodoItem) {
        if let i = items.firstIndex(where: { $0.id == item.id }) {
            items[i].isDone.toggle()
        }
    }

    func delete(_ item: TodoItem) {
        items.removeAll { $0.id == item.id }
    }

    func move(from source: IndexSet, to destination: Int) {
        items.move(fromOffsets: source, toOffset: destination)
    }
}` },
        { name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    @Environment(TodoStore.self) private var store
    @State private var newTitle = ""
    @State private var query = ""
    @FocusState private var addFocused: Bool

    private var results: [TodoItem] {
        store.items.filter { item in
            (query.isEmpty || item.title.localizedCaseInsensitiveContains(query))
                && !(store.hideCompleted && item.isDone)
        }
    }

    // Moving is only safe when every item is visible.
    private var moveAction: ((IndexSet, Int) -> Void)? {
        guard query.isEmpty, !store.hideCompleted else { return nil }
        return { source, destination in store.move(from: source, to: destination) }
    }

    var body: some View {
        @Bindable var store = store
        NavigationStack {
            List {
                Section {
                    HStack {
                        TextField("New task", text: $newTitle)
                            .focused($addFocused)
                            .onSubmit(add)
                        Button("Add", action: add)
                            .disabled(newTitle.isEmpty)
                    }
                    Toggle("Hide completed", isOn: $store.hideCompleted)
                }

                Section {
                    ForEach(results) { item in
                        TodoRow(item: item) { store.toggle(item) }
                            .swipeActions(edge: .trailing) {
                                Button(role: .destructive) {
                                    store.delete(item)
                                } label: {
                                    Label("Delete", systemImage: "trash")
                                }
                            }
                            .swipeActions(edge: .leading) {
                                Button {
                                    store.toggle(item)
                                } label: {
                                    Label("Done", systemImage: "checkmark")
                                }
                                .tint(.green)
                            }
                    }
                    .onDelete(perform: delete)
                    .onMove(perform: moveAction)
                } header: {
                    Text("\(store.remaining) left")
                }
            }
            .navigationTitle("Todo")
            .searchable(text: $query, prompt: "Search tasks")
            .toolbar { EditButton() }
            .overlay {
                if results.isEmpty && !query.isEmpty {
                    ContentUnavailableView.search(text: query)
                }
            }
        }
    }

    private func add() {
        store.add(newTitle)
        newTitle = ""
        addFocused = true
    }

    // Offsets refer to the filtered results, so delete by item.
    private func delete(at offsets: IndexSet) {
        let doomed = offsets.map { results[$0] }
        for item in doomed { store.delete(item) }
    }
}

struct TodoRow: View {
    let item: TodoItem
    let onToggle: () -> Void

    var body: some View {
        Button(action: onToggle) {
            HStack {
                Image(systemName: item.isDone ? "checkmark.circle.fill" : "circle")
                Text(item.title)
                    .strikethrough(item.isDone)
                    .foregroundStyle(item.isDone ? Color.secondary : Color.primary)
            }
        }
        .buttonStyle(.plain)
    }
}

#Preview {
    ContentView()
        .environment(TodoStore())
}` },
        { name: "TodoApp.swift", code: S`
import SwiftUI

@main
struct TodoApp: App {
    @State private var store = TodoStore()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(store)
        }
    }
}` },
      ],
      tests: [
        "Add 'Submit assignment': it appears at the bottom and the header count goes up by one.",
        "Adding only spaces does nothing.",
        "Swipe left to delete, swipe right to mark done; the header count updates.",
        "Tap Edit, drag a row to a new place, tap Done: the order is kept.",
        "Search 'lab': only matching rows show; deleting one removes the right item from the store.",
        "Turn on 'Hide completed': done tasks disappear, and drag handles are gone in edit mode.",
        "Remove `.environment(store)` from the App and explain the crash.",
      ] },

    { id: "file-browser", title: "File browser with OutlineGroup", level: "Practice",
      goal: "Show a nested folder structure with OutlineGroup, plus a collapsible statistics section computed by recursive functions.",
      concepts: ["Tree data with `children: [FileItem]?`", "OutlineGroup", "List(_:children:)", "DisclosureGroup with isExpanded", "Recursion", "Computed properties"],
      steps: [
        "Create `FileItem` with an optional `children` array, and sample data with folders, files and one empty folder.",
        "Write recursive helpers: file count, folder count and depth (test them in the Playground first; the run block in this session is a good start).",
        "Show the tree in a List with `OutlineGroup` inside a Section.",
        "Add a Section with a DisclosureGroup bound to `@State var showStats`, listing the statistics.",
        "Add a toolbar button that expands or collapses the statistics with `withAnimation`.",
        "Try the other form: replace the List with `List(FileItem.sample, children: \\.children) { ... }` and compare.",
      ],
      files: [
        { name: "FileItem.swift", code: S`
import Foundation

struct FileItem: Identifiable {
    let id = UUID()
    let name: String
    var children: [FileItem]? = nil        // nil = file, [] = empty folder

    var isFolder: Bool { children != nil }
    var icon: String { isFolder ? "folder" : "doc.text" }
}

extension FileItem {
    static let sample: [FileItem] = [
        FileItem(name: "Semester 5", children: [
            FileItem(name: "iOS Development", children: [
                FileItem(name: "Lab1.swift"),
                FileItem(name: "Lab2.swift"),
            ]),
            FileItem(name: "Notes.txt"),
        ]),
        FileItem(name: "Downloads", children: []),
        FileItem(name: "Resume.pdf"),
    ]
}

enum FileStats {
    static func fileCount(_ items: [FileItem]) -> Int {
        items.reduce(0) { total, item in
            total + (item.children.map { fileCount($0) } ?? 1)
        }
    }

    static func folderCount(_ items: [FileItem]) -> Int {
        items.reduce(0) { total, item in
            guard let children = item.children else { return total }
            return total + 1 + folderCount(children)
        }
    }

    static func depth(_ items: [FileItem]) -> Int {
        items.map { 1 + depth($0.children ?? []) }.max() ?? 0
    }
}` },
        { name: "FileBrowserView.swift", code: S`
import SwiftUI

struct FileBrowserView: View {
    private let items = FileItem.sample
    @State private var showStats = false

    var body: some View {
        NavigationStack {
            List {
                Section("Files") {
                    OutlineGroup(items, children: \.children) { item in
                        Label(item.name, systemImage: item.icon)
                    }
                }
                Section {
                    DisclosureGroup("Statistics", isExpanded: $showStats) {
                        LabeledContent("Files", value: "\(FileStats.fileCount(items))")
                        LabeledContent("Folders", value: "\(FileStats.folderCount(items))")
                        LabeledContent("Deepest level", value: "\(FileStats.depth(items))")
                    }
                }
            }
            .navigationTitle("Browser")
            .toolbar {
                Button(showStats ? "Hide stats" : "Show stats") {
                    withAnimation { showStats.toggle() }
                }
            }
        }
    }
}

#Preview {
    FileBrowserView()
}` },
        { name: "FileBrowserApp.swift", code: S`
import SwiftUI

@main
struct FileBrowserApp: App {
    var body: some Scene {
        WindowGroup {
            FileBrowserView()
        }
    }
}` },
      ],
      tests: [
        "Semester 5 and iOS Development expand to show their files; Resume.pdf has no arrow.",
        "Downloads (an empty array) shows an arrow but nothing inside.",
        "Statistics show Files 4, Folders 3, Deepest level 3.",
        "The toolbar button and the disclosure arrow stay in sync, because both use `showStats`.",
        "Change `children` to a non-optional `[FileItem]` and read the compiler error.",
      ] },

    { id: "todo-logic", title: "Todo store logic in plain Swift", level: "Practice", playground: true,
      goal: "Write and test the store behind the Todo app without SwiftUI: add with trimming, toggle by id, delete several positions, move, search and count.",
      concepts: ["Classes (reference semantics)", "private(set)", "Structs in arrays", "firstIndex(where:)", "Deleting from the highest index down", "Move semantics of toOffset", "filter for search"],
      steps: [
        "Write `TodoItem` (struct) and `TodoStore` (class) with `private(set) var items`.",
        "Write a `trimmed` helper, since the Playground has no Foundation `trimmingCharacters`.",
        "Implement `delete(at:)` and `move(from:to:)` with `[Int]` in place of `IndexSet`.",
        "Print the titles after each operation and check them by hand.",
        "Extend it: add `clearCompleted()` and print the result.",
      ],
      files: [{ name: "TodoLogic.swift", code: S`
struct TodoItem {
    let id: Int
    var title: String
    var isDone = false
}

func trimmed(_ text: String) -> String {
    let chars = Array(text)
    var start = 0, end = chars.count
    while start < end && chars[start].isWhitespace { start += 1 }
    while end > start && chars[end - 1].isWhitespace { end -= 1 }
    return String(chars[start..<end])
}

final class TodoStore {
    private(set) var items: [TodoItem] = []
    private var nextID = 1

    var titles: [String] { items.map { $0.title } }
    var remaining: Int { items.filter { !$0.isDone }.count }

    func add(_ title: String) {
        let clean = trimmed(title)
        guard !clean.isEmpty else { return }
        items.append(TodoItem(id: nextID, title: clean))
        nextID += 1
    }

    func toggle(id: Int) {
        if let i = items.firstIndex(where: { $0.id == id }) {
            items[i].isDone.toggle()
        }
    }

    func delete(at offsets: [Int]) {
        for i in offsets.sorted(by: >) { items.remove(at: i) }
    }

    func move(from offsets: [Int], to destination: Int) {
        let moving = offsets.sorted().map { items[$0] }
        var rest: [TodoItem] = []
        for (i, item) in items.enumerated() where !offsets.contains(i) {
            rest.append(item)
        }
        let insertAt = destination - offsets.filter { $0 < destination }.count
        for (k, item) in moving.enumerated() {
            rest.insert(item, at: insertAt + k)
        }
        items = rest
    }

    func search(_ query: String) -> [String] {
        if query.isEmpty { return titles }
        let q = query.lowercased()
        return titles.filter { $0.lowercased().contains(q) }
    }
}

let store = TodoStore()
for title in ["  Revise closures ", "Lab record", "   ", "Viva practice", "Read Lists chapter"] {
    store.add(title)
}
print(store.titles)

store.toggle(id: 2)
print("remaining:", store.remaining)

store.move(from: [0], to: 4)
print(store.titles)

print(store.search("RE"))

store.delete(at: [0, 2])
print(store.titles, store.items.map { $0.id })

let sameStore = store          // a class: another reference, not a copy
sameStore.add("Submit project")
print(store.titles.count, store.remaining)`, out: `["Revise closures", "Lab record", "Viva practice", "Read Lists chapter"]\nremaining: 3\n["Lab record", "Viva practice", "Read Lists chapter", "Revise closures"]\n["Lab record", "Read Lists chapter", "Revise closures"]\n["Viva practice", "Revise closures"] [3, 1]\n3 3` }],
      tests: [
        "The blank title `\"   \"` is not added, and the others are trimmed.",
        "After moving item 0 to offset 4 it is last, not second-to-last.",
        "Deleting positions `[0, 2]` removes Lab record and Read Lists chapter, not the wrong rows.",
        "`sameStore.add` changes `store` too: explain why with reference semantics.",
        "Change `sorted(by: >)` to `sorted()` in `delete(at:)` and predict the result before running.",
      ] },

    { id: "observation-migration", title: "Migrate ObservableObject to @Observable", level: "Lab",
      goal: "Take a working reading-list app written in the pre-iOS 17 style (ObservableObject, @Published, @StateObject, @ObservedObject, @EnvironmentObject) and convert it to Observation without changing what the user sees.",
      concepts: ["@Observable", "@ObservationIgnored", "@State to own a model", "@Bindable (property and local)", ".environment(_:) and @Environment(Type.self)", "Bindings into array elements with ForEach($store.books)"],
      steps: [
        "Run the starter as it is and note its behaviour: toggling a book updates the title count, the stepper changes the goal, Add appends a book.",
        "Checklist 1, the model: replace `: ObservableObject` with the `@Observable` macro; delete every `@Published`.",
        "Checklist 2: find properties that must **not** drive the UI (`editCount`) and mark them `@ObservationIgnored`.",
        "Checklist 3, the owner: in the App, `@StateObject` becomes `@State`; `.environmentObject(store)` becomes `.environment(store)`.",
        "Checklist 4, readers: `@EnvironmentObject var store: ReadingStore` becomes `@Environment(ReadingStore.self) private var store`.",
        "Checklist 5, bindings: `@Environment` gives no `$store`. Add `@Bindable var store = store` as the first line of `body`. In `GoalEditor`, `@ObservedObject` becomes `@Bindable` because it uses `$store.yearlyGoal`.",
        "Checklist 6: the `#Preview` uses `.environment(ReadingStore())`.",
        "Build. Any leftover `@Published`, `@StateObject` or `$store` without `@Bindable` is a compile error that points at what you missed.",
      ],
      files: [{ name: "ReadingApp.swift", code: S`
import SwiftUI

struct Book: Identifiable {
    let id = UUID()
    var title: String
    var finished = false
}

final class ReadingStore: ObservableObject {
    @Published var books: [Book] = [
        Book(title: "Swift basics"),
        Book(title: "Clean interfaces"),
    ]
    @Published var yearlyGoal = 10
    var editCount = 0                          // bookkeeping; never shown

    var finishedCount: Int {
        books.filter { $0.finished }.count
    }

    func add(_ title: String) {
        books.append(Book(title: title))
        editCount += 1
    }
}

@main
struct ReadingApp: App {
    @StateObject private var store = ReadingStore()

    var body: some Scene {
        WindowGroup {
            BookListView()
                .environmentObject(store)
        }
    }
}

struct BookListView: View {
    @EnvironmentObject var store: ReadingStore
    @State private var newTitle = ""

    var body: some View {
        NavigationStack {
            List {
                Section {
                    GoalEditor(store: store)
                }
                Section("Books") {
                    ForEach($store.books) { $book in
                        Toggle(book.title, isOn: $book.finished)
                    }
                }
                Section {
                    TextField("New book", text: $newTitle)
                    Button("Add") {
                        store.add(newTitle)
                        newTitle = ""
                    }
                    .disabled(newTitle.isEmpty)
                }
            }
            .navigationTitle("Read \(store.finishedCount) of \(store.yearlyGoal)")
        }
    }
}

struct GoalEditor: View {
    @ObservedObject var store: ReadingStore

    var body: some View {
        Stepper("Goal: \(store.yearlyGoal)", value: $store.yearlyGoal, in: 1...100)
    }
}

#Preview {
    BookListView()
        .environmentObject(ReadingStore())
}` }],
      solution: [{ name: "ReadingApp.swift", code: S`
import SwiftUI

struct Book: Identifiable {
    let id = UUID()
    var title: String
    var finished = false
}

@Observable
final class ReadingStore {
    var books: [Book] = [
        Book(title: "Swift basics"),
        Book(title: "Clean interfaces"),
    ]
    var yearlyGoal = 10
    @ObservationIgnored var editCount = 0      // changes never redraw a view

    var finishedCount: Int {                    // computed: tracked through books
        books.filter { $0.finished }.count
    }

    func add(_ title: String) {
        books.append(Book(title: title))
        editCount += 1
    }
}

@main
struct ReadingApp: App {
    @State private var store = ReadingStore()

    var body: some Scene {
        WindowGroup {
            BookListView()
                .environment(store)
        }
    }
}

struct BookListView: View {
    @Environment(ReadingStore.self) private var store
    @State private var newTitle = ""

    var body: some View {
        @Bindable var store = store             // gives $store for ForEach($store.books)

        NavigationStack {
            List {
                Section {
                    GoalEditor(store: store)
                }
                Section("Books") {
                    ForEach($store.books) { $book in
                        Toggle(book.title, isOn: $book.finished)
                    }
                }
                Section {
                    TextField("New book", text: $newTitle)
                    Button("Add") {
                        store.add(newTitle)
                        newTitle = ""
                    }
                    .disabled(newTitle.isEmpty)
                }
            }
            .navigationTitle("Read \(store.finishedCount) of \(store.yearlyGoal)")
        }
    }
}

struct GoalEditor: View {
    @Bindable var store: ReadingStore           // needs $store.yearlyGoal

    var body: some View {
        Stepper("Goal: \(store.yearlyGoal)", value: $store.yearlyGoal, in: 1...100)
    }
}

#Preview {
    BookListView()
        .environment(ReadingStore())
}` }],
      tests: [
        "The migrated app behaves exactly like the starter: toggles, stepper, Add and the title count all work.",
        "Search the file: no `ObservableObject`, `@Published`, `@StateObject`, `@ObservedObject`, `@EnvironmentObject` or `.environmentObject` is left.",
        "Remove the `@Bindable var store = store` line and read the compile error on `$store.books`.",
        "Add `let _ = Self._printChanges()` to `GoalEditor.body`. Toggle a book in both versions and compare the console. In the starter, any `@Published` change invalidates every `@ObservedObject` view; in the migrated version `GoalEditor` never reads `books`, so it has no Observation dependency on it. Record what you actually see rather than what you expect.",
        "Delete `.environment(store)` in the App and explain the crash. Then make the reader optional (`ReadingStore?`) and explain why that would hide the bug here.",
      ],
      why: [
        ["Why can `GoalEditor` take `@Bindable var store` while `BookListView` needs a local `@Bindable` inside `body`?", "A property wrapper on a stored property works when the view receives the object as a parameter. `BookListView` gets it from `@Environment`, which already wraps the property, so you make a second, local `@Bindable` from it inside `body`."],
        ["Why is `editCount` ignored rather than deleted?", "The store still needs it for bookkeeping; it just shouldn't cause redraws. `@ObservationIgnored` keeps the value and removes the tracking."],
        ["Is `finishedCount` tracked even though it is computed?", "Yes, indirectly: it reads `books`, and reading `books` inside a body is what gets tracked. Computed properties need no annotation."],
      ] },
  ],

  traps: [
    ["`List(names, id: \\.self)` with duplicate names", "Two rows share an identity: wrong rows or odd animations"],
    ["`List(items) { }` where items isn't Identifiable", "Compile error: add `Identifiable` or `id:`"],
    ["`.onDelete` on a `List`", "Compile error: it's a `ForEach` modifier"],
    ["`onMove` destination for first row → end", "`toOffset` is `count`, not `count - 1`"],
    ["Deleting several indexes in ascending order", "Later indexes shift: delete from the highest down"],
    ["Row has `.swipeActions`", "Automatic `onDelete` swipe disappears; add your own delete button"],
    ["`for var task in tasks { task.done = true }`", "Changes copies; the array is unchanged"],
    ["`.searchable(text:)`", "Gives you text only; you filter the data"],
    ["onDelete offsets while searching", "Refer to the filtered array, not the full one"],
    ["`children: [Node]` (not optional) in OutlineGroup", "Compile error: needs `[Node]?`"],
    ["`children: []` vs `nil`", "Empty folder with an arrow vs leaf with no arrow"],
    ["`@Observable struct Model`", "Compile error: `@Observable` is for classes"],
    ["Owner declares `let model = Model()`", "New model each time the view is recreated; use `@State`"],
    ["`$model.name` with a plain `let model`", "Compile error: use `@Bindable`"],
    ["`@Environment(Model.self)` without `.environment(model)`", "Runtime crash (also in previews)"],
    ["`@ObservedObject var store = Store()`", "Recreated on parent redraw: use `@StateObject`"],
    ["`ObservableObject` property without `@Published`", "Changes don't update the UI"],
    ["`@Environment(\\.dismiss)` vs `@Environment(Model.self)`", "Key path for system values vs type for your model"],
    ["`@StateObject` / `@ObservedObject` / `@EnvironmentObject` in iOS 17", "`@State` / plain property (or `@Bindable`) / `@Environment(Type.self)`"],
    ["`List(clubs, id: \.name)` where two clubs share a name", "Compiles, then shows wrong or missing rows: pick an id unique by construction"],
    ["One `@State var isExpanded` for every DisclosureGroup row", "Every row opens and closes together: use `Set<ID>` or `ID?` with `Binding(get:set:)`"],
    ["`@StateObject private var m = ObservableModel()` where the type is `@Observable`", "Compile error: needs `ObservableObject`; use `@State`"],
    ["A displayed property marked `@ObservationIgnored`", "Screen doesn't update when it changes"],
    ["`Self._printChanges()`", "Debug-only, underscored API; output text isn't guaranteed"],
  ],

  quiz: [
    { q: "What must elements conform to for `List(items) { ... }` without an `id:` argument?", options: ["Hashable", "Identifiable", "Equatable", "Codable"], answer: 1 },
    { q: "When is `id: \\.self` a bad choice?", options: ["When the values are Strings", "When values can repeat or change", "When the list is long", "When the list has sections"], answer: 1, why: "The id must be unique and stable; duplicates confuse SwiftUI's row identity." },
    { q: "Which view do you attach `onDelete` to?", options: ["List", "Section", "ForEach", "NavigationStack"], answer: 2 },
    { q: "What does `EditButton()` do?", options: ["Deletes the selected row", "Toggles the list's edit mode", "Opens a text editor", "Enables search"], answer: 1 },
    { q: "Rows are `[A, B, C, D]`. The user drags A to the very end. What `toOffset` does `onMove` receive?", options: ["3", "4", "0", "-1"], answer: 1, why: "The offset is the position in the original array to insert before; the end is `count`." },
    { q: "What does this print?", code: "var a = [\"A\", \"B\", \"C\", \"D\"]\nfor i in [1, 2] { a.remove(at: i) }\nprint(a)", options: ["[\"A\", \"D\"]", "[\"A\", \"C\"]", "[\"C\", \"D\"]", "Crash"], answer: 1, why: "After removing index 1, C moves to index 1 and D to index 2, so D is removed next." },
    { q: "What does `.searchable(text: $query)` do by itself?", options: ["Filters the List automatically", "Adds a search field bound to `query`", "Sorts the rows", "Searches the web"], answer: 1 },
    { q: "What type must the `children` key path point to for `OutlineGroup`?", options: ["`[Item]`", "`Set<Item>`", "`[Item]?`", "`Item?`"], answer: 2 },
    { q: "In tree data, what does `children: []` mean compared with `children: nil`?", options: ["They are the same", "`[]` is an empty folder; `nil` is a leaf", "`[]` is a leaf; `nil` is an empty folder", "`[]` crashes"], answer: 1 },
    { q: "Which parameter lets code open or close a DisclosureGroup?", options: ["`isOn:`", "`selection:`", "`isExpanded:`", "`isPresented:`"], answer: 2 },
    { q: "In iOS 17, how should the view that creates an `@Observable` model store it?", options: ["`@StateObject private var model = Model()`", "`@State private var model = Model()`", "`@Bindable var model = Model()`", "`let model = Model()`"], answer: 1 },
    { q: "A child view needs `TextField(\"Name\", text: $model.name)`. How should it declare `model`?", options: ["`let model: Model`", "`@State var model: Model`", "`@Bindable var model: Model`", "`@Binding var model: Model`"], answer: 2 },
    { q: "How does a view read an `@Observable` model put in the environment with `.environment(store)`?", options: ["`@EnvironmentObject var store: Store`", "`@Environment(Store.self) private var store`", "`@Environment(\\.store) var store`", "`@ObservedObject var store: Store`"], answer: 1 },
    { q: "What happens if no ancestor provides the model for `@Environment(Store.self)`?", options: ["It creates a new Store", "It is nil", "Runtime crash", "Compile error"], answer: 2 },
    { q: "Which redraws fewer views when one property changes?", options: ["ObservableObject with @Published", "@Observable", "Both redraw the same views", "Neither redraws"], answer: 1, why: "Observation tracks which properties each body read; ObservableObject notifies on any @Published change." },
    { q: "What is the iOS 17 replacement for `@EnvironmentObject`?", options: ["`@Environment(Type.self)`", "`@Bindable`", "`@AppStorage`", "`@SceneStorage`"], answer: 0 },
    { q: "Why is `@ObservedObject var store = Store()` a bug?", options: ["@ObservedObject can't hold classes", "The store is recreated whenever the parent redraws", "It doesn't compile", "It leaks memory forever"], answer: 1 },
    { q: "What does `@Environment(\\.dismiss) private var dismiss` give you?", options: ["A Bool", "An action you call to close the current sheet or pushed view", "The keyboard", "The navigation path"], answer: 1 },
    { q: "Which can `@Observable` be applied to?", options: ["A struct", "An enum", "A class", "A protocol"], answer: 2 },
    { q: "Every row of a List has `DisclosureGroup(t.title, isExpanded: $isExpanded)` with one `@State var isExpanded`. The user opens one row. What happens?", options: ["Only that row opens", "Every row opens", "Compile error", "Nothing opens"], answer: 1, why: "All rows share one Bool. Store a `Set` of open ids (or one optional id for an accordion) and build a `Binding` per row." },
    { q: "An accordion shows at most one open row. Which state fits best?", options: ["`@State var open = false`", "`@State var openIDs: Set<Topic.ID> = []`", "`@State var openID: Topic.ID? = nil`", "`@State var open: [Bool] = []`"], answer: 2, why: "A single optional id can only name one row; opening another replaces it." },
    { q: "With `@Observable`, a parent passes the model to `HomeLabel` (reads `homeGoals`) and `AwayLabel` (reads `awayGoals`). `homeGoals` changes. Which label bodies re-run?", options: ["Both", "Only HomeLabel", "Only AwayLabel", "Neither"], answer: 1, why: "Observation records which properties each body read. With ObservableObject both would be invalidated." },
    { q: "What does `@StateObject private var store = Store()` do when `Store` is `@Observable` (not ObservableObject)?", options: ["Works like @State", "Compile error", "Runtime crash", "Works but never updates"], answer: 1 },
    { q: "Which declaration returns `nil` instead of crashing when no ancestor injected the model?", options: ["`@Environment(Store.self) var store`", "`@Environment(Store.self) var store: Store?`", "`@EnvironmentObject var store: Store?`", "`@Bindable var store: Store?`"], answer: 1 },
  ],

  viva: [
    ["Why must List data be Identifiable?", "SwiftUI needs a stable identity for each row to know which rows were inserted, removed or moved, and to keep row state attached to the right data. Identifiable provides it through the `id` property; `id:` supplies a key path instead."],
    ["List vs ForEach?", "List is a scrolling container with system styling. ForEach is a view that creates one view per element and has no look of its own. You put ForEach inside a List to mix static rows, sections and editing modifiers."],
    ["How do you delete and reorder rows?", "Attach `onDelete` and `onMove` to the ForEach and update the array with `remove(atOffsets:)` and `move(fromOffsets:toOffset:)`. An `EditButton` turns on edit mode for delete buttons and drag handles."],
    ["How does search work in SwiftUI?", "`.searchable(text:)` binds a search field to a String. You filter the data yourself, usually in a computed property, and show that filtered array in the List."],
    ["What is OutlineGroup?", "A view that walks tree data through a `children` key path to an optional array, and shows each level as an expandable disclosure group. `List(_:children:)` does the same for a whole List."],
    ["Why are the children optional?", "`nil` marks a leaf, which gets no disclosure arrow. An empty array is a node that can have children but currently has none, like an empty folder."],
    ["What does the @Observable macro do?", "It turns a class into an observable type: it generates code that records which properties each view reads and notifies only those views when the properties change. It is part of the Observation framework, iOS 17."],
    ["Where do you store an @Observable model?", "In `@State` in the view or App that creates it, so it's created once and kept across redraws. Other views receive it as a plain property or through the environment."],
    ["When do you need @Bindable?", "When a view needs bindings to an @Observable model's properties, for example `$model.name` for a TextField. Reading properties or calling methods doesn't need it."],
    ["@Environment with a key path vs a type?", "A key path like `\\.dismiss` or `\\.colorScheme` reads a value the system provides. A type like `Store.self` reads an @Observable object you injected with `.environment(store)`."],
    ["@StateObject vs @ObservedObject?", "@StateObject creates and owns an ObservableObject and keeps it alive across redraws. @ObservedObject only watches an object passed in from outside; if you create one there, it's recreated each time the parent redraws."],
    ["What is the iOS 17 equivalent of each older wrapper?", "ObservableObject + @Published becomes @Observable; @StateObject becomes @State; @ObservedObject becomes a plain property, or @Bindable for bindings; @EnvironmentObject becomes @Environment(Type.self)."],
    ["Why is @Observable more efficient than ObservableObject?", "ObservableObject publishes one change signal for the whole object, so every observing view redraws. @Observable tracks individual properties, so only views that read the changed property redraw."],
    ["Why must a shared model be a class?", "Several views must see and change the same instance. A struct would be copied into each view, so changes in one wouldn't appear in the others."],
    ["How do you close a sheet from inside it?", "Read `@Environment(\\.dismiss) private var dismiss` and call `dismiss()`. It also pops a view pushed onto a NavigationStack."],
    ["How do you choose between @State, @Binding, @Bindable and @Environment?", "@State for data this view owns, including the model it creates. @Binding for a value type owned by a parent. @Bindable for bindings into an @Observable object you were given. @Environment when many distant views need the same object or a system value."],
    ["How would you show which views redraw when a property changes?", "Add `let _ = Self._printChanges()` at the top of each `body` and watch the console. It's an underscored debugging helper: fine while investigating, but its output format isn't guaranteed and it shouldn't ship."],
    ["Why does one `@State var isExpanded` open every DisclosureGroup in a list?", "Every row's `isExpanded:` binding points at the same Bool, so they all read and write one value. Store per-row state instead, such as a `Set` of open ids, and give each row its own `Binding(get:set:)` that checks and updates its id."],
    ["What does @ObservationIgnored do and when would you use it?", "It removes one stored property of an @Observable class from tracking, so changing it never redraws a view. Use it for caches, counters and services that no view displays."],
    ["What changes when you migrate from ObservableObject to @Observable?", "Remove the protocol and every @Published, add the macro; @StateObject becomes @State; @ObservedObject becomes a plain property, or @Bindable where `$` is needed; .environmentObject and @EnvironmentObject become .environment and @Environment(Type.self). Redraws become per property instead of per object."],
  ],
};
