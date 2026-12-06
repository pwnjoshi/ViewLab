// Session 0: Exam essentials. The highest-value topics in one plain-language lesson, each with a live
// app preview. Deeper detail lives in s3–s7 (links in each section); this lesson is the short version.
const S = String.raw;

export default {
  id: "s0", n: 0, minutes: 60,
  title: "Exam essentials (start here)",
  covers: "Views, stacks, modifiers, @State, @Binding, forms, List, NavigationStack, sheets, @Observable",
  summary: "Short on time? This lesson covers the topics that come up most in the MCQ, the Xcode practical and the viva, in plain words, with a live app preview beside every example.",
  goals: [
    "Read any small SwiftUI screen and say what it shows",
    "Pick the right tool: `@State`, `@Binding` or `@Observable`",
    "Build the classic practical app: a form, a list and a detail screen",
    "Answer the most common viva questions in one or two sentences",
  ],
  sections: [
    { id: "how", title: "How a SwiftUI screen works", blocks: [
      { p: "A screen is a **struct** that conforms to `View`. It has one required property, `body`, which **describes** what to show. You never change the screen directly: you change **data**, and SwiftUI calls `body` again to redraw." },
      { preview: S`
import SwiftUI

struct WelcomeView: View {
    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: "graduationcap.fill")
                .font(.largeTitle)
                .foregroundStyle(.blue)
            Text("Hello, student!")
                .font(.title)
                .bold()
            Text("Your exam is easier than it looks.")
                .foregroundStyle(.secondary)
        }
        .padding()
    }
}`, caption: "The smallest useful screen" },
      { list: [
        "`struct WelcomeView: View`: a view is a value type (struct), cheap to create and throw away.",
        "`var body: some View`: `some View` means \"one specific view type, the compiler knows which\". You don't have to write the long real type.",
        "`Image(systemName:)` shows an **SF Symbol**, Apple's built-in icon set.",
        "`.font`, `.bold()`, `.padding()` are **modifiers**: each returns a new, changed view.",
      ] },
      { tip: "Viva one-liner: \"SwiftUI is **declarative**: I describe the UI for the current state, and SwiftUI updates the screen when the state changes.\"" },
      { note: "More detail: session 3, *Views, body and some View*." },
    ] },

    { id: "layout", title: "Layout: stacks and modifiers", blocks: [
      { table: [["Container", "Arranges children", "Think of it as"], ["`VStack`", "top to bottom", "a column"], ["`HStack`", "left to right", "a row"], ["`ZStack`", "on top of each other", "layers"], ["`Spacer()`", "pushes things apart", "a spring"]] },
      { preview: S`
import SwiftUI

struct ContactRow: View {
    var body: some View {
        VStack(spacing: 16) {
            HStack {
                Image(systemName: "person.crop.circle.fill")
                    .font(.largeTitle)
                    .foregroundStyle(.teal)
                VStack(alignment: .leading) {
                    Text("Riya Sharma")
                        .font(.headline)
                    Text("Class monitor")
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Image(systemName: "phone.fill")
                    .foregroundStyle(.green)
            }
            .padding()
            .background(.gray.opacity(0.15))
            .clipShape(RoundedRectangle(cornerRadius: 14))
            Spacer()
        }
        .padding()
    }
}`, caption: "VStack inside an HStack: the most common row layout" },
      { h: "Modifier order matters" },
      { p: "Each modifier wraps the view so far. `.padding().background(.yellow)` colours the padding too; `.background(.yellow).padding()` colours only the text and adds empty space outside." },
      { preview: S`
import SwiftUI

struct OrderDemo: View {
    var body: some View {
        VStack(spacing: 30) {
            Text("Padding first")
                .padding()
                .background(.yellow)
            Text("Background first")
                .background(.yellow)
                .padding()
        }
    }
}`, caption: "Same two modifiers, different order, different result" },
      { trap: "This is one of the most common MCQs. Read modifiers **top to bottom**, each one wrapping everything above it." },
    ] },

    { id: "state", title: "@State: data that changes the screen", blocks: [
      { p: "A view struct can't change its own normal properties. `@State` gives the view a small piece of storage that SwiftUI keeps **outside** the struct. When it changes, `body` runs again and the screen updates." },
      { preview: S`
import SwiftUI

struct WaterCounter: View {
    @State private var glasses = 0

    var body: some View {
        VStack(spacing: 20) {
            Text("\(glasses) glasses today")
                .font(.title)
            Button("Drink a glass") {
                glasses += 1
            }
            .buttonStyle(.borderedProminent)
            Button("Reset", role: .destructive) {
                glasses = 0
            }
        }
    }
}`, caption: "Starts at 0; in Xcode each tap adds one", },
      { list: [
        "Mark it `private`: the state belongs to this view only.",
        "Use `@State` for simple values this one screen owns: numbers, text, true/false.",
        "Without `@State`, `glasses += 1` doesn't even compile: \"self is immutable\".",
      ] },
      { reveal: "If `glasses` were a plain `var` (no `@State`), what happens when you build?", answer: "A compile error: **Left side of mutating operator isn't mutable: 'self' is immutable**. `body` can't change the struct's own properties." },
    ] },

    { id: "binding", title: "@Binding and the $ sign", blocks: [
      { p: "Controls like `TextField` and `Toggle` must both **read** and **write** your state. You give them a **binding** with `$`: `$name` means \"a two-way link to `name`\", not its value." },
      { table: [["You write", "You get", "Used for"], ["`name`", "the value (\"Asha\")", "showing it: `Text(name)`"], ["`$name`", "a Binding (read + write)", "editing it: `TextField(\"Name\", text: $name)`"]] },
      { preview: S`
import SwiftUI

struct LampView: View {
    @State private var isOn = false

    var body: some View {
        VStack(spacing: 20) {
            Text(isOn ? "Light is ON" : "Light is OFF")
                .font(.title)
            Toggle("Light", isOn: $isOn)
            Button("Flip it") {
                isOn.toggle()
            }
            .buttonStyle(.bordered)
        }
        .padding()
    }
}`, caption: "The Toggle gets `$isOn` (to write), the Text reads `isOn`: flip either one" },
      { p: "A child view that should edit its **parent's** state declares `@Binding var x`, and the parent passes `$x`. The parent stays the single **source of truth**." },
      { code: S`
struct ParentView: View {
    @State private var isOn = false          // the source of truth
    var body: some View {
        VStack {
            Text(isOn ? "Light is ON" : "Light is OFF")
            LightSwitch(isOn: $isOn)          // pass a binding with $
        }
    }
}

struct LightSwitch: View {
    @Binding var isOn: Bool                  // no default value, no private
    var body: some View {
        Toggle("Light", isOn: $isOn)
    }
}`, caption: "Parent owns the data with @State; the child edits it through @Binding" },
      { trap: "`@Binding` never has a default value and is never `private`: the parent must pass it in. `@State` should be `private`." },
    ] },

    { id: "forms", title: "Forms and controls", blocks: [
      { p: "Almost every practical includes a form. `Form` gives you the grouped iOS settings look for free. Every control takes a **binding** to a `@State` value." },
      { preview: S`
import SwiftUI

struct RegisterView: View {
    @State private var name = ""
    @State private var year = 2
    @State private var hostel = false
    @State private var branch = "CSE"

    var body: some View {
        Form {
            Section("Student") {
                TextField("Full name", text: $name)
                Text("Hello, \(name)")
                Stepper("Year: \(year)", value: $year, in: 1...4)
                Picker("Branch", selection: $branch) {
                    Text("CSE").tag("CSE")
                    Text("ECE").tag("ECE")
                    Text("ME").tag("ME")
                }
            }
            Section {
                Toggle("Needs hostel", isOn: $hostel)
            }
            Section {
                Button("Register") {
                    print("Registered \(name)")
                }
                .disabled(name.isEmpty)
            }
        }
    }
}`, caption: "Register stays disabled until a name is typed" },
      { table: [["Control", "Binding type"], ["`TextField`, `SecureField`", "`Binding<String>`"], ["`Toggle`", "`Binding<Bool>`"], ["`Stepper`, `Slider`", "a number (`Int` / `Double`)"], ["`Picker`", "the type of the `.tag` values"], ["`DatePicker`", "`Binding<Date>`"]] },
      { trap: "In a `Picker`, each option's `.tag(...)` must have the **same type** as the selection. A `String` selection with `Int` tags never selects anything." },
    ] },

    { id: "list", title: "Lists of data", blocks: [
      { p: "`List` shows rows that scroll. Give it an array, and tell SwiftUI how to tell items apart: either the items are `Identifiable` (they have an `id`), or you say `id: \\.self` for simple values like strings." },
      { preview: S`
import SwiftUI

struct SubjectsView: View {
    var body: some View {
        List {
            ForEach(["Maths", "Physics", "Swift"], id: \.self) { subject in
                Label("\(subject)", systemImage: "book.fill")
            }
        }
    }
}`, caption: "Simple values: tell List how to tell them apart with `id: \\.self`" },
      { p: "A list that **changes**: keep the array in `@State`, and the buttons edit it. Tap them:" },
      { preview: S`
import SwiftUI

struct TasksView: View {
    @State private var tasks = ["Revise @State", "Build a List"]

    var body: some View {
        VStack {
            Text("\(tasks.count) tasks left")
                .font(.headline)
            List {
                ForEach(tasks, id: \.self) { task in
                    Label("\(task)", systemImage: "checkmark.circle")
                }
            }
            Button("Add task") {
                tasks.append("Practise navigation")
            }
            Button("Clear all") {
                tasks.removeAll()
            }
        }
    }
}`, caption: "Changing the @State array redraws the list" },
      { p: "For your own data, make the type `Identifiable`. This is what you write in the practical:" },
      { code: S`
struct Subject: Identifiable {
    let id = UUID()          // a new unique id for every subject
    let name: String
    let icon: String
}

struct SubjectsView: View {
    let subjects = [
        Subject(name: "Maths", icon: "function"),
        Subject(name: "Physics", icon: "atom"),
        Subject(name: "Swift", icon: "swift")
    ]

    var body: some View {
        List(subjects) { subject in            // no id: needed, Subject is Identifiable
            Label(subject.name, systemImage: subject.icon)
        }
    }
}`, caption: "Identifiable structs in a List" },
      { list: [
        "`Identifiable` = the type has an `id` property that is unique. `UUID()` makes a new unique id.",
        "`List(items) { item in ... }` builds one row per item. `ForEach` does the same inside any container.",
        "To delete rows: `ForEach(...) { }.onDelete { offsets in items.remove(atOffsets: offsets) }`, and the array must be `@State`.",
      ] },
      { trap: "`List(names) { ... }` with plain `String`s fails to compile: `String` isn't `Identifiable`. Write `List(names, id: \\.self)`." },
    ] },

    { id: "nav", title: "Navigation: push, sheet and alert", blocks: [
      { p: "Wrap the first screen in **one** `NavigationStack`. A `NavigationLink` pushes a detail screen (with a back button for free). `.navigationTitle` goes on the view **inside** the stack, not on the stack." },
      { preview: S`
import SwiftUI

struct CitiesView: View {
    let cities = ["Dehradun", "Delhi", "Mumbai", "Pune"]

    var body: some View {
        NavigationStack {
            List {
                ForEach(cities, id: \.self) { city in
                    NavigationLink("\(city)") {
                        Text("Welcome to \(city)")
                            .font(.title)
                    }
                }
            }
            .navigationTitle("Cities")
        }
    }
}`, caption: "In Xcode, tapping a city pushes its detail screen" },
      { table: [["Want", "Use", "Shown by"], ["Go deeper (back button)", "`NavigationLink`", "the user tapping a row"], ["A card that slides up", "`.sheet(isPresented: $show)`", "setting a `Bool` to `true`"], ["A short message", "`.alert(\"Title\", isPresented: $show)`", "setting a `Bool` to `true`"], ["Bottom tabs", "`TabView` + `.tabItem`", "always visible"]] },
      { preview: S`
import SwiftUI

struct AccountView: View {
    @State private var showAlert = false
    @State private var showSheet = false

    var body: some View {
        VStack(spacing: 20) {
            Button("Edit profile") {
                showSheet = true
            }
            .buttonStyle(.borderedProminent)
            Button("Delete account", role: .destructive) {
                showAlert = true
            }
        }
        .alert("Are you sure?", isPresented: $showAlert) {
            Button("Delete", role: .destructive) { }
            Button("Cancel", role: .cancel) { }
        }
        .sheet(isPresented: $showSheet) {
            VStack(spacing: 16) {
                Text("Edit your profile")
                    .font(.title2)
                Button("Done") {
                    showSheet = false
                }
            }
            .padding()
        }
    }
}`, caption: "Sheets and alerts are driven by a Bool in @State: tap both buttons" },
      { trap: "`NavigationView` is the **old** API (deprecated). Use `NavigationStack` from iOS 16. Don't nest a second `NavigationStack` inside a pushed screen." },
    ] },

    { id: "shared", title: "Sharing data between screens: @Observable", blocks: [
      { p: "When **several screens** need the same data (a cart, a to-do list), put it in a **class** marked `@Observable`. Views that read its properties update automatically when they change." },
      { code: S`
import SwiftUI
import Observation

@Observable
class Cart {
    var items: [String] = []
    var count: Int { items.count }
}

struct ShopView: View {
    @State private var cart = Cart()          // the screen that CREATES it uses @State

    var body: some View {
        NavigationStack {
            VStack {
                Text("Items: \(cart.count)")
                Button("Add apple") { cart.items.append("Apple") }
                NavigationLink("View cart") { CartView(cart: cart) }
            }
        }
    }
}

struct CartView: View {
    var cart: Cart                             // just a normal property: it's a class
    var body: some View {
        List(cart.items, id: \.self) { Text($0) }
    }
}`, caption: "Create with @State, pass it down as a plain property" },
      { table: [["Situation", "Use"], ["One screen, simple value", "`@State private var`"], ["Child edits parent's value", "`@Binding var`"], ["Many screens share an object", "`@Observable class`, created with `@State`"], ["Need `$` on an observable passed in", "`@Bindable var model`"], ["Whole app needs it", "`.environment(model)` + `@Environment(Model.self)`"]] },
      { note: "Older code uses `ObservableObject` + `@Published` + `@StateObject` / `@ObservedObject`. Know the names for the MCQ; write `@Observable` in new code (iOS 17)." },
    ] },

    { id: "values", title: "Struct vs class (always asked)", blocks: [
      { p: "A **struct** is copied when you assign it: two separate values. A **class** is shared: two names for the same object. Try it:" },
      { predict: S`
struct Score { var points = 0 }
class Player { var points = 0 }

var a = Score()
var b = a
b.points = 10

let p = Player()
let q = p
q.points = 10

print(a.points, p.points)`, out: "0 10\n", options: ["0 10\n", "10 10\n", "0 0\n", "10 0\n"] },
      { list: [
        "SwiftUI views are **structs**: cheap, copied, recreated often.",
        "Shared, changing data (the `@Observable` model) is a **class**.",
        "`let` on a class still lets you change its `var` properties; `let` on a struct does not.",
      ] },
    ] },

    { id: "lifecycle", title: "When code runs: onAppear and task", blocks: [
      { list: [
        "`.onAppear { }`: runs when the view appears on screen. Good for setting up or logging.",
        "`.task { }`: like `onAppear` but for `async` work (loading data); it's **cancelled automatically** when the view goes away.",
        "`.onDisappear { }`: when the view leaves the screen.",
        "`.onChange(of: value) { }`: runs when a value changes.",
      ] },
      { reveal: "A list pushes a detail screen that has `.onAppear { print(\"detail\") }`. You open it, go back, and open it again. How many times is \"detail\" printed?", answer: "**Twice**: `onAppear` runs every time the view comes on screen, not only the first time." },
      { tip: "Practical checklist before you say \"done\": app builds, every button does something, the list scrolls, back navigation works, empty input is handled (button disabled or a message)." },
    ] },
  ],

  projects: [
    { id: "s0-marks", title: "Marks tracker (the classic practical)", level: "Lab", minutes: 40,
      goal: "A list of subjects with marks. Add a subject with a form in a sheet, delete with a swipe, and show the average at the top.",
      concepts: ["@State array", "List + ForEach + onDelete", "sheet", "Form + disabled", "Identifiable"],
      steps: [
        "Make `struct Mark: Identifiable` with `id`, `subject` and `score`.",
        "Keep `@State private var marks: [Mark]` in the main view, with two sample marks.",
        "Show them in a `List` with `ForEach`, and add `.onDelete`.",
        "Show the average above the list (or \"No marks yet\" when empty).",
        "A toolbar `+` button sets `showAdd = true`; the `.sheet` shows a `Form` with a `TextField` and a `Stepper`.",
        "The Save button is disabled while the subject is empty; Save appends and dismisses.",
      ],
      tests: ["Starts with 2 marks and the right average", "Adding a mark updates the list and the average", "Save is disabled with an empty name", "Swipe to delete works", "With no marks, no crash (no divide by zero)"],
      files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct Mark: Identifiable {
    let id = UUID()
    var subject: String
    var score: Int
}

struct ContentView: View {
    // TODO: @State array of marks with two samples
    // TODO: @State showAdd flag

    var body: some View {
        NavigationStack {
            Text("Build the list here")
                .navigationTitle("My Marks")
        }
    }
}` }],
      solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct Mark: Identifiable {
    let id = UUID()
    var subject: String
    var score: Int
}

struct ContentView: View {
    @State private var marks = [Mark(subject: "Maths", score: 80), Mark(subject: "Swift", score: 92)]
    @State private var showAdd = false

    var average: String {
        guard !marks.isEmpty else { return "No marks yet" }
        let total = marks.reduce(0) { $0 + $1.score }
        return "Average: \(total / marks.count)"
    }

    var body: some View {
        NavigationStack {
            List {
                Section { Text(average).font(.headline) }
                ForEach(marks) { mark in
                    HStack {
                        Text(mark.subject)
                        Spacer()
                        Text("\(mark.score)").bold()
                    }
                }
                .onDelete { offsets in marks.remove(atOffsets: offsets) }
            }
            .navigationTitle("My Marks")
            .toolbar {
                Button("Add", systemImage: "plus") { showAdd = true }
            }
            .sheet(isPresented: $showAdd) {
                AddMarkView(marks: $marks)
            }
        }
    }
}

struct AddMarkView: View {
    @Binding var marks: [Mark]
    @Environment(\.dismiss) private var dismiss
    @State private var subject = ""
    @State private var score = 50

    var body: some View {
        NavigationStack {
            Form {
                TextField("Subject", text: $subject)
                Stepper("Score: \(score)", value: $score, in: 0...100, step: 5)
            }
            .navigationTitle("New mark")
            .toolbar {
                Button("Save") {
                    marks.append(Mark(subject: subject, score: score))
                    dismiss()
                }
                .disabled(subject.trimmingCharacters(in: .whitespaces).isEmpty)
            }
        }
    }
}` }],
      why: [
        ["Why is `marks` `@State` in ContentView but `@Binding` in AddMarkView?", "ContentView **owns** the array (source of truth). The sheet only **edits** it, so it gets a binding passed with `$marks`."],
        ["Why the `guard !marks.isEmpty`?", "Dividing by `marks.count` when it's 0 would crash. The guard shows a message instead."],
        ["Why does `Mark` conform to `Identifiable`?", "So `ForEach(marks)` can tell rows apart, which deleting and animating need."],
      ] },
  ],

  traps: [
    ["`.padding().background(.red)` vs `.background(.red).padding()`", "First colours the padding too; second only behind the content"],
    ["`var count = 0` then `count += 1` in a view", "Compile error: self is immutable. Use `@State`"],
    ["`TextField(\"Name\", text: name)`", "Compile error: needs a binding, `$name`"],
    ["`@Binding var x = false`", "Wrong: a binding has no default; the parent passes it"],
    ["`List(strings) { }`", "Error: String isn't Identifiable. Add `id: \\.self`"],
    ["`.navigationTitle` on the `NavigationStack`", "Does nothing: put it on the view inside"],
    ["`NavigationView`", "Deprecated: use `NavigationStack`"],
    ["Struct copy then change the copy", "The original is unchanged"],
    ["Class copy then change the copy", "Both names see the change: same object"],
    ["`Picker` tags of a different type than the selection", "Nothing gets selected"],
  ],

  quiz: [
    { q: "What does `some View` mean in `var body: some View`?", options: ["Any view, decided at run time", "One specific view type that the compiler knows", "An optional view", "A view protocol you must implement"], answer: 1, why: "It's an opaque type: one concrete type, hidden from you but known to the compiler." },
    { q: "Which container places views on top of each other?", options: ["VStack", "HStack", "ZStack", "LazyVStack"], answer: 2 },
    { q: "Which modifier order puts the yellow colour behind the padding as well as the text?", options: ["`.background(.yellow).padding()`", "`.padding().background(.yellow)`", "Both are the same", "Neither"], answer: 1, why: "`.padding()` first makes the view bigger; `.background` then fills that bigger view." },
    { q: "Why does a view need `@State` to change a counter?", options: ["To make it public", "Because `body` can't change the struct's own stored properties", "To run on a background thread", "It doesn't need it"], answer: 1 },
    { q: "What does `$name` give you when `name` is `@State var name = \"\"`?", options: ["The string value", "A `Binding<String>` that reads and writes `name`", "An optional string", "A copy of the string"], answer: 1 },
    { q: "A child view must edit a Bool owned by its parent. The child declares:", options: ["`@State var isOn: Bool`", "`@Binding var isOn: Bool`", "`var isOn: Bool`", "`@Environment var isOn`"], answer: 1 },
    { q: "`List(names) { Text($0) }` where `names: [String]` fails because…", options: ["List can't show strings", "String isn't Identifiable; add `id: \\.self`", "You must use ForEach", "Text can't take $0"], answer: 1 },
    { q: "Which property makes a struct `Identifiable`?", options: ["`name`", "`id`", "`hashValue`", "`key`"], answer: 1 },
    { q: "Which is the current way to push a detail screen?", options: ["`NavigationView` + `NavigationLink`", "`NavigationStack` + `NavigationLink`", "`.sheet`", "`TabView`"], answer: 1 },
    { q: "Where should `.navigationTitle(\"Home\")` go?", options: ["On the `NavigationStack`", "On the view inside the `NavigationStack`", "On the `App`", "In `Info.plist`"], answer: 1 },
    { q: "How is a `.sheet(isPresented: $show)` opened?", options: ["By calling `present()`", "By setting `show = true`", "Automatically on appear", "By a NavigationLink"], answer: 1 },
    { q: "Several screens share a shopping cart. The best iOS 17 choice is:", options: ["A global `var`", "An `@Observable` class created once with `@State`", "A `@Binding` struct", "`@AppStorage`"], answer: 1 },
    { q: "`var b = a; b.points = 10` where `a` is a struct with `points = 0`. What is `a.points`?", options: ["0", "10", "nil", "Compile error"], answer: 0, why: "Structs are copied on assignment." },
    { q: "Same code, but `a` is an instance of a class. What is `a.points`?", options: ["0", "10", "nil", "Compile error"], answer: 1, why: "Classes are shared references: `b` and `a` are the same object." },
    { q: "Which runs async work and is cancelled automatically when the view disappears?", options: ["`.onAppear`", "`.task`", "`.onChange`", "`init`"], answer: 1 },
    { q: "Which control needs a `Binding<Bool>`?", options: ["TextField", "Stepper", "Toggle", "Slider"], answer: 2 },
  ],

  viva: [
    ["What is SwiftUI?", "Apple's declarative UI framework: I describe what the screen should look like for the current data, and SwiftUI updates it when the data changes."],
    ["Why are SwiftUI views structs?", "They are lightweight descriptions that are cheap to create and copy; SwiftUI rebuilds them often. Structs are value types, so there are no shared-state surprises."],
    ["What is `@State`?", "A property wrapper that stores a value owned by the view outside the struct. Changing it makes SwiftUI recompute `body`."],
    ["Difference between `@State` and `@Binding`?", "`@State` owns the data (source of truth). `@Binding` is a two-way reference to data owned by someone else, usually the parent."],
    ["What does the `$` do?", "It gives the projected value of a property wrapper: for `@State` that is a `Binding`, so a control can read and write it."],
    ["What is `some View`?", "An opaque return type: `body` returns one concrete view type, which the compiler knows but I don't have to write."],
    ["What is a modifier?", "A method like `.padding()` that returns a new view wrapping the old one. Order matters because each wraps the previous result."],
    ["Why must items in a List be Identifiable?", "SwiftUI needs a stable id to know which row is which when items are added, removed or moved."],
    ["Difference between `NavigationLink` and `.sheet`?", "A link pushes a screen onto the navigation stack with a back button; a sheet slides a separate screen up over the current one."],
    ["What is `@Observable`?", "A macro (iOS 17) that makes a class's properties observable, so any view reading them updates when they change."],
    ["Struct vs class?", "A struct is a value type and is copied; a class is a reference type and is shared. Classes support inheritance; structs don't."],
    ["`onAppear` vs `task`?", "Both run when the view appears; `task` supports async code and is cancelled automatically when the view disappears."],
  ],
};
