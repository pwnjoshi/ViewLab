// Session 6: Navigation and presentation. Format reference: see learn/README.md and s1.js.
const S = String.raw;

export default {
  id: "s6", n: 6, minutes: 40,
  title: "Navigation and presentation",
  covers: "NavigationStack, NavigationPath, TabView, sheets, alerts, toolbars",
  summary: "How a SwiftUI app moves between screens: stacks, value-based links, paths you control in code, tabs, sheets, alerts and toolbars, with the exam traps around each.",
  goals: [
    "Build a NavigationStack with titles and links, and explain why NavigationView is deprecated",
    "Use value-based navigation with `NavigationLink(value:)` and `.navigationDestination(for:)`",
    "Drive navigation from code with a `[Route]` array or a `NavigationPath`: push, pop and pop to root",
    "Build a TabView with a tag-based selection and one stack per tab",
    "Choose between sheet, fullScreenCover, alert, confirmationDialog and popover, and dismiss them correctly",
    "Place toolbar buttons with ToolbarItem placements",
  ],
  sections: [
    { id: "stack", title: "NavigationStack", blocks: [
      { p: "A **NavigationStack** shows one root view and keeps a **stack** of views pushed on top of it. Pushing slides a new screen in from the right; the Back button (or a swipe from the left edge) pops it. It's the standard drill-down pattern: list, then detail. Available from iOS 16." },
      { code: S`
import SwiftUI

struct ContentView: View {
    let subjects = ["Swift", "SwiftUI", "Data Structures"]

    var body: some View {
        NavigationStack {
            List(subjects, id: \.self) { subject in
                NavigationLink(subject) {
                    Text("Notes for \(subject)")
                        .navigationTitle(subject)
                        .navigationBarTitleDisplayMode(.inline)
                }
            }
            .navigationTitle("Subjects")
        }
    }
}`, caption: "A list that pushes a detail screen. The title modifiers go on the views inside the stack." },
      { list: [
        "`.navigationTitle(\"Subjects\")` sets the title shown in the navigation bar.",
        "`.navigationBarTitleDisplayMode(.large)` is the big title that shrinks on scroll; `.inline` is the small centred title; `.automatic` (the default) uses large on the root and inherits on pushed screens.",
        "iOS 17 adds `.toolbarTitleDisplayMode(_:)`, which also offers `.inlineLarge`. Either modifier is fine for iOS 17.",
      ] },
      { trap: "`.navigationTitle` goes on a view **inside** the stack (the List), not on the `NavigationStack` itself. Attached to the stack, the title doesn't appear, because the stack reads titles from the screen it is showing." },
      { table: [["", "NavigationView (old)", "NavigationStack (iOS 16+)"],
        ["Status", "Deprecated in iOS 16", "Current"],
        ["Programmatic navigation", "One `isActive` Bool per link: hard to manage", "A `path` you can append to and clear"],
        ["Deep links / pop to root", "Awkward", "Set the path array"],
        ["Split view on iPad", "Built in, often by accident (`.navigationViewStyle`)", "Use `NavigationSplitView` explicitly"]] },
      { tip: "In an exam answer, write `NavigationStack`. Mention `NavigationView` only to say it is deprecated and replaced by `NavigationStack` and `NavigationSplitView`." },
      { studio: "onboarding", text: "Open the Onboarding template: a welcome screen with a Get started button that pushes into a sign-up form. Look at the generated code for the NavigationStack and the link." },
    ] },

    { id: "links", title: "NavigationLink: destination or value", blocks: [
      { p: "There are two ways to write a link. The **destination** form names the view to push right there. The **value** form only says *which data* to push; a separate `.navigationDestination(for:)` modifier says which view to build for that type of data." },
      { code: S`
// 1. Destination form: the view is written inside the link
NavigationLink("Pasta") {
    RecipeDetail(recipe: pasta)
}
NavigationLink {
    RecipeDetail(recipe: pasta)
} label: {
    Label("Pasta", systemImage: "fork.knife")
}

// 2. Value form: the link carries a value...
NavigationLink("Pasta", value: pasta)
NavigationLink(value: pasta) {
    Label("Pasta", systemImage: "fork.knife")
}

// ...and the stack maps that type to a view, once
.navigationDestination(for: Recipe.self) { recipe in
    RecipeDetail(recipe: recipe)
}`, caption: "The two NavigationLink styles." },
      { code: S`
struct Recipe: Identifiable, Hashable {
    let id: Int
    var name: String
    var minutes: Int
}

struct RecipeList: View {
    let recipes = [
        Recipe(id: 1, name: "Dal tadka", minutes: 30),
        Recipe(id: 2, name: "Poha", minutes: 15),
    ]

    var body: some View {
        NavigationStack {
            List(recipes) { recipe in
                NavigationLink(recipe.name, value: recipe)
            }
            .navigationTitle("Recipes")
            .navigationDestination(for: Recipe.self) { recipe in
                Text("\(recipe.name): \(recipe.minutes) minutes")
                    .navigationTitle(recipe.name)
            }
        }
    }
}`, caption: "Value-based navigation, complete. Recipe must be Hashable." },
      { table: [["", "`NavigationLink { Destination() }`", "`NavigationLink(value:)` + `.navigationDestination(for:)`"],
        ["Where the screen is decided", "At every link", "Once per data type, on the stack's content"],
        ["When the destination view is created", "When the link itself is built (the struct is made early, even if never tapped)", "Only when the value is pushed"],
        ["Works with a `path`", "No", "Yes: the path holds the same values"],
        ["Requirement on the data", "None", "The value must be `Hashable`"],
        ["Best for", "Tiny apps, one-off links", "Real apps, deep links, programmatic navigation"]] },
      { p: "**Why Hashable?** The stack stores the pushed values and compares them to work out what changed, so each value must be `Hashable` (which includes `Equatable`). A struct gets `Hashable` synthesised if all its stored properties are `Hashable`; just write `: Hashable`. An enum without associated values is `Hashable` automatically; with associated values, write `: Hashable` and Swift synthesises it if every associated value is `Hashable`." },
      { trap: "A link whose value type has no matching `.navigationDestination(for:)` in the stack does nothing when tapped (the console logs a warning). Match the exact type: a link with `value: recipe.id` (an `Int`) needs `.navigationDestination(for: Int.self)`, not `for: Recipe.self`." },
      { trap: "Don't put `.navigationDestination` on a row inside a lazy container (`List`, `ForEach`, `LazyVStack`): rows are created lazily, so the stack may not see it. Attach it to the List (or another view that is always present) inside the stack." },
      { h: "A route enum" },
      { p: "Real apps push several kinds of screen. Wrap them in one `Hashable` enum, often called `Route`, and handle every case in a single `.navigationDestination(for: Route.self)`. The `switch` must be exhaustive, so adding a new screen without handling it is a compile error, not a silent bug." },
      { run: S`
enum Route: Hashable {
    case category(String)
    case recipe(id: Int)
    case settings

    var title: String {
        switch self {
        case .category(let name): return "Category: \(name)"
        case .recipe(let id): return "Recipe #\(id)"
        case .settings: return "Settings"
        }
    }
}

let a = Route.recipe(id: 7)
let b = Route.recipe(id: 7)
let c = Route.recipe(id: 8)
print(a == b, a == c)
print(a.title, Route.settings.title)

var visits: [Route: Int] = [:]
visits[a, default: 0] += 1
visits[b, default: 0] += 1
print(visits[.recipe(id: 7)]!, visits.count)`, out: "true false\nRecipe #7 Settings\n2 1" },
      { p: "Equal routes have equal hashes, so `a` and `b` are the same dictionary key. That is exactly what `Hashable` promises and what the stack relies on." },
      { fails: S`
enum Route: Hashable {
    case category(String)
    case recipe(id: Int)
    case settings
}

func screenName(for route: Route) -> String {
    switch route {
    case .category(let name): return name
    case .recipe(let id): return "Recipe \(id)"
    }
}
print(screenName(for: .category("Desserts")))`, why: "The switch doesn't handle `.settings`. Inside `.navigationDestination(for: Route.self)` this is the same error: every route needs a screen." },
      { code: S`
NavigationStack {
    CategoryList()
        .navigationDestination(for: Route.self) { route in
            switch route {
            case .category(let name): CategoryView(name: name)
            case .recipe(let id): RecipeDetail(id: id)
            case .settings: SettingsView()
            }
        }
}`, caption: "One destination modifier for the whole app's routes. A switch is allowed in a ViewBuilder." },
      { h: "NavigationLink(destination:label:) is not deprecated" },
      { code: S`
// Older spelling of the destination form: still valid in iOS 17
NavigationLink(destination: PlanetDetail(name: "Mars")) {
    Label("Mars", systemImage: "globe")
}

// Deprecated (iOS 16): links driven by an isActive Bool or tag/selection
// NavigationLink(destination: PlanetDetail(name: "Mars"), isActive: $showMars) { ... }`, caption: "Only the isActive: and tag:selection: initializers were deprecated." },
      { list: [
        "`NavigationLink(destination:label:)` and the trailing-closure form `NavigationLink { Detail() } label: { ... }` are the same idea and both are current API.",
        "What changed in iOS 16 is **programmatic** navigation: `isActive:` and `tag:selection:` were deprecated in favour of a path on `NavigationStack`.",
        "The destination form builds the `PlanetDetail` **struct** as soon as the link is built. In a 500-row List that is 500 detail structs. Keep detail `init`s cheap, and do loading in `.task`, which runs only when the screen appears.",
        "The value form defers that work and lets code push the same screen by appending to the path, which the destination form can't do.",
      ] },
    ] },

    { id: "path-children", title: "Passing the path to child screens", blocks: [
      { p: "The stack's root owns the path in `@State`. A pushed screen that needs to navigate in code (go to the next step, jump back to the start) gets a **`@Binding`** to the same path. A copy wouldn't work: changing a copy doesn't move the real stack." },
      { code: S`
enum CheckoutStep: Hashable {
    case address, payment, confirmed
}

struct CheckoutRoot: View {
    @State private var path: [CheckoutStep] = []

    var body: some View {
        NavigationStack(path: $path) {
            Button("Start checkout") { path.append(.address) }
                .navigationTitle("Basket")
                .navigationDestination(for: CheckoutStep.self) { step in
                    switch step {
                    case .address: AddressStep(path: $path)
                    case .payment: PaymentStep(path: $path)
                    case .confirmed: ConfirmedStep(path: $path)
                    }
                }
        }
    }
}

struct AddressStep: View {
    @Binding var path: [CheckoutStep]
    var body: some View {
        Button("Continue to payment") { path.append(.payment) }
            .navigationTitle("Address")
    }
}

struct PaymentStep: View {
    @Binding var path: [CheckoutStep]
    var body: some View {
        Button("Pay") { path.append(.confirmed) }
            .navigationTitle("Payment")
    }
}

struct ConfirmedStep: View {
    @Binding var path: [CheckoutStep]
    var body: some View {
        VStack(spacing: 16) {
            Text("Order confirmed")
            Button("Back to basket") { path.removeLast(path.count) }   // pop to root
        }
        .navigationTitle("Done")
        .navigationBarBackButtonHidden(true)    // no going back into a finished payment
    }
}`, caption: "Root owns the path; each step receives a binding." },
      { list: [
        "`@Binding var path` in the child, `$path` from the parent: both read and write one array.",
        "Pop to root: `path.removeLast(path.count)` or `path.removeAll()` for an array; `path = NavigationPath()` or `path.removeLast(path.count)` for a `NavigationPath`.",
        "`.navigationBarBackButtonHidden(true)` goes on the **pushed** view and hides its Back button (on iOS it also turns off the swipe-back gesture in typical use). Give the user another way out, like the button above.",
        "For screens far down the tree, an `@Observable` router object in the environment holding the path is an alternative to passing the binding through every level.",
      ] },
      { predict: S`
enum Step { case address, payment, confirmed }
var path: [Step] = []
path.append(.address)
path.append(.payment)
path.append(.confirmed)
print(path.count)
path.removeLast(path.count)
print(path.count, path.isEmpty)`, out: "3\n0 true", options: ["3\n0 true", "3\n1 false", "3\n2 false", "Crash"] },
      { trap: "A child that declares `@State var path: [CheckoutStep]` and is given the array gets its **own copy**. Its buttons change the copy and the stack doesn't move. It must be `@Binding`." },
    ] },

    { id: "path", title: "Programmatic navigation: path arrays and NavigationPath", blocks: [
      { p: "Give the stack a **path** binding and the path *is* the navigation state. The root view isn't in the path; every element is one pushed screen. Append to push, remove the last to pop, empty it to pop to root. The Back button changes the path for you too." },
      { code: S`
struct RecipesRoot: View {
    @State private var path: [Route] = []

    var body: some View {
        NavigationStack(path: $path) {
            List {
                Button("Open Desserts") { path.append(.category("Desserts")) }
                Button("Jump to recipe 42") {
                    path = [.category("Desserts"), .recipe(id: 42)]
                }
            }
            .navigationTitle("Recipes")
            .navigationDestination(for: Route.self) { route in
                switch route {
                case .category(let name):
                    Button("Show recipe 1 in \(name)") { path.append(.recipe(id: 1)) }
                case .recipe(let id):
                    Button("Recipe \(id): back to start") { path.removeAll() }
                case .settings:
                    Text("Settings")
                }
            }
        }
    }
}`, caption: "A typed path: [Route]. Setting the whole array pushes several screens at once." },
      { p: "A path array is just a stack data structure. Here is the same logic in plain Swift:" },
      { run: S`
var path: [String] = []
path.append("Desserts")          // push
path.append("Gulab jamun")       // push
print(path, path.count)
path.removeLast()                // pop (like Back)
print(path)
path.append("Kheer")
path.append("Reviews")
path.removeLast(2)               // pop two screens
print(path)
path.removeAll()                 // pop to root
print(path.isEmpty)`, out: `["Desserts", "Gulab jamun"] 2\n["Desserts"]\n["Desserts"]\ntrue` },
      { predict: S`
var path = ["A", "B"]
path.append("C")
path.removeLast()
path.append("D")
print(path.last!, path.count)`, out: "D 3", options: ["D 3", "C 3", "D 4", "D 2"] },
      { trap: "`removeLast()` on an empty array is a **runtime crash**. Popping in code should check first: `if !path.isEmpty { path.removeLast() }`." },
      { h: "NavigationPath: a type-erased path" },
      { p: "A `[Route]` path can only hold `Route`s. **NavigationPath** is **type-erased**: it can hold values of *different* Hashable types at once (a `Recipe`, then an `Int`, then a `String`), each matched by its own `.navigationDestination(for:)`. The cost: you can't read its elements back, only count them, append and remove." },
      { demo: "nav-path" },
      { code: S`
struct BrowseView: View {
    @State private var path = NavigationPath()

    var body: some View {
        NavigationStack(path: $path) {
            List {
                Button("Recipe: Poha") { path.append(Recipe(id: 2, name: "Poha", minutes: 15)) }
                Button("Chef number 5") { path.append(5) }
                Button("Tag: quick") { path.append("quick") }
            }
            .navigationTitle("Browse")
            .navigationDestination(for: Recipe.self) { recipe in Text(recipe.name) }
            .navigationDestination(for: Int.self) { id in Text("Chef \(id)") }
            .navigationDestination(for: String.self) { tag in
                VStack {
                    Text("Tag: \(tag)  (depth \(path.count))")
                    Button("Back one") { path.removeLast() }
                    Button("Pop to root") { path = NavigationPath() }
                }
            }
        }
    }
}`, caption: "NavigationPath mixing three types. Pop to root by assigning a new, empty NavigationPath (or `path.removeLast(path.count)`)." },
      { table: [["", "`[Route]` (typed array)", "`NavigationPath` (type-erased)"],
        ["Element types", "One type", "Any mix of `Hashable` types"],
        ["Read the elements", "Yes: `path.last`, `path[0]`, loops", "No: only `count` and `isEmpty`"],
        ["Push / pop", "`append`, `removeLast()`", "`append`, `removeLast()`, `removeLast(k)`"],
        ["Pop to root", "`path.removeAll()` or `path = []`", "`path = NavigationPath()`"],
        ["Save and restore", "Make `Route` Codable and encode the array", "`path.codable` (when every element is Codable)"],
        ["Choose when", "Screens are known up front (most apps)", "Independent modules push their own types"]] },
      { h: "Deep links into routes" },
      { p: "A **deep link** is a URL that opens a specific screen, for example `recipes://category/Desserts/recipe/42`. Parse it into routes, then assign the result to the path. Parsing is plain Swift, so it's easy to test:" },
      { run: S`
enum Route: Hashable {
    case category(String)
    case recipe(id: Int)
    case settings
}

func routes(from link: String) -> [Route]? {
    let scheme = "recipes://"
    guard link.hasPrefix(scheme) else { return nil }
    let parts = link.dropFirst(scheme.count).split(separator: "/").map { String($0) }
    var result: [Route] = []
    var i = 0
    while i < parts.count {
        switch parts[i] {
        case "settings":
            result.append(.settings)
            i += 1
        case "category" where i + 1 < parts.count:
            result.append(.category(parts[i + 1]))
            i += 2
        case "recipe" where i + 1 < parts.count:
            guard let id = Int(parts[i + 1]) else { return nil }
            result.append(.recipe(id: id))
            i += 2
        default:
            return nil
        }
    }
    return result
}

func describe(_ route: Route) -> String {
    switch route {
    case .category(let name): return "category " + name
    case .recipe(let id): return "recipe \(id)"
    case .settings: return "settings"
    }
}

for link in ["recipes://category/Desserts/recipe/42", "recipes://settings",
             "recipes://recipe/abc", "https://example.com"] {
    if let found = routes(from: link) {
        print(found.map(describe))
    } else {
        print("invalid:", link)
    }
}`, out: `["category Desserts", "recipe 42"]\n["settings"]\ninvalid: recipes://recipe/abc\ninvalid: https://example.com` },
      { code: S`
NavigationStack(path: $path) {
    // ...
}
.onOpenURL { url in
    if let newPath = routes(from: url.absoluteString) {
        path = newPath
    }
}`, caption: "Applying a deep link: replace the whole path. The app needs the URL scheme registered in its Info settings." },
    ] },

    { id: "split", title: "NavigationSplitView", blocks: [
      { p: "**NavigationSplitView** shows two or three columns side by side on iPad and Mac: a **sidebar**, an optional **content** column, and a **detail** column. On iPhone it collapses into a single stack automatically. Use it for list-plus-detail apps such as Mail or Notes." },
      { code: S`
struct CatalogueSplit: View {
    let departments = ["Computing", "Design", "Maths"]
    @State private var selected: String?

    var body: some View {
        NavigationSplitView {
            List(departments, id: \.self, selection: $selected) { name in
                Text(name)
            }
            .navigationTitle("Departments")
        } detail: {
            if let selected {
                Text("Courses in \(selected)")
            } else {
                Text("Choose a department")
            }
        }
    }
}`, caption: "Two columns: the sidebar List's selection drives the detail column. Add `content:` between them for three columns." },
      { table: [["", "NavigationStack", "NavigationSplitView"],
        ["Layout", "One screen at a time", "2 or 3 columns side by side (iPad/Mac)"],
        ["On iPhone", "Stack", "Collapses to a stack"],
        ["Driven by", "Links and a path", "List `selection` bindings"],
        ["Typical app", "Settings, drill-down lists", "Mail, Notes, Files"]] },
      { tip: "The columns can contain their own `NavigationStack` (usually the detail column), so a detail screen can still push further screens." },
    ] },

    { id: "tabs", title: "TabView", blocks: [
      { p: "A **TabView** shows a tab bar at the bottom with one tab per top-level section of the app. Each child view is a tab; `.tabItem` gives its icon and label, and `.tag` gives it a value so a `selection` binding can read or change the current tab from code." },
      { code: S`
enum AppTab: Hashable {
    case home, search, profile
}

struct RootView: View {
    @State private var selection: AppTab = .home

    var body: some View {
        TabView(selection: $selection) {
            NavigationStack {
                Button("Go to Profile") { selection = .profile }
                    .navigationTitle("Home")
            }
            .tabItem { Label("Home", systemImage: "house") }
            .tag(AppTab.home)

            NavigationStack {
                Text("Search").navigationTitle("Search")
            }
            .tabItem { Label("Search", systemImage: "magnifyingglass") }
            .tag(AppTab.search)

            NavigationStack {
                Text("Profile").navigationTitle("Profile")
            }
            .tabItem { Label("Profile", systemImage: "person.crop.circle") }
            .tag(AppTab.profile)
            .badge(2)
        }
    }
}`, caption: "iOS 17 style: tabItem + tag, one NavigationStack per tab, selection switched from code." },
      { list: [
        "The `tag` value's type must match the `selection` type exactly: `.tag(AppTab.home)` with `@State var selection: AppTab`.",
        "Put a `NavigationStack` **inside each tab**, so each tab keeps its own back history. Don't wrap the whole `TabView` in one stack: pushed screens would cover the tab bar.",
        "`.badge(2)` or `.badge(\"New\")` shows a badge on the tab.",
        "Without `selection`, the TabView manages the current tab itself; you only need the binding to switch tabs in code.",
      ] },
      { trap: "If the tag type doesn't match the selection type (for example `.tag(0)` with an `AppTab` selection), nothing errors at compile time, but the binding is never updated and setting it in code doesn't switch tabs. Use an enum for both." },
      { p: "**iOS 18** added a new `Tab` type: `Tab(\"Home\", systemImage: \"house\", value: AppTab.home) { HomeView() }` inside `TabView(selection:)`. It replaces `.tabItem` + `.tag`, but it isn't available on iOS 17, so iOS 17 apps use `.tabItem`." },
      { code: S`
// iOS 18 and later only
TabView(selection: $selection) {
    Tab("Home", systemImage: "house", value: AppTab.home) {
        HomeView()
    }
    Tab("Search", systemImage: "magnifyingglass", value: AppTab.search) {
        SearchView()
    }
}`, caption: "The iOS 18 Tab API, for comparison." },
      { studio: "tabs", text: "Open the Tabbed App template: three tabs (Home, Search, Profile) with a detail screen. Check the generated code for the TabView, `.tabItem` and the stack inside each tab." },
      { h: "Badges" },
      { code: S`
.tabItem { Label("Inbox", systemImage: "tray") }
.badge(unreadCount)        // Int: a count of 0 shows no badge
.badge("New")              // Text badge (a String)`, caption: "badge works on tab items and on List rows." },
      { p: "Prefer the `Int` form for counts: you don't have to hide the badge yourself when the count reaches zero." },
    ] },

    { id: "pager", title: "Page-style TabView: onboarding pagers", blocks: [
      { p: "`TabView` has a second look. With `.tabViewStyle(.page)` there is no tab bar: the children become **full-width pages you swipe between**, with page-index dots at the bottom. It is the usual way to build an onboarding carousel or a photo pager." },
      { code: S`
struct OnboardingPage: Identifiable {
    let id: Int
    let symbol: String
    let headline: String
}

struct OnboardingView: View {
    let pages = [
        OnboardingPage(id: 0, symbol: "book", headline: "Track what you read"),
        OnboardingPage(id: 1, symbol: "target", headline: "Set a yearly goal"),
        OnboardingPage(id: 2, symbol: "chart.bar", headline: "See your progress"),
    ]
    @State private var current = 0
    var onFinish: () -> Void = {}

    var body: some View {
        VStack {
            TabView(selection: $current) {
                ForEach(pages) { page in
                    VStack(spacing: 20) {
                        Image(systemName: page.symbol).font(.system(size: 64))
                        Text(page.headline).font(.title2)
                    }
                    .tag(page.id)                    // Int tag matches Int selection
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .always))
            .indexViewStyle(.page(backgroundDisplayMode: .always))   // dots readable on white

            Button(current == pages.count - 1 ? "Get started" : "Next") {
                if current < pages.count - 1 {
                    withAnimation { current += 1 }
                } else {
                    onFinish()
                }
            }
            .buttonStyle(.borderedProminent)
            .padding(.bottom)
        }
    }
}`, caption: "Swipe or tap Next; the selection binding knows the current page." },
      { list: [
        "`.tabViewStyle(.page)` turns tabs into swipeable pages; `.page(indexDisplayMode: .never)` hides the dots.",
        "`.indexViewStyle(.page(backgroundDisplayMode: .always))` puts a backdrop behind the dots, which are white by default and vanish on a white page.",
        "`.tabItem` labels are ignored in page style; use `.tag` with a `selection` binding to know or change the page.",
        "Show it once: store a flag such as `@AppStorage(\"seenOnboarding\")` and present the pager (for example in a `fullScreenCover`) only while it's false.",
      ] },
      { trap: "Same rule as normal tabs: the `.tag` type must match the `selection` type. `.tag(page.id)` (an `Int`) with `@State var current = 0` works; tagging with a `String` would leave the Next button unable to move the pager." },
    ] },

    { id: "sheets", title: "Sheets and full-screen covers", blocks: [
      { p: "A **sheet** slides a view up over the current screen, for a focused task such as adding an item. It is **modal**: it isn't part of the navigation stack and has no Back button. The user dismisses it by swiping down, or you dismiss it in code." },
      { code: S`
struct RecipeListView: View {
    @State private var showingAdd = false
    @State private var selected: Recipe?
    let recipes: [Recipe]

    var body: some View {
        List(recipes) { recipe in
            Button(recipe.name) { selected = recipe }
        }
        .toolbar {
            Button("Add", systemImage: "plus") { showingAdd = true }
        }
        // 1. Bool: show the same view whenever the flag is true
        .sheet(isPresented: $showingAdd) {
            Text("Add recipe form")
                .presentationDetents([.medium, .large])
        }
        // 2. Item: show a view for a specific item; nil means hidden
        .sheet(item: $selected) { recipe in
            Text("Editing \(recipe.name)")
        }
    }
}`, caption: "`sheet(isPresented:)` for a flag, `sheet(item:)` for an optional Identifiable item." },
      { table: [["", "`.sheet(isPresented:)`", "`.sheet(item:)`"],
        ["Binding", "`Binding<Bool>`", "`Binding<Item?>`, where `Item: Identifiable`"],
        ["Shown when", "The Bool is `true`", "The optional is not `nil`"],
        ["Content closure gets", "Nothing", "The unwrapped item"],
        ["On dismiss SwiftUI sets", "The Bool back to `false`", "The item back to `nil`"],
        ["Use for", "\"Add new\" forms, settings", "\"Edit this one\", details of a tapped row"]] },
      { trap: "Using `sheet(isPresented:)` plus a separate `selectedItem` variable is a classic bug: the sheet's content can be built before the item is set and show stale or empty data. When the sheet depends on an item, use `sheet(item:)`: the item arrives as the closure's parameter." },
      { h: "Detents and full-screen covers" },
      { list: [
        "`.presentationDetents([.medium, .large])` lets the sheet stop at half or full height (iOS 16). Also `.fraction(0.25)` and `.height(200)`. Apply it to the sheet's **content**, not to the presenting view.",
        "`.presentationDragIndicator(.visible)` shows the grab bar.",
        "`.interactiveDismissDisabled()` stops swipe-to-dismiss, for example while a form has unsaved changes.",
        "`.fullScreenCover(isPresented:)` (and `item:`) covers the whole screen and **can't be swiped away**: you must give the user a button that dismisses it. Use it for onboarding, a camera or a login flow.",
      ] },
      { h: "Dismissing with @Environment(\\.dismiss)" },
      { p: "The presented view dismisses itself by reading the `dismiss` action from the environment and calling it. It works for sheets, full-screen covers and pushed screens (it pops)." },
      { code: S`
struct AddRecipeView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    let onSave: (String) -> Void

    var body: some View {
        NavigationStack {
            Form {
                TextField("Recipe name", text: $name)
            }
            .navigationTitle("New Recipe")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        onSave(name)
                        dismiss()
                    }
                    .disabled(name.isEmpty)
                }
            }
        }
    }
}`, caption: "A sheet with its own NavigationStack (so it has a title bar and toolbar) that saves through a closure and dismisses itself." },
      { trap: "`@Environment(\\.dismiss)` must be read **inside the presented view**. Read in the parent, `dismiss()` dismisses the parent's own presentation (or pops the parent), not the sheet. The other way to close a sheet is from the parent: set the Bool to `false` or the item to `nil`." },
      { tip: "The older `@Environment(\\.presentationMode)` and `presentationMode.wrappedValue.dismiss()` still appear in old tutorials. It's deprecated; use `dismiss`." },
    ] },

    { id: "alerts", title: "Alerts, confirmation dialogs and popovers", blocks: [
      { p: "An **alert** is a small centred box with a title, an optional message and buttons. Use it for important information or to confirm a destructive action. Like a sheet, it is driven by a Bool binding." },
      { code: S`
struct CourseRow: View {
    let title: String
    @State private var showingDelete = false

    var body: some View {
        Button("Delete \(title)", role: .destructive) {
            showingDelete = true
        }
        .alert("Delete course?", isPresented: $showingDelete) {
            Button("Delete", role: .destructive) { print("deleted") }
            Button("Cancel", role: .cancel) { }
        } message: {
            Text("\(title) will be removed. This can't be undone.")
        }
    }
}`, caption: "Title, actions, then message. Any button closes the alert and sets the Bool back to false." },
      { list: [
        "Button **roles**: `.destructive` is drawn in red; `.cancel` is placed in the cancel position and runs when the user cancels.",
        "If you give no buttons, the alert shows a single OK button.",
        "`alert(_:isPresented:presenting:actions:message:)` passes an optional piece of data into the actions and message, like `sheet(item:)`.",
        "The message closure may contain only `Text`.",
      ] },
      { h: "confirmationDialog" },
      { p: "A **confirmation dialog** offers several choices about an action the user just started. On iPhone it appears as an action sheet that slides up from the bottom; on iPad it appears as a popover." },
      { code: S`
.confirmationDialog("Share recipe", isPresented: $showingShare, titleVisibility: .visible) {
    Button("Copy link") { }
    Button("Send to Meera") { }
    Button("Remove from list", role: .destructive) { }
}`, caption: "Each button dismisses the dialog after its action runs. `titleVisibility: .visible` shows the title." },
      { h: "popover" },
      { p: "A **popover** is a small bubble pointing at the view that opened it. It appears as a popover on iPad and Mac. In a compact width (iPhone) it adapts into a sheet unless you add `.presentationCompactAdaptation(.popover)` (iOS 16.4) to the popover's content." },
      { code: S`
Button("Info") { showingInfo = true }
    .popover(isPresented: $showingInfo) {
        Text("Cooking time includes preparation.")
            .padding()
            .presentationCompactAdaptation(.popover)
    }`, caption: "A popover that stays a popover on iPhone too." },
      { table: [["Presentation", "Looks like", "Dismissed by", "Use for"],
        ["`.sheet`", "Card sliding up; can stop at detents", "Swipe down, or code", "Focused task: add, edit, settings"],
        ["`.fullScreenCover`", "Covers the whole screen", "Code only (no swipe)", "Onboarding, camera, login"],
        ["`.alert`", "Small centred box", "Any of its buttons", "Warnings, confirming deletes"],
        ["`.confirmationDialog`", "Action sheet from the bottom (iPhone)", "A button, or tapping outside", "Choosing between actions"],
        ["`.popover`", "Bubble with an arrow (iPad/Mac)", "Tapping outside", "Extra info or small controls"],
        ["Push (NavigationLink)", "Slides in from the right", "Back button, swipe from the edge", "Drilling into detail"]] },
      { tip: "Before iOS 15, only one `.alert` or `.sheet` per view worked. Today several are allowed, but when one screen can present many things, one `sheet(item:)` driven by an `Identifiable` enum is easier to follow." },
    ] },

    { id: "toolbar", title: "Toolbars", blocks: [
      { p: "`.toolbar { }` adds buttons to the navigation bar or the bottom bar. Like the title, it is attached to a view **inside** a NavigationStack (or a sheet's own stack). Wrap each item in `ToolbarItem(placement:)` to choose where it goes; a bare `Button` inside `.toolbar` uses the default (trailing) position." },
      { code: S`
NavigationStack {
    List(notes, id: \.self) { Text($0) }
        .navigationTitle("Notes")
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                EditButton()
            }
            ToolbarItem(placement: .topBarTrailing) {
                Button("Add", systemImage: "plus") { addNote() }
            }
            ToolbarItem(placement: .principal) {
                Text("My Notes").font(.headline)
            }
            ToolbarItemGroup(placement: .bottomBar) {
                Button("Archive", systemImage: "archivebox") { }
                Spacer()
                Text("\(notes.count) notes")
                Spacer()
                Button("Share", systemImage: "square.and.arrow.up") { }
            }
        }
}`, caption: "Leading, trailing, principal (replaces the title) and a bottom bar group." },
      { table: [["Placement", "Where (iPhone)"],
        ["`.topBarLeading`", "Left of the navigation bar (iOS 17; replaces `.navigationBarLeading`)"],
        ["`.topBarTrailing`", "Right of the navigation bar (iOS 17; replaces `.navigationBarTrailing`)"],
        ["`.principal`", "Centre of the navigation bar, in place of the title"],
        ["`.bottomBar`", "A toolbar at the bottom of the screen"],
        ["`.cancellationAction` / `.confirmationAction`", "Semantic: the system puts Cancel and Save/Done in the right places for each platform"],
        ["`.primaryAction`", "The most important action; trailing on iOS"],
        ["`.keyboard`", "Above the keyboard while a text field is focused"]] },
      { p: "**ToolbarItemGroup** puts several views in one placement, in order. `Spacer()` inside a group pushes items apart, which is how bottom bars are laid out." },
      { trap: "A `.toolbar` on a view that is **not** inside a NavigationStack has no navigation bar to show in, so top-bar items don't appear. This is common in sheets: give the sheet's content its own `NavigationStack`." },
    ] },

    { id: "bughunt-navigation", title: "Bug hunt: navigation", blocks: [
      { p: "A two-tab gallery app with five planted mistakes. For each letter, say what the user would see (or what the compiler says) and how to fix it." },
      { bughunt: S`
import SwiftUI

struct Artwork: Identifiable {                                   // [A]
    let id: Int
    let title: String
}

struct GalleryApp: View {
    var body: some View {
        NavigationStack {                                         // [B]
            TabView {
                GalleryList()
                    .tabItem { Label("Gallery", systemImage: "photo") }
                Text("Favourites")
                    .tabItem { Label("Favourites", systemImage: "heart") }
            }
        }
    }
}

struct GalleryList: View {
    @State private var path: [Artwork] = []
    let artworks = [Artwork(id: 1, title: "Harbour"), Artwork(id: 2, title: "Orchard")]

    var body: some View {
        List(artworks) { art in
            NavigationLink(art.title, value: art)               // [C]
        }
        .toolbar {
            Button("Back") { path.removeLast() }                // [D]
        }
    }
}

struct ArtworkDetail: View {
    @State var path: [Artwork]                                   // [E]
    let art: Artwork

    var body: some View {
        Button("Home") { path.removeAll() }
            .navigationTitle(art.title)
    }
}`, bugs: [
        ["A", "`NavigationLink(value:)` and a typed path need a `Hashable` value. `Artwork` is only `Identifiable`: compile error.", "`struct Artwork: Identifiable, Hashable`."],
        ["B", "The whole `TabView` sits inside one `NavigationStack`: pushed screens cover the tab bar, and the tabs share one back history.", "Remove the outer stack and put a `NavigationStack` inside each tab."],
        ["C", "There is no `.navigationDestination(for: Artwork.self)` anywhere, and `path` isn't connected to any stack, so tapping a row does nothing (a runtime warning only).", "Wrap the List in `NavigationStack(path: $path)` and add `.navigationDestination(for: Artwork.self) { ArtworkDetail(path: $path, art: $0) }`."],
        ["D", "`removeLast()` on an empty path crashes at runtime, and at the root the path is always empty.", "`if !path.isEmpty { path.removeLast() }`, or remove the button: the stack already has a Back button."],
        ["E", "`@State var path` makes a private copy, so Home empties the copy and the stack doesn't move.", "`@Binding var path: [Artwork]`, passed `$path` from `GalleryList`."],
      ], caption: "Five defects: one compile error, one crash, three wrong-behaviour bugs." },
    ] },
  ],

  projects: [
    { id: "course-catalogue", title: "Course catalogue (tabs, stacks, sheet, alert)", level: "Lab", studio: "tabs",
      goal: "A two-tab app for browsing a university's courses: Browse (departments, then courses, then detail) and Saved. Add courses in a sheet, delete with a confirming alert, and pop to root from code.",
      concepts: ["TabView with tags and a badge", "One NavigationStack per tab", "Hashable Route enum", "Typed path and pop to root", "sheet + dismiss + presentationDetents", "alert with presenting:", "Toolbar placements", "@Observable shared model"],
      steps: [
        "Create a new iOS App project in Xcode 16 (iOS 17 target) called CourseCatalogue, and add the files below.",
        "Models.swift: `Course` is `Identifiable` and `Hashable` so it can be pushed. `Route` is a `Hashable` enum of the screens the Browse tab can push.",
        "CourseCatalogueApp.swift creates one `Catalogue` with `@State` and puts it in the environment.",
        "RootView.swift: a `TabView` with an enum selection. The Saved tab shows a badge with the saved count.",
        "BrowseView.swift owns the `[Route]` path. Its single `.navigationDestination(for: Route.self)` switches over every route.",
        "CourseListView.swift pushes `Route.course` values and confirms deletes with an alert that receives the course through `presenting:`.",
        "AddCourseView.swift is a sheet with its own NavigationStack, `cancellationAction` and `confirmationAction` buttons, and `dismiss()`.",
        "Run it, then do the tests.",
      ],
      files: [
        { name: "Models.swift", code: S`
import Foundation
import Observation

enum Department: String, CaseIterable, Identifiable, Hashable {
    case computing = "Computing"
    case maths = "Mathematics"
    case design = "Design"

    var id: Self { self }
}

struct Course: Identifiable, Hashable {
    let id = UUID()
    var code: String
    var title: String
    var credits: Int
    var department: Department
}

enum Route: Hashable {
    case department(Department)
    case course(Course)
}

@Observable
final class Catalogue {
    var courses: [Course] = [
        Course(code: "CS101", title: "Swift Basics", credits: 4, department: .computing),
        Course(code: "CS205", title: "iOS App Development", credits: 4, department: .computing),
        Course(code: "MA110", title: "Discrete Mathematics", credits: 3, department: .maths),
        Course(code: "DE120", title: "Interaction Design", credits: 3, department: .design),
    ]
    var savedIDs: Set<UUID> = []

    var saved: [Course] {
        courses.filter { savedIDs.contains($0.id) }
    }

    func courses(in department: Department) -> [Course] {
        courses.filter { $0.department == department }.sorted { $0.code < $1.code }
    }

    func add(_ course: Course) {
        courses.append(course)
    }

    func delete(_ course: Course) {
        courses.removeAll { $0.id == course.id }
        savedIDs.remove(course.id)
    }

    func isSaved(_ course: Course) -> Bool {
        savedIDs.contains(course.id)
    }

    func toggleSaved(_ course: Course) {
        if savedIDs.contains(course.id) {
            savedIDs.remove(course.id)
        } else {
            savedIDs.insert(course.id)
        }
    }
}` },
        { name: "CourseCatalogueApp.swift", code: S`
import SwiftUI

@main
struct CourseCatalogueApp: App {
    @State private var catalogue = Catalogue()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(catalogue)
        }
    }
}` },
        { name: "RootView.swift", code: S`
import SwiftUI

enum AppTab: Hashable {
    case browse, saved
}

struct RootView: View {
    @Environment(Catalogue.self) private var catalogue
    @State private var selection: AppTab = .browse

    var body: some View {
        TabView(selection: $selection) {
            BrowseView()
                .tabItem { Label("Browse", systemImage: "books.vertical") }
                .tag(AppTab.browse)

            SavedView()
                .tabItem { Label("Saved", systemImage: "bookmark") }
                .tag(AppTab.saved)
                .badge(catalogue.saved.count)
        }
    }
}

#Preview {
    RootView()
        .environment(Catalogue())
}` },
        { name: "BrowseView.swift", code: S`
import SwiftUI

struct BrowseView: View {
    @Environment(Catalogue.self) private var catalogue
    @State private var path: [Route] = []
    @State private var showingAdd = false

    var body: some View {
        NavigationStack(path: $path) {
            List(Department.allCases) { department in
                NavigationLink(value: Route.department(department)) {
                    HStack {
                        Text(department.rawValue)
                        Spacer()
                        Text("\(catalogue.courses(in: department).count)")
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .navigationTitle("Departments")
            .navigationDestination(for: Route.self) { route in
                switch route {
                case .department(let department):
                    CourseListView(department: department)
                case .course(let course):
                    CourseDetailView(course: course, onBackToStart: { path.removeAll() })
                }
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Add", systemImage: "plus") {
                        showingAdd = true
                    }
                }
            }
            .sheet(isPresented: $showingAdd) {
                AddCourseView { course in
                    catalogue.add(course)
                }
            }
        }
    }
}` },
        { name: "CourseListView.swift", code: S`
import SwiftUI

struct CourseListView: View {
    @Environment(Catalogue.self) private var catalogue
    let department: Department
    @State private var courseToDelete: Course?
    @State private var showingDelete = false

    var body: some View {
        let courses = catalogue.courses(in: department)
        List {
            ForEach(courses) { course in
                NavigationLink(value: Route.course(course)) {
                    VStack(alignment: .leading) {
                        Text(course.title)
                            .font(.headline)
                        Text("\(course.code) · \(course.credits) credits")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                }
                .swipeActions {
                    Button("Delete", systemImage: "trash") {
                        courseToDelete = course
                        showingDelete = true
                    }
                    .tint(.red)
                }
            }
        }
        .overlay {
            if courses.isEmpty {
                ContentUnavailableView("No courses", systemImage: "tray",
                                       description: Text("Tap + to add one."))
            }
        }
        .navigationTitle(department.rawValue)
        .alert("Delete course?", isPresented: $showingDelete, presenting: courseToDelete) { course in
            Button("Delete", role: .destructive) {
                catalogue.delete(course)
            }
            Button("Cancel", role: .cancel) { }
        } message: { course in
            Text("\(course.title) will be removed from the catalogue.")
        }
    }
}` },
        { name: "CourseDetailView.swift", code: S`
import SwiftUI

struct CourseDetailView: View {
    @Environment(Catalogue.self) private var catalogue
    let course: Course
    var onBackToStart: (() -> Void)? = nil

    var body: some View {
        Form {
            Section("Course") {
                LabeledContent("Code", value: course.code)
                LabeledContent("Credits", value: "\(course.credits)")
                LabeledContent("Department", value: course.department.rawValue)
            }
            Section {
                Button(catalogue.isSaved(course) ? "Remove from Saved" : "Save") {
                    catalogue.toggleSaved(course)
                }
                if let onBackToStart {
                    Button("Back to departments", action: onBackToStart)
                }
            }
        }
        .navigationTitle(course.title)
        .navigationBarTitleDisplayMode(.inline)
    }
}` },
        { name: "SavedView.swift", code: S`
import SwiftUI

struct SavedView: View {
    @Environment(Catalogue.self) private var catalogue

    var body: some View {
        NavigationStack {
            List(catalogue.saved) { course in
                NavigationLink(course.title, value: course)
            }
            .overlay {
                if catalogue.saved.isEmpty {
                    ContentUnavailableView("Nothing saved", systemImage: "bookmark",
                                           description: Text("Save a course from its detail screen."))
                }
            }
            .navigationTitle("Saved")
            .navigationDestination(for: Course.self) { course in
                CourseDetailView(course: course)
            }
        }
    }
}` },
        { name: "AddCourseView.swift", code: S`
import SwiftUI

struct AddCourseView: View {
    @Environment(\.dismiss) private var dismiss
    let onSave: (Course) -> Void

    @State private var code = ""
    @State private var title = ""
    @State private var credits = 3
    @State private var department: Department = .computing

    private var canSave: Bool {
        !code.trimmingCharacters(in: .whitespaces).isEmpty &&
        !title.trimmingCharacters(in: .whitespaces).isEmpty
    }

    var body: some View {
        NavigationStack {
            Form {
                TextField("Code (e.g. CS310)", text: $code)
                    .textInputAutocapitalization(.characters)
                TextField("Title", text: $title)
                Stepper("Credits: \(credits)", value: $credits, in: 1...6)
                Picker("Department", selection: $department) {
                    ForEach(Department.allCases) { department in
                        Text(department.rawValue).tag(department)
                    }
                }
            }
            .navigationTitle("New Course")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        onSave(Course(code: code, title: title, credits: credits, department: department))
                        dismiss()
                    }
                    .disabled(!canSave)
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}` },
      ],
      tests: [
        "Browse → Computing → Swift Basics pushes two screens; Back returns one at a time.",
        "On the detail screen, Back to departments returns to the root in one step (the path is emptied).",
        "Save a course: the Saved tab's badge shows 1 and the course appears there. Switching tabs keeps each tab's own back history.",
        "Tap +: the sheet opens at half height and can be dragged to full. Save stays disabled until code and title are filled. Cancel closes it without adding anything.",
        "Add a Design course and check the Design count on the root list goes up.",
        "Swipe a course left and tap Delete: the alert names that course. Cancel keeps it; Delete removes it (and from Saved too).",
        "Explain why `Course` must be `Hashable` and what would break if `Route` had no `.course` case in the switch.",
      ] },

    { id: "router-logic", title: "Router logic in plain Swift", level: "Practice", playground: true,
      goal: "Write and test the navigation logic that a NavigationStack path would use: push, pop, pop to root, a breadcrumb trail and deep links. Runs in the Playground.",
      concepts: ["Hashable enum with associated values", "Arrays as a stack", "mutating methods", "switch with where", "Optionals for invalid input"],
      steps: [
        "Define `Route` as a `Hashable` enum with a `title` property.",
        "Write a `Router` struct that wraps `var path: [Route]` with `push`, `pop` and `popToRoot`. Make `pop` safe on an empty path.",
        "Add `breadcrumb`, which joins the root title and every route title with ` > `.",
        "Add `open(_:)` that parses a link like `app://course/CS101/lesson/3` and replaces the path, returning `false` for an invalid link.",
        "Extend it: add a `case search(String)` route and handle it everywhere the compiler asks.",
      ],
      files: [{ name: "Router.swift", code: S`
enum Route: Hashable {
    case course(String)
    case lesson(Int)
    case settings

    var title: String {
        switch self {
        case .course(let code): return code
        case .lesson(let n): return "Lesson \(n)"
        case .settings: return "Settings"
        }
    }
}

struct Router {
    var path: [Route] = []

    mutating func push(_ route: Route) {
        path.append(route)
    }

    mutating func pop() {
        if !path.isEmpty { path.removeLast() }
    }

    mutating func popToRoot() {
        path.removeAll()
    }

    var breadcrumb: String {
        (["Home"] + path.map { $0.title }).joined(separator: " > ")
    }

    mutating func open(_ link: String) -> Bool {
        let scheme = "app://"
        guard link.hasPrefix(scheme) else { return false }
        let parts = link.dropFirst(scheme.count).split(separator: "/").map { String($0) }
        var routes: [Route] = []
        var i = 0
        while i < parts.count {
            switch parts[i] {
            case "settings":
                routes.append(.settings)
                i += 1
            case "course" where i + 1 < parts.count:
                routes.append(.course(parts[i + 1]))
                i += 2
            case "lesson" where i + 1 < parts.count:
                guard let n = Int(parts[i + 1]) else { return false }
                routes.append(.lesson(n))
                i += 2
            default:
                return false
            }
        }
        path = routes
        return true
    }
}

var router = Router()
router.push(.course("CS101"))
router.push(.lesson(2))
print(router.breadcrumb)
router.pop()
print(router.breadcrumb)
router.pop()
router.pop()
print(router.breadcrumb, router.path.count)

print(router.open("app://course/CS205/lesson/3"))
print(router.breadcrumb)
print(router.open("app://lesson/three"))
print(router.breadcrumb)
router.popToRoot()
print(router.path.isEmpty)
print(router.path == [], Route.lesson(1) == Route.lesson(1))`,
        out: "Home > CS101 > Lesson 2\nHome > CS101\nHome 0\ntrue\nHome > CS205 > Lesson 3\nfalse\nHome > CS205 > Lesson 3\ntrue\ntrue true" }],
      tests: [
        "Popping an empty router doesn't crash.",
        "An invalid link returns `false` and leaves the current path unchanged.",
        "`app://settings` gives the breadcrumb `Home > Settings`.",
        "After adding `case search(String)`, the compiler points at every switch that needs updating.",
      ] },
  ],

  traps: [
    ["`NavigationView`", "Deprecated in iOS 16: use `NavigationStack` (or `NavigationSplitView`)"],
    ["`.navigationTitle` on the `NavigationStack` itself", "No title: put it on a view inside the stack"],
    ["`NavigationLink(value:)` with no matching `.navigationDestination(for:)`", "Tapping does nothing (a runtime warning, no compile error)"],
    ["Value type pushed onto a stack", "Must be `Hashable`"],
    ["`.navigationDestination` inside a `List` row", "May be ignored: attach it outside lazy containers"],
    ["`NavigationLink { Detail() }`", "The `Detail` struct is created when the link is built, even if never tapped"],
    ["Pop to root with a `[Route]` path", "`path.removeAll()` (or `path = []`)"],
    ["Pop to root with a `NavigationPath`", "`path = NavigationPath()` or `path.removeLast(path.count)`"],
    ["`path.removeLast()` on an empty path", "Runtime crash: check `isEmpty` first"],
    ["Read `path[0]` from a `NavigationPath`", "Not possible: it's type-erased, only `count`/`isEmpty`"],
    ["Whole `TabView` inside one `NavigationStack`", "Pushed screens cover the tab bar: put a stack inside each tab"],
    ["`.tag(0)` with an enum `selection`", "Tag type doesn't match: selection never changes"],
    ["`Tab(\"Home\", systemImage:value:)`", "iOS 18 only; iOS 17 uses `.tabItem` + `.tag`"],
    ["`.sheet(item:)` item type", "Must be `Identifiable`; the binding is optional"],
    ["`fullScreenCover`", "No swipe to dismiss: provide a button"],
    ["`dismiss` read in the parent view", "Dismisses the parent, not the sheet"],
    ["`.presentationDetents` on the presenting view", "No effect: put it on the sheet's content"],
    ["`.alert` with no buttons", "Shows a single OK button"],
    ["`.toolbar` on a view outside any NavigationStack", "Top-bar items don't appear"],
    ["`.navigationBarLeading` / `.navigationBarTrailing`", "Deprecated: `.topBarLeading` / `.topBarTrailing` (iOS 17)"],
    ["Child screen declares `@State var path` instead of `@Binding`", "It edits a copy: the stack doesn't move"],
    ["`NavigationLink(destination:label:)`", "Not deprecated; only `isActive:` and `tag:selection:` were"],
    ["`.navigationBarBackButtonHidden(true)` with no other exit", "User is stuck: add a button that edits the path or calls `dismiss()`"],
    ["`.tabViewStyle(.page)` dots on a white page", "Invisible: add `.indexViewStyle(.page(backgroundDisplayMode: .always))`"],
  ],

  quiz: [
    { q: "Which container replaced `NavigationView` for drill-down navigation in iOS 16?", options: ["NavigationSplitView", "TabView", "NavigationGroup", "NavigationStack"], answer: 3 },
    { q: "Where should `.navigationTitle(\"Recipes\")` be attached?", options: ["On the NavigationStack", "On the App's WindowGroup", "On a view inside the NavigationStack", "On the NavigationLink"], answer: 2, why: "The stack reads the title from the screen it is currently showing." },
    { q: "What must a value passed to `NavigationLink(value:)` conform to?", options: ["Identifiable", "Codable", "Hashable", "View"], answer: 2 },
    { q: "A link uses `value: recipe.id` (an Int). Which destination handles it?", options: [".navigationDestination(for: Recipe.self)", ".navigationDestination(for: Int.self)", ".navigationDestination(for: Recipe.ID)", "Any destination in the stack"], answer: 1, why: "Destinations are matched by the exact type of the pushed value." },
    { q: "With `@State var path: [Route] = []`, how do you pop to the root?", options: ["path.removeLast()", "path = NavigationPath()", "path.removeAll()", "dismiss()"], answer: 2, why: "The root isn't in the path, so an empty path shows the root. `NavigationPath()` is the wrong type for a `[Route]`." },
    { q: "What is the main limitation of `NavigationPath` compared with `[Route]`?", options: ["It can't be appended to", "You can't read its elements back", "It only holds one type", "It doesn't support the Back button"], answer: 1, why: "It's type-erased: you get `count`, `isEmpty`, `append` and `removeLast`, but not the elements." },
    { q: "What does this print?", code: "var path = [\"A\", \"B\", \"C\"]\npath.removeLast(2)\npath.append(\"D\")\nprint(path)", options: ["[\"A\", \"D\"]", "[\"D\"]", "[\"A\", \"B\", \"D\"]", "[\"C\", \"D\"]"], answer: 0 },
    { q: "Where should the NavigationStacks go in a tabbed app?", options: ["One stack around the whole TabView", "One stack inside each tab", "Stacks aren't allowed in tabs", "Only in the first tab"], answer: 1, why: "Each tab keeps its own history, and pushed screens don't hide the tab bar." },
    { q: "In iOS 17, how does a tab get a value for `TabView(selection:)`?", options: [".id(_:)", "Tab(value:)", ".selection(_:)", ".tag(_:)"], answer: 3, why: "`Tab(value:)` is the iOS 18 API." },
    { q: "`.sheet(item: $selected)` requires `selected` to be…", options: ["A Bool", "An optional of an Identifiable type", "A Hashable array", "A NavigationPath"], answer: 1 },
    { q: "What happens to the `item` binding when the user swipes a `sheet(item:)` down?", options: ["Nothing", "It is removed from the array", "The app crashes", "SwiftUI sets it to nil"], answer: 3 },
    { q: "Which presentation can't be dismissed by swiping down?", options: [".sheet", ".popover", ".fullScreenCover", ".confirmationDialog"], answer: 2 },
    { q: "How does a presented sheet close itself?", options: ["Call `dismiss()` from `@Environment(\\.dismiss)` inside the sheet", "Call `self.close()`", "Set `isPresented = false` from inside the sheet's own @State", "Return nil from body"], answer: 0 },
    { q: "Which modifier lets a sheet stop at half height?", options: [".frame(height:)", ".presentationDetents([.medium])", ".sheetSize(.half)", ".fullScreenCover"], answer: 1 },
    { q: "In an alert, what does a button with `role: .cancel` do?", options: ["It is drawn in red", "It disables the other buttons", "It keeps the alert open", "It runs when the user cancels and sits in the cancel position"], answer: 3 },
    { q: "On iPhone, a `.confirmationDialog` appears as…", options: ["A centred alert", "An action sheet from the bottom", "A popover with an arrow", "A full-screen cover"], answer: 1 },
    { q: "Which toolbar placement replaces the title in the centre of the navigation bar?", options: [".topBarLeading", ".bottomBar", ".principal", ".primaryAction"], answer: 2 },
    { q: "What does `ToolbarItemGroup(placement: .bottomBar)` do?", options: ["Adds a second tab bar", "Groups alerts", "Creates a split view", "Places several views together in the bottom toolbar"], answer: 3 },
    { q: "Which is true of `NavigationSplitView` on iPhone?", options: ["It crashes", "It shows three columns", "It collapses into a single stack", "It turns into a TabView"], answer: 2 },
    { q: "A pushed screen must pop back to the root. How should it receive the root's `@State var path: [Step]`?", options: ["`@State var path: [Step]`", "`let path: [Step]`", "`@Binding var path: [Step]`", "`@Bindable var path: [Step]`"], answer: 2, why: "A binding writes to the root's array. `@Bindable` is for `@Observable` objects, not arrays." },
    { q: "Which NavigationLink initializer is deprecated in iOS 16 and later?", options: ["`NavigationLink(destination:label:)`", "`NavigationLink(value:label:)`", "`NavigationLink(destination:isActive:label:)`", "`NavigationLink(_:value:)`"], answer: 2 },
    { q: "What does `.tabViewStyle(.page)` do to a TabView?", options: ["Moves the tab bar to the top", "Shows swipeable full-width pages with index dots", "Turns each tab into a sheet", "Nothing on iPhone"], answer: 1 },
    { q: "What does this print?", code: "var path = [\"a\", \"b\", \"c\"]\npath.removeLast(path.count)\nprint(path.isEmpty)", options: ["true", "false", "Crash", "Compile error"], answer: 0 },
  ],

  viva: [
    ["What is NavigationStack?", "A container that shows a root view and a stack of views pushed on top of it, with a navigation bar and Back button. It replaced NavigationView in iOS 16."],
    ["Why was NavigationView deprecated?", "Programmatic navigation needed one `isActive` Bool per link, which made deep links and pop-to-root awkward. NavigationStack keeps the whole stack in a single path you control, and split layouts moved to NavigationSplitView."],
    ["Explain value-based navigation.", "`NavigationLink(value:)` pushes a piece of data, and `.navigationDestination(for: Type.self)` on the stack maps that type to a view. It separates what to show from how to show it and works with a path."],
    ["Why must navigation values be Hashable?", "The stack stores and compares the pushed values to know what changed and to keep identity. Hashable gives equality and a hash for that."],
    ["NavigationPath vs an array path?", "An array like `[Route]` holds one type and you can read its elements. NavigationPath is type-erased: it can hold several Hashable types, but you can only append, remove and count."],
    ["How do you pop to root programmatically?", "Clear the path: `path.removeAll()` for an array, or `path = NavigationPath()` for a NavigationPath. The root view isn't in the path, so an empty path shows it."],
    ["How would you handle a deep link?", "Parse the URL in `.onOpenURL` into an array of routes, and assign it to the stack's path. The stack then pushes all those screens at once."],
    ["When would you use NavigationSplitView?", "For list-detail apps on iPad and Mac, with a sidebar and detail (and optionally a content column). On iPhone it collapses into a stack automatically."],
    ["How do you switch tabs from code?", "Give `TabView` a `selection` binding and `.tag` each tab with a value of the same type, usually an enum. Setting the bound variable switches the tab."],
    ["sheet(isPresented:) vs sheet(item:)?", "`isPresented` takes a Bool and shows the same view. `item` takes an optional Identifiable value, shows the sheet when it's non-nil, and passes the unwrapped value to the content closure. SwiftUI resets the binding on dismiss."],
    ["sheet vs fullScreenCover?", "A sheet is a card the user can swipe away and can stop at detents. A full-screen cover hides everything and can only be dismissed from code, so you must provide a button."],
    ["How does a view dismiss itself?", "Read `@Environment(\\.dismiss) private var dismiss` inside the presented view and call `dismiss()`. It closes a sheet or cover, or pops a pushed screen."],
    ["Alert vs confirmationDialog?", "An alert is a centred box for important messages or confirming one action. A confirmation dialog offers a set of choices for an action the user started; on iPhone it's an action sheet from the bottom."],
    ["What are button roles?", "`.destructive` marks a dangerous action, drawn in red. `.cancel` marks the cancel action, placed in the standard cancel position. The system uses roles for styling and layout."],
    ["How do you add buttons to the navigation bar?", "Use `.toolbar` on a view inside the stack, with `ToolbarItem(placement: .topBarTrailing)` and similar placements. `ToolbarItemGroup` puts several items in one placement."],
    ["What is the iOS 18 Tab API?", "`Tab(\"Home\", systemImage: \"house\", value: .home) { HomeView() }` inside TabView. It replaces `.tabItem` and `.tag`, but needs iOS 18, so iOS 17 apps use `.tabItem`."],
    ["How does a pushed screen navigate the stack itself?", "The root keeps the path in @State and passes `$path` down; the child declares `@Binding var path`. Appending pushes, `removeLast()` pops, and `removeLast(path.count)` or `removeAll()` returns to the root. For deep trees an @Observable router in the environment can hold the path instead."],
    ["Is the destination form of NavigationLink deprecated?", "No. `NavigationLink(destination:label:)` and its trailing-closure spelling are current. The deprecated ones are the `isActive:` and `tag:selection:` initializers, replaced by a path on NavigationStack. The destination form builds the destination struct eagerly, so keep its init cheap."],
    ["How would you build an onboarding carousel?", "A TabView with `.tabViewStyle(.page)`, one tagged page per step, a `selection` binding so a Next button can advance it, and `.indexViewStyle(.page(backgroundDisplayMode: .always))` if the dots need a backdrop. Show it once by checking an @AppStorage flag."],
    ["When would you hide the Back button?", "When going back would be wrong, such as after a payment is confirmed. `.navigationBarBackButtonHidden(true)` on the pushed view hides it, and you must provide another exit, for example a button that clears the path."],
  ],
};
