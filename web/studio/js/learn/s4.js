// Session 4: State, bindings, controls and forms. Format reference: see learn/README.md and s1.js.
const S = String.raw;

export default {
  id: "s4", n: 4, minutes: 30,
  title: "State, bindings, controls and forms",
  covers: "@State, @Binding, controls, Form, @FocusState, @AppStorage",
  summary: "Where a SwiftUI screen keeps its data, how a child view edits its parent's data, every common input control, and forms that validate, move focus and remember settings.",
  goals: [
    "Explain why SwiftUI recomputes `body` and why plain stored properties can't change",
    "Choose between @State, @Binding and @AppStorage, and name the source of truth",
    "Build forms with TextField, SecureField, Toggle, Slider, Stepper, Picker and DatePicker",
    "Move and dismiss the keyboard with @FocusState",
    "Write validation logic as plain Swift and connect it to `disabled()`",
  ],
  sections: [
    { id: "why-state", title: "Why views need state", blocks: [
      { p: "A SwiftUI view is a **struct**: a cheap description of the screen, not the screen itself. SwiftUI calls `body` to get that description, and calls it **again** whenever data the view reads changes. This is **declarative** UI: you describe the screen for the current data; SwiftUI works out what changed on screen." },
      { p: "`body` is a non-mutating computed property, so it can't change the view's own stored properties. That is exactly the rule plain Swift applies to any struct method that isn't `mutating`." },
      { fails: S`
struct Profile {
    var name = ""
}
let profile = Profile()
profile.name = "Asha"`, why: "A `let` struct value is immutable, and so is `self` inside `body`. A view needs storage that lives **outside** the struct: that is what `@State` gives it." },
      { code: S`
struct CounterView: View {
    var count = 0                 // plain stored property

    var body: some View {
        Button("Tapped \(count) times") {
            count += 1            // error: 'self' is immutable
        }
    }
}`, caption: "Doesn't compile: the button's action can't mutate the view struct." },
      { list: [
        "**State** is data that changes over time and affects what the screen shows: text typed so far, a toggle, a selected tab.",
        "The **source of truth** is the one place a piece of data is stored. Every other view gets a reference to it (a binding), never its own copy.",
        "When the source of truth changes, SwiftUI recomputes the `body` of the views that read it. You never update a label by hand.",
      ] },
      { tip: "Ask two questions for every piece of data: **who owns it** (that view gets `@State`) and **who needs to change it** (those views get `@Binding`)." },
    ] },

    { id: "state", title: "@State", blocks: [
      { p: "`@State` is a **property wrapper**. SwiftUI stores the value outside the view struct and keeps it alive while the view stays on screen. Changing it makes SwiftUI recompute `body`." },
      { code: S`
struct CounterView: View {
    @State private var count = 0

    var body: some View {
        VStack(spacing: 12) {
            Text("Count: \(count)")
                .font(.largeTitle)
            Button("Add one") { count += 1 }
            Button("Reset", role: .destructive) { count = 0 }
        }
    }
}`, caption: "The view owns `count`. Tapping a button changes it; SwiftUI redraws the Text." },
      { list: [
        "Mark it **private**: @State belongs to this view only. Parents shouldn't set it.",
        "Give it an **initial value**. SwiftUI uses it only the first time the view appears; later re-creations of the struct keep the stored value.",
        "Use it for simple **value types** owned by one view: `Bool`, `Int`, `String`, enums, small structs, arrays of structs.",
        "Since iOS 17 it can also own an `@Observable` class instance (Session 5).",
      ] },
      { p: "@State works best with value types because changing **any** property of a struct produces a new value of the whole struct. Swift reports that as a change to the @State property itself, so SwiftUI notices it. And because structs are copied, no other code can change the value behind the view's back." },
      { run: S`
struct Settings: Equatable {
    var username = "Asha"
    var notifications = true
}

var settings = Settings()
let before = settings              // a copy, not a reference
settings.notifications = false     // change one property...
print(before == settings)          // ...and the whole value is different
print(before.notifications, settings.notifications)

var copy = settings
copy.username = "Meera"
print(settings.username, copy.username)`, out: "false\ntrue false\nAsha Meera" },
      { demo: "state-binding" },
      { trap: "Passing a value into a view's `@State` through its initializer only sets the **first** value. If the parent later passes a different value, the @State keeps its own copy. When the parent owns the data, use `@Binding` (or a plain `let`), not @State." },
      { trap: "`@State` only works inside a `View` (or `App`/`Scene`). In a normal class or struct it does nothing useful: SwiftUI never installs its storage." },
    ] },

    { id: "binding", title: "@Binding and the $ projected value", blocks: [
      { p: "A **binding** is a two-way connection to data owned somewhere else. It doesn't store the value; it can **read** and **write** it. `@Binding` lets a child view edit its parent's state." },
      { p: "Writing `$` before a @State property gives its **projected value**: a `Binding`. `count` is the `Int`; `$count` is a `Binding<Int>`." },
      { code: S`
struct VolumeView: View {
    @State private var volume = 5.0          // source of truth

    var body: some View {
        VStack {
            Text("Volume: \(Int(volume))")
            VolumeSlider(volume: $volume)    // pass a binding with $
        }
    }
}

struct VolumeSlider: View {
    @Binding var volume: Double              // no initial value, not private

    var body: some View {
        Slider(value: $volume, in: 0...10)   // a binding can be passed on with $
    }
}

#Preview {
    VolumeSlider(volume: .constant(7))      // a binding that never changes
}`, caption: "The parent owns `volume`. The child reads and writes it through the binding." },
      { p: "Behind the scenes a binding is just a **getter and a setter**. This plain-Swift model shows the idea:" },
      { run: S`
struct MyBinding<Value> {
    let get: () -> Value
    let set: (Value) -> Void
}

var volume = 5          // the source of truth
let binding = MyBinding(get: { volume }, set: { volume = $0 })

binding.set(binding.get() + 2)    // the "child" edits through the binding
print(volume)
volume = 1                         // the owner changes it
print(binding.get())`, out: "7\n1" },
      { list: [
        "`$settings.username`: a binding to **one property** of a @State struct.",
        "`.constant(true)`: a `Binding` that ignores writes. Use it in `#Preview` and quick tests.",
        "`Binding(get: { ... }, set: { ... })`: a custom binding, for example to convert or validate on the way in.",
        "Controls (`TextField`, `Toggle`, `Slider`) take bindings because they need to write the value back.",
      ] },
      { table: [["", "@State", "@Binding"],
        ["Owns the data?", "Yes: it is the source of truth", "No: refers to someone else's"],
        ["Initial value", "Required (`= 0`)", "None; passed in by the parent"],
        ["Access", "`private`", "Set by the parent's initializer"],
        ["How you pass it", "`ChildView(value: $value)`", "Pass on again with `$value`"],
        ["Preview", "Works as is", "Use `.constant(...)`"]] },
      { trap: "Passing `count` instead of `$count` gives the child a **copy** (an `Int`), not a binding. If the child declares `@Binding var count: Int`, passing `count` doesn't compile." },
      { trap: "`$` means different things: `$count` in SwiftUI is a projected value (a binding); `$0` in a closure is the first argument." },
      { predict: S`
struct Child {
    var count: Int          // a plain property: the child gets a copy
}
var parentCount = 3
var child = Child(count: parentCount)
child.count += 1
print(parentCount, child.count)`, out: "3 4", options: ["3 4", "4 4", "3 3", "4 3"] },
      { p: "That is what happens if you pass `count` instead of `$count`: the child edits its own copy and the parent never sees the change." },
    ] },

    { id: "custom-binding", title: "Custom Binding(get:set:)", blocks: [
      { p: "Sometimes a control needs a binding to a value you don't store directly. `Binding(get:set:)` builds one from two closures: `get` computes the value the control shows, and `set` decides what to change when the user edits it." },
      { code: S`
Binding(
    get: { /* return the value the control should show */ },
    set: { newValue in /* update your real state */ }
)`, caption: "Syntax: the result is a `Binding<Value>` you can pass anywhere a `$` binding goes." },
      { h: "Example: one selected item out of many" },
      { p: "A list of study rooms, each with a `Toggle`, where only one room can be booked at a time. There is no `Bool` per room to bind to. The real state is one optional id; each toggle gets a binding that **asks** \"is this the booked room?\"." },
      { code: S`
struct Room: Identifiable {
    let id: String          // "Room 101"
    let seats: Int
}

struct RoomBookingView: View {
    let rooms = [Room(id: "Room 101", seats: 4),
                 Room(id: "Room 204", seats: 8),
                 Room(id: "Quiet zone", seats: 1)]

    @State private var bookedID: String? = nil      // the single source of truth

    var body: some View {
        List(rooms) { room in
            Toggle("\(room.id) (\(room.seats) seats)", isOn: isBooked(room))
        }
    }

    private func isBooked(_ room: Room) -> Binding<Bool> {
        Binding(
            get: { bookedID == room.id },
            set: { isOn in
                if isOn {
                    bookedID = room.id                  // turning one on turns the others off
                } else if bookedID == room.id {
                    bookedID = nil                      // only the booked room can clear it
                }
            }
        )
    }
}`, caption: "Turning on Room 204 turns Room 101 off: both toggles read the same `bookedID`." },
      { p: "The same idea in plain Swift, with closures standing in for the binding:" },
      { run: S`
struct MyBinding<Value> {
    let get: () -> Value
    let set: (Value) -> Void
}

var bookedID: String? = nil
func isBooked(_ id: String) -> MyBinding<Bool> {
    MyBinding(get: { bookedID == id },
              set: { isOn in
                  if isOn { bookedID = id }
                  else if bookedID == id { bookedID = nil }
              })
}

let rooms = ["Room 101", "Room 204", "Quiet zone"]
isBooked("Room 204").set(true)
for room in rooms { print(room, isBooked(room).get()) }
isBooked("Quiet zone").set(true)
print(bookedID ?? "none")
isBooked("Room 101").set(false)    // not the booked room: no change
print(bookedID ?? "none")
isBooked("Quiet zone").set(false)
print(bookedID ?? "none")`, out: "Room 101 false\nRoom 204 true\nQuiet zone false\nQuiet zone\nQuiet zone\nnone" },
      { table: [["", "`$state`", "`Binding(get:set:)`"],
        ["Where the value lives", "Exactly in that property", "Anywhere; computed in `get`"],
        ["What a write does", "Stores the new value", "Whatever your `set` closure does"],
        ["Typical use", "Most controls", "Derived values: \"is this the selected one\", unit conversion, clamping"]] },
      { h: "One open at a time: an accordion" },
      { p: "`DisclosureGroup(_:isExpanded:)` takes a `Binding<Bool>`. If every row binds to the **same** `@State var isExpanded`, every row opens together. Store which row is open instead, and build a binding per row:" },
      { code: S`
struct TimetableView: View {
    let days = ["Monday", "Tuesday", "Wednesday"]
    @State private var openDay: String? = nil

    var body: some View {
        List(days, id: \.self) { day in
            DisclosureGroup(day, isExpanded: Binding(
                get: { openDay == day },
                set: { openDay = $0 ? day : nil }
            )) {
                Text("Lectures for \(day)")
            }
        }
    }
}`, caption: "Opening Tuesday closes Monday, because there is only one `openDay`." },
      { reveal: "In `TimetableView`, you replace the custom binding with `isExpanded: $allOpen`, where `@State private var allOpen = false`. What happens when you tap Monday?", answer: "All three days open, because all three groups are bound to the same `Bool`. Tapping any of them closes them all. Per-row expansion needs per-row state: an optional id (one open), a `Set` of ids (several open), or a custom binding like above." },
      { trap: "The `get` closure must read the **real** state. If you write `get: { false }` or read a copy made earlier, the toggle snaps back after every tap because SwiftUI redraws from `get`. And keep `set` defensive: clearing only when `bookedID == room.id` means a write to an unbooked row can never cancel someone else's booking." },
    ] },

    { id: "controls", title: "Controls", blocks: [
      { h: "Button" },
      { code: S`
Button("Save") { save() }

Button(role: .destructive) {
    deleteAccount()
} label: {
    Label("Delete account", systemImage: "trash")
}

Button("Cancel", role: .cancel) { }

Button("Continue") { next() }
    .buttonStyle(.borderedProminent)   // also .bordered, .borderless, .plain
    .controlSize(.large)`, caption: "A role describes meaning (red for destructive). A style describes looks." },
      { h: "TextField and SecureField" },
      { code: S`
@State private var email = ""
@State private var password = ""
@State private var age = 18

TextField("Email", text: $email, prompt: Text("name@college.edu"))
    .keyboardType(.emailAddress)
    .textInputAutocapitalization(.never)
    .autocorrectionDisabled()
    .submitLabel(.next)
    .onSubmit { print("Return pressed") }

SecureField("Password", text: $password)   // shows dots

TextField("Age", value: $age, format: .number)
    .keyboardType(.numberPad)`, caption: "`text:` binds a String. `value:format:` binds a number or other value." },
      { list: [
        "The first string is the **title**. `prompt:` is the grey placeholder text. Without `prompt:`, the title is used as the placeholder.",
        "`keyboardType` only chooses the keyboard (`.emailAddress`, `.numberPad`, `.decimalPad`, `.URL`). It does **not** validate: users can still paste anything.",
        "`textInputAutocapitalization(.never)` stops the first letter of an email becoming a capital.",
        "`onSubmit` runs when the user presses Return. Put it on a container to cover every field inside.",
      ] },
      { h: "Toggle, Slider, Stepper" },
      { code: S`
@State private var wifiOn = true
@State private var brightness = 0.5
@State private var guests = 2

Toggle("Wi-Fi", isOn: $wifiOn)

Slider(value: $brightness, in: 0...1, step: 0.1) {
    Text("Brightness")
} minimumValueLabel: {
    Image(systemName: "sun.min")
} maximumValueLabel: {
    Image(systemName: "sun.max")
}

Stepper("Guests: \(guests)", value: $guests, in: 1...10, step: 1)`, caption: "Slider needs a floating-point binding (Double). Stepper works with Int." },
      { trap: "`Slider(value: $count)` where `count` is an `Int` doesn't compile: Slider's value must be a floating-point type like `Double`. Convert for display with `Int(value)`." },
      { fails: S`
let guests = 4                  // an Int, like a Stepper's value
let sliderValue: Double = guests`, why: "Swift never converts `Int` to `Double` for you. That's why a Slider can't bind to an `Int` state: convert with `Double(guests)` or store a `Double`." },
      { p: "A Stepper with `in:` never goes past the range: the + or − button just stops working at the edge. The logic is a **clamp**:" },
      { run: S`
func clamp(_ value: Int, to range: ClosedRange<Int>) -> Int {
    min(max(value, range.lowerBound), range.upperBound)
}

func step(_ value: Int, by amount: Int, in range: ClosedRange<Int>) -> Int {
    clamp(value + amount, to: range)
}

var guests = 9
guests = step(guests, by: 1, in: 1...10)
print(guests)
guests = step(guests, by: 1, in: 1...10)
print(guests)
print(step(2, by: -5, in: 1...10))`, out: "10\n10\n1" },
      { h: "Picker" },
      { code: S`
enum Theme: String, CaseIterable, Identifiable {
    case light = "Light", dark = "Dark", system = "System"
    var id: Self { self }
}

@State private var theme: Theme = .system

Picker("Theme", selection: $theme) {
    ForEach(Theme.allCases) { option in
        Text(option.rawValue).tag(option)
    }
}
.pickerStyle(.segmented)   // .menu, .segmented, .wheel, .inline, .navigationLink`, caption: "The selection binding and every tag must have exactly the same type." },
      { table: [["Picker style", "Looks like", "Good for"],
        ["`.menu`", "A button that opens a pop-up menu (the default in a Form on iOS 16+)", "Many options, little space"],
        ["`.segmented`", "A row of segments", "2–5 short options"],
        ["`.wheel`", "A spinning wheel", "Scrolling through values"],
        ["`.inline`", "Options listed in place with a checkmark", "Settings lists"],
        ["`.navigationLink`", "A row that pushes a list of options (iOS 16+, needs a NavigationStack)", "Long lists in a Form"]] },
      { trap: "If a tag's type doesn't match the selection's type (an `Int` tag for a `String` selection, or a non-optional tag for an optional selection), the Picker compiles but **nothing gets selected**. Make the types match exactly." },
      { p: "Enums are the natural model for pickers. `CaseIterable` gives `allCases`; `Identifiable` lets `ForEach` use them directly." },
      { run: S`
enum Theme: String, CaseIterable, Identifiable {
    case light = "Light", dark = "Dark", system = "System"
    var id: Self { self }
}

print(Theme.allCases.map { $0.rawValue })
print(Theme(rawValue: "Dark") == .dark)
print(Theme(rawValue: "Blue") == nil)
print(Theme.allCases.count)`, out: `["Light", "Dark", "System"]\ntrue\ntrue\n3` },
      { h: "DatePicker and ColorPicker" },
      { code: S`
@State private var birthday = Date.now
@State private var reminder = Date.now
@State private var accent = Color.blue

DatePicker("Birthday", selection: $birthday,
           in: ...Date.now,                 // no future dates
           displayedComponents: .date)

DatePicker("Reminder", selection: $reminder,
           in: Date.now...,                 // no past times
           displayedComponents: [.date, .hourAndMinute])
    .datePickerStyle(.graphical)            // also .compact, .wheel

ColorPicker("Accent colour", selection: $accent, supportsOpacity: false)`, caption: "`in:` takes a range of dates; one-sided ranges are common." },
      { table: [["Control", "Binding type", "Key parameters"],
        ["`TextField`", "`String` (or a value with `format:`)", "`prompt:`, `axis: .vertical` for multi-line"],
        ["`SecureField`", "`String`", "Hides the text"],
        ["`Toggle`", "`Bool`", "`isOn:`"],
        ["`Slider`", "`Double` (floating point)", "`in:`, `step:`"],
        ["`Stepper`", "`Int` (any `Strideable`)", "`in:`, `step:`"],
        ["`Picker`", "Any `Hashable` type", "`selection:`, `.tag()`"],
        ["`DatePicker`", "`Date`", "`in:`, `displayedComponents:`"],
        ["`ColorPicker`", "`Color`", "`supportsOpacity:`"]] },
    ] },

    { id: "picker-format", title: "Picker tags, number formatting and control styles", blocks: [
      { h: "Implicit tags from ForEach" },
      { p: "If the options inside a Picker come from `ForEach` and you don't write `.tag(...)`, SwiftUI uses each element's **id** as its tag. With `ForEach(cities, id: \\.self)` over a `[String]`, the tags are the strings themselves, so the selection must be a `String`." },
      { code: S`
struct CityPicker: View {
    let cities = ["Dehradun", "Shimla", "Pune"]
    @State private var city = "Dehradun"           // String, same type as the implicit tags

    var body: some View {
        Form {
            Picker("City", selection: $city) {
                ForEach(cities, id: \.self) { name in
                    Text(name)                       // implicit tag: name (a String)
                }
            }
            Text("Selected: \(city)")
        }
    }
}`, caption: "No `.tag` needed: the ForEach id becomes the tag." },
      { table: [["Selection type", "Options", "Works?"],
        ["`String`", "`ForEach(cities, id: \\.self)` (tags are `String`)", "Yes"],
        ["`Int` (an index)", "`ForEach(cities, id: \\.self)`", "No: tags are `String`, nothing is selected"],
        ["`Int` (an index)", "`ForEach(cities.indices, id: \\.self)` with `Text(cities[i])`", "Yes: tags are `Int`"],
        ["`String?`", "`ForEach(cities, id: \\.self)`", "No: tags are `String`, not `String?`; add `.tag(Optional(name))`"],
        ["An enum", "`ForEach(Theme.allCases)` with `Identifiable` and `id: Self`", "Yes: the id is the case itself"]] },
      { reveal: "The selection is `@State private var cityIndex = 0` (an `Int`), and the options are `ForEach(cities, id: \\.self) { Text($0) }`. What does the Picker show, and what happens when you choose \"Pune\"?", answer: "It compiles and runs, but no option is shown as selected, and choosing Pune doesn't change `cityIndex`: no tag is an `Int`, so nothing ever matches. Xcode may also log a warning about a selection with no matching tag. Fix by making the selection a `String`, or by looping over `cities.indices`." },
      { h: "Showing numbers in Text" },
      { p: "Two ways to round a `Double` in a `Text`. The old way is a C-style **format specifier** inside the interpolation; the current way is a **format style**, which also knows about locales, currencies and percentages." },
      { code: S`
let rating = 4.36
let fee = 1250.5

Text("\(rating, specifier: "%.1f")")                             // 4.4  (old style, still works)
Text(rating, format: .number.precision(.fractionLength(1)))      // 4.4  (format style, iOS 15+)
Text(fee, format: .currency(code: "INR"))                        // e.g. ₹1,250.50, laid out for the user's locale
Text(0.82, format: .percent)                                     // e.g. 82%
Text("Rating: \(rating, format: .number.precision(.fractionLength(1)))")   // inside a sentence`, caption: "`specifier:` only works inside `Text` interpolation; format styles work in `Text`, `TextField` and `LabeledContent`." },
      { table: [["", "`specifier: \"%.1f\"`", "`format: .number.precision(...)`"],
        ["Kind", "printf-style string", "Type-checked `FormatStyle`"],
        ["Typos", "A wrong string still compiles and shows odd output", "A wrong name is a compile error"],
        ["Currency, percent, locale", "By hand", "Built in: `.currency(code:)`, `.percent`"],
        ["Two-way editing", "No", "Yes: `TextField(\"Fee\", value: $fee, format: .currency(code: \"INR\"))`"]] },
      { trap: "`Text(\"\\(rating)\")` with no specifier or format leaves the number of decimal places up to the default conversion, so you can get more digits than you want (a computed total like `0.1 + 0.2` is not exactly `0.3`). Always format numbers you show to users." },
      { h: "Text field and button styles" },
      { code: S`
TextField("Your name", text: $name)
    .textFieldStyle(.roundedBorder)       // a visible box; useful outside a Form

Button("Book") { book() }
    .buttonStyle(.borderedProminent)      // filled with the tint colour: the main action

Button("Details") { showDetails() }
    .buttonStyle(.bordered)               // light tinted background: secondary actions

Button("Skip") { skip() }
    .buttonStyle(.plain)                  // no button styling at all, just the label

VStack {
    TextField("Email", text: $email)
    SecureField("Password", text: $password)
}
.textFieldStyle(.roundedBorder)           // set on a container: applies to every field inside`, caption: "Styles change how a control looks, never what it does." },
      { list: [
        "A `TextField` outside a `Form` has **no border** by default, so students think it is missing. Add `.textFieldStyle(.roundedBorder)`.",
        "Inside a `Form`, each field already sits in a row; you normally leave the style alone.",
        "`.tint(.green)` changes the colour used by `.borderedProminent` and `.bordered`.",
      ] },
    ] },

    { id: "forms", title: "Form, Section and disabled()", blocks: [
      { p: "`Form` is a container for data entry. On iOS it looks like the Settings app: a grouped, scrolling list where each control gets a row. `Section` groups rows and can have a **header** and a **footer**." },
      { code: S`
struct SettingsView: View {
    @State private var username = ""
    @State private var notifications = true
    @State private var volume = 0.5

    var body: some View {
        NavigationStack {
            Form {
                Section("Account") {                  // header only
                    TextField("Username", text: $username)
                }
                Section {
                    Toggle("Notifications", isOn: $notifications)
                    Slider(value: $volume, in: 0...1)
                        .disabled(!notifications)     // greyed out when off
                } header: {
                    Text("Sound")
                } footer: {
                    Text("Volume only applies when notifications are on.")
                }
                Section {
                    Button("Save") { save() }
                        .disabled(username.isEmpty)
                }
            }
            .navigationTitle("Settings")
        }
    }

    private func save() { print("Saved", username) }
}`, caption: "`Section(\"Title\")` is a header shortcut. Use `header:` and `footer:` closures for both." },
      { studio: "settings", text: "Open the Settings template: a grouped list with a Toggle, a Picker and a Slider in sections with a header and footer. Change a control and read the generated SwiftUI code." },
      { list: [
        "`disabled(true)` greys out a control and ignores taps. Applied to a container, it disables every control inside.",
        "Compute the condition from state (`username.isEmpty`), so the button enables itself as the user types.",
        "Keep validation rules in plain functions. They are easy to test without any UI.",
      ] },
      { p: "Validation is ordinary Swift. Return a list of problems; the form is valid when the list is empty." },
      { run: S`
func problems(name: String, email: String, password: String) -> [String] {
    var list: [String] = []
    if name.allSatisfy({ $0.isWhitespace }) { list.append("Name is required") }
    if !email.contains("@") || !email.contains(".") { list.append("Email looks wrong") }
    if password.count < 8 { list.append("Password needs 8+ characters") }
    if !password.contains(where: { $0.isNumber }) { list.append("Password needs a digit") }
    return list
}

print(problems(name: "  ", email: "asha", password: "secret"))
print(problems(name: "Asha", email: "asha@gehu.ac.in", password: "swift2026"))
let canSubmit = problems(name: "Ravi", email: "ravi@x.in", password: "short1").isEmpty
print("Button enabled:", canSubmit)`, out: `["Name is required", "Email looks wrong", "Password needs 8+ characters", "Password needs a digit"]\n[]\nButton enabled: false` },
      { p: "Derived values (totals, averages, error lists) should be **computed** from state, not stored in another @State. Here is the maths behind the Tip calculator project:" },
      { run: S`
func split(bill: Double, percent: Int, people: Int) -> (tip: Double, total: Double, each: Double) {
    let count = max(people, 1)                 // never divide by zero
    let tip = bill * Double(percent) / 100
    let total = bill + tip
    return (tip, total, total / Double(count))
}

let a = split(bill: 1200, percent: 15, people: 4)
print(a.tip, a.total, a.each)
let b = split(bill: 1000, percent: 10, people: 3)
print(b.total, b.each)
print(split(bill: 500, percent: 0, people: 0).each)`, out: "180.0 1380.0 345.0\n1100.0 366.6666666666667\n500.0" },
      { tip: "In the view, write `private var isValid: Bool { problems(...).isEmpty }` and `.disabled(!isValid)`. A computed property re-runs every time `body` does, so it is always up to date." },
    ] },

    { id: "focus", title: "@FocusState and the keyboard", blocks: [
      { p: "`@FocusState` tracks which text field has keyboard focus. You read it to know where the user is typing, and **write** it to move focus or hide the keyboard." },
      { h: "One field: a Bool" },
      { code: S`
struct SearchBox: View {
    @State private var query = ""
    @FocusState private var isFocused: Bool

    var body: some View {
        HStack {
            TextField("Search", text: $query)
                .focused($isFocused)
            if isFocused {
                Button("Cancel") { isFocused = false }   // hides the keyboard
            }
        }
        .onAppear { isFocused = true }                    // show the keyboard
    }
}` },
      { h: "Several fields: an optional enum" },
      { code: S`
struct LoginView: View {
    enum Field: Hashable { case email, password }

    @State private var email = ""
    @State private var password = ""
    @FocusState private var focus: Field?          // nil means no field focused

    var body: some View {
        Form {
            TextField("Email", text: $email)
                .focused($focus, equals: .email)
                .submitLabel(.next)
            SecureField("Password", text: $password)
                .focused($focus, equals: .password)
                .submitLabel(.go)
        }
        .onSubmit {
            if focus == .email { focus = .password }   // Return moves on
            else { focus = nil; logIn() }             // last field: hide keyboard
        }
        .scrollDismissesKeyboard(.interactively)        // iOS 16+: drag to dismiss
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") { focus = nil }
            }
        }
    }

    private func logIn() { }
}`, caption: "`focused(_:equals:)` ties each field to one enum case." },
      { p: "The \"next field\" logic is plain Swift over the enum's cases:" },
      { run: S`
enum Field: CaseIterable {
    case name, email, password
}

func next(after field: Field) -> Field? {
    let all = Field.allCases
    guard let i = all.firstIndex(of: field), i + 1 < all.count else { return nil }
    return all[i + 1]
}

for field in Field.allCases {
    if let following = next(after: field) {
        print("\(field) -> \(following)")
    } else {
        print("\(field) -> hide keyboard")
    }
}`, out: "name -> email\nemail -> password\npassword -> hide keyboard" },
      { table: [["Way to dismiss the keyboard", "How"],
        ["Clear focus", "`isFocused = false` or `focus = nil`"],
        ["Keyboard toolbar button", "`.toolbar { ToolbarItemGroup(placement: .keyboard) { ... } }`"],
        ["Scroll to dismiss (iOS 16+)", "`.scrollDismissesKeyboard(.interactively)` or `.immediately`"],
        ["Return on the last field", "`.onSubmit { focus = nil }`"]] },
      { trap: "The enum form needs an **optional** type: `@FocusState var focus: Field?`. `nil` is how SwiftUI says 'no field has focus'. The enum must be `Hashable`." },
    ] },

    { id: "submit", title: "onSubmit: add, clear and move focus", blocks: [
      { p: "A common lab pattern: type something, press Return, and it is added to a list. Three details make it feel right: **ignore blank input**, **clear the field** after adding, and **keep or move focus** so the user can type the next one." },
      { code: S`
struct QuickNotes: View {
    enum Field: Hashable { case title, detail }

    @State private var title = ""
    @State private var detail = ""
    @State private var notes: [String] = []
    @FocusState private var focus: Field?

    var body: some View {
        VStack(spacing: 12) {
            TextField("Title", text: $title)
                .focused($focus, equals: .title)
                .submitLabel(.next)
                .onSubmit { focus = .detail }          // Return on the title: go to the detail field

            TextField("Detail (optional)", text: $detail)
                .focused($focus, equals: .detail)
                .submitLabel(.done)
                .onSubmit { addNote() }                // Return on the last field: add

            List(notes, id: \.self) { Text($0) }
        }
        .textFieldStyle(.roundedBorder)
        .padding()
        .onAppear { focus = .title }
    }

    private func addNote() {
        let clean = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else {                    // blank or only spaces: ignore it
            focus = .title                             // and send the user back to the title
            return
        }
        notes.append(detail.isEmpty ? clean : "\(clean): \(detail)")
        title = ""                                     // clear both fields
        detail = ""
        focus = .title                                 // ready for the next note
    }
}`, caption: "`.onSubmit` on each field decides what Return does there." },
      { p: "The decision in `addNote` is plain Swift, so you can test it without a screen:" },
      { run: S`
func isBlank(_ text: String) -> Bool {
    text.allSatisfy { $0 == " " || $0 == "\n" || $0 == "\t" }
}

var notes: [String] = []
var field = ""

for typed in ["Buy chalk", "   ", "", "Return books"] {
    field = typed
    if isBlank(field) {
        print("ignored")
        continue
    }
    notes.append(field)
    field = ""
}
print(notes)
print(field.isEmpty)`, out: "ignored\nignored\n[\"Buy chalk\", \"Return books\"]\ntrue" },
      { trap: "`guard !title.isEmpty` is not enough: `\"   \"` is not empty. Trim whitespace first (`trimmingCharacters(in: .whitespacesAndNewlines)` in Foundation), then check." },
      { trap: "If you forget `title = \"\"` after appending, pressing Return twice adds the same item twice, and with `List(notes, id: \\.self)` duplicate strings also give duplicate ids." },
      { bughunt: S`
import SwiftUI

struct ExpenseEntry: View {
    enum Field: Hashable { case item, amount }
    let categories = ["Food", "Travel", "Books"]

    @State private var item = ""
    @State private var amount = 0.0
    @State private var categoryIndex = 0                    // [A]
    @State private var expenses: [String] = []
    @FocusState private var focus: Field                     // [B]

    var body: some View {
        Form {
            TextField("Item", text: item)                    // [C]
                .focused($focus, equals: .item)
                .onSubmit { focus = .amount }
            TextField("Amount", value: $amount, format: .number)
                .focused($focus, equals: .amount)
            Picker("Category", selection: $categoryIndex) {
                ForEach(categories, id: \.self) { Text($0) }
            }
            Button("Add") {
                expenses.append(item)                        // [D]
            }
            Text("Last amount: \(amount, specifier: "%.2f")")
            ForEach(expenses, id: \.self) { Text($0) }
        }
    }
}`, caption: "Goal: Return on Item moves to Amount, the Picker shows the chosen category, and Add stores a non-blank item then clears the field.", bugs: [
        ["A", "The Picker's options get implicit `String` tags from `ForEach(categories, id: \\.self)`, but the selection is an `Int`. It compiles, but nothing is ever selected.", "`@State private var category = \"Food\"` and `selection: $category` (or loop over `categories.indices`)."],
        ["B", "With several fields, `@FocusState` needs an optional enum. A non-optional `Field` has no default value, so this doesn't compile.", "`@FocusState private var focus: Field?` (nil means no field is focused)."],
        ["C", "`text: item` passes a `String`, but `TextField` needs a `Binding<String>`: compile error.", "`TextField(\"Item\", text: $item)`."],
        ["D", "Blank items are added, and the field isn't cleared, so a second tap adds a duplicate.", "Trim and `guard` against blank input, append, then set `item = \"\"` and `focus = .item`."],
      ] },
    ] },

    { id: "storage", title: "@AppStorage and @SceneStorage", blocks: [
      { p: "`@State` is lost when the app quits. `@AppStorage` reads and writes a value in **UserDefaults** under a key, and redraws the view when it changes. Use it for small preferences." },
      { code: S`
struct PreferencesView: View {
    @AppStorage("username") private var username = "Guest"
    @AppStorage("darkMode") private var darkMode = false
    @AppStorage("fontSize") private var fontSize = 16.0

    var body: some View {
        Form {
            TextField("Name", text: $username)
            Toggle("Dark mode", isOn: $darkMode)
            Stepper("Font size: \(Int(fontSize))", value: $fontSize, in: 12...30)
        }
    }
}`, caption: "The default value is used only while UserDefaults has nothing stored for the key." },
      { list: [
        "Supported types: `Bool`, `Int`, `Double`, `String`, `URL`, `Data`, and enums whose raw value is `Int` or `String`.",
        "Not supported directly: arrays, dictionaries or your own structs. Encode them to `Data` first, or use a database (SwiftData, Session 7).",
        "The same key in two views reads the same stored value, so both stay in sync.",
        "UserDefaults is **not secure**. Never store passwords or tokens there; use the Keychain.",
      ] },
      { p: "`@SceneStorage(\"key\")` saves a value **per scene (window)** for state restoration: the selected tab, a draft message. The system restores it when it recreates that scene. It is not shared between windows and can be discarded at any time, so don't use it for real data." },
      { table: [["", "@State", "@Binding", "@AppStorage", "@SceneStorage"],
        ["Owns the value?", "Yes", "No", "Yes (in UserDefaults)", "Yes (per scene)"],
        ["Survives app relaunch?", "No", "Depends on the owner", "Yes", "Restored with the scene, best effort"],
        ["Scope", "One view", "Parent's data", "Whole app", "One window"],
        ["Types", "Any", "Any", "Simple types and raw-value enums", "Simple types and raw-value enums"],
        ["Typical use", "Screen state: text, toggles", "Child editing parent's state", "User preferences", "Selected tab, unsent draft"]] },
      { trap: "`@AppStorage` keys are plain strings. A typo (`\"darkmode\"` vs `\"darkMode\"`) silently creates a **second** setting. Keep keys in one place, such as `static let` constants." },
    ] },
  ],

  projects: [
    { id: "tip-calculator", title: "Tip calculator", level: "Practice",
      goal: "A one-screen SwiftUI app: enter a bill, pick a tip percentage and the number of people, and see the tip, total and share per person update live.",
      concepts: ["@State", "TextField with format:", "Picker (segmented)", "Stepper with in:", "@FocusState Bool", "Computed properties", "Form and Section"],
      steps: [
        "Create a new iOS App project in Xcode (iOS 17) and add `TipMath.swift` with the calculation as plain Swift.",
        "In `ContentView`, add @State for `bill` (Double), `tipPercent` (Int) and `people` (Int).",
        "Build the Form: an amount field with `.decimalPad`, a Stepper limited to 1...20, a segmented Picker of tip options.",
        "Show the results with `LabeledContent` and a currency format. Compute them in a `result` computed property, not in @State.",
        "Add a keyboard toolbar Done button that sets the @FocusState to `false`.",
      ],
      files: [
        { name: "TipMath.swift", code: S`
struct TipResult {
    let tip: Double
    let total: Double
    let perPerson: Double
}

enum TipMath {
    static func split(bill: Double, percent: Int, people: Int) -> TipResult {
        let safeBill = max(bill, 0)
        let count = max(people, 1)            // never divide by zero
        let tip = safeBill * Double(percent) / 100
        let total = safeBill + tip
        return TipResult(tip: tip, total: total, perPerson: total / Double(count))
    }
}` },
        { name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    @State private var bill = 0.0
    @State private var tipPercent = 10
    @State private var people = 2
    @FocusState private var billFocused: Bool

    private let tipOptions = [0, 5, 10, 15, 20]
    private let currency = FloatingPointFormatStyle<Double>.Currency(code: "INR")

    private var result: TipResult {
        TipMath.split(bill: bill, percent: tipPercent, people: people)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Bill") {
                    TextField("Amount", value: $bill, format: currency)
                        .keyboardType(.decimalPad)
                        .focused($billFocused)
                    Stepper("People: \(people)", value: $people, in: 1...20)
                }
                Section("Tip") {
                    Picker("Tip", selection: $tipPercent) {
                        ForEach(tipOptions, id: \.self) { option in
                            Text("\(option)%").tag(option)
                        }
                    }
                    .pickerStyle(.segmented)
                }
                Section("Result") {
                    LabeledContent("Tip", value: result.tip, format: currency)
                    LabeledContent("Total", value: result.total, format: currency)
                    LabeledContent("Each person pays", value: result.perPerson, format: currency)
                }
            }
            .navigationTitle("Tip Calculator")
            .toolbar {
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Done") { billFocused = false }
                }
            }
        }
    }
}

#Preview {
    ContentView()
}` },
        { name: "TipCalculatorApp.swift", code: S`
import SwiftUI

@main
struct TipCalculatorApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}` },
      ],
      tests: [
        "Bill 1200, tip 15%, 4 people: tip ₹180, total ₹1,380, each ₹345.",
        "The Stepper can't go below 1 or above 20.",
        "Tapping Done hides the keyboard.",
        "Change `tipPercent` to a `String` selection while the tags stay `Int`: explain why nothing is selected.",
      ] },

    { id: "registration", title: "Registration form with validation", level: "Lab", studio: "settings",
      goal: "A student registration form that validates as you type, moves focus with Return, disables Register until everything is valid, and remembers the last registered email.",
      concepts: ["@State", "@FocusState with an enum", "SecureField", "Picker", "DatePicker with in:", "Section header and footer", "disabled()", "@AppStorage", "Plain-Swift validation"],
      steps: [
        "Add `Validator.swift` (the same rules as the Playground project below) and test it there first.",
        "Create `RegistrationView` with @State for every field and a `Field` enum for @FocusState.",
        "Group the fields into Sections; give the password section a footer with the rules.",
        "Compute `errors` from the Validator; show them in a Section and use `.disabled(!errors.isEmpty)` on the button.",
        "Use `.onSubmit` to move focus to the next field, and a keyboard toolbar Done button.",
        "Store the registered email with `@AppStorage` and show it at the bottom of the form.",
      ],
      files: [
        { name: "Validator.swift", code: S`
enum Validator {
    static func errors(name: String, email: String, password: String,
                       confirm: String, age: Int, acceptsRules: Bool) -> [String] {
        var list: [String] = []
        if name.allSatisfy({ $0.isWhitespace }) { list.append("Enter your name") }
        let parts = email.split(separator: "@")
        if parts.count != 2 || !parts[1].contains(".") { list.append("Enter a valid email") }
        if password.count < 8 { list.append("Password must have at least 8 characters") }
        if !password.contains(where: { $0.isNumber }) { list.append("Password must contain a digit") }
        if password != confirm { list.append("Passwords don't match") }
        if !(17...100).contains(age) { list.append("You must be at least 17") }
        if !acceptsRules { list.append("Accept the rules to continue") }
        return list
    }
}` },
        { name: "RegistrationView.swift", code: S`
import SwiftUI

enum Course: String, CaseIterable, Identifiable {
    case bca = "BCA", btech = "B.Tech", mca = "MCA"
    var id: Self { self }
}

struct RegistrationView: View {
    enum Field: Hashable { case name, email, password, confirm }

    @State private var name = ""
    @State private var email = ""
    @State private var password = ""
    @State private var confirm = ""
    @State private var course: Course = .btech
    @State private var birthDate = Calendar.current.date(byAdding: .year, value: -18, to: .now) ?? .now
    @State private var acceptsRules = false
    @State private var showWelcome = false
    @FocusState private var focus: Field?
    @AppStorage("lastRegisteredEmail") private var lastEmail = ""

    private var age: Int {
        Calendar.current.dateComponents([.year], from: birthDate, to: .now).year ?? 0
    }

    private var errors: [String] {
        Validator.errors(name: name, email: email, password: password,
                         confirm: confirm, age: age, acceptsRules: acceptsRules)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Student") {
                    TextField("Full name", text: $name)
                        .focused($focus, equals: .name)
                        .submitLabel(.next)
                    TextField("Email", text: $email)
                        .focused($focus, equals: .email)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .submitLabel(.next)
                    Picker("Course", selection: $course) {
                        ForEach(Course.allCases) { course in
                            Text(course.rawValue).tag(course)
                        }
                    }
                    DatePicker("Date of birth", selection: $birthDate,
                               in: ...Date.now, displayedComponents: .date)
                }

                Section {
                    SecureField("Password", text: $password)
                        .focused($focus, equals: .password)
                        .submitLabel(.next)
                    SecureField("Confirm password", text: $confirm)
                        .focused($focus, equals: .confirm)
                        .submitLabel(.done)
                } header: {
                    Text("Password")
                } footer: {
                    Text("At least 8 characters, including a digit.")
                }

                Section {
                    Toggle("I accept the college rules", isOn: $acceptsRules)
                }

                if !errors.isEmpty {
                    Section("To fix") {
                        ForEach(errors, id: \.self) { message in
                            Text(message).foregroundStyle(.red)
                        }
                    }
                }

                Section {
                    Button("Register") { register() }
                        .disabled(!errors.isEmpty)
                } footer: {
                    if !lastEmail.isEmpty {
                        Text("Last registered: \(lastEmail)")
                    }
                }
            }
            .navigationTitle("Register")
            .onSubmit(moveFocus)
            .toolbar {
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Done") { focus = nil }
                }
            }
            .alert("Registered", isPresented: $showWelcome) {
                Button("OK") { }
            } message: {
                Text("Welcome to \(course.rawValue), \(name)!")
            }
        }
    }

    private func moveFocus() {
        switch focus {
        case .name: focus = .email
        case .email: focus = .password
        case .password: focus = .confirm
        default: focus = nil
        }
    }

    private func register() {
        lastEmail = email
        focus = nil
        showWelcome = true
    }
}

#Preview {
    RegistrationView()
}` },
        { name: "RegistrationApp.swift", code: S`
import SwiftUI

@main
struct RegistrationApp: App {
    var body: some Scene {
        WindowGroup {
            RegistrationView()
        }
    }
}` },
      ],
      tests: [
        "With an empty form, every rule appears under 'To fix' and Register is greyed out.",
        "Pressing Return moves Name → Email → Password → Confirm, then hides the keyboard.",
        "A password without a digit keeps Register disabled.",
        "Pick a birth date 10 years ago: the age error appears. The DatePicker refuses future dates.",
        "Register, quit the app and relaunch: 'Last registered' still shows the email (@AppStorage).",
      ] },

    { id: "validation-rules", title: "Validation rules in plain Swift", level: "Practice", playground: true,
      goal: "Write and test the registration form's rules without any UI. The same `Validator` drops straight into the SwiftUI project.",
      concepts: ["Functions returning [String]", "Character properties (isNumber, isUppercase, isWhitespace)", "split(separator:)", "Ranges with contains", "Structs as test cases"],
      steps: [
        "Write `Validator.errors(...)` returning a list of messages.",
        "Build a list of test cases as structs, each with the expected number of errors.",
        "Loop over the cases and print PASS or FAIL for each.",
        "Add a rule: the password needs an uppercase letter. Update the expected counts until every case passes.",
      ],
      files: [{ name: "Validation.swift", code: S`
enum Validator {
    static func errors(name: String, email: String, password: String,
                       confirm: String, age: Int, acceptsRules: Bool) -> [String] {
        var list: [String] = []
        if name.allSatisfy({ $0.isWhitespace }) { list.append("Enter your name") }
        let parts = email.split(separator: "@")
        if parts.count != 2 || !parts[1].contains(".") { list.append("Enter a valid email") }
        if password.count < 8 { list.append("Password must have at least 8 characters") }
        if !password.contains(where: { $0.isNumber }) { list.append("Password must contain a digit") }
        if password != confirm { list.append("Passwords don't match") }
        if !(17...100).contains(age) { list.append("You must be at least 17") }
        if !acceptsRules { list.append("Accept the rules to continue") }
        return list
    }
}

struct Case {
    let label: String
    let name: String, email: String, password: String, confirm: String
    let age: Int, accepts: Bool
    let expected: Int
}

let cases = [
    Case(label: "valid", name: "Asha", email: "asha@gehu.ac.in", password: "swift2026",
         confirm: "swift2026", age: 19, accepts: true, expected: 0),
    Case(label: "empty", name: "", email: "", password: "", confirm: "",
         age: 0, accepts: false, expected: 6),
    Case(label: "bad email", name: "Ravi", email: "ravi@gmail", password: "ravi12345",
         confirm: "ravi12345", age: 20, accepts: true, expected: 1),
    Case(label: "mismatch", name: "Meera", email: "meera@x.in", password: "meera2026",
         confirm: "meera2025", age: 18, accepts: true, expected: 1),
    Case(label: "young", name: "Kabir", email: "kabir@x.in", password: "kabir1234",
         confirm: "kabir1234", age: 15, accepts: true, expected: 1),
]

var passed = 0
for c in cases {
    let found = Validator.errors(name: c.name, email: c.email, password: c.password,
                                 confirm: c.confirm, age: c.age, acceptsRules: c.accepts)
    let ok = found.count == c.expected
    if ok { passed += 1 }
    print(ok ? "PASS" : "FAIL", c.label, found.count)
}
print("\(passed)/\(cases.count) cases passed")

for message in Validator.errors(name: " ", email: "a@b", password: "abc", confirm: "abc",
                                age: 30, acceptsRules: true) {
    print("-", message)
}`, out: "PASS valid 0\nPASS empty 6\nPASS bad email 1\nPASS mismatch 1\nPASS young 1\n5/5 cases passed\n- Enter your name\n- Enter a valid email\n- Password must have at least 8 characters\n- Password must contain a digit" }],
      tests: [
        "All five cases print PASS.",
        "Explain why the 'empty' case has 6 errors, not 7. (Hint: which rule does an empty password and empty confirm pass?)",
        "Add the uppercase rule with `contains(where: { $0.isUppercase })` and fix the expected counts.",
        "Add a case for an email with two `@` signs and decide what the rule should say.",
      ] },
    { id: "seat-booking", title: "Library seat booking", level: "Lab",
      goal: "Build a booking screen: pick a time slot, book exactly one seat with toggles driven by a custom binding, type a name that ignores blank input, and see the fee in rupees.",
      concepts: ["Binding(get:set:)", "Picker with implicit ForEach tags", "Text(format: .currency(code:))", "@FocusState with an enum", "onSubmit that ignores blank input and clears the field", ".textFieldStyle(.roundedBorder)", ".buttonStyle(.borderedProminent)", ".disabled"],
      steps: [
        "Create an iOS App project named `SeatBooking` (SwiftUI, iOS 17) and paste the starter `ContentView.swift`.",
        "TODO 1: make the Picker work with the implicit tags from `ForEach(slots, id: \\.self)`.",
        "TODO 2: write `isChosen(_:)` returning a `Binding<Bool>` so only one seat can be on.",
        "TODO 3: in `.onSubmit`, ignore a blank name; otherwise add it to `bookings`, clear the field and keep focus on it.",
        "TODO 4: show the fee as Indian rupees with a format style.",
        "TODO 5: disable Book until a seat is chosen.",
      ],
      files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    enum Field: Hashable { case name }

    let slots = ["9-11", "11-1", "2-4"]
    let seats = ["A1", "A2", "B1", "B2"]
    let feePerSlot = 20.0

    @State private var slotIndex = 0              // TODO 1: wrong type for these tags
    @State private var chosenSeat: String? = nil
    @State private var name = ""
    @State private var bookings: [String] = []
    @FocusState private var focus: Field?

    var body: some View {
        NavigationStack {
            Form {
                Picker("Slot", selection: $slotIndex) {
                    ForEach(slots, id: \.self) { Text($0) }
                }
                .pickerStyle(.segmented)

                Section("Seat") {
                    ForEach(seats, id: \.self) { seat in
                        Toggle(seat, isOn: isChosen(seat))
                    }
                }

                Section("Name") {
                    TextField("Student name", text: $name)
                        .textFieldStyle(.roundedBorder)
                        .focused($focus, equals: .name)
                        .submitLabel(.done)
                        .onSubmit { addBooking() }
                }

                // TODO 4: Text showing feePerSlot as INR
                Button("Book") { addBooking() }
                    .buttonStyle(.borderedProminent)
                    // TODO 5

                ForEach(bookings, id: \.self) { Text($0) }
            }
            .navigationTitle("Seat booking")
        }
    }

    private func isChosen(_ seat: String) -> Binding<Bool> {
        // TODO 2
        .constant(false)
    }

    private func addBooking() {
        // TODO 3
    }
}

#Preview {
    ContentView()
}` }],
      solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    enum Field: Hashable { case name }

    let slots = ["9-11", "11-1", "2-4"]
    let seats = ["A1", "A2", "B1", "B2"]
    let feePerSlot = 20.0

    @State private var slot = "9-11"              // String, like the implicit tags
    @State private var chosenSeat: String? = nil
    @State private var name = ""
    @State private var bookings: [String] = []
    @FocusState private var focus: Field?

    var body: some View {
        NavigationStack {
            Form {
                Picker("Slot", selection: $slot) {
                    ForEach(slots, id: \.self) { Text($0) }
                }
                .pickerStyle(.segmented)

                Section("Seat") {
                    ForEach(seats, id: \.self) { seat in
                        Toggle(seat, isOn: isChosen(seat))
                    }
                }

                Section("Name") {
                    TextField("Student name", text: $name)
                        .textFieldStyle(.roundedBorder)
                        .focused($focus, equals: .name)
                        .submitLabel(.done)
                        .onSubmit { addBooking() }
                }

                Text(feePerSlot, format: .currency(code: "INR"))
                Button("Book") { addBooking() }
                    .buttonStyle(.borderedProminent)
                    .disabled(chosenSeat == nil)

                ForEach(bookings, id: \.self) { Text($0) }
            }
            .navigationTitle("Seat booking")
        }
    }

    private func isChosen(_ seat: String) -> Binding<Bool> {
        Binding(
            get: { chosenSeat == seat },
            set: { isOn in
                if isOn { chosenSeat = seat }
                else if chosenSeat == seat { chosenSeat = nil }
            }
        )
    }

    private func addBooking() {
        let clean = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty, let seat = chosenSeat else {
            focus = .name
            return
        }
        bookings.append("\(clean): \(seat), \(slot)")
        name = ""
        chosenSeat = nil
        focus = .name
    }
}

#Preview {
    ContentView()
}` }],
      tests: [
        "The segmented Picker highlights 9-11 at launch and follows your taps (it didn't with the `Int` selection).",
        "Turning on B1 turns A1 off: only one seat is ever on.",
        "Pressing Return with a name of only spaces adds nothing and keeps the keyboard up.",
        "After a booking, the name field is empty, no seat is on, and Book is disabled again.",
        "The fee shows with the rupee sign; change the device region and see the layout change.",
      ],
      why: [
        ["Why does `isChosen` return a custom binding instead of using `$something`?", "There is no Bool per seat. The real state is one optional `chosenSeat`, and each toggle's value is derived from it, so `get` computes it and `set` updates `chosenSeat`."],
        ["Why did the Picker not work with `slotIndex`?", "`ForEach(slots, id: \\.self)` gives each option an implicit `String` tag. An `Int` selection never matches any tag."],
        ["Why trim before checking for empty?", "A name of spaces is not empty but is still blank. Trimming removes whitespace so the guard rejects it."],
        ["Why format with `.currency(code: \"INR\")` and not `\"₹\\(fee)\"`?", "The format style handles decimal places, grouping and the symbol's position for the user's locale; string building gets those wrong."],
      ] },
  ],

  traps: [
    ["Changing a plain `var` inside a view's Button action", "Compile error: `self` is immutable in a view; use `@State`"],
    ["`@State var count = 0` without `private`", "Compiles, but @State should be private: the view owns it"],
    ["Setting a @State from the parent through `init`", "Only the first value is used; later parent values are ignored"],
    ["`count` vs `$count`", "`Int` value vs `Binding<Int>`"],
    ["Passing `count` to a `@Binding var count: Int` parameter", "Compile error: needs `$count`"],
    ["`@Binding var x = 5`", "Wrong: a binding has no initial value; the parent passes it"],
    ["Binding in `#Preview`", "`.constant(value)`; writes are ignored"],
    ["`Slider(value: $intValue)`", "Compile error: Slider needs a floating-point value"],
    ["`Stepper(..., in: 1...10)` at 10, tap +", "Stays at 10: the range clamps it"],
    ["Picker tag type differs from selection type", "Compiles, but nothing is selected"],
    ["`.keyboardType(.numberPad)`", "Only changes the keyboard; it does not validate input"],
    ["`TextField` title vs `prompt:`", "Title is the label; `prompt:` is the placeholder"],
    ["`@FocusState var focus: Field` (not optional)", "Wrong for several fields: use `Field?`, where `nil` means no focus"],
    ["Hide the keyboard", "Set the @FocusState to `false` or `nil`"],
    ["`.disabled(true)` on a Section", "Disables every control inside it"],
    ["`@AppStorage(\"key\") var items: [String]`", "Compile error: arrays aren't supported directly"],
    ["Password in `@AppStorage`", "Insecure: UserDefaults is plain storage; use the Keychain"],
    ["Default value in `@AppStorage(\"k\") var x = 5`", "Used only until a value is stored under the key"],
    ["`@SceneStorage`", "Per window, for state restoration; not shared, not guaranteed"],
    ["`.scrollDismissesKeyboard`", "iOS 16+"],
    ["`ForEach(names, id: \\.self)` in a Picker with an `Int` selection", "Implicit tags are `String`: nothing is selected"],
    ["`Binding(get: { false }, set: ...)`", "The control snaps back: `get` must read the real state"],
    ["One `@State var isExpanded` for every DisclosureGroup", "All rows open and close together"],
    ["`Text(\"\\(x, specifier: \"%.1f\")\")` vs `Text(x, format: .number.precision(.fractionLength(1)))`", "Same output; the format style is type-checked and locale-aware"],
    ["`guard !text.isEmpty` for \"   \"", "Passes: trim whitespace first"],
  ],

  quiz: [
    { q: "Why can't a Button action in a view change a plain stored property `var count = 0`?", options: ["Views are classes", "`self` is immutable inside a view struct's body", "Buttons can only call functions", "Stored properties must be `let`"], answer: 1, why: "A view is a struct and `body` isn't mutating. `@State` keeps the value outside the struct." },
    { q: "What is the projected value `$name` of `@State private var name = \"\"`?", options: ["A `String`", "An optional `String?`", "A `Binding<String>`", "A copy of the state"], answer: 2 },
    { q: "Which property wrapper should a child view use to edit a value its parent owns?", options: ["@State", "@Binding", "@AppStorage", "@FocusState"], answer: 1 },
    { q: "How do you preview a view with `@Binding var isOn: Bool`?", options: ["`MyView(isOn: true)`", "`MyView(isOn: $true)`", "`MyView(isOn: .constant(true))`", "`MyView()`"], answer: 2, why: "`.constant(true)` creates a `Binding<Bool>` that ignores writes." },
    { q: "Which declaration does Apple recommend for view-owned state?", options: ["`@State var score = 0`", "`@State private var score = 0`", "`@Binding private var score = 0`", "`private var score = 0`"], answer: 1 },
    { q: "A parent creates `ChildView(start: 5)` and ChildView copies `start` into `@State private var value`. The parent later passes 9. What does the child show?", options: ["9", "5", "0", "It crashes"], answer: 1, why: "@State uses its initial value only the first time; afterwards it keeps its own stored value." },
    { q: "Which does NOT compile?", code: "@State private var level = 3   // Int", options: ["`Stepper(\"L\", value: $level, in: 0...5)`", "`Slider(value: $level, in: 0...5)`", "`Text(\"\\(level)\")`", "`Button(\"Up\") { level += 1 }`"], answer: 1, why: "Slider needs a floating-point binding such as `Binding<Double>`." },
    { q: "A Picker's selection is a `String`, but each option has `.tag(index)` with an `Int`. What happens?", options: ["Compile error", "Runtime crash", "Nothing is ever selected", "SwiftUI converts the Int"], answer: 2 },
    { q: "Which Picker style shows a row of segments?", options: ["`.menu`", "`.wheel`", "`.inline`", "`.segmented`"], answer: 3 },
    { q: "What does `prompt:` set on a TextField?", options: ["The label shown in the Form", "The placeholder text", "An error message", "The keyboard type"], answer: 1 },
    { q: "Which modifier stops iOS capitalising the first letter of an email field?", options: ["`.keyboardType(.emailAddress)`", "`.autocorrectionDisabled()`", "`.textInputAutocapitalization(.never)`", "`.textCase(.lowercase)`"], answer: 2 },
    { q: "How do you allow only past dates in a DatePicker?", options: ["`in: ...Date.now`", "`in: Date.now...`", "`displayedComponents: .past`", "`.datePickerStyle(.past)`"], answer: 0 },
    { q: "What does `.disabled(username.isEmpty)` do?", options: ["Hides the control when empty", "Greys out the control and ignores taps while the name is empty", "Clears the username", "Shows an alert"], answer: 1 },
    { q: "For several text fields, what type should `@FocusState` have?", options: ["`Bool`", "`Int`", "An optional Hashable enum, like `Field?`", "`String`"], answer: 2, why: "`nil` means no field is focused; each field uses `.focused($focus, equals: .case)`." },
    { q: "How do you hide the keyboard with `@FocusState private var isFocused: Bool`?", options: ["`isFocused = false`", "`isFocused.toggle()` twice", "`dismiss()`", "`isFocused = nil`"], answer: 0 },
    { q: "Where does `@AppStorage` keep its value?", options: ["In memory only", "In the Keychain", "In UserDefaults under the given key", "In a SwiftData database"], answer: 2 },
    { q: "Which type can `@AppStorage` store directly?", options: ["`[String]`", "A custom struct", "An enum with a `String` raw value", "`[String: Int]`"], answer: 2 },
    { q: "What is `@SceneStorage` for?", options: ["Sharing data between all windows", "Restoring small per-window state like the selected tab", "Storing passwords", "Caching images"], answer: 1 },
    { q: "Ten toggles must allow only one item on at a time. What is the cleanest state?", options: ["Ten `@State` Bools", "One `@State var selected: ID?` and a `Binding(get:set:)` per toggle", "One shared `@State var isOn: Bool`", "`.constant(true)` for each"], answer: 1 },
    { q: "`@State private var pick = 0` and `Picker(\"P\", selection: $pick) { ForEach([\"a\", \"b\"], id: \\.self) { Text($0) } }`. What happens?", options: ["Compile error", "\"a\" is selected", "Nothing is selected: the implicit tags are Strings", "It crashes"], answer: 2 },
    { q: "Which shows 4.4 for `let r = 4.36`?", options: ["`Text(r, format: .number.precision(.fractionLength(1)))`", "`Text(r, format: .currency(code: \"INR\"))`", "`Text(\"\\(r, specifier: \"%d\")\")`", "`Text(r)`"], answer: 0 },
    { q: "A TextField outside a Form shows no border. What adds one?", options: ["`.buttonStyle(.bordered)`", "`.textFieldStyle(.roundedBorder)`", "`.border()` is the only way", "`.pickerStyle(.inline)`"], answer: 1 },
    { q: "In an `onSubmit` that adds an item, what should happen when the text is only spaces?", options: ["Add it anyway", "Crash", "Ignore it (after trimming) and keep focus in the field", "Clear every item"], answer: 2 },
  ],

  viva: [
    ["Why does SwiftUI need @State at all?", "Views are structs that SwiftUI recreates often, and `body` can't mutate them. @State stores the value outside the struct, keeps it across redraws, and tells SwiftUI to recompute `body` when it changes."],
    ["What is a source of truth?", "The single place where a piece of data is stored. Other views read or edit it through bindings rather than keeping their own copies, so the data can never disagree with itself."],
    ["@State vs @Binding?", "@State owns the data and is the source of truth; it is private and has an initial value. @Binding doesn't own anything; it is a read-write reference to state owned by another view, passed in with `$`."],
    ["What is a projected value?", "The extra value a property wrapper exposes through `$`. For @State and @Binding it is a `Binding`, which is why you pass `$name` to a TextField."],
    ["Why should @State be private?", "It belongs to the view that declares it. A parent setting it through the initializer only affects the first value, which leads to confusing bugs. If the parent should control it, use @Binding."],
    ["What is `.constant()` used for?", "It creates a binding with a fixed value that ignores writes. It's mainly used in previews and tests for views that take a @Binding."],
    ["Why use value types with @State?", "Changing any property of a struct replaces the whole value, which SwiftUI detects as a change. Value types are also copied, so no other code can change them behind the view's back."],
    ["What's the difference between a Button's role and its style?", "The role (`.destructive`, `.cancel`) describes what the button means, and the system uses it for colour and placement. The style (`.borderedProminent`, `.plain`) only controls how it looks."],
    ["How does a Picker know which option is selected?", "Each option has a `.tag(value)`. The Picker compares the tags with its selection binding; the types must match exactly, or nothing is selected."],
    ["Does keyboardType validate input?", "No. It only chooses the on-screen keyboard. Users can paste text or use a hardware keyboard, so you still validate the value in code."],
    ["How do you move focus between text fields?", "Declare `@FocusState var focus: Field?` with a Hashable enum, attach `.focused($focus, equals: .email)` to each field, and set `focus` in `.onSubmit`. Setting it to `nil` hides the keyboard."],
    ["How would you disable a Submit button until a form is valid?", "Compute validity from the state in a computed property, for example from a plain validation function returning a list of errors, and apply `.disabled(!isValid)`. It updates automatically as the user types."],
    ["What is @AppStorage and what can it store?", "A property wrapper that reads and writes UserDefaults under a key and redraws the view on change. It stores Bool, Int, Double, String, URL, Data and Int- or String-raw-value enums."],
    ["@AppStorage vs @SceneStorage?", "@AppStorage is app-wide and persistent, for preferences. @SceneStorage is per scene, for restoring UI state like a selected tab or a draft, and the system may discard it."],
    ["Would you store a login token in @AppStorage?", "No. UserDefaults is not encrypted. Secrets belong in the Keychain."],
    ["When do you write Binding(get:set:)?", "When a control needs a binding to a value you don't store directly, such as \"is this row the selected one\" derived from one optional id. `get` computes what to show; `set` updates the real state."],
    ["Why do all DisclosureGroups open together?", "They are all bound to the same Bool. Store which row is open (an optional id or a Set) and give each row its own binding."],
    ["How does a Picker get tags without .tag()?", "From ForEach: each option's id becomes its tag. With `id: \\.self` over strings the tags are strings, so the selection must be a String."],
    ["specifier vs format style?", "`specifier: \"%.1f\"` is a printf string inside Text interpolation. `format: .number.precision(.fractionLength(1))` is a type-checked FormatStyle that also handles currency, percent and locale, and works with TextField too."],
    ["How do you make Return add an item properly?", "In `.onSubmit`, trim the text, ignore it if blank, append it, clear the field and set the @FocusState back to that field."],
  ],
};
