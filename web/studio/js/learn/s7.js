// Session 7: Lifecycle, animation and persistence. Format reference: see learn/README.md and s1.js.
const S = String.raw;

export default {
  id: "s7", n: 7, minutes: 25,
  title: "Lifecycle, animation and persistence",
  covers: "Lifecycle, animations, Codable, persistence, SwiftData",
  summary: "When views appear and disappear, how SwiftUI animates changes, and how an app saves data: Codable and JSON, UserDefaults, files and SwiftData.",
  goals: [
    "Choose between onAppear, task, task(id:) and onChange, and react to scenePhase",
    "Animate with `.animation(_:value:)` or `withAnimation`, and add transitions to views that appear and disappear",
    "Make types Codable, rename keys with CodingKeys and handle decoding errors",
    "Pick the right storage: @AppStorage, a JSON file, or SwiftData",
    "Build a SwiftData app with @Model, .modelContainer, @Query, insert and delete",
  ],
  sections: [
    { id: "lifecycle", title: "View lifecycle", blocks: [
      { p: "A SwiftUI view struct is cheap and is re-created often, so you never put work in its `init`. Instead you attach **lifecycle modifiers** that run when the view appears on screen, disappears, or when a value changes." },
      { code: S`
struct ProfileView: View {
    let userID: Int
    @State private var name = "Loading…"
    @State private var visits = 0

    var body: some View {
        Text(name)
            .onAppear { visits += 1 }                 // every time it comes on screen
            .onDisappear { print("left profile") }    // every time it goes off screen
            .task {                                   // async work tied to the view's life
                name = await loadName(for: userID)
            }
    }

    func loadName(for id: Int) async -> String {
        try? await Task.sleep(for: .seconds(1))       // stands in for a network call
        return "Student \(id)"
    }
}`, caption: "onAppear, onDisappear and task on one view." },
      { table: [["Modifier", "Runs", "Async?", "Cancelled automatically?"],
        ["`.onAppear { }`", "Each time the view appears", "No (synchronous)", "Not applicable"],
        ["`.onDisappear { }`", "Each time the view disappears", "No", "Not applicable"],
        ["`.task { }`", "Before the view appears", "Yes: you can `await`", "Yes, when the view disappears"],
        ["`.task(id: value) { }`", "On appear, and again whenever `value` changes", "Yes", "Yes: the old task is cancelled before the new one starts"],
        ["`.onChange(of: value) { old, new in }`", "When `value` changes (not on first appear unless `initial: true`)", "No", "Not applicable"]] },
      { trap: "`onAppear` is not \"once\". Pushing another screen and coming back, or switching tabs, runs it again. Guard one-time work with a flag, or load in `.task` and check whether the data is already there." },
      { p: "**Why `.task` over `onAppear` + `Task { }`:** a `Task` you create yourself keeps running after the user leaves the screen. `.task` is **cancelled automatically** when the view disappears, so a slow download stops instead of updating a screen nobody sees." },
      { h: "task(id:): restart when an input changes" },
      { code: S`
struct SearchView: View {
    @State private var query = ""
    @State private var results: [String] = []

    var body: some View {
        List(results, id: \.self) { Text($0) }
            .searchable(text: $query)
            .task(id: query) {
                try? await Task.sleep(for: .milliseconds(300))   // debounce typing
                guard !Task.isCancelled else { return }
                results = await search(query)
            }
    }

    func search(_ text: String) async -> [String] {
        ["Swift", "SwiftUI", "SwiftData"].filter { text.isEmpty || $0.contains(text) }
    }
}`, caption: "Each keystroke changes `query`, which cancels the previous task. Only a pause of 300 ms lets a search finish." },
      { h: "onChange(of:)" },
      { p: "In iOS 17 the closure takes **two parameters**, the old and new values, or **none**. The one-parameter form `{ newValue in }` from iOS 14 is deprecated. Add `initial: true` to also run it when the view first appears." },
      { code: S`
.onChange(of: score) { oldValue, newValue in
    if newValue > oldValue { message = "Up by \(newValue - oldValue)" }
}
.onChange(of: score) {                 // zero-parameter form: read score directly
    saveScore()
}
.onChange(of: selectedTab, initial: true) { _, tab in
    print("showing", tab)
}`, caption: "The iOS 17 forms of onChange." },
      { p: "It works like a property observer in plain Swift: `didSet` also sees the old value (`oldValue`) and the new one." },
      { predict: S`
struct Scoreboard {
    var score = 0 {
        didSet { print("changed", oldValue, "->", score) }
    }
}
var board = Scoreboard()
board.score = 5
board.score += 2
board.score = 7`, out: "changed 0 -> 5\nchanged 5 -> 7\nchanged 7 -> 7", options: ["changed 0 -> 5\nchanged 5 -> 7\nchanged 7 -> 7", "changed 0 -> 5\nchanged 5 -> 7", "changed 5 -> 0\nchanged 7 -> 5\nchanged 7 -> 7", "changed 0 -> 7"] },
      { trap: "Unlike `didSet`, SwiftUI's `onChange` does **not** fire when a value is set to the same value: it compares the values (the type must be `Equatable`) and runs only when they differ." },
    ] },

    { id: "app", title: "App lifecycle and scenePhase", blocks: [
      { p: "The `@main` struct conforming to `App` is the entry point. Its `init()` runs once at launch, before any view; its `body` returns **scenes**, usually one `WindowGroup`. App-wide setup (a model container, shared models) lives here." },
      { code: S`
@main
struct StudyApp: App {
    @Environment(\.scenePhase) private var scenePhase

    init() {
        print("App launched")            // once, at startup
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background {
                print("save work here")
            }
        }
    }
}`, caption: "scenePhase read at the App level reports the state of the app as a whole." },
      { table: [["ScenePhase", "Meaning", "Typical reaction"],
        ["`.active`", "On screen and receiving input", "Refresh data, resume timers"],
        ["`.inactive`", "Visible but not interactive (app switcher, an incoming call banner, Control Centre)", "Pause games and timers"],
        ["`.background`", "Not visible; may be suspended soon", "Save data, stop work"]] },
      { p: "`ScenePhase` is an ordinary enum, so the reaction is an ordinary `switch`. Plain-Swift model of the logic:" },
      { run: S`
enum Phase {
    case active, inactive, background
}

func react(from old: Phase, to new: Phase) -> String {
    switch (old, new) {
    case (.background, .active), (.inactive, .active):
        return "resume timer"
    case (_, .inactive):
        return "pause timer"
    case (_, .background):
        return "save notes"
    default:
        return "nothing"
    }
}

let changes: [(Phase, Phase)] = [(.active, .inactive), (.inactive, .background),
                                 (.background, .active), (.active, .active)]
for (old, new) in changes {
    print(react(from: old, to: new))
}`, out: "pause timer\nsave notes\nresume timer\nnothing" },
      { trap: "Going to the background passes through `.inactive` first (active → inactive → background). Don't wait for `.background` to pause something the user can see; do save in `.background`, because the app may be suspended or killed without another chance." },
      { h: "Switching over the real ScenePhase" },
      { code: S`
.onChange(of: scenePhase) { _, phase in
    switch phase {
    case .active: timer.resume()
    case .inactive: timer.pause()
    case .background: store.save()
    @unknown default: break        // a future SDK may add phases
    }
}`, caption: "ScenePhase comes from Apple's SDK, which may add cases later." },
      { p: "Your own enum `Phase` above is **frozen** from the compiler's point of view: you know every case. `ScenePhase` is declared in SwiftUI, a library that may add cases in a later iOS, so a switch over it that lists only the three known cases gets a compiler **warning** asking you to handle unknown values. `@unknown default` handles them *and* still warns you if a new SDK adds a case you haven't listed. A plain `default:` also compiles, but silently swallows new cases." },
    ] },

    { id: "lifecycle-lab", title: "Predict the console: lifecycle experiments", blocks: [
      { p: "The Playground can't run SwiftUI, but you can still practise predicting. Each experiment below prints from lifecycle modifiers. Decide what the console shows, then reveal. Build them in Xcode afterwards and compare: where the answer says the order isn't guaranteed, believe the console, not a rule." },
      { h: "1. onAppear on rows" },
      { code: S`
struct RowLog: View {
    let numbers = Array(1...200)

    var body: some View {
        List {
            ForEach(numbers, id: \.self) { n in
                Text("Row \(n)")
                    .onAppear { print("appear", n) }
                    .onDisappear { print("disappear", n) }
            }
        }
    }
}` },
      { reveal: "The screen fits about 15 rows. What is printed at launch, and what happens when you scroll down?", answer: "`onAppear` is attached to each row, so it fires **per row**, not once for the list. `List` is lazy: at launch only the rows about to be visible (roughly the first screenful, sometimes a few extra) print `appear`. Scrolling prints `appear` for rows coming in and `disappear` for rows leaving; scroll back up and the early rows appear again. Inside a plain `VStack` (not lazy) all 200 would print `appear` at once. The exact rows and their order aren't documented, so don't build logic on them; this is why `onAppear` on the last row is a common but approximate \"load more\" trigger." },
      { h: "2. An if-toggled view" },
      { code: S`
struct ToggleLog: View {
    @State private var showHint = false

    var body: some View {
        VStack {
            Button("Toggle hint") { showHint.toggle() }
            if showHint {
                Text("Swipe left to delete")
                    .onAppear { print("hint appear") }
                    .onDisappear { print("hint disappear") }
            }
            Text("Always here")
                .opacity(showHint ? 0.5 : 1)
                .onAppear { print("always appear") }
        }
    }
}` },
      { reveal: "What prints at launch, then after tapping Toggle hint three times?", answer: "Launch: `always appear` only (the hint isn't in the hierarchy). Tap 1: `hint appear`. Tap 2: `hint disappear`. Tap 3: `hint appear`. `always appear` never prints again: changing `opacity` (even to 0) keeps the view in the hierarchy, so it doesn't disappear. An `if` inserts and removes the view, which is what lifecycle events follow." },
      { h: "3. Pushing and popping" },
      { code: S`
struct PushLog: View {
    var body: some View {
        NavigationStack {
            NavigationLink("Open detail") {
                Text("Detail")
                    .onAppear { print("detail appear") }
                    .onDisappear { print("detail disappear") }
            }
            .onAppear { print("root appear") }
            .onDisappear { print("root disappear") }
        }
    }
}` },
      { reveal: "Launch, tap Open detail, then tap Back. Which lines print?", answer: "Launch: `root appear`. Push: `detail appear` and `root disappear`. Back: `detail disappear` and `root appear` again. So `onAppear` on the root runs **twice**: once at launch and once on return, which is why one-time loading shouldn't live in a plain `onAppear`. The **relative order** within each step (does the new screen appear before the old one disappears?) depends on the iOS version and animation timing; it isn't guaranteed, so never write code that relies on it." },
      { h: "4. Presenting a sheet" },
      { code: S`
struct SheetLog: View {
    @State private var showSheet = false

    var body: some View {
        Button("Show sheet") { showSheet = true }
            .onAppear { print("main appear") }
            .onDisappear { print("main disappear") }
            .sheet(isPresented: $showSheet) {
                Text("Sheet")
                    .onAppear { print("sheet appear") }
                    .onDisappear { print("sheet disappear") }
            }
    }
}` },
      { reveal: "Launch, open the sheet, swipe it down. Which lines print?", answer: "Launch: `main appear`. Open: `sheet appear`. Dismiss: `sheet disappear`. `main disappear` does **not** print and `main appear` doesn't print again: a standard sheet covers the presenting view only partly, so SwiftUI keeps it on screen. Refresh work you'd normally do in the main view's `onAppear` after a sheet closes belongs in the sheet's `onDismiss:` closure or an `onChange` of the data. Full-screen covers can behave differently, so test them separately." },
      { tip: "Write the prediction down **before** revealing or running. Being wrong about a lifecycle order is the quickest way to remember it." },
    ] },

    { id: "animation", title: "Animations", blocks: [
      { p: "SwiftUI animates **state changes**. You change a value; SwiftUI works out the old and new layouts and draws the frames in between. There are two ways to say \"animate this change\"." },
      { code: S`
struct AnimationDemo: View {
    @State private var isBig = false
    @State private var angle = 0.0

    var body: some View {
        VStack(spacing: 40) {
            // 1. Implicit: this view animates whenever isBig changes
            Circle()
                .fill(isBig ? Color.orange : Color.blue)
                .frame(width: isBig ? 200 : 100, height: isBig ? 200 : 100)
                .animation(.spring, value: isBig)
                .onTapGesture { isBig.toggle() }

            // 2. Explicit: everything affected by this change animates
            Image(systemName: "arrow.up")
                .font(.largeTitle)
                .rotationEffect(.degrees(angle))
            Button("Rotate") {
                withAnimation(.easeInOut(duration: 0.6)) {
                    angle += 90
                }
            }
        }
    }
}`, caption: "Implicit `.animation(_:value:)` on a view vs explicit `withAnimation` around a state change." },
      { table: [["", "`.animation(_:value:)` (implicit)", "`withAnimation { }` (explicit)"],
        ["Attached to", "A view", "The code that changes state"],
        ["Animates", "Changes to that view (and its children) when `value` changes", "Every view affected by the state changed inside the closure"],
        ["Good for", "One view that always animates the same way", "A button action; insertions and removals; several views at once"],
        ["Watch out", "Needs `value:`; the old `.animation(_:)` without it is deprecated", "Only changes made inside the closure animate"]] },
      { h: "Curves" },
      { list: [
        "`.linear`: constant speed. Good for spinners.",
        "`.easeIn`, `.easeOut`, `.easeInOut`: slow at the start, end, or both. `.easeInOut(duration: 0.6)` sets the time. `.default` is an ease-in-out curve.",
        "`.spring`: physics-based, may overshoot a little. iOS 17 adds `.spring(duration:bounce:)` and the presets `.smooth`, `.snappy` and `.bouncy`.",
        "Modifiers on an animation: `.delay(0.2)`, `.speed(2)`, `.repeatCount(3)`, `.repeatForever(autoreverses: true)`.",
      ] },
      { p: "**What can animate?** Anything SwiftUI can interpolate between two values: opacity, frame size, offset, scale, rotation, corner radius, colours and positions in a layout. An animation is just a series of in-between values over time:" },
      { run: S`
func value(from start: Double, to end: Double, progress: Double) -> Double {
    start + (end - start) * progress       // linear interpolation
}
for progress in [0.0, 0.25, 0.5, 0.75, 1.0] {
    print(progress, value(from: 100, to: 200, progress: progress))
}`, out: "0.0 100.0\n0.25 125.0\n0.5 150.0\n0.75 175.0\n1.0 200.0" },
      { p: "A curve such as `.easeInOut` changes how `progress` moves over time; it still starts at the old value and ends at the new one. A Bool or an `if` that adds or removes a view can't be interpolated, so those changes use a **transition** instead." },
      { trap: "`.animation(.spring)` written **without** `value:` is deprecated since iOS 15: it animated every change, including ones you didn't want. Always write `.animation(.spring, value: isBig)`." },
    ] },

    { id: "transitions", title: "Transitions and matchedGeometryEffect", blocks: [
      { p: "A **transition** describes how a view enters or leaves when it is inserted or removed (for example by an `if`). The default is a fade (`.opacity`). A transition only plays when the insertion or removal happens **inside an animation**." },
      { code: S`
struct BannerDemo: View {
    @State private var showBanner = false

    var body: some View {
        VStack {
            Button("Toggle banner") {
                withAnimation(.snappy) {          // required: insertion/removal must be animated
                    showBanner.toggle()
                }
            }
            if showBanner {
                Text("Saved!")
                    .padding()
                    .background(.green, in: .capsule)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
            Spacer()
        }
    }
}`, caption: "The banner slides in from the top and fades. Without withAnimation it just appears and disappears." },
      { table: [["Transition", "Effect"],
        ["`.opacity`", "Fade in and out (the default)"],
        ["`.slide`", "In from the leading edge, out to the trailing edge"],
        ["`.scale`", "Grow from and shrink to a point (`.scale(scale: 0.5)` to start bigger)"],
        ["`.move(edge: .bottom)`", "In from and out to that edge"],
        ["`.asymmetric(insertion: .scale, removal: .opacity)`", "Different effects for in and out"],
        ["`a.combined(with: b)`", "Both at once"]] },
      { trap: "Writing `.transition(.slide)` and then `showBanner.toggle()` **without** `withAnimation` (or an `.animation(_:value:)` on the container) shows no transition: the view simply appears. The transition says *how*; the animation says *that it should animate*." },
      { h: "matchedGeometryEffect" },
      { p: "`matchedGeometryEffect` makes two different views look like one view moving between places. Give both the same `id` in a shared `@Namespace`; when one is removed and the other inserted inside an animation, SwiftUI animates the frame from one to the other." },
      { code: S`
struct HeroDemo: View {
    @Namespace private var animation
    @State private var expanded = false

    var body: some View {
        VStack {
            if expanded {
                RoundedRectangle(cornerRadius: 24)
                    .fill(.indigo)
                    .matchedGeometryEffect(id: "card", in: animation)
                    .frame(height: 300)
            } else {
                RoundedRectangle(cornerRadius: 12)
                    .fill(.indigo)
                    .matchedGeometryEffect(id: "card", in: animation)
                    .frame(width: 100, height: 100)
            }
        }
        .onTapGesture {
            withAnimation(.spring) { expanded.toggle() }
        }
    }
}`, caption: "A small card grows into a large one. Typical use: a thumbnail expanding into a detail view." },
    ] },

    { id: "codable", title: "Codable and JSON", blocks: [
      { p: "**Codable** is a type alias for `Encodable & Decodable`. An **Encodable** type can be turned into an external format (JSON, a property list); a **Decodable** type can be built from one. If every stored property is Codable (String, Int, Double, Bool, Date, URL, UUID, arrays, dictionaries, optionals and other Codable types), Swift **synthesises** the conformance: you only write `: Codable`." },
      { code: S`
import Foundation

struct Habit: Codable {
    var name: String
    var streak: Int
}

let encoder = JSONEncoder()
encoder.outputFormatting = .sortedKeys
let data = try encoder.encode(Habit(name: "Read", streak: 3))
print(String(decoding: data, as: UTF8.self))   // {"name":"Read","streak":3}

let decoded = try JSONDecoder().decode(Habit.self, from: data)
print(decoded.name, decoded.streak)            // Read 3`, caption: "Encode to Data, decode back. `try` because both can throw." },
      { list: [
        "`JSONEncoder().encode(value)` returns `Data`; `JSONDecoder().decode(Type.self, from: data)` returns the value. Note the `.self`: you pass the type itself.",
        "`outputFormatting = [.prettyPrinted, .sortedKeys]` gives indented JSON with keys in alphabetical order, which makes files readable and diffs stable. Without `.sortedKeys` the key order isn't guaranteed.",
        "An **optional** property that is missing from the JSON decodes as `nil`. A missing **non-optional** property is an error.",
        "Extra keys in the JSON that the type doesn't declare are ignored.",
      ] },
      { h: "CodingKeys: renaming keys" },
      { p: "When the JSON's key names differ from your property names (for example `roll_no`), declare a nested enum named exactly `CodingKeys`, with `String` raw values, conforming to `CodingKey`. Each case is a property; its raw value is the JSON key. Leave a property out of `CodingKeys` and it isn't encoded or decoded (so it needs a default value)." },
      { code: S`
import Foundation

struct Student: Codable {
    var name: String
    var rollNumber: Int
    var joined: Date
    var email: String?

    enum CodingKeys: String, CodingKey {
        case name
        case rollNumber = "roll_no"
        case joined = "joined_on"
        case email
    }
}

let json = """
{"name": "Asha", "roll_no": 21, "joined_on": "2025-07-01T09:00:00Z"}
"""

let decoder = JSONDecoder()
decoder.dateDecodingStrategy = .iso8601
do {
    let student = try decoder.decode(Student.self, from: Data(json.utf8))
    print(student.name, student.rollNumber, student.email == nil)   // Asha 21 true
} catch DecodingError.keyNotFound(let key, _) {
    print("Missing key:", key.stringValue)
} catch {
    print("Decoding failed:", error)
}`, caption: "Renamed keys, an ISO 8601 date and an optional that is absent from the JSON." },
      { p: "The `CodingKeys` enum is an ordinary String-backed enum. Its raw values are the keys:" },
      { run: S`
enum CodingKeys: String, CaseIterable {
    case name
    case rollNumber = "roll_no"
    case joined = "joined_on"
}

for key in CodingKeys.allCases {
    print(key, "->", key.rawValue)
}
print(CodingKeys(rawValue: "roll_no") == .rollNumber)
print(CodingKeys(rawValue: "rollNumber"))`, out: "name -> name\nrollNumber -> roll_no\njoined -> joined_on\ntrue\nnil" },
      { tip: "If every key is snake_case, skip CodingKeys and set `decoder.keyDecodingStrategy = .convertFromSnakeCase` (and `encoder.keyEncodingStrategy = .convertToSnakeCase`)." },
      { h: "Dates and errors" },
      { list: [
        "By default `Date` is encoded as a number (seconds since 1 January 2001). Set `dateDecodingStrategy = .iso8601` (and `dateEncodingStrategy = .iso8601`) for strings like `2025-07-01T09:00:00Z`.",
        "Decoding throws `DecodingError`: `.keyNotFound` (missing key), `.typeMismatch` (a string where a number was expected), `.valueNotFound` (`null` for a non-optional) and `.dataCorrupted` (invalid JSON or a bad date).",
        "Use `do { try ... } catch { }` and show a useful message; `try?` turns any failure into `nil` and hides why.",
      ] },
      { p: "The same do/catch pattern in plain Swift, with our own error enum standing in for `DecodingError`:" },
      { run: S`
enum ParseError: Error {
    case keyNotFound(String)
    case typeMismatch(String)
}

struct Student {
    var name: String
    var rollNumber: Int
}

func parse(_ fields: [String: String]) throws -> Student {
    guard let name = fields["name"] else { throw ParseError.keyNotFound("name") }
    guard let text = fields["roll_no"] else { throw ParseError.keyNotFound("roll_no") }
    guard let roll = Int(text) else { throw ParseError.typeMismatch("roll_no") }
    return Student(name: name, rollNumber: roll)
}

let inputs: [[String: String]] = [
    ["name": "Asha", "roll_no": "21"],
    ["name": "Ravi"],
    ["name": "Meera", "roll_no": "twenty"],
]
for fields in inputs {
    do {
        let s = try parse(fields)
        print("ok:", s.name, s.rollNumber)
    } catch ParseError.keyNotFound(let key) {
        print("missing key:", key)
    } catch {
        print("other error:", error)
    }
}
print((try? parse(["name": "Kabir"]))?.name ?? "try? gave nil")`, out: "ok: Asha 21\nmissing key: roll_no\nother error: typeMismatch(\"roll_no\")\ntry? gave nil" },
      { tip: "Calling a throwing function always needs `try`: inside `do`/`catch`, or as `try?` (failure becomes `nil`) or `try!` (failure crashes). `JSONDecoder().decode` and `JSONEncoder().encode` are throwing functions." },
      { fails: S`
struct Student {
    var name: String
    var rollNumber: Int
}
let student = Student(name: "Asha", rollNumber: 21)   // e.g. the result of decode
student.rollNumber = 22`, why: "A struct stored in a `let` is immutable, including its `var` properties. Decode into a `var` if you need to edit the value." },
    ] },

    { id: "storage", title: "Choosing where to store data", blocks: [
      { h: "@AppStorage and UserDefaults" },
      { p: "**UserDefaults** is a small key-value store for settings. **@AppStorage** is a SwiftUI property wrapper over it: reading gives the stored value (or the default), writing saves it and refreshes any view using it." },
      { code: S`
struct SettingsView: View {
    @AppStorage("username") private var username = ""
    @AppStorage("dailyGoal") private var dailyGoal = 3
    @AppStorage("useMetric") private var useMetric = true

    var body: some View {
        Form {
            TextField("Name", text: $username)
            Stepper("Daily goal: \(dailyGoal)", value: $dailyGoal, in: 1...10)
            Toggle("Metric units", isOn: $useMetric)
        }
    }
}
// Outside SwiftUI: UserDefaults.standard.set(5, forKey: "dailyGoal")
//                  UserDefaults.standard.integer(forKey: "dailyGoal")`, caption: "Settings that survive relaunches, in three lines." },
      { list: [
        "Supported types: `Bool`, `Int`, `Double`, `String`, `URL`, `Data`, and enums with `Int` or `String` raw values.",
        "Keep it small: preferences, flags such as `hasSeenOnboarding`. It isn't a database and isn't secure: never put passwords or tokens there (use the Keychain).",
      ] },
      { h: "A JSON file in the documents directory" },
      { p: "For a list of user data that isn't too large, encode it with `JSONEncoder` and write the `Data` to a file in the app's **documents directory**. Read and decode it at launch." },
      { code: S`
import Foundation

struct Note: Codable, Identifiable {
    var id = UUID()
    var text: String
}

enum NoteStore {
    static let url = URL.documentsDirectory.appending(path: "notes.json")   // iOS 16+

    static func save(_ notes: [Note]) throws {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        let data = try encoder.encode(notes)
        try data.write(to: url, options: .atomic)
    }

    static func load() -> [Note] {
        guard let data = try? Data(contentsOf: url) else { return [] }   // first launch: no file yet
        return (try? JSONDecoder().decode([Note].self, from: data)) ?? []
    }
}`, caption: "Save and load an array of Codable notes. `.atomic` writes to a temporary file first, so a crash can't leave half a file." },
      { tip: "`try?` in `load()` is a deliberate choice here: no file yet should give an empty list. In a real app, log the decoding error so a corrupted file isn't silently replaced by an empty one." },
      { table: [["", "UserDefaults / @AppStorage", "JSON file + Codable", "SwiftData (iOS 17)", "Core Data"],
        ["Best for", "Small settings", "One list or document, moderate size", "Many related records, queries", "The same, older apps, iOS 16 and earlier"],
        ["Data model", "Key → simple value", "Your Codable structs", "`@Model` classes", "Entities in a `.xcdatamodeld` file + `NSManagedObject`"],
        ["Queries / sorting", "None", "Load everything, filter in memory", "`@Query` with `#Predicate` and sort", "`NSFetchRequest` / `@FetchRequest`"],
        ["Relationships", "No", "Nesting only", "Yes, with delete rules", "Yes, with delete rules"],
        ["Saving", "Immediate", "You write the file", "Autosave", "Call `save()` on the context"],
        ["Code needed", "Least", "Little", "Little", "Most"]] },
      { trap: "Storing a large array (hundreds of records, or images) in UserDefaults is a classic wrong answer: it's loaded into memory at launch and rewritten whole. Use a file or SwiftData." },
    ] },

    { id: "swiftdata", title: "SwiftData", blocks: [
      { p: "**SwiftData** (iOS 17) is Apple's Swift-first persistence framework, built on the same storage engine as Core Data but declared entirely in code with macros. Four pieces:" },
      { table: [["Piece", "What it does"],
        ["`@Model` on a class", "Makes it a persisted model (and observable, so views refresh)"],
        ["`.modelContainer(for: Habit.self)`", "Creates the database for those models and puts a context in the environment"],
        ["`@Environment(\\.modelContext)`", "The context: `insert`, `delete`, `save`"],
        ["`@Query`", "Fetches models into a view and keeps the array up to date"]] },
      { code: S`
import SwiftData
import Foundation

@Model
final class Habit {
    @Attribute(.unique) var name: String
    var createdAt: Date
    var isArchived: Bool
    @Relationship(deleteRule: .cascade, inverse: \CheckIn.habit)
    var checkIns: [CheckIn] = []

    init(name: String, createdAt: Date = .now, isArchived: Bool = false) {
        self.name = name
        self.createdAt = createdAt
        self.isArchived = isArchived
    }
}

@Model
final class CheckIn {
    var date: Date
    var habit: Habit?

    init(date: Date) {
        self.date = date
    }
}`, caption: "Two models with a one-to-many relationship." },
      { list: [
        "`@Model` goes on a **class**, not a struct: models are shared, identified objects that the context tracks. The class needs an `init`.",
        "`@Attribute(.unique)`: no two habits can have the same name. Inserting a second one with an existing name **updates** the existing record instead of adding a duplicate (an \"upsert\").",
        "`@Relationship(deleteRule: .cascade)`: deleting a habit deletes its check-ins. The default rule, `.nullify`, would leave them with `habit` set to `nil`.",
        "`inverse:` links the two sides, so setting `checkIn.habit` and appending to `habit.checkIns` stay in sync.",
      ] },
      { code: S`
import SwiftUI
import SwiftData

@main
struct HabitsApp: App {
    var body: some Scene {
        WindowGroup {
            HabitListView()
        }
        .modelContainer(for: Habit.self)      // CheckIn is found through the relationship
    }
}

struct HabitListView: View {
    @Environment(\.modelContext) private var context
    @Query(filter: #Predicate<Habit> { !$0.isArchived },
           sort: \Habit.createdAt, order: .reverse)
    private var habits: [Habit]

    var body: some View {
        NavigationStack {
            List {
                ForEach(habits) { habit in
                    Text(habit.name)
                }
                .onDelete { offsets in
                    for index in offsets {
                        context.delete(habits[index])
                    }
                }
            }
            .navigationTitle("Habits")
            .toolbar {
                Button("Add", systemImage: "plus") {
                    context.insert(Habit(name: "Habit \(habits.count + 1)"))
                }
            }
        }
    }
}

#Preview {
    HabitListView()
        .modelContainer(for: Habit.self, inMemory: true)
}`, caption: "Container on the WindowGroup, context from the environment, a filtered and sorted @Query." },
      { list: [
        "**Insert:** `context.insert(model)`. **Delete:** `context.delete(model)`. **Update:** just change a property: `habit.name = \"Walk\"`.",
        "**Save:** the context from `.modelContainer` **autosaves** (after changes and when the app goes to the background). Call `try context.save()` when you need it written immediately.",
        "**@Query** re-runs when the data changes, so the list updates by itself. `sort:` takes a key path (with `order:`) or an array of `SortDescriptor`s; `filter:` takes a `#Predicate`.",
        "`#Predicate` is a macro that turns a closure into a query the database can run. It supports comparisons, `&&`, `||`, `!` and some String methods such as `contains`, but not arbitrary function calls.",
        "`inMemory: true` in previews gives a fresh, empty store that is never written to disk.",
      ] },
      { p: "What a `@Query` with a filter and sort returns is what this plain-Swift code computes. The difference is that SwiftData runs it in the database and keeps it updated:" },
      { run: S`
struct HabitRow {
    var name: String
    var day: Int          // day it was created
    var isArchived: Bool
}

let all = [
    HabitRow(name: "Read", day: 3, isArchived: false),
    HabitRow(name: "Walk", day: 5, isArchived: false),
    HabitRow(name: "Code", day: 1, isArchived: true),
    HabitRow(name: "Meditate", day: 4, isArchived: false),
]

// @Query(filter: #Predicate { !$0.isArchived }, sort: \.day, order: .reverse)
let shown = all.filter { !$0.isArchived }.sorted { $0.day > $1.day }
print(shown.map { $0.name })

// sort: [SortDescriptor(\.name)]
print(all.sorted { $0.name < $1.name }.map { $0.name })`, out: `["Walk", "Meditate", "Read"]\n["Code", "Meditate", "Read", "Walk"]` },
      { trap: "`@Query` works only inside a SwiftUI **view**, and only when a model container is in the environment. Without `.modelContainer` the app crashes when the view needs the context. In previews, add `.modelContainer(for: Habit.self, inMemory: true)`." },
      { trap: "A `@Query`'s filter and sort are fixed when the property is created. To change them at runtime (a sort picker), pass the choice into a subview and build the query in its `init`: `_habits = Query(sort: ...)`." },
    ] },

    { id: "bughunt-lifecycle", title: "Bug hunt: lifecycle", blocks: [
      { p: "A notes screen with five lifecycle mistakes. Name each problem and its fix before revealing." },
      { bughunt: S`
import SwiftUI

struct NotesScreen: View {
    @Environment(\.scenePhase) private var scenePhase
    @State private var notes: [String] = []
    @State private var draft = ""

    var body: some View {
        List(notes, id: \.self) { Text($0) }
            .onAppear {
                Task { notes = await downloadNotes() }           // [A]
            }
            .onAppear {
                notes.append("Welcome back!")                    // [B]
            }
            .onChange(of: draft) { newValue in                   // [C]
                print("typing", newValue)
            }
            .onChange(of: scenePhase) { _, phase in
                switch phase {
                case .active: print("active")
                case .inactive: print("inactive")
                case .background: print("background")
                }                                                // [D]
            }
            .onChange(of: scenePhase) { _, phase in
                if phase == .inactive { saveNotes() }           // [E]
            }
    }

    func downloadNotes() async -> [String] {
        try? await Task.sleep(for: .seconds(2))
        return ["Buy milk", "Lab viva"]
    }

    func saveNotes() { print("saved", notes.count) }
}`, bugs: [
        ["A", "A `Task` created in `onAppear` isn't tied to the view: it keeps running after the user leaves, and it starts again on every return.", "Use `.task { notes = await downloadNotes() }`, which is cancelled when the view disappears; skip the download if the notes are already loaded."],
        ["B", "`onAppear` runs every time the view appears, so returning to the screen appends another \"Welcome back!\" row (and with `id: \.self`, duplicate rows share an id).", "Guard one-time work with a flag, or show the welcome as separate UI instead of data."],
        ["C", "The one-parameter `onChange` closure is deprecated in iOS 17.", "`.onChange(of: draft) { _, newValue in ... }` or the zero-parameter form."],
        ["D", "`ScenePhase` comes from the SDK and may gain cases; the switch draws a warning about unknown values.", "Add `@unknown default: break`."],
        ["E", "Saving only on `.inactive` also fires for a notification banner or Control Centre, and saving is what matters before suspension.", "Save on `.background` (optionally pause on `.inactive`)."],
      ], caption: "Five defects: none stops the build, all show up in use." },
    ] },
  ],

  projects: [
    { id: "habit-tracker", title: "Habit tracker with SwiftData", level: "Lab",
      goal: "A habit tracker that remembers everything between launches: add habits with an animation, tick them off for today, delete them with a swipe, and sort by name or by newest.",
      concepts: ["@Model classes", "@Relationship with .cascade", ".modelContainer on WindowGroup", "@Environment(\\.modelContext)", "@Query built in init for dynamic sorting", "insert / delete / autosave", "withAnimation(.spring) and .bouncy", "ContentUnavailableView"],
      steps: [
        "Create a new iOS App project in Xcode 16 (iOS 17 target) named HabitTracker. Storage: None (we add SwiftData by hand).",
        "Models.swift: `Habit` has a name, a creation date and a cascade relationship to `CheckIn`. The extension adds `isDoneToday` and `toggleToday()`, which are computed and not stored.",
        "HabitTrackerApp.swift attaches `.modelContainer(for: Habit.self)` to the WindowGroup.",
        "ContentView.swift owns the sort choice and the add bar. Adding a habit inserts it inside `withAnimation(.spring)`.",
        "HabitList.swift builds its `@Query` in `init`, so changing the sort picker gives a new query.",
        "HabitRow.swift toggles today's check-in with a bouncy animation.",
        "Run, add three habits, tick one, then stop the app in Xcode and run again: everything is still there.",
      ],
      files: [
        { name: "Models.swift", code: S`
import Foundation
import SwiftData

@Model
final class Habit {
    var name: String
    var createdAt: Date
    @Relationship(deleteRule: .cascade, inverse: \CheckIn.habit)
    var checkIns: [CheckIn] = []

    init(name: String, createdAt: Date = .now) {
        self.name = name
        self.createdAt = createdAt
    }
}

@Model
final class CheckIn {
    var date: Date
    var habit: Habit?

    init(date: Date) {
        self.date = date
    }
}

extension Habit {
    var isDoneToday: Bool {
        checkIns.contains { Calendar.current.isDateInToday($0.date) }
    }

    func toggleToday() {
        if let index = checkIns.firstIndex(where: { Calendar.current.isDateInToday($0.date) }) {
            let checkIn = checkIns.remove(at: index)
            modelContext?.delete(checkIn)
        } else {
            checkIns.append(CheckIn(date: .now))
        }
    }
}` },
        { name: "HabitTrackerApp.swift", code: S`
import SwiftUI
import SwiftData

@main
struct HabitTrackerApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
        .modelContainer(for: Habit.self)
    }
}` },
        { name: "ContentView.swift", code: S`
import SwiftUI
import SwiftData

struct ContentView: View {
    @Environment(\.modelContext) private var context
    @State private var newName = ""
    @State private var sortByName = false

    private var trimmedName: String {
        newName.trimmingCharacters(in: .whitespaces)
    }

    var body: some View {
        NavigationStack {
            HabitList(sortByName: sortByName)
                .navigationTitle("Habits")
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        Picker("Sort", selection: $sortByName) {
                            Text("Newest").tag(false)
                            Text("Name").tag(true)
                        }
                    }
                }
                .safeAreaInset(edge: .bottom) {
                    HStack {
                        TextField("New habit", text: $newName)
                            .textFieldStyle(.roundedBorder)
                            .onSubmit(add)
                        Button("Add", systemImage: "plus.circle.fill", action: add)
                            .labelStyle(.iconOnly)
                            .font(.title2)
                            .disabled(trimmedName.isEmpty)
                    }
                    .padding()
                    .background(.bar)
                }
        }
    }

    private func add() {
        guard !trimmedName.isEmpty else { return }
        let habit = Habit(name: trimmedName)
        withAnimation(.spring) {
            context.insert(habit)
        }
        newName = ""
    }
}

#Preview {
    ContentView()
        .modelContainer(for: Habit.self, inMemory: true)
}` },
        { name: "HabitList.swift", code: S`
import SwiftUI
import SwiftData

struct HabitList: View {
    @Environment(\.modelContext) private var context
    @Query private var habits: [Habit]

    init(sortByName: Bool) {
        let sort = sortByName
            ? [SortDescriptor(\Habit.name)]
            : [SortDescriptor(\Habit.createdAt, order: .reverse)]
        _habits = Query(sort: sort, animation: .default)
    }

    var body: some View {
        List {
            ForEach(habits) { habit in
                HabitRow(habit: habit)
            }
            .onDelete(perform: delete)
        }
        .overlay {
            if habits.isEmpty {
                ContentUnavailableView("No habits yet", systemImage: "checklist",
                                       description: Text("Add one below."))
            }
        }
    }

    private func delete(at offsets: IndexSet) {
        withAnimation {
            for index in offsets {
                context.delete(habits[index])
            }
        }
    }
}` },
        { name: "HabitRow.swift", code: S`
import SwiftUI

struct HabitRow: View {
    let habit: Habit

    var body: some View {
        let done = habit.isDoneToday
        HStack {
            VStack(alignment: .leading) {
                Text(habit.name)
                    .font(.headline)
                Text("\(habit.checkIns.count) check-ins")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            Button {
                withAnimation(.bouncy) {
                    habit.toggleToday()
                }
            } label: {
                Image(systemName: done ? "checkmark.circle.fill" : "circle")
                    .font(.title)
                    .foregroundStyle(done ? Color.green : Color.secondary)
                    .scaleEffect(done ? 1.15 : 1.0)
            }
            .buttonStyle(.plain)
        }
    }
}` },
      ],
      tests: [
        "Add Read, Walk and Code: each new row animates in and the empty-state view disappears.",
        "Sort by Name shows Code, Read, Walk; Newest shows Code, Walk, Read.",
        "Tick Walk: the circle becomes a green check with a bounce and the count shows 1 check-in. Tick again: it goes back to 0.",
        "Swipe to delete Walk: its check-ins are deleted too (cascade).",
        "Stop the app in Xcode and run it again: the habits and today's ticks are still there (autosave).",
        "Remove `.modelContainer` from the App, run, and explain the crash.",
        "Explain why `isDoneToday` isn't saved in the database.",
      ] },

    { id: "lifecycle-console", title: "Lifecycle Console", level: "Practice",
      goal: "An app that logs its own lifecycle events on screen, so you can test every prediction from the lifecycle experiments: rows appearing, an if-toggled view, push and pop, a sheet, and scene phases.",
      concepts: ["onAppear / onDisappear", "task", "if vs opacity", "NavigationStack push and pop", "sheet with onDismiss", "scenePhase with @unknown default", "@Observable log shared through the environment"],
      steps: [
        "Create an iOS 17 app. `EventLog` is an `@Observable` class holding an array of numbered lines; `add(_:)` appends and also prints to the console.",
        "The App owns the log in `@State` and injects it with `.environment(log)`. It also logs scene phase changes.",
        "`ConsoleRoot` has a NavigationStack with three experiments and the log at the bottom.",
        "Write your predictions on paper, run each experiment, and compare with the log.",
      ],
      files: [{ name: "LifecycleConsoleApp.swift", code: S`
import SwiftUI

@Observable
final class EventLog {
    private(set) var lines: [String] = []
    @ObservationIgnored private var counter = 0

    func add(_ event: String) {
        counter += 1
        let line = "\(counter). \(event)"
        lines.append(line)
        print(line)
    }

    func clear() { lines.removeAll() }
}

@main
struct LifecycleConsoleApp: App {
    @State private var log = EventLog()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            ConsoleRoot()
                .environment(log)
        }
        .onChange(of: scenePhase) { _, phase in
            switch phase {
            case .active: log.add("scene active")
            case .inactive: log.add("scene inactive")
            case .background: log.add("scene background")
            @unknown default: log.add("scene unknown")
            }
        }
    }
}

struct ConsoleRoot: View {
    @Environment(EventLog.self) private var log
    @State private var showBanner = false
    @State private var showSheet = false

    var body: some View {
        NavigationStack {
            List {
                Section("Experiments") {
                    Toggle("Show banner (if)", isOn: $showBanner)
                    if showBanner {
                        Text("I am the banner")
                            .onAppear { log.add("banner appear") }
                            .onDisappear { log.add("banner disappear") }
                    }
                    NavigationLink("Push row list") { RowListScreen() }
                    Button("Present sheet") { showSheet = true }
                }
                Section("Log") {
                    ForEach(Array(log.lines.enumerated()), id: \.offset) { item in
                        Text(item.element).font(.caption.monospaced())
                    }
                }
            }
            .navigationTitle("Lifecycle")
            .toolbar { Button("Clear") { log.clear() } }
            .onAppear { log.add("root appear") }
            .onDisappear { log.add("root disappear") }
            .sheet(isPresented: $showSheet, onDismiss: { log.add("sheet onDismiss") }) {
                Text("Swipe me down")
                    .onAppear { log.add("sheet appear") }
                    .onDisappear { log.add("sheet disappear") }
            }
        }
    }
}

struct RowListScreen: View {
    @Environment(EventLog.self) private var log

    var body: some View {
        List(1...100, id: \.self) { n in
            Text("Row \(n)")
                .onAppear { log.add("row \(n) appear") }
        }
        .navigationTitle("Rows")
        .task { log.add("rows task started") }
        .onDisappear { log.add("rows disappear") }
    }
}` }],
      tests: [
        "Launch: the log starts with `root appear` and a scene phase line. Note which came first.",
        "Toggle the banner on and off twice: you see alternating `banner appear` / `banner disappear`.",
        "Push the row list: only the visible rows log `appear`. Scroll and watch more arrive. Go back: does `root appear` show again?",
        "Present and dismiss the sheet: `sheet appear`, `sheet disappear` and `sheet onDismiss`, but no `root disappear`.",
        "Go to the Home Screen and reopen the app: note the sequence of scene lines.",
      ],
      why: [
        ["Why is `counter` `@ObservationIgnored`?", "No view displays it; it only numbers lines. Ignoring it avoids tracking a value that should never trigger a redraw."],
        ["Why does the log list use `id: \\.offset`?", "Two log lines can have the same text, so the text is not a safe id. In an append-only log the position never changes meaning, so it works; editable data needs a real id."],
        ["Why doesn't adding a log line inside `onAppear` loop forever?", "Appending changes `lines`, which redraws the log section, but a redraw doesn't make an already-visible view appear again, so `onAppear` doesn't refire."],
      ] },
  ],

  traps: [
    ["`onAppear`", "Runs every time the view appears, not once"],
    ["`.task { }` when the view disappears", "Cancelled automatically"],
    ["`.task(id: query)` when `query` changes", "Old task cancelled, new one started"],
    ["`.onChange(of: x) { newValue in }`", "Deprecated in iOS 17: use `{ old, new in }` or `{ }`"],
    ["`.onChange` when set to the same value", "Doesn't run: only real changes"],
    ["Going to background", "active → inactive → background"],
    ["`.animation(.spring)` without `value:`", "Deprecated: write `.animation(.spring, value: x)`"],
    ["`.transition(.slide)` without `withAnimation`", "No transition: the view just appears"],
    ["Default transition", "`.opacity` (fade)"],
    ["`matchedGeometryEffect` ids", "Same `id` in the same `@Namespace`"],
    ["`Codable`", "`Encodable & Decodable`"],
    ["`decode(Habit, from: data)`", "Wrong: pass the type, `Habit.self`"],
    ["Missing key for a non-optional property", "`DecodingError.keyNotFound`"],
    ["Missing key for an optional property", "Decodes as `nil`"],
    ["Default JSON key order", "Not guaranteed: add `.sortedKeys`"],
    ["`Date` with the default strategy", "A number, not an ISO string: set `.iso8601`"],
    ["Big arrays in UserDefaults", "Wrong tool: use a file or SwiftData"],
    ["`@Model struct Habit`", "Wrong: `@Model` needs a class"],
    ["`@Query` without `.modelContainer`", "Crash: no model context in the environment"],
    ["Default delete rule", "`.nullify`; use `.cascade` to delete children"],
    ["`onAppear` on rows inside a `ForEach` in a `List`", "Fires per row, lazily as rows scroll in"],
    ["View hidden with `.opacity(0)`", "No `onDisappear`: it's still in the hierarchy; `if` removes it"],
    ["Presenting a `.sheet`", "The presenting view's `onDisappear` doesn't run"],
    ["`switch scenePhase` with only three cases", "Warning: add `@unknown default`"],
  ],

  quiz: [
    { q: "Which modifier runs async work and cancels it automatically when the view disappears?", options: [".onAppear", ".onChange", ".onDisappear", ".task"], answer: 3 },
    { q: "What does `.task(id: query)` do when `query` changes?", options: ["Nothing", "Runs a second task alongside the first", "Cancels the running task and starts a new one", "Throws an error"], answer: 2 },
    { q: "In iOS 17, which `onChange` closure form is current?", options: ["{ newValue in }", "{ oldValue, newValue in }", "{ change in change.new }", "onChange has no closure"], answer: 1, why: "The one-parameter form is deprecated in iOS 17; the zero-parameter form `{ }` is also current." },
    { q: "How many times does `onAppear` run if the user pushes a detail screen and comes back twice?", options: ["Once", "Twice", "Three times", "Never after the first launch"], answer: 2, why: "Once at first, then once on each return." },
    { q: "Which scene phase means the app is visible but not receiving input?", options: [".active", ".background", ".suspended", ".inactive"], answer: 3 },
    { q: "Where is the best place to save data when the app is leaving the screen?", options: ["When scenePhase becomes .background", "In the view's init", "In onAppear", "In the App's init"], answer: 0 },
    { q: "What is the difference between `.animation(_:value:)` and `withAnimation`?", options: ["None", "The first is attached to a view; the second wraps the state change", "withAnimation only works on iOS 18", "The first can't use springs"], answer: 1 },
    { q: "A view with `.transition(.slide)` is inserted by `show.toggle()` with no animation. What happens?", options: ["It slides in", "It fades in", "It appears instantly", "Compile error"], answer: 2, why: "Transitions only play when the insertion happens inside an animation." },
    { q: "Which transition uses different effects for appearing and disappearing?", options: [".combined", ".asymmetric(insertion:removal:)", ".move(edge:)", ".opacity"], answer: 1 },
    { q: "What does `matchedGeometryEffect` need?", options: ["An @State Bool only", "A NavigationStack", "A GeometryReader", "The same id in a shared @Namespace"], answer: 3 },
    { q: "What is `Codable`?", options: ["A protocol for JSON only", "A type alias for Encodable & Decodable", "A class from SwiftData", "A property wrapper"], answer: 1 },
    { q: "JSON uses the key `roll_no` but your property is `rollNumber`. What do you add?", options: ["A CodingKeys enum with `case rollNumber = \"roll_no\"`", "@AppStorage", "A computed property", "Nothing: Swift matches it"], answer: 0, why: "Or set `keyDecodingStrategy = .convertFromSnakeCase` on the decoder." },
    { q: "A non-optional property's key is missing from the JSON. What happens?", options: ["It gets a default value", "It becomes nil", "decode throws DecodingError.keyNotFound", "The key is ignored"], answer: 2 },
    { q: "Which `outputFormatting` gives readable JSON with keys in a stable order?", options: [".withoutEscapingSlashes", ".iso8601", ".convertToSnakeCase", "[.prettyPrinted, .sortedKeys]"], answer: 3 },
    { q: "What is the right place for a user's 'dark mode' preference?", options: ["SwiftData", "A JSON file", "@AppStorage", "Core Data"], answer: 2 },
    { q: "Which attribute stops two models from sharing the same value of a property?", options: ["@Attribute(.unique)", "@Relationship(.unique)", "@Unique", "#Predicate"], answer: 0 },
    { q: "Where is `.modelContainer(for: Habit.self)` usually attached?", options: ["On each @Model class", "On every @Query", "In Info.plist", "On the WindowGroup in the App"], answer: 3 },
    { q: "With `@Relationship(deleteRule: .cascade)` on `habit.checkIns`, deleting a habit…", options: ["Fails while check-ins exist", "Deletes its check-ins too", "Sets each check-in's habit to nil", "Deletes every habit"], answer: 1, why: "`.nullify`, the default, would set `habit` to nil instead." },
    { q: "Do you have to call `context.save()` after `context.insert` in a typical SwiftData app?", options: ["Yes, always, or nothing is stored", "No: the main context autosaves; call save() only to write immediately", "Only on iOS 18", "Only for deletes"], answer: 1 },
    { q: "A List of 300 rows has `.onAppear { print(n) }` on each row. Roughly how many lines print at launch?", options: ["1", "About one screenful", "300", "0"], answer: 1, why: "List creates rows lazily, so only rows about to be shown appear." },
    { q: "A view is hidden with `.opacity(0)`. Does its `onDisappear` run?", options: ["Yes", "No", "Only in a List", "Only on iPad"], answer: 1, why: "It is still in the view hierarchy. Use `if` to remove it." },
    { q: "Screen A presents a `.sheet`. Which of A's modifiers runs?", options: ["onDisappear", "onAppear again", "Neither", "Both"], answer: 2 },
    { q: "Why add `@unknown default` to a switch over `ScenePhase`?", options: ["ScenePhase is optional", "The SDK enum may gain cases in future", "It's required for all enums", "It makes the switch faster"], answer: 1 },
  ],

  viva: [
    ["onAppear vs task?", "`onAppear` is synchronous and runs every time the view appears. `.task` runs async work before the view appears and is cancelled automatically when the view disappears."],
    ["What is task(id:) for?", "It restarts the task whenever the id value changes, cancelling the previous run. It's useful for searching as the user types or reloading when a selection changes."],
    ["How does onChange work in iOS 17?", "`.onChange(of: value) { oldValue, newValue in }` runs when the Equatable value changes. There's also a zero-parameter form, and `initial: true` runs it on first appearance too."],
    ["What is scenePhase?", "An environment value with three states: active, inactive and background. Apps watch it to pause work when inactive and save data when moving to the background."],
    ["Implicit vs explicit animation?", "Implicit: `.animation(_:value:)` on a view animates that view whenever the value changes. Explicit: `withAnimation { }` animates every view affected by the state change inside the closure."],
    ["What is a transition?", "How a view animates when it is inserted into or removed from the hierarchy, such as `.opacity`, `.slide`, `.scale` or `.move(edge:)`. It only plays when the change happens inside an animation."],
    ["What does matchedGeometryEffect do?", "It links two views with the same id in a shared @Namespace, so when one replaces the other inside an animation, SwiftUI animates the size and position between them."],
    ["What is Codable?", "A type alias for Encodable and Decodable. If all stored properties are Codable, Swift synthesises the conformance, so JSONEncoder and JSONDecoder can convert the type to and from JSON."],
    ["What are CodingKeys?", "A nested String enum conforming to CodingKey that maps property names to the external key names. Properties left out of it are not encoded or decoded."],
    ["How do you handle decoding errors?", "Wrap `try decoder.decode` in do/catch and catch `DecodingError` cases such as keyNotFound and typeMismatch to show a useful message. `try?` hides the reason."],
    ["How do you decode ISO 8601 dates?", "Set `decoder.dateDecodingStrategy = .iso8601`. By default Date is encoded as a number of seconds, not a string."],
    ["UserDefaults vs files vs SwiftData?", "UserDefaults for small settings. A Codable JSON file for one moderate-size document or list. SwiftData for many records you need to query, sort and relate."],
    ["What is @AppStorage?", "A SwiftUI property wrapper that reads and writes a UserDefaults key and refreshes the view when it changes. It supports simple types like Bool, Int, Double, String, URL and Data."],
    ["What are the main parts of SwiftData?", "`@Model` classes define the schema, `.modelContainer` creates the store, the `modelContext` inserts and deletes, and `@Query` fetches data into views and keeps it updated."],
    ["Why is @Model a class, not a struct?", "A persisted record has an identity and is shared: several views and the context must see the same object and its changes. That needs reference semantics."],
    ["What is a delete rule?", "It says what happens to related objects when one is deleted. `.cascade` deletes them too; `.nullify` (the default) just clears their reference."],
    ["SwiftData vs Core Data?", "SwiftData (iOS 17) declares models in Swift code with macros and integrates with SwiftUI through @Query. Core Data uses a visual model file and NSManagedObject subclasses, needs more code, and works on older iOS versions."],
    ["When does onAppear run for rows in a List?", "Per row, when each row is about to appear, because List builds rows lazily. Scrolling away and back runs it again. In a non-lazy VStack every row appears at once."],
    ["Does presenting a sheet call the presenting view's onDisappear?", "No. A standard sheet leaves the presenting view in place, so neither its onDisappear nor a second onAppear runs. Use the sheet's onDismiss for follow-up work."],
    ["What do you log when pushing and popping in a NavigationStack?", "Push: the detail appears and the root disappears. Pop: the detail disappears and the root appears again. The order within each step isn't guaranteed, so code mustn't depend on it."],
    ["@unknown default vs default for ScenePhase?", "Both compile. @unknown default handles future cases but still warns when a new SDK adds one you haven't listed; default silently absorbs them."],
  ],
};
