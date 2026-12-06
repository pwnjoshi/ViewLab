// Session 3: SwiftUI fundamentals. Format reference: see learn/README.md and s1.js.
const S = String.raw;

export default {
  id: "s3", n: 3, minutes: 20,
  title: "SwiftUI fundamentals",
  covers: "App structure, views, modifiers, stacks and layout, dynamic views, ForEach",
  summary: "How a SwiftUI app is put together: the App and its scenes, views as small structs, modifiers and why their order matters, stacks, frames, conditional views, ForEach and lazy grids.",
  goals: [
    "Explain `@main`, `App`, `Scene` and `WindowGroup`, and what `some View` means",
    "Build layouts with VStack, HStack, ZStack, Spacer, padding and frame",
    "Predict how modifier order changes the result",
    "Show views conditionally with `if`/`else` and with ternaries inside modifiers",
    "Repeat views with ForEach, and say what identity it needs",
    "Choose between stacks, lazy stacks and lazy grids",
  ],
  sections: [
    { id: "app", title: "App structure", blocks: [
      { p: "A SwiftUI app is a struct that conforms to `App`. Its `body` returns one or more **scenes**. On iPhone and iPad, the scene is almost always a `WindowGroup`, and its content is your first view." },
      { code: S`
import SwiftUI

@main                                  // the program's entry point: there is no main.swift
struct NotesApp: App {
    var body: some Scene {
        WindowGroup {                  // a scene: one window on iPhone, many on iPad and Mac
            ContentView()              // the root view
        }
    }
}

struct ContentView: View {
    var body: some View {
        Text("Hello, SwiftUI!")
    }
}

#Preview {
    ContentView()
}`, caption: "MyApp.swift and ContentView.swift from a new Xcode project (iOS App, SwiftUI interface)." },
      { table: [["Piece", "Protocol / type", "Job"],
        ["`@main`", "Attribute", "Marks the type whose `main()` starts the app. Only one per app"],
        ["`NotesApp`", "`App`", "Describes the app; its `body` is `some Scene`"],
        ["`WindowGroup`", "`Scene`", "Creates windows showing the same view hierarchy"],
        ["`ContentView`", "`View`", "Describes a piece of UI; its `body` is `some View`"],
        ["`#Preview`", "Macro (Xcode 15+)", "Shows the view in Xcode's canvas. Older code uses a `PreviewProvider` struct"]] },
      { trap: "`App`, `Scene` and `View` are all **protocols**, and your types are **structs** that conform to them. SwiftUI has no `UIViewController` and no `viewDidLoad`." },
    ] },

    { id: "views", title: "Views, body and some View", blocks: [
      { p: "The `View` protocol has one requirement: a computed property `body` that returns another view. A view is a **description** of UI, not the UI itself. SwiftUI calls `body` whenever the data a view depends on changes, compares the result with the last one, and updates only what changed on screen." },
      { list: [
        "Views are **structs** (value types): small, cheap to create, and thrown away and rebuilt often.",
        "`body` should be fast and free of side effects. Don't start network calls or heavy work inside it.",
        "State that must survive rebuilds lives outside the struct, in property wrappers like `@State` (next session).",
        "Split big views into small views: it costs almost nothing, and it keeps `body` readable.",
      ] },
      { h: "Why some View?" },
      { p: "Every modifier wraps the view in a new generic type, so the real type of a `body` is long, like `ModifiedContent<ModifiedContent<Text, _PaddingLayout>, _BackgroundStyleModifier<Color>>`. `some View` is an **opaque type**: the compiler knows the exact type (fast, statically checked) but you don't have to write it. It also means `body` must always return **one** concrete type." },
      { code: S`
struct Badge: View {
    let isNew: Bool

    var body: some View {          // OK: inside body, if/else is built by @ViewBuilder
        if isNew {
            Text("NEW")
        } else {
            Image(systemName: "checkmark")
        }
    }

    func icon() -> some View {     // error: no @ViewBuilder here, and the two
        if isNew {                 // returns have different types (Text vs Image)
            return Text("NEW")
        }
        return Image(systemName: "checkmark")
    }

    @ViewBuilder                   // fix: let the result builder combine the branches
    func fixedIcon() -> some View {
        if isNew { Text("NEW") } else { Image(systemName: "checkmark") }
    }
}`, caption: "body is implicitly @ViewBuilder; your own helper functions are not unless you mark them." },
      { tip: "`AnyView(...)` erases the type so different views can be returned, but it hides structure from SwiftUI and can slow updates. Prefer `@ViewBuilder`, `Group`, or an `if` inside `body`." },
    ] },

    { id: "text-image", title: "Text, Image and SF Symbols", blocks: [
      { code: S`
VStack(spacing: 8) {
    Text("Swift Exam Prep")
        .font(.largeTitle)
        .fontWeight(.bold)
        .foregroundStyle(.blue)

    Text("A long description that may need to wrap onto several lines on a small phone.")
        .font(.body)
        .foregroundStyle(.secondary)
        .multilineTextAlignment(.center)
        .lineLimit(2)

    Text("Due Friday").font(.caption).italic()

    Image(systemName: "star.fill")          // an SF Symbol
        .font(.title)                       // symbols scale with the font
        .foregroundStyle(.yellow)

    Image("campus")                         // from Assets.xcassets
        .resizable()                        // must come first: it's an Image-only modifier
        .scaledToFit()                      // keep the aspect ratio
        .frame(width: 200)
        .clipShape(RoundedRectangle(cornerRadius: 12))

    Label("Settings", systemImage: "gear")  // icon + title together
}`, caption: "Common text and image modifiers." },
      { table: [["Modifier", "Effect"],
        ["`.font(.title)`", "Dynamic Type text style: `.largeTitle`, `.title`, `.headline`, `.body`, `.caption`…; scales with the user's text size setting"],
        ["`.font(.system(size: 24))`", "Fixed point size (doesn't respect the text size setting unless you scale it)"],
        ["`.fontWeight(.semibold)` / `.bold()`", "Weight"],
        ["`.foregroundStyle(.red)`", "Text and symbol colour (iOS 15+). Replaces the older `.foregroundColor`"],
        ["`.multilineTextAlignment(.center)`", "Alignment of wrapped lines"],
        ["`.lineLimit(2)`", "Maximum lines, then `…`"],
        ["`.resizable()`", "Lets an image be resized; without it an image keeps its own pixel size"],
        ["`.scaledToFit()` / `.scaledToFill()`", "Keep aspect ratio: fit inside, or fill and overflow (clip it)"]] },
      { trap: "An image without `.resizable()` ignores the size you give it in `.frame`: the frame changes but the picture doesn't. And `.resizable()` after `.frame` doesn't compile, because `.frame` returns `some View`, not an `Image`." },
      { tip: "**SF Symbols** are thousands of icons built into iOS. Use `Image(systemName:)` with a name from Apple's free SF Symbols app. They behave like text: `.font` sizes them and `.foregroundStyle` colours them." },
    ] },

    { id: "stacks", title: "Stacks, Spacer and Divider", blocks: [
      { p: "Stacks arrange child views: `VStack` vertically, `HStack` horizontally, `ZStack` on top of each other (later children in front). Each takes an `alignment` and (except ZStack) a `spacing`." },
      { demo: "stacks" },
      { code: S`
VStack(alignment: .leading, spacing: 12) {
    HStack {
        Image(systemName: "person.circle.fill")
            .font(.largeTitle)
        VStack(alignment: .leading) {
            Text("Asha").font(.headline)
            Text("iOS Developer").foregroundStyle(.secondary)
        }
        Spacer()                              // pushes the badge to the right edge
        Text("PRO")
            .font(.caption.bold())
            .padding(6)
            .background(.orange, in: Capsule())
    }
    Divider()                                 // a thin line across the stack
    ZStack(alignment: .bottomTrailing) {
        RoundedRectangle(cornerRadius: 16)
            .fill(.blue)
            .frame(height: 120)
        Text("Front: drawn last")
            .foregroundStyle(.white)
            .padding()
    }
}
.padding()`, caption: "A row with Spacer, and a ZStack card." },
      { table: [["Stack", "Direction", "`alignment:` type", "Values"],
        ["`VStack`", "Top to bottom", "`HorizontalAlignment`", "`.leading`, `.center` (default), `.trailing`"],
        ["`HStack`", "Leading to trailing", "`VerticalAlignment`", "`.top`, `.center` (default), `.bottom`, `.firstTextBaseline`"],
        ["`ZStack`", "Back to front", "`Alignment`", "`.center` (default), `.topLeading`, `.bottomTrailing`…"]] },
      { trap: "A VStack's alignment is **horizontal** (it lines up the children's left or right edges), so `VStack(alignment: .top)` doesn't compile. Likewise `HStack(alignment: .leading)` doesn't." },
      { list: [
        "Default spacing is not zero: SwiftUI picks a platform spacing. Write `spacing: 0` to remove gaps.",
        "`Spacer()` takes all free space along the stack's direction. Two spacers share it equally, which centres what's between them.",
        "`Divider()` draws a line across the stack: horizontal in a VStack, vertical in an HStack.",
        "In a `ZStack`, the first child is at the back. `.zIndex(1)` changes the order without moving code.",
      ] },
      { studio: "blank", text: "Open a blank Studio project and lay out a contact screen with the visual designer: a VStack holding an HStack (symbol, name and a Spacer), a Divider and two buttons. Then read the SwiftUI code it generates." },
    ] },

    { id: "layout", title: "Padding, frame, background and overlay", blocks: [
      { code: S`
Text("Padding")
    .padding()                      // system default amount on all sides
    .padding(.horizontal, 24)       // only leading and trailing
    .padding(.top, 8)

Text("Fixed frame")
    .frame(width: 200, height: 60)  // a 200 x 60 box; the text is centred in it

Text("Full width, left aligned")
    .frame(maxWidth: .infinity, alignment: .leading)   // as wide as the parent allows

Text("Card")
    .padding()
    .background(.yellow)                                  // fills the view's bounds
    .overlay(alignment: .topTrailing) {                   // drawn on top, same bounds
        Circle().fill(.red).frame(width: 12, height: 12)
    }

Text("Rounded")
    .padding()
    .background(.blue, in: RoundedRectangle(cornerRadius: 12))
    .foregroundStyle(.white)`, caption: "Layout modifiers." },
      { table: [["Modifier", "What it really does"],
        ["`.padding()`", "Wraps the view in a slightly bigger view with empty space around it"],
        ["`.frame(width:height:)`", "Wraps the view in an invisible box of that size and places the view inside (centred by default)"],
        ["`.frame(maxWidth: .infinity)`", "The box grows to the full width offered by the parent"],
        ["`.background(...)`", "Draws something **behind** the view, sized to the view's bounds"],
        ["`.overlay(...)`", "Draws something **in front of** the view, sized to its bounds"],
        ["`.foregroundStyle(...)`", "Sets the colour or style for content inside, such as text and symbols"]] },
      { tip: "How SwiftUI layout works, in one line: **the parent proposes a size, the child chooses its own size, and the parent places the child**. Text chooses just enough room for its words; `Color` and shapes take everything offered." },
      { trap: "`.frame(width: 200)` doesn't stretch the text inside. The text stays its own size and is centred in a 200-point box. To fill, give the frame a `maxWidth` and add an `alignment`." },
    ] },

    { id: "modifier-order", title: "Modifier order", blocks: [
      { p: "Each modifier wraps the view it's called on and returns a **new** view. So the order of modifiers is the order of wrapping, and changing it changes the result. This is a favourite exam and interview question." },
      { demo: "modifier-order" },
      { code: S`
Text("A")
    .padding()
    .background(.blue)      // blue covers the text AND the padding: a big blue box

Text("B")
    .background(.blue)      // blue hugs the text only
    .padding()              // then transparent space is added outside the blue

Text("C")
    .frame(width: 200, height: 80)
    .background(.yellow)    // yellow fills the whole 200 x 80 frame

Text("D")
    .background(.yellow)    // yellow is behind the text only...
    .frame(width: 200, height: 80)   // ...then the text sits in a clear 200 x 80 box`, caption: "Same modifiers, different order, different screens." },
      { p: "You can see the wrapping in plain Swift. Below is a tiny model of SwiftUI: each modifier returns a wrapper struct that holds the view it modified, just like `ModifiedContent` does." },
      { run: S`
protocol View {
    var width: Int { get }
    var tree: String { get }
}
struct Text: View {
    let width: Int
    var tree: String { "Text" }
}
struct Padding<Content: View>: View {
    let content: Content
    let amount: Int
    var width: Int { content.width + 2 * amount }
    var tree: String { "padding(\(amount)) <- \(content.tree)" }
}
struct Background<Content: View>: View {
    let content: Content
    let color: String
    var width: Int { content.width }               // a background never changes the size
    var tree: String { "background(\(color)) <- \(content.tree)" }
}
extension View {
    func padding(_ amount: Int = 16) -> Padding<Self> { Padding(content: self, amount: amount) }
    func background(_ color: String) -> Background<Self> { Background(content: self, color: color) }
}

let a = Text(width: 40).padding().background("blue")
let b = Text(width: 40).background("blue").padding()
print(a.tree)
print(b.tree)
print("blue area:", a.width, "vs", b.content.width)
print("total width:", a.width, "vs", b.width)`, out: "background(blue) <- padding(16) <- Text\npadding(16) <- background(blue) <- Text\nblue area: 72 vs 40\ntotal width: 72 vs 72" },
      { predict: S`
protocol View { var width: Int { get } }
struct Text: View { let width: Int }
struct Padding<Content: View>: View {
    let content: Content
    var width: Int { content.width + 20 }
}
struct Frame<Content: View>: View {
    let content: Content
    let fixed: Int
    var width: Int { fixed }
}
extension View {
    func padding() -> Padding<Self> { Padding(content: self) }
    func frame(width: Int) -> Frame<Self> { Frame(content: self, fixed: width) }
}
print(Text(width: 50).padding().frame(width: 100).width)
print(Text(width: 50).frame(width: 100).padding().width)`, out: "100\n120", options: ["100\n120", "120\n100", "70\n120", "100\n100"] },
      { trap: "Read modifiers **top to bottom** as \"take this, then wrap it in that\". A `.background` or `.border` shows the size of everything **above** it in the chain." },
    ] },

    { id: "conditional", title: "ViewBuilder, conditions and Group", blocks: [
      { p: "`body` and the content closures of stacks are **`@ViewBuilder`** closures: a result builder that turns a list of views, `if`/`else` and `switch` into one combined view. You can't put arbitrary statements (like a `for` loop or `print`) in them; use `ForEach` for repetition." },
      { code: S`
struct StatusRow: View {
    let name: String
    let isOnline: Bool
    let unread: Int

    var body: some View {
        HStack {
            Text(name)
            Spacer()
            if unread > 0 {                                   // view appears or disappears
                Text("\(unread)")
                    .font(.caption.bold())
                    .padding(6)
                    .background(.red, in: Circle())
                    .foregroundStyle(.white)
            }
            Circle()
                .fill(isOnline ? Color.green : Color.gray)  // same view, different value
                .frame(width: 10, height: 10)
        }
        .opacity(isOnline ? 1 : 0.5)
    }
}`, caption: "if/else adds or removes a view; a ternary changes a modifier's value." },
      { table: [["`if`/`else` in a builder", "Ternary in a modifier"],
        ["Two different views (SwiftUI stores a `_ConditionalContent`)", "One view whose property changes"],
        ["Switching branches removes one view and inserts another: its state resets, and it transitions in and out", "The view keeps its identity and state; the change can animate smoothly"],
        ["Use to show or hide whole pieces", "Use for colours, sizes, opacity, offsets"]] },
      { p: "Since `body` is just a computed property, a view is a **function of its data**: same input, same output. Plain Swift shows the idea." },
      { predict: S`
struct UnreadBadge {
    let count: Int
    var body: String {
        if count == 0 { return "" }
        return count > 99 ? "99+" : "\(count)"
    }
}
for n in [0, 7, 250] {
    print("[" + UnreadBadge(count: n).body + "]")
}`, out: "[]\n[7]\n[99+]", options: ["[]\n[7]\n[99+]", "[0]\n[7]\n[250]", "[]\n[7]\n[250]", "[0]\n[7]\n[99+]"] },
      { h: "Group" },
      { code: S`
Group {
    Text("Name")
    Text("Email")
    Text("Phone")
}
.font(.headline)            // applied to each child
.foregroundStyle(.blue)`, caption: "Group has no layout of its own: the children are laid out by the parent stack." },
      { tip: "Before Swift 5.9 (Xcode 15), a builder closure accepted at most 10 direct child views, and `Group` was the usual workaround. You'll still see this in older answers and code." },
    ] },

    { id: "foreach", title: "ForEach", blocks: [
      { p: "`ForEach` creates one view per element of a collection. It's a **view**, not a loop: it needs to tell the elements apart between updates, so each one needs a stable, unique **identity**." },
      { code: S`
// 1. A constant range of Int
ForEach(0..<3) { i in
    Text("Row \(i)")
}

// 2. Values that are Hashable, using the value itself as the id
let subjects = ["Maths", "Physics", "Swift"]
ForEach(subjects, id: \.self) { subject in
    Text(subject)
}

// 3. Identifiable elements: no id: needed
struct Student: Identifiable {
    let id: Int
    let name: String
}
let students = [Student(id: 1, name: "Asha"), Student(id: 2, name: "Ravi")]
ForEach(students) { student in
    Text(student.name)
}`, caption: "The three ways to give ForEach identity." },
      { table: [["Form", "Elements must", "Watch out for"],
        ["`ForEach(0..<n)`", "Be a `Range<Int>`", "The range should be constant; for a changing count, use `ForEach(0..<n, id: \\.self)` or real data"],
        ["`ForEach(items, id: \\.self)`", "Be `Hashable`", "Duplicate values produce duplicate ids: rows get mixed up"],
        ["`ForEach(items, id: \\.code)`", "Have a `Hashable` property", "That property must be unique"],
        ["`ForEach(items)`", "Be `Identifiable`", "The `id` must stay the same for the same item"]] },
      { p: "Here is the idea behind ForEach in plain Swift: every element must produce a `Hashable` id, and duplicate ids are a problem. `id: \\.self` is like passing `{ $0 }`, and `Identifiable` supplies `{ $0.id }`." },
      { run: S`
func forEachRow<Item, ID: Hashable>(_ items: [Item], id: (Item) -> ID, row: (Item) -> String) {
    var seen = Set<ID>()
    for item in items {
        let key = id(item)
        if !seen.insert(key).inserted {
            print("warning: duplicate id \(key)")
        }
        print(row(item))
    }
}
func forEachRow<Item: Identifiable>(_ items: [Item], row: (Item) -> String) {
    forEachRow(items, id: { $0.id }, row: row)     // Identifiable supplies the id
}

// Like ForEach(names, id: \.self): the value is the id
forEachRow(["Asha", "Ravi", "Asha"], id: { $0 }) { "Row \($0)" }

// Like ForEach(photos): unique ids, even with equal titles
struct Photo: Identifiable {
    let id: Int
    let title: String
}
forEachRow([Photo(id: 1, title: "Lake"), Photo(id: 2, title: "Lake")]) { "\($0.id): \($0.title)" }`, out: "Row Asha\nRow Ravi\nwarning: duplicate id Asha\nRow Asha\n1: Lake\n2: Lake" },
      { trap: "`ForEach(names, id: \\.self)` with two equal names gives two rows the same identity. SwiftUI may show the wrong row or animate oddly. Give your model a real `id` instead." },
    ] },

    { id: "scroll-grid", title: "ScrollView, lazy stacks and grids", blocks: [
      { p: "Stacks don't scroll. Wrap content in a `ScrollView` to scroll it. A plain `VStack` creates all its children at once; a **lazy** stack creates them only as they scroll into view, which matters for long lists." },
      { code: S`
ScrollView {                                   // vertical by default
    LazyVStack(alignment: .leading, spacing: 12) {
        ForEach(1...1000, id: \.self) { n in
            Text("Item \(n)")                  // built only when near the screen
        }
    }
    .padding()
}

let colors: [Color] = [.red, .orange, .green, .blue, .purple]
ScrollView(.horizontal, showsIndicators: false) {
    LazyHStack {
        ForEach(colors, id: \.self) { color in
            RoundedRectangle(cornerRadius: 12)
                .fill(color)
                .frame(width: 120, height: 80)
        }
    }
}`, caption: "Vertical and horizontal scrolling." },
      { h: "LazyVGrid and GridItem" },
      { code: S`
let fixed    = [GridItem(.fixed(100)), GridItem(.fixed(100))]     // exactly 2 columns of 100 pt
let flexible = [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())]  // 3 equal columns
let adaptive = [GridItem(.adaptive(minimum: 80))]                  // as many 80+ pt columns as fit

ScrollView {
    LazyVGrid(columns: adaptive, spacing: 12) {
        ForEach(photos) { photo in
            PhotoTile(photo: photo)
        }
    }
    .padding()
}`, caption: "The columns array decides the grid." },
      { table: [["GridItem size", "Columns", "Width of each"],
        ["`.fixed(100)`", "One per item in the array", "Exactly 100 points"],
        ["`.flexible(minimum:maximum:)`", "One per item in the array", "Share the space equally, within the limits"],
        ["`.adaptive(minimum: 80)`", "**As many as fit** (one GridItem makes many columns)", "At least 80 points, stretched to fill"]] },
      { table: [["", "VStack / HStack", "LazyVStack / LazyHStack", "List"],
        ["Creates children", "All at once", "As they appear", "As they appear (and reuses rows)"],
        ["Scrolls by itself", "No", "No: put it in a ScrollView", "Yes"],
        ["Styling", "Plain", "Plain", "System list style, separators, swipe actions"],
        ["Use for", "Small, fixed layouts", "Long custom feeds", "Standard table-style lists"]] },
      { trap: "A lazy stack or grid outside a `ScrollView` doesn't scroll. And `ScrollView(.horizontal)` with a plain `VStack` inside still scrolls sideways: the axis comes from the ScrollView, not the stack." },
      { tip: "`Grid` and `GridRow` (iOS 16) build a non-lazy table-like grid where columns line up across rows. Use lazy grids for large, scrolling collections." },
    ] },

    { id: "backgrounds", title: "Safe area, Color, gradients and pinning", blocks: [
      { p: "The **safe area** is the part of the screen not covered by the status bar, the Dynamic Island or notch, and the home indicator. SwiftUI keeps your content inside it by default. `.ignoresSafeArea()` lets one view extend under those edges." },
      { h: "Color is a view" },
      { p: "`Color.orange` is not only a value you pass to modifiers: it is a **view** that takes all the space it is offered. That is why a `Color` at the back of a `ZStack` fills the screen, and why `Color.orange.ignoresSafeArea()` reaches the very edges." },
      { code: S`
struct WelcomeScreen: View {
    var body: some View {
        ZStack {
            Color.orange                    // a view: fills the whole ZStack
                .ignoresSafeArea()          // and the area under the status bar and home indicator
            VStack(spacing: 12) {
                Image(systemName: "sparkles")
                    .font(.system(size: 60))
                Text("Welcome")
                    .font(.largeTitle.bold())
            }
            .foregroundStyle(.white)        // the text stays inside the safe area
        }
    }
}`, caption: "Only the background ignores the safe area; the content stays readable." },
      { table: [["Code", "What it does"],
        ["`.ignoresSafeArea()`", "Extends this view under every safe-area edge (iOS 14+)"],
        ["`.ignoresSafeArea(edges: .top)`", "Only under the top edge"],
        ["`.ignoresSafeArea(.keyboard)`", "Don't move up when the keyboard appears"],
        ["`.background(Color.mint.ignoresSafeArea())`", "Background colour edge to edge, content inside the safe area"]] },
      { trap: "Put `.ignoresSafeArea()` on the **background**, not on the stack holding your text. On the stack, the text can slide under the status bar or the home indicator." },
      { h: "Gradients" },
      { p: "A gradient is also a view that fills its space. `LinearGradient` blends colours along a line; `RadialGradient` blends outwards from a centre. For a quick one-colour gradient, `Color.teal.gradient` (iOS 16+) is a style you can pass to `.fill` or `.background`." },
      { code: S`
LinearGradient(colors: [.indigo, .cyan],
               startPoint: .top, endPoint: .bottom)      // top to bottom
    .ignoresSafeArea()

LinearGradient(colors: [.pink, .orange],
               startPoint: .topLeading, endPoint: .bottomTrailing)   // diagonal

RadialGradient(colors: [.yellow, .red],
               center: .center, startRadius: 10, endRadius: 200)     // from the centre outwards

Circle()
    .fill(Color.teal.gradient)                         // iOS 16+ one-colour gradient
    .frame(width: 80, height: 80)`, caption: "Gradients used as full-screen views and as a fill." },
      { h: "Pinning with frame(maxWidth:maxHeight:alignment:)" },
      { p: "`frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)` makes an invisible box as large as the parent allows and puts the content at the bottom of it. It is the simplest way to pin something to an edge without a `Spacer`." },
      { code: S`
struct BadgeScreen: View {
    var body: some View {
        ZStack {
            LinearGradient(colors: [.purple, .blue], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()

            Text("Level 4")
                .font(.title.bold())
                .foregroundStyle(.white)

            Text("Tap to continue")
                .padding()
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                .foregroundStyle(.white.opacity(0.8))
        }
    }
}`, caption: "The title stays centred; the hint is pinned to the bottom (inside the safe area)." },
      { table: [["Want", "Write"],
        ["Fill the width, text on the left", "`.frame(maxWidth: .infinity, alignment: .leading)`"],
        ["Fill the height, content at the bottom", "`.frame(maxHeight: .infinity, alignment: .bottom)`"],
        ["Content in the top-right corner", "`.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)`"]] },
      { trap: "`.frame(width: .infinity)` is not the same as `maxWidth: .infinity`. A fixed width of infinity is an invalid frame (SwiftUI logs a warning at runtime). Use `maxWidth`." },
      { reveal: "A `VStack` holds one `Text` and has `.background(Color.green)`, with no frame. How much of the screen is green?", code: S`
VStack {
    Text("Hi")
}
.background(Color.green)`, answer: "Only a small rectangle behind \"Hi\". A VStack is only as big as its children, so its background is too. To colour the screen, put `Color.green.ignoresSafeArea()` at the back of a ZStack, or give the VStack `.frame(maxWidth: .infinity, maxHeight: .infinity)` before the background." },
    ] },

    { id: "offset-position", title: "offset vs padding vs position", blocks: [
      { p: "All three seem to \"move\" a view, but only `padding` changes layout. `offset` moves the drawing **after** layout, so the neighbours don't notice. `position` places the view's **centre** at a point in its parent's coordinate space, and the view then takes all the space offered." },
      { code: S`
HStack(spacing: 8) {
    Rectangle().fill(.red).frame(width: 40, height: 40)
    Rectangle().fill(.green).frame(width: 40, height: 40)
        .offset(y: 30)                       // drawn 30 points lower; its slot stays where it was
    Rectangle().fill(.blue).frame(width: 40, height: 40)
}

Text("Badge")
    .padding(.leading, 30)                   // the view really grows: neighbours move

Text("Pinned")
    .position(x: 100, y: 50)                 // centre at (100, 50) inside the parent`, caption: "offset changes where a view is drawn, not where it is laid out." },
      { table: [["Modifier", "Moves the view?", "Affects other views?", "Typical use"],
        ["`.padding(...)`", "Adds space around it", "Yes: it is bigger now", "Spacing"],
        ["`.offset(x:y:)`", "Shifts the drawing", "No: the old slot stays", "Small nudges, badges, animations"],
        ["`.position(x:y:)`", "Puts its centre at a point", "It takes all the offered space", "Absolute placement; rare in normal screens"]] },
      { p: "A plain-Swift model of the difference: layout uses `width`, and only `padded` changes it." },
      { predict: S`
struct Box {
    var width = 40
    var x = 0          // where it is drawn
    func padded(_ n: Int) -> Box { var b = self; b.width += 2 * n; return b }
    func offset(_ dx: Int) -> Box { var b = self; b.x += dx; return b }
}
let a = Box().offset(30)
let b = Box().padded(10)
print(a.width, a.x, b.width, b.x)`, out: "40 30 60 0", options: ["40 30 60 0", "70 30 60 0", "40 0 60 10", "70 0 50 0"] },
      { reveal: "Three 40-point squares sit in an `HStack`. The middle one gets `.offset(x: 60)`. What happens to the right-hand square?", answer: "Nothing: it stays where it was. The middle square is drawn 60 points to the right, on top of the right-hand one, and an empty gap is left in its old slot. With `.padding(.leading, 60)` instead, the right-hand square would move along too." },
      { trap: "`.offset` does not change layout, so it can make views overlap or leave gaps. If other views should make room, use `padding` or a `Spacer`." },
    ] },

    { id: "modern-modifiers", title: "Old vs current modifiers, and colour scheme", blocks: [
      { p: "Older tutorials (and a lot of lab code) use modifiers that are **deprecated in recent SDKs**. They still compile for iOS 17, sometimes with a warning, but write the current form in new code and in exams." },
      { table: [["Older code", "Current code", "Why"],
        ["`.foregroundColor(.red)`", "`.foregroundStyle(.red)`", "Takes any style: colours, gradients, `.secondary`"],
        ["`.cornerRadius(12)` on a view", "`.clipShape(.rect(cornerRadius: 12))`", "Clipping to a shape is explicit. `.rect(cornerRadius:)` is iOS 17; before that write `RoundedRectangle(cornerRadius: 12)`"],
        ["`NavigationView`", "`NavigationStack`", "Covered in Session 6"]] },
      { code: S`
// Older style
Image(systemName: "star.fill")
    .padding()
    .background(Color.yellow)
    .cornerRadius(12)
    .foregroundColor(.orange)

// Current style (iOS 17)
Image(systemName: "star.fill")
    .padding()
    .background(.yellow)
    .clipShape(.rect(cornerRadius: 12))
    .foregroundStyle(.orange)`, caption: "Same look, current modifiers." },
      { tip: "Charts has its own `.cornerRadius` on marks such as `BarMark` (Session 8). That is a different API and is fine to use." },
      { h: "preferredColorScheme" },
      { p: "`.preferredColorScheme(.dark)` asks the system to show the **whole presentation** (the window, or the sheet it is in) in dark mode, not just the view you put it on. Pass `nil` to follow the system setting again. To **read** the current scheme, use `@Environment(\\.colorScheme)`." },
      { code: S`
struct ThemeDemo: View {
    @Environment(\.colorScheme) private var scheme
    let forceDark: Bool

    var body: some View {
        Text(scheme == .dark ? "Dark" : "Light")
            .padding()
            .background(.background)                  // adapts to the scheme
            .preferredColorScheme(forceDark ? .dark : nil)
    }
}`, caption: "Read with @Environment, request with preferredColorScheme." },
      { trap: "`.preferredColorScheme` on one small view still changes the whole window. It is a preference passed **up** to the presentation, not a local style." },
    ] },

    { id: "mistakes", title: "Common student mistakes", blocks: [
      { h: "Several views in body with no container" },
      { p: "This compiles, which surprises people:" },
      { code: S`
struct TwoLines: View {
    var body: some View {
        Text("First")
        Text("Second")
    }
}`, caption: "No VStack, yet no error." },
      { p: "It works only because the `View` protocol marks `body` as a **`@ViewBuilder`**. The builder combines the two `Text`s into one view (a `TupleView`), so `body` still returns one type. But that view adds no layout: it behaves like a `Group`, and the **parent** decides what happens. Inside a `VStack` the texts stack, inside an `HStack` they sit side by side, and inside a `List` each becomes its own row. A modifier on `TwoLines()` is applied to each `Text` separately." },
      { trap: "Two views in `body` without a container is not an error, but the layout is not yours. If they belong together, wrap them in a `VStack` or `HStack`. A plain function `-> some View` without `@ViewBuilder` would not compile with two views." },
      { h: "navigationTitle with no NavigationStack" },
      { code: S`
struct SettingsScreen: View {
    var body: some View {
        List {
            Text("Notifications")
            Text("Privacy")
        }
        .navigationTitle("Settings")      // no NavigationStack above it: nothing appears
    }
}`, caption: "Compiles, runs, shows no title." },
      { p: "`navigationTitle` doesn't draw anything itself. It passes a title **up** to the nearest navigation container, which draws the bar. With no `NavigationStack` above it there is no bar, so the title is silently ignored. Wrap the screen (usually at the root) in `NavigationStack { ... }`." },
      { reveal: "`SettingsScreen` above is the root view in `WindowGroup`. Instead of editing the screen, you write `NavigationStack { SettingsScreen() }` in the app file. Does the title appear now?", answer: "Yes. The title only needs **some** NavigationStack above it, not one in the same file. The opposite mistake is also common: adding another NavigationStack inside a screen that was already pushed, which nests two stacks." },
      { bughunt: S`
import SwiftUI

struct OfferBanner: View {
    let title: String
    let discount: Int

    var body: some View {
        ZStack {
            LinearGradient(colors: [.orange, .red],
                           startPoint: .top, endPoint: .bottom)

            VStack(spacing: 8) {
                Text(title)
                    .font(.title.bold())
                Text("\(discount)% off")
                    .background(.white)                      // [A]
                    .padding(8)
                    .foregroundColor(.red)                   // [B]
            }
            .foregroundStyle(.white)
            .ignoresSafeArea()                               // [C]

            Text("Ends tonight")
                .frame(width: .infinity, alignment: .bottom) // [D]
        }
        .navigationTitle("Offers")                           // [E]
    }
}

#Preview {
    OfferBanner(title: "Monsoon sale", discount: 30)
}`, caption: "Goal: the gradient fills the whole screen, the discount is a white pill with red text, \"Ends tonight\" sits at the bottom, and the title \"Offers\" shows in a navigation bar.", bugs: [
        ["A", "`.background(.white)` comes before `.padding(8)`, so the white only hugs the text and the padding outside it is clear.", "Swap them: `.padding(8).background(.white, in: Capsule())`."],
        ["B", "`.foregroundColor` is deprecated in recent SDKs.", "Use `.foregroundStyle(.red)`."],
        ["C", "`.ignoresSafeArea()` is on the text stack, while the gradient (the thing that should reach the edges) still stops at the safe area.", "Remove it from the VStack and put `.ignoresSafeArea()` on the `LinearGradient`."],
        ["D", "`width: .infinity` is an invalid fixed width, and it can't pin anything vertically.", "`.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)`."],
        ["E", "Nothing encloses the view in a `NavigationStack` (the preview shows it alone), so the title never appears.", "Wrap it: `NavigationStack { OfferBanner(...) }` in the preview and in the app."],
      ] },
    ] },

    { id: "preview", title: "Previews", blocks: [
      { code: S`
#Preview {
    ProfileCard(profile: .sample)
        .padding()
}

#Preview("Dark mode") {
    ProfileCard(profile: .sample)
        .preferredColorScheme(.dark)
}

// Before Xcode 15:
struct ProfileCard_Previews: PreviewProvider {
    static var previews: some View {
        ProfileCard(profile: .sample)
    }
}`, caption: "Each #Preview appears as a tab in the canvas." },
      { list: [
        "Open the canvas with **Editor > Canvas** (Option-Command-Return). Refresh a paused preview with Option-Command-P.",
        "Use the canvas's device and variant settings to check landscape, dark mode and large text without running the simulator.",
      ] },
    ] },
  ],

  projects: [
    { id: "profile-card", title: "Profile card screen", level: "Practice",
      goal: "Build a reusable profile card with an SF Symbol avatar, status dot, skill chips and stats, and show two cards in a scrolling screen.",
      concepts: ["@main and WindowGroup", "View structs with let properties", "VStack/HStack/ZStack-style overlay", "Spacer and Divider", "padding, frame, background, overlay", "ForEach with id: \\.self", "Ternary in modifiers", "#Preview"],
      steps: [
        "In Xcode: File > New > Project > iOS > App. Name it `ProfileCard`, Interface: SwiftUI. Set the deployment target to iOS 17.",
        "Replace the app file with `MyApp.swift` below. Delete the template's ContentView contents and paste `ContentView.swift`.",
        "Press Command-N, choose Swift File, and add `Profile.swift` and `ProfileCard.swift`.",
        "Open the canvas (Option-Command-Return) on `ProfileCard.swift` and check the preview.",
        "Run on an iPhone simulator (Command-R) and scroll.",
      ],
      files: [
        { name: "MyApp.swift", code: S`
import SwiftUI

@main
struct ProfileCardApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}` },
        { name: "Profile.swift", code: S`
struct Profile {
    let name: String
    let role: String
    let city: String
    let symbol: String
    let isAvailable: Bool
    let skills: [String]

    static let sample = Profile(
        name: "Asha Rawat", role: "iOS Developer", city: "Dehradun",
        symbol: "person.fill", isAvailable: true,
        skills: ["Swift", "SwiftUI", "Git"]
    )
}` },
        { name: "ProfileCard.swift", code: S`
import SwiftUI

struct ProfileCard: View {
    let profile: Profile

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: profile.symbol)
                .resizable()
                .scaledToFit()
                .frame(width: 60, height: 60)
                .foregroundStyle(.white)
                .padding(24)
                .background(Color.blue.gradient, in: Circle())
                .overlay(alignment: .bottomTrailing) {
                    Circle()
                        .fill(profile.isAvailable ? Color.green : Color.gray)
                        .frame(width: 24, height: 24)
                        .overlay {
                            Circle().stroke(.white, lineWidth: 3)
                        }
                }

            VStack(spacing: 4) {
                Text(profile.name)
                    .font(.title2)
                    .bold()
                Text(profile.role)
                    .foregroundStyle(.secondary)
                Label(profile.city, systemImage: "mappin.and.ellipse")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }

            HStack {
                ForEach(profile.skills, id: \.self) { skill in
                    Text(skill)
                        .font(.caption)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 4)
                        .background(Color.blue.opacity(0.15), in: Capsule())
                }
            }

            Divider()

            HStack {
                StatView(value: "\(profile.skills.count)", label: "Skills")
                Spacer()
                StatView(value: profile.city, label: "City")
                Spacer()
                StatView(value: profile.isAvailable ? "Open" : "Busy", label: "Status")
            }
        }
        .padding()
        .frame(maxWidth: .infinity)
        .background(.background, in: RoundedRectangle(cornerRadius: 20))
        .shadow(color: .black.opacity(0.1), radius: 8, y: 4)
    }
}

struct StatView: View {
    let value: String
    let label: String

    var body: some View {
        VStack {
            Text(value)
                .font(.headline)
            Text(label)
                .font(.caption)
                .foregroundStyle(.secondary)
        }
    }
}

#Preview {
    ProfileCard(profile: .sample)
        .padding()
}` },
        { name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    let profiles = [
        Profile.sample,
        Profile(name: "Ravi Kumar", role: "Backend Developer", city: "Pune",
                symbol: "laptopcomputer", isAvailable: false, skills: ["Go", "SQL"]),
    ]

    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                Text("Team")
                    .font(.largeTitle.bold())
                    .frame(maxWidth: .infinity, alignment: .leading)
                ForEach(profiles, id: \.name) { profile in
                    ProfileCard(profile: profile)
                }
            }
            .padding()
        }
        .background(Color.gray.opacity(0.1))
    }
}

#Preview {
    ContentView()
}` },
      ],
      tests: [
        "Asha's card shows a green dot and \"Open\"; Ravi's shows a grey dot and \"Busy\" (ternaries in modifiers).",
        "The \"Team\" title is left aligned: remove `alignment: .leading` from its frame and explain why it moves to the centre.",
        "Swap `.padding(24)` and `.background(Color.blue.gradient, in: Circle())` on the avatar and explain the smaller circle.",
        "Rotate the simulator to landscape (Command-Right Arrow): the cards stretch because of `frame(maxWidth: .infinity)`.",
        "Turn on dark mode in the canvas: `.background(.background, ...)` adapts, a hard-coded `Color.white` would not.",
        "Add a third profile with the same name as Asha and explain what `id: \\.name` now gets wrong; fix it with an `Identifiable` id.",
      ] },
    { id: "photo-grid", title: "Photo grid", level: "Lab",
      goal: "Build a photo gallery screen with a horizontal featured row and an adaptive grid, using SF Symbols and gradients as placeholder photos.",
      concepts: ["Identifiable model", "ScrollView vertical and horizontal", "LazyHStack", "LazyVGrid with adaptive GridItem", "overlay with alignment", "Splitting a view into subviews"],
      steps: [
        "Create a new iOS App project named `PhotoGrid` (SwiftUI interface, iOS 17).",
        "Add `Photo.swift` with an `Identifiable` model and sample data.",
        "Add `PhotoTile.swift`: a square gradient with a symbol and a caption overlay.",
        "Add `PhotoGridView.swift` with the featured row and the grid, and set it as the root view in `MyApp.swift`.",
        "Preview it, then run it on an iPhone and an iPad simulator.",
      ],
      files: [
        { name: "MyApp.swift", code: S`
import SwiftUI

@main
struct PhotoGridApp: App {
    var body: some Scene {
        WindowGroup {
            PhotoGridView(photos: Photo.samples)
        }
    }
}` },
        { name: "Photo.swift", code: S`
import SwiftUI

struct Photo: Identifiable {
    let id: Int
    let title: String
    let symbol: String
    let color: Color
}

extension Photo {
    static let samples: [Photo] = [
        Photo(id: 1, title: "Sunrise", symbol: "sun.max.fill", color: .orange),
        Photo(id: 2, title: "Night", symbol: "moon.stars.fill", color: .indigo),
        Photo(id: 3, title: "Monsoon", symbol: "cloud.rain.fill", color: .teal),
        Photo(id: 4, title: "Snow", symbol: "snowflake", color: .cyan),
        Photo(id: 5, title: "Garden", symbol: "leaf.fill", color: .green),
        Photo(id: 6, title: "Campfire", symbol: "flame.fill", color: .red),
        Photo(id: 7, title: "Storm", symbol: "bolt.fill", color: .purple),
        Photo(id: 8, title: "Lake", symbol: "drop.fill", color: .blue),
        Photo(id: 9, title: "Trip", symbol: "airplane", color: .pink),
        Photo(id: 10, title: "Home", symbol: "house.fill", color: .brown),
    ]
}` },
        { name: "PhotoTile.swift", code: S`
import SwiftUI

struct PhotoTile: View {
    let photo: Photo

    var body: some View {
        RoundedRectangle(cornerRadius: 12)
            .fill(photo.color.gradient)
            .aspectRatio(1, contentMode: .fit)          // always square
            .overlay {
                Image(systemName: photo.symbol)
                    .font(.largeTitle)
                    .foregroundStyle(.white)
            }
            .overlay(alignment: .bottomLeading) {
                Text(photo.title)
                    .font(.caption.bold())
                    .foregroundStyle(.white)
                    .padding(8)
            }
    }
}

#Preview {
    PhotoTile(photo: Photo.samples[0])
        .frame(width: 150)
}` },
        { name: "PhotoGridView.swift", code: S`
import SwiftUI

struct PhotoGridView: View {
    let photos: [Photo]
    let columns = [GridItem(.adaptive(minimum: 100), spacing: 12)]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Photos")
                    .font(.largeTitle.bold())

                Text("Featured")
                    .font(.title2.bold())
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(spacing: 12) {
                        ForEach(photos.prefix(4)) { photo in
                            PhotoTile(photo: photo)
                                .frame(width: 160)
                        }
                    }
                }

                Text("All photos")
                    .font(.title2.bold())
                LazyVGrid(columns: columns, spacing: 12) {
                    ForEach(photos) { photo in
                        PhotoTile(photo: photo)
                    }
                }
            }
            .padding()
        }
    }
}

#Preview {
    PhotoGridView(photos: Photo.samples)
}` },
      ],
      tests: [
        "On most iPhones in portrait the grid shows 3 columns; rotate to landscape and more columns appear (adaptive).",
        "Replace `columns` with `[GridItem(.flexible()), GridItem(.flexible())]`: exactly 2 columns in every orientation.",
        "Replace it with `[GridItem(.fixed(80)), GridItem(.fixed(80))]` and explain why the grid no longer fills the width.",
        "The featured row scrolls sideways but the page scrolls vertically: two ScrollViews with different axes.",
        "Remove `.aspectRatio(1, contentMode: .fit)` from `PhotoTile` and explain what happens to the tiles' height.",
      ] },
    { id: "boarding-pass", title: "Boarding pass screen", level: "Practice",
      goal: "Build a full-screen boarding pass: a gradient behind everything, a white ticket card with clipped corners, a status badge nudged with offset, and a button pinned to the bottom.",
      concepts: ["Color and gradients as views", ".ignoresSafeArea() on the background only", "frame(maxWidth:maxHeight:alignment:)", ".offset vs .padding", ".clipShape(.rect(cornerRadius:))", ".foregroundStyle", ".preferredColorScheme", "NavigationStack for navigationTitle"],
      steps: [
        "Create an iOS App project named `BoardingPass` (SwiftUI, iOS 17) and paste the starter `ContentView.swift`.",
        "TODO 1: put a top-to-bottom `LinearGradient` behind everything and let only it ignore the safe area.",
        "TODO 2: give the ticket card a white background and clip it to a rounded rectangle with the current modifier.",
        "TODO 3: nudge the status badge up and to the right with `.offset`, without moving anything else.",
        "TODO 4: pin the \"Show QR code\" button to the bottom with a frame, not a Spacer.",
        "TODO 5: make the navigation title appear, and add a dark-mode preview.",
      ],
      files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    let flight = "6E 2041"
    let from = "DED"
    let to = "BLR"
    let gate = "B4"

    var body: some View {
        ZStack {
            // TODO 1: a LinearGradient (indigo to teal, top to bottom) that ignores the safe area

            VStack(alignment: .leading, spacing: 16) {
                HStack {
                    Text(from).font(.largeTitle.bold())
                    Spacer()
                    Image(systemName: "airplane")
                    Spacer()
                    Text(to).font(.largeTitle.bold())
                }
                Divider()
                HStack {
                    Text("Flight \(flight)")
                    Spacer()
                    Text("Gate \(gate)")
                }
                .font(.headline)
            }
            .padding(24)
            // TODO 2: white background, clipped to a rounded rectangle (radius 20)
            .overlay(alignment: .topTrailing) {
                Text("ON TIME")
                    .font(.caption.bold())
                    .padding(6)
                    .background(.green, in: Capsule())
                    .foregroundStyle(.white)
                    // TODO 3: offset it 10 points right and 10 points up
            }
            .padding()

            Button("Show QR code") { }
                .buttonStyle(.borderedProminent)
                .padding()
                // TODO 4: pin to the bottom with frame(maxWidth:maxHeight:alignment:)
        }
        .navigationTitle("Boarding pass")
    }
}

// TODO 5: wrap the preview in a NavigationStack, and add a second preview in dark mode
#Preview {
    ContentView()
}` }],
      solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    let flight = "6E 2041"
    let from = "DED"
    let to = "BLR"
    let gate = "B4"

    var body: some View {
        ZStack {
            LinearGradient(colors: [.indigo, .teal], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()                        // only the background reaches the edges

            VStack(alignment: .leading, spacing: 16) {
                HStack {
                    Text(from).font(.largeTitle.bold())
                    Spacer()
                    Image(systemName: "airplane")
                    Spacer()
                    Text(to).font(.largeTitle.bold())
                }
                Divider()
                HStack {
                    Text("Flight \(flight)")
                    Spacer()
                    Text("Gate \(gate)")
                }
                .font(.headline)
            }
            .padding(24)
            .background(.white)
            .clipShape(.rect(cornerRadius: 20))           // iOS 17; replaces .cornerRadius(20)
            .foregroundStyle(.black)                      // stays readable in dark mode too
            .overlay(alignment: .topTrailing) {
                Text("ON TIME")
                    .font(.caption.bold())
                    .padding(6)
                    .background(.green, in: Capsule())
                    .foregroundStyle(.white)
                    .offset(x: 10, y: -10)                // drawn outside the corner; layout unchanged
            }
            .padding()

            Button("Show QR code") { }
                .buttonStyle(.borderedProminent)
                .padding()
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
        }
        .navigationTitle("Boarding pass")
    }
}

#Preview("Light") {
    NavigationStack { ContentView() }
}

#Preview("Dark") {
    NavigationStack { ContentView() }
        .preferredColorScheme(.dark)
}` }],
      tests: [
        "The gradient reaches the very top and bottom of the screen, but the button stays above the home indicator.",
        "Move `.ignoresSafeArea()` from the gradient to the whole ZStack and describe what happens to the button.",
        "Change the badge's `.offset(x: 10, y: -10)` to `.padding(.bottom, 10)` and compare: which one changes the card's layout?",
        "Remove the `NavigationStack` from the preview: the title disappears, but nothing else changes.",
        "In the Dark preview the card is still white with black text, because both are set explicitly.",
      ],
      why: [
        ["Why put `.ignoresSafeArea()` on the gradient and not on the ZStack?", "Only the decoration should go under the status bar and home indicator. On the ZStack, every child, including the pinned button, would be allowed under the home indicator."],
        ["Why use `.offset` for the badge?", "We want it to hang over the card's corner without the card growing or moving. `offset` changes only where it is drawn; padding would change the overlay's size and position."],
        ["Why `frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)` instead of a Spacer?", "The button is a separate ZStack layer, so there is no stack to put a Spacer in. A full-size frame with bottom alignment pins it inside the safe area."],
        ["What would `.cornerRadius(20)` do differently?", "Visually the same here, but it is deprecated in recent SDKs. `clipShape(.rect(cornerRadius:))` is the current form on iOS 17."],
      ] },
  ],

  traps: [
    ["`.padding().background(.blue)`", "Blue covers the text and the padding"],
    ["`.background(.blue).padding()`", "Blue hugs the text; the padding outside is clear"],
    ["`.frame(width: 200).background(.yellow)`", "Yellow fills the 200-point box"],
    ["`.background(.yellow).frame(width: 200)`", "Yellow only behind the text"],
    ["`VStack(alignment: .top)`", "Compile error: a VStack takes a horizontal alignment"],
    ["`HStack(alignment: .leading)`", "Compile error: an HStack takes a vertical alignment"],
    ["Default stack spacing", "Not zero: a system value. Use `spacing: 0`"],
    ["First child of a ZStack", "Drawn at the back"],
    ["`Image(\"x\").frame(width: 50)` without `.resizable()`", "The image keeps its own size"],
    ["`.frame(...).resizable()`", "Compile error: `resizable` is only on `Image`"],
    ["Returning `Text` or `Image` from a plain `-> some View` function", "Compile error: add `@ViewBuilder` or use one type"],
    ["`if` vs ternary for a colour", "`if` makes two views (state resets); a ternary keeps one view"],
    ["`print` or a `for` loop inside `body`", "Not allowed in a ViewBuilder; use `ForEach`"],
    ["`ForEach(names, id: \\.self)` with duplicates", "Duplicate identities: rows can get mixed up"],
    ["`ForEach(items)` with no `id:`", "Elements must be `Identifiable`"],
    ["`LazyVGrid` without a ScrollView", "Doesn't scroll"],
    ["`GridItem(.adaptive(minimum: 80))`", "One item, many columns: as many as fit"],
    ["`Spacer()` in an HStack", "Takes all free horizontal space"],
    ["Views are classes", "False: views are structs, rebuilt often"],
    ["`@main` on two types", "Compile error: one entry point per app"],
    ["`.ignoresSafeArea()` on the VStack of text", "Text can go under the status bar; put it on the background"],
    ["`.offset(x: 50)`", "Moves the drawing only; neighbours don't move"],
    ["`.frame(width: .infinity)`", "Invalid frame; use `maxWidth: .infinity`"],
    ["`.navigationTitle` with no NavigationStack above", "Compiles, shows nothing"],
    ["Two views in `body`, no container", "Compiles (`@ViewBuilder`); the parent decides the layout"],
    ["`.preferredColorScheme(.dark)` on one view", "Changes the whole window or sheet"],
    ["`.cornerRadius(12)` / `.foregroundColor` on a view", "Deprecated in recent SDKs: `.clipShape(.rect(cornerRadius: 12))` / `.foregroundStyle`"],
  ],

  quiz: [
    { q: "What does `WindowGroup` conform to?", options: ["View", "App", "Scene", "ObservableObject"], answer: 2 },
    { q: "What is the only requirement of the `View` protocol?", options: ["A `body` property", "An init()", "A `render()` method", "An `id`"], answer: 0 },
    { q: "Why is `body` declared as `some View`?", options: ["So it can return a different type each time", "It hides the long concrete type while the compiler still knows it", "It makes the view optional", "It makes the view a class"], answer: 1 },
    { q: "Which code gives a large blue box with the text inside, with blue under the padding too?", options: [".background(.blue).padding()", ".blue().padding()", "Both orders give the same result", ".padding().background(.blue)"], answer: 3, why: "The background is applied after the padding, so it is the size of text plus padding." },
    { q: "What does this print?", code: "protocol V { var width: Int { get } }\nstruct T: V { let width: Int }\nstruct P<C: V>: V { let c: C; var width: Int { c.width + 10 } }\nprint(P(c: P(c: T(width: 5))).width)", options: ["5", "15", "25", "10"], answer: 2, why: "Each padding wrapper adds 10 to what it wraps: 5 + 10 + 10." },
    { q: "Which alignment can a VStack take?", options: [".top", ".leading", ".topLeading", ".firstTextBaseline"], answer: 1, why: "VStack aligns children horizontally: .leading, .center or .trailing." },
    { q: "In a ZStack, which child is drawn in front?", options: ["The first", "The last", "The largest", "The one with .padding"], answer: 1 },
    { q: "What does `Spacer()` do inside an HStack?", options: ["Takes all available horizontal space", "Adds 8 points of space", "Adds a vertical gap", "Draws a line"], answer: 0 },
    { q: "How do you make a view as wide as its container and left-aligned?", options: [".frame(width: .infinity)", ".frame(maxWidth: .infinity, alignment: .leading)", ".padding(.leading)", ".alignment(.leading)"], answer: 1 },
    { q: "Why doesn't `Image(\"logo\").frame(width: 50, height: 50)` shrink a large image?", options: ["Images ignore frames", "It needs `.scaledToFill()` only", "frame works only on Text", "It needs `.resizable()` first"], answer: 3 },
    { q: "Which ForEach requires its elements to be Identifiable?", options: ["ForEach(0..<5)", "ForEach(items, id: \\.self)", "ForEach(items)", "ForEach(items, id: \\.name)"], answer: 2 },
    { q: "What does `id: \\.self` require of the elements?", options: ["Identifiable", "Hashable", "Comparable", "Codable"], answer: 1 },
    { q: "Which GridItem creates as many columns as fit?", options: [".fixed(80)", ".flexible()", ".adaptive(minimum: 80)", ".automatic"], answer: 2 },
    { q: "What is the main difference between VStack and LazyVStack?", options: ["LazyVStack scrolls by itself", "LazyVStack creates children only when they are about to appear", "VStack can't hold ForEach", "LazyVStack is a class"], answer: 1 },
    { q: "Changing a colour with a ternary instead of if/else...", options: ["keeps the same view, so its state is kept and the change can animate", "is not allowed in body", "creates two views", "makes the view a class"], answer: 0 },
    { q: "What does `Group` do?", options: ["Stacks views vertically", "Groups views without adding layout, so modifiers apply to each child", "Creates a scrolling list", "Adds a border"], answer: 1 },
    { q: "Which is true about SwiftUI views?", options: ["They are lightweight structs that SwiftUI recreates often", "They are long-lived classes", "They must inherit from UIView", "Each one owns a window"], answer: 0 },
    { q: "What does `#Preview` need to compile?", options: ["iOS 13", "A PreviewProvider", "Xcode 15 or later", "A simulator running"], answer: 2, why: "The #Preview macro arrived with Xcode 15 (Swift 5.9). Older projects use PreviewProvider." },
    { q: "Which code colours the whole screen, including under the status bar, while keeping the text inside the safe area?", options: ["`ZStack { Color.mint.ignoresSafeArea(); Text(\"Hi\") }`", "`ZStack { Color.mint; Text(\"Hi\") }.ignoresSafeArea()`", "`Text(\"Hi\").background(.mint)`", "`VStack { Text(\"Hi\") }.foregroundStyle(.mint)`"], answer: 0, why: "Only the Color ignores the safe area. On the ZStack, the text would be allowed under the edges too." },
    { q: "The middle view of an HStack gets `.offset(x: 40)`. What happens to the view after it?", options: ["It moves 40 points right", "It stays where it was", "It moves 40 points left", "It disappears"], answer: 1, why: "offset is applied after layout; the original slot is kept." },
    { q: "How do you pin a label to the bottom of the available space without a Spacer?", options: ["`.offset(y: .infinity)`", "`.frame(height: .infinity)`", "`.frame(maxHeight: .infinity, alignment: .bottom)`", "`.position(.bottom)`"], answer: 2 },
    { q: "A screen has `.navigationTitle(\"Home\")` but no NavigationStack anywhere above it. What happens?", options: ["Compile error", "Runtime crash", "The title is shown in the status bar", "It compiles and no title appears"], answer: 3 },
    { q: "Why does a `body` containing two `Text` views with no stack compile?", options: ["`body` is a `@ViewBuilder`, which combines them into one view", "SwiftUI wraps them in a VStack at compile time", "`some View` allows two return values", "It doesn't compile"], answer: 0, why: "The builder makes one TupleView; the parent container decides the layout." },
  ],

  viva: [
    ["What is the entry point of a SwiftUI app?", "A struct marked `@main` that conforms to `App`. Its `body` returns scenes, usually a `WindowGroup` containing the root view."],
    ["What is a Scene?", "A part of the app's UI the system manages, such as a window. `WindowGroup` is the scene used on iOS; on iPad and Mac it can create several windows."],
    ["What does the View protocol require?", "One computed property, `body`, which returns another view. Built-in primitive views like `Text` end the chain."],
    ["Why are SwiftUI views structs?", "They are lightweight value descriptions of UI. Creating and discarding them is cheap, so SwiftUI can recompute `body` often and diff the results."],
    ["Explain some View.", "It's an opaque return type: `body` returns one specific type that conforms to `View`. The compiler knows the exact nested type; we don't have to write it."],
    ["Why does modifier order matter?", "Each modifier wraps the current view in a new view. `.padding().background(.blue)` colours the padded view; `.background(.blue).padding()` colours only the text, then adds clear space."],
    ["How does SwiftUI layout work?", "The parent proposes a size, the child chooses its own size, and the parent positions the child. Modifiers like `frame` and `padding` are views that take part in this."],
    ["What is the difference between frame(width:) and frame(maxWidth:)?", "`width` fixes the box's width. `maxWidth: .infinity` lets the box grow to fill the space offered; you usually add an `alignment` to place the content."],
    ["What is @ViewBuilder?", "A result builder that turns several views and `if`/`switch` statements into one view. `body` and stack content closures use it automatically."],
    ["if/else or ternary in a view: which one?", "Use `if` to add or remove whole views. Use a ternary to change a modifier's value, because it keeps the same view identity, so state is kept and changes animate smoothly."],
    ["What does ForEach need?", "A stable identity for each element: a constant `Range<Int>`, a `Hashable` key path with `id:`, or `Identifiable` elements."],
    ["Why not use the array index as an id?", "Indexes change when items are inserted or deleted, so SwiftUI would match the wrong data to the wrong row and animate incorrectly."],
    ["VStack vs LazyVStack?", "A VStack builds all children immediately. A LazyVStack, used inside a ScrollView, builds them as they approach the screen, saving memory and time for long content."],
    ["Explain the three GridItem sizes.", "`.fixed` is an exact width. `.flexible` shares the space equally within limits. `.adaptive(minimum:)` fits as many columns of at least that width as possible."],
    ["What is the difference between overlay and background?", "Both draw another view sized to the modified view. `background` draws it behind; `overlay` draws it in front."],
    ["How do you preview a view?", "Add a `#Preview { MyView() }` block (Xcode 15+) and open the canvas. Older code uses a `PreviewProvider` with a static `previews` property."],
    ["What is the safe area, and how do you draw outside it?", "The region not covered by the status bar, notch or Dynamic Island, and home indicator. Content stays inside it by default; `.ignoresSafeArea()` lets a view, usually a background colour or gradient, extend under those edges."],
    ["Why can a Color fill the whole screen?", "`Color` is a view that accepts all the space its parent offers. At the back of a ZStack it fills the stack; with `.ignoresSafeArea()` it reaches the edges."],
    ["offset vs padding?", "Padding makes the view bigger, so layout changes and neighbours move. Offset only moves where the view is drawn after layout; its original slot stays, so views can overlap."],
    ["Why doesn't navigationTitle show anything sometimes?", "It only passes a title up to a navigation container. With no NavigationStack above the view there is no navigation bar to show it."],
    ["What replaces `.cornerRadius` and `.foregroundColor`?", "`.clipShape(.rect(cornerRadius:))` (iOS 17; `RoundedRectangle` before) and `.foregroundStyle`. The old ones are deprecated in recent SDKs but still compile."],
  ],
};
