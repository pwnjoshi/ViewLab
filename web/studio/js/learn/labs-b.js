// Lab workbook units, part B: trees and forms, Observation, navigation and Charts (see labs.js and README.md).
// Every exercise here is original. `files` is the starter code; `solution` is the finished build.
const S = String.raw;

// ---------------------------------------------------------------------------------------------
// Unit 1: trees and forms
// ---------------------------------------------------------------------------------------------

const campusModelStarter = S`
import Foundation

// A place on campus. Rooms are leaves: they have no children.
struct Place: Identifiable {
    enum Kind { case campus, block, floor, room }

    let id = UUID()
    var name: String
    var kind: Kind
    var children: [Place]? = nil   // TODO: decide when this is nil and when it is []

    var icon: String {
        // TODO: return a different SF Symbol for each kind
        "questionmark"
    }
}

// TODO: write a recursive function that counts every .room in a tree
func roomCount(in places: [Place]) -> Int {
    0
}

let sampleCampus: [Place] = [
    Place(name: "North Campus", kind: .campus, children: [
        Place(name: "Science Block", kind: .block, children: [
            Place(name: "Ground Floor", kind: .floor, children: [
                Place(name: "Physics Lab", kind: .room),
                Place(name: "Chemistry Lab", kind: .room),
            ]),
            Place(name: "First Floor", kind: .floor, children: [
                Place(name: "Lecture Hall 1", kind: .room),
            ]),
        ]),
        Place(name: "Library Block", kind: .block, children: [
            Place(name: "Reading Floor", kind: .floor, children: []),
        ]),
    ]),
]
`;

const campusModel = S`
import Foundation

struct Place: Identifiable {
    enum Kind { case campus, block, floor, room }

    let id = UUID()
    var name: String
    var kind: Kind
    var children: [Place]? = nil   // nil = leaf (no arrow); [] = an empty container (arrow, nothing inside)

    var icon: String {
        switch kind {
        case .campus: "building.columns"
        case .block: "building.2"
        case .floor: "square.stack.3d.up"
        case .room: "door.left.hand.closed"
        }
    }
}

func roomCount(in places: [Place]) -> Int {
    places.reduce(0) { total, place in
        let own = place.kind == .room ? 1 : 0
        return total + own + roomCount(in: place.children ?? [])
    }
}

let sampleCampus: [Place] = [
    Place(name: "North Campus", kind: .campus, children: [
        Place(name: "Science Block", kind: .block, children: [
            Place(name: "Ground Floor", kind: .floor, children: [
                Place(name: "Physics Lab", kind: .room),
                Place(name: "Chemistry Lab", kind: .room),
            ]),
            Place(name: "First Floor", kind: .floor, children: [
                Place(name: "Lecture Hall 1", kind: .room),
            ]),
        ]),
        Place(name: "Library Block", kind: .block, children: [
            Place(name: "Reading Floor", kind: .floor, children: []),
        ]),
    ]),
]
`;

const campusViewStarter = S`
import SwiftUI

struct CampusMapView: View {
    let campus = sampleCampus

    var body: some View {
        NavigationStack {
            List {
                Section("Outline group") {
                    // TODO: OutlineGroup over campus, children: \.children, showing a Label
                }
                Section {
                    // TODO: show "Rooms: N" using roomCount(in:)
                }
            }
            .navigationTitle("Campus Map")
        }
    }
}

struct CampusTreeList: View {
    var body: some View {
        // TODO: the same tree with List(_:children:)
        Text("Tree list")
    }
}

#Preview("Outline") { CampusMapView() }
#Preview("Tree list") { CampusTreeList() }
`;

const campusView = S`
import SwiftUI

struct CampusMapView: View {
    let campus = sampleCampus

    var body: some View {
        NavigationStack {
            List {
                Section("Outline group") {
                    OutlineGroup(campus, children: \.children) { place in
                        Label(place.name, systemImage: place.icon)
                    }
                }
                Section {
                    LabeledContent("Rooms", value: "\(roomCount(in: campus))")
                }
            }
            .navigationTitle("Campus Map")
        }
    }
}

struct CampusTreeList: View {
    var body: some View {
        NavigationStack {
            List(sampleCampus, children: \.children) { place in
                Label(place.name, systemImage: place.icon)
                    .foregroundStyle(place.kind == .room ? .blue : .primary)
            }
            .navigationTitle("Tree list")
        }
    }
}

#Preview("Outline") { CampusMapView() }
#Preview("Tree list") { CampusTreeList() }
`;

const hostelStarter = S`
import SwiftUI

enum RoomType: String, CaseIterable {
    case single = "Single"
    case double = "Double"
    case dorm = "Dormitory"
}

struct HostelFormView: View {
    @State private var fullName = ""
    @State private var rollNumber = ""
    @State private var block = "A"
    @State private var roomType: RoomType = .double
    @State private var year = 1
    @State private var hasVehicle = false
    @State private var vehicleNumber = ""
    @State private var showConfirm = false

    let blocks = ["A", "B", "C", "D"]

    var body: some View {
        NavigationStack {
            Form {
                Section("Student") {
                    // TODO: TextFields for name and roll number, a Stepper for year (1...4)
                }
                Section("Room") {
                    // TODO: a Picker for block using ForEach(blocks, id: \.self) and .navigationLink style
                    // TODO: a Picker for roomType using ForEach(RoomType.allCases, id: \.self)
                }
                Section("Transport") {
                    // TODO: Toggle; when on, show a TextField for the vehicle number
                }
                // TODO: a Submit button, disabled until name and roll number are filled in
            }
            .navigationTitle("Hostel Application")
        }
    }
}

#Preview { HostelFormView() }
`;

const hostelView = S`
import SwiftUI

enum RoomType: String, CaseIterable {
    case single = "Single"
    case double = "Double"
    case dorm = "Dormitory"
}

struct HostelFormView: View {
    @State private var fullName = ""
    @State private var rollNumber = ""
    @State private var block = "A"
    @State private var roomType: RoomType = .double
    @State private var year = 1
    @State private var hasVehicle = false
    @State private var vehicleNumber = ""
    @State private var showConfirm = false

    let blocks = ["A", "B", "C", "D"]

    private var canSubmit: Bool {
        !fullName.trimmingCharacters(in: .whitespaces).isEmpty && !rollNumber.isEmpty
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Student") {
                    TextField("Full name", text: $fullName)
                        .textContentType(.name)
                    TextField("Roll number", text: $rollNumber)
                        .keyboardType(.numberPad)
                    Stepper("Year: \(year)", value: $year, in: 1...4)
                }
                Section("Room") {
                    Picker("Block", selection: $block) {
                        ForEach(blocks, id: \.self) { name in
                            Text("Block \(name)")   // implicit tag: the String itself
                        }
                    }
                    .pickerStyle(.navigationLink)

                    Picker("Room type", selection: $roomType) {
                        ForEach(RoomType.allCases, id: \.self) { type in
                            Text(type.rawValue)     // implicit tag: the RoomType value
                        }
                    }
                }
                Section("Transport") {
                    Toggle("I will bring a vehicle", isOn: $hasVehicle.animation())
                    if hasVehicle {
                        TextField("Vehicle number", text: $vehicleNumber)
                            .textInputAutocapitalization(.characters)
                    }
                }
                Section {
                    Button("Submit application") { showConfirm = true }
                        .disabled(!canSubmit)
                }
            }
            .navigationTitle("Hostel Application")
            .alert("Application saved", isPresented: $showConfirm) {
                Button("OK", role: .cancel) {}
            } message: {
                Text("\(fullName), year \(year): Block \(block), \(roomType.rawValue) room.")
            }
        }
    }
}

#Preview { HostelFormView() }
`;

// ---------------------------------------------------------------------------------------------
// Unit 2: Observation
// ---------------------------------------------------------------------------------------------

const recipeStarter = S`
import SwiftUI
import Observation

// TODO: make this class observable
class Recipe {
    var title = "Masala Oats"
    var servings = 2
}

struct RecipeScreen: View {
    // TODO: own one Recipe with @State
    var body: some View {
        let _ = Self._printChanges()
        Form {
            // TODO: RecipeEditor, then TitlePreview and ServingsPreview
        }
    }
}

struct RecipeEditor: View {
    // TODO: @Bindable var recipe: Recipe
    var body: some View {
        let _ = Self._printChanges()
        Section("Edit") {
            // TODO: TextField for title, Stepper for servings (1...12)
        }
    }
}

struct TitlePreview: View {
    // TODO: let recipe: Recipe (plain let: it only reads)
    var body: some View {
        let _ = Self._printChanges()
        Text("Title preview")
    }
}

struct ServingsPreview: View {
    var body: some View {
        let _ = Self._printChanges()
        Text("Servings preview")
    }
}

#Preview { RecipeScreen() }
`;

const recipeSolution = S`
import SwiftUI
import Observation

@Observable
class Recipe {
    var title = "Masala Oats"
    var servings = 2
}

struct RecipeScreen: View {
    @State private var recipe = Recipe()

    var body: some View {
        let _ = Self._printChanges()
        Form {
            RecipeEditor(recipe: recipe)
            Section("Live preview") {
                TitlePreview(recipe: recipe)
                ServingsPreview(recipe: recipe)
            }
        }
    }
}

struct RecipeEditor: View {
    @Bindable var recipe: Recipe

    var body: some View {
        let _ = Self._printChanges()
        Section("Edit") {
            TextField("Title", text: $recipe.title)
            Stepper("Servings: \(recipe.servings)", value: $recipe.servings, in: 1...12)
        }
    }
}

struct TitlePreview: View {
    let recipe: Recipe

    var body: some View {
        let _ = Self._printChanges()
        Text(recipe.title.isEmpty ? "Untitled" : recipe.title)
            .font(.headline)
    }
}

struct ServingsPreview: View {
    let recipe: Recipe

    var body: some View {
        let _ = Self._printChanges()
        Label("Serves \(recipe.servings)", systemImage: "person.2")
    }
}

#Preview { RecipeScreen() }
`;

const readingStarter = S`
import SwiftUI
import Observation

@Observable
final class Book: Identifiable {
    let id = UUID()
    var title: String
    var isRead: Bool
    init(title: String, isRead: Bool = false) { self.title = title; self.isRead = isRead }
}

enum ShelfFilter: String, CaseIterable, Identifiable {
    case all = "All", unread = "Unread", read = "Read"
    var id: Self { self }
}

@Observable
final class ReadingList {
    var books: [Book] = [Book(title: "Swift Basics"), Book(title: "Clean Layouts", isRead: true), Book(title: "Data Flow")]

    func books(for filter: ShelfFilter) -> [Book] {
        // TODO: return all, unread or read books
        books
    }

    func remove(_ book: Book) {
        // TODO: remove by id, not by index
    }
}

struct ReadingListView: View {
    @State private var list = ReadingList()
    @State private var filter: ShelfFilter = .all
    @State private var newTitle = ""

    var body: some View {
        let visible = list.books(for: filter)
        NavigationStack {
            List {
                // TODO: segmented Picker for filter
                // TODO: TextField + Add button
                // TODO: ForEach(visible) { BookRow(book: $0) } with .onDelete mapping offsets into visible
            }
            .navigationTitle("Books")   // TODO: include visible.count
        }
    }
}

struct BookRow: View {
    // TODO: @Bindable var book: Book, with a Toggle bound to isRead
    var body: some View { Text("Row") }
}

#Preview { ReadingListView() }
`;

const readingSolution = S`
import SwiftUI
import Observation

@Observable
final class Book: Identifiable {
    let id = UUID()
    var title: String
    var isRead: Bool
    init(title: String, isRead: Bool = false) { self.title = title; self.isRead = isRead }
}

enum ShelfFilter: String, CaseIterable, Identifiable {
    case all = "All", unread = "Unread", read = "Read"
    var id: Self { self }
}

@Observable
final class ReadingList {
    var books: [Book] = [Book(title: "Swift Basics"), Book(title: "Clean Layouts", isRead: true), Book(title: "Data Flow")]

    func books(for filter: ShelfFilter) -> [Book] {
        switch filter {
        case .all: books
        case .unread: books.filter { !$0.isRead }
        case .read: books.filter { $0.isRead }
        }
    }

    func add(_ title: String) {
        books.append(Book(title: title))
    }

    func remove(_ book: Book) {
        books.removeAll { $0.id == book.id }
    }
}

struct ReadingListView: View {
    @State private var list = ReadingList()
    @State private var filter: ShelfFilter = .all
    @State private var newTitle = ""

    var body: some View {
        let visible = list.books(for: filter)
        NavigationStack {
            List {
                Picker("Show", selection: $filter) {
                    ForEach(ShelfFilter.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)

                HStack {
                    TextField("New book", text: $newTitle)
                    Button("Add") {
                        list.add(newTitle)
                        newTitle = ""
                    }
                    .disabled(newTitle.isEmpty)
                }

                ForEach(visible) { book in
                    BookRow(book: book)
                }
                .onDelete { offsets in
                    // offsets index into the FILTERED array, so look the books up there
                    for book in offsets.map({ visible[$0] }) {
                        list.remove(book)
                    }
                }
            }
            .navigationTitle("Books (\(visible.count))")
        }
    }
}

struct BookRow: View {
    @Bindable var book: Book

    var body: some View {
        Toggle(isOn: $book.isRead) {
            Text(book.title)
                .strikethrough(book.isRead)
        }
    }
}

#Preview { ReadingListView() }
`;

const themeStarter = S`
import SwiftUI
import Observation

enum AccentChoice: String, CaseIterable, Identifiable {
    case blue, green, orange
    var id: Self { self }
    var color: Color {
        switch self {
        case .blue: .blue
        case .green: .green
        case .orange: .orange
        }
    }
}

@Observable
final class AppSettings {
    var displayName = "Student"
    var accent: AccentChoice = .blue
    var largeText = false
}

// In the real app this is marked @main.
struct ThemeDemoApp: App {
    // TODO: own one AppSettings with @State and inject it with .environment
    var body: some Scene {
        WindowGroup { RootTabs() }
    }
}

struct RootTabs: View {
    var body: some View {
        TabView {
            HomeTab().tabItem { Label("Home", systemImage: "house") }
            SettingsTab().tabItem { Label("Settings", systemImage: "gear") }
        }
        // TODO: tint with the chosen accent colour
    }
}

struct HomeTab: View {
    // TODO: read AppSettings from the environment
    var body: some View {
        Text("Hello")
    }
}

struct SettingsTab: View {
    // TODO: read AppSettings from the environment, then make a local @Bindable copy inside body
    var body: some View {
        NavigationStack {
            Form {
                // TODO: TextField for name, Picker for accent, Toggle for large text
            }
            .navigationTitle("Settings")
        }
    }
}

#Preview { RootTabs() }   // TODO: inject AppSettings() here too
`;

const themeSolution = S`
import SwiftUI
import Observation

enum AccentChoice: String, CaseIterable, Identifiable {
    case blue, green, orange
    var id: Self { self }
    var color: Color {
        switch self {
        case .blue: .blue
        case .green: .green
        case .orange: .orange
        }
    }
}

@Observable
final class AppSettings {
    var displayName = "Student"
    var accent: AccentChoice = .blue
    var largeText = false
}

// In the real app this is marked @main.
struct ThemeDemoApp: App {
    @State private var settings = AppSettings()

    var body: some Scene {
        WindowGroup {
            RootTabs()
                .environment(settings)
        }
    }
}

struct RootTabs: View {
    @Environment(AppSettings.self) private var settings

    var body: some View {
        TabView {
            HomeTab().tabItem { Label("Home", systemImage: "house") }
            SettingsTab().tabItem { Label("Settings", systemImage: "gear") }
        }
        .tint(settings.accent.color)
    }
}

struct HomeTab: View {
    @Environment(AppSettings.self) private var settings

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: "paintpalette")
                .font(.system(size: 48))
                .foregroundStyle(settings.accent.color)
            Text("Hello, \(settings.displayName)")
                .font(settings.largeText ? .largeTitle : .title3)
        }
    }
}

struct SettingsTab: View {
    @Environment(AppSettings.self) private var settings

    var body: some View {
        @Bindable var settings = settings
        NavigationStack {
            Form {
                TextField("Display name", text: $settings.displayName)
                Picker("Accent", selection: $settings.accent) {
                    ForEach(AccentChoice.allCases) { Text($0.rawValue.capitalized).tag($0) }
                }
                Toggle("Large text", isOn: $settings.largeText)
            }
            .navigationTitle("Settings")
        }
    }
}

#Preview { RootTabs().environment(AppSettings()) }
`;

const bugObsStarter = S`
import SwiftUI
import Observation

// [A]
@Observable
struct Scoreboard {
    var team = "Falcons"
    var points = 0
    var history: [Int] = []
    // [E]
    var formattedCache: [Int: String] = [:]   // a private memo, never shown on screen

    mutating func score(_ value: Int) {
        points += value
        history.append(value)
    }
}

struct MatchScreen: View {
    // [B]
    @StateObject private var board = Scoreboard()

    var body: some View {
        VStack(spacing: 16) {
            Text("\(board.team): \(board.points)").font(.largeTitle)
            Button("+3") { board.score(3) }
            TeamNameEditor(board: board)
            HistoryStrip()
        }
        .padding()
    }
}

struct TeamNameEditor: View {
    // [C]
    var board: Scoreboard

    var body: some View {
        TextField("Team", text: $board.team)
            .textFieldStyle(.roundedBorder)
    }
}

struct HistoryStrip: View {
    // [D]
    let board = Scoreboard()

    var body: some View {
        Text(board.history.map(String.init).joined(separator: " · "))
    }
}

#Preview { MatchScreen() }
`;

const bugObsSolution = S`
import SwiftUI
import Observation

@Observable
final class Scoreboard {
    var team = "Falcons"
    var points = 0
    var history: [Int] = []
    @ObservationIgnored
    var formattedCache: [Int: String] = [:]   // not tracked: changing it never redraws a view

    func score(_ value: Int) {
        points += value
        history.append(value)
    }
}

struct MatchScreen: View {
    @State private var board = Scoreboard()

    var body: some View {
        VStack(spacing: 16) {
            Text("\(board.team): \(board.points)").font(.largeTitle)
            Button("+3") { board.score(3) }
            TeamNameEditor(board: board)
            HistoryStrip(board: board)
        }
        .padding()
    }
}

struct TeamNameEditor: View {
    @Bindable var board: Scoreboard

    var body: some View {
        TextField("Team", text: $board.team)
            .textFieldStyle(.roundedBorder)
    }
}

struct HistoryStrip: View {
    let board: Scoreboard   // passed in: the same object the screen owns

    var body: some View {
        Text(board.history.map(String.init).joined(separator: " · "))
    }
}

#Preview { MatchScreen() }
`;

const walletOld = S`
import SwiftUI

// The pre-iOS 17 version. Convert it to Observation without changing what the app does.

struct Payment: Identifiable {
    let id = UUID()
    var note: String
    var amount: Double
}

final class Wallet: ObservableObject {
    @Published var owner = "Hostel Room 214"
    @Published var payments: [Payment] = [Payment(note: "Canteen", amount: 120)]
    @Published var limit: Double = 2000

    var spent: Double { payments.reduce(0) { $0 + $1.amount } }

    func pay(_ note: String, _ amount: Double) {
        payments.append(Payment(note: note, amount: amount))
    }
}

// In the real app this is marked @main.
struct WalletApp: App {
    @StateObject private var wallet = Wallet()                       // change 2

    var body: some Scene {
        WindowGroup {
            WalletHome().environmentObject(wallet)                   // change 3
        }
    }
}

struct WalletHome: View {
    @EnvironmentObject var wallet: Wallet                            // change 4

    var body: some View {
        NavigationStack {
            List {
                Section("Spent \(wallet.spent, format: .number) of \(wallet.limit, format: .number)") {
                    ForEach(wallet.payments) { p in
                        LabeledContent(p.note, value: p.amount, format: .number)
                    }
                }
                LimitEditor(wallet: wallet)
                Button("Pay 50 for printing") { wallet.pay("Printing", 50) }
            }
            .navigationTitle(wallet.owner)
        }
    }
}

struct LimitEditor: View {
    @ObservedObject var wallet: Wallet                               // change 5

    var body: some View {
        Stepper("Limit: \(Int(wallet.limit))", value: $wallet.limit, in: 500...5000, step: 500)
    }
}

#Preview { WalletHome().environmentObject(Wallet()) }               // change 6
`;

const walletNew = S`
import SwiftUI
import Observation

struct Payment: Identifiable {
    let id = UUID()
    var note: String
    var amount: Double
}

@Observable                                                          // change 1: macro, no @Published
final class Wallet {
    var owner = "Hostel Room 214"
    var payments: [Payment] = [Payment(note: "Canteen", amount: 120)]
    var limit: Double = 2000

    var spent: Double { payments.reduce(0) { $0 + $1.amount } }

    func pay(_ note: String, _ amount: Double) {
        payments.append(Payment(note: note, amount: amount))
    }
}

// In the real app this is marked @main.
struct WalletApp: App {
    @State private var wallet = Wallet()                             // change 2

    var body: some Scene {
        WindowGroup {
            WalletHome().environment(wallet)                         // change 3
        }
    }
}

struct WalletHome: View {
    @Environment(Wallet.self) private var wallet                     // change 4

    var body: some View {
        NavigationStack {
            List {
                Section("Spent \(wallet.spent, format: .number) of \(wallet.limit, format: .number)") {
                    ForEach(wallet.payments) { p in
                        LabeledContent(p.note, value: p.amount, format: .number)
                    }
                }
                LimitEditor(wallet: wallet)
                Button("Pay 50 for printing") { wallet.pay("Printing", 50) }
            }
            .navigationTitle(wallet.owner)
        }
    }
}

struct LimitEditor: View {
    @Bindable var wallet: Wallet                                     // change 5

    var body: some View {
        Stepper("Limit: \(Int(wallet.limit))", value: $wallet.limit, in: 500...5000, step: 500)
    }
}

#Preview { WalletHome().environment(Wallet()) }                     // change 6
`;

// ---------------------------------------------------------------------------------------------
// Unit 3: navigation
// ---------------------------------------------------------------------------------------------

const planetModel = S`
import Foundation

struct Planet: Identifiable, Hashable {
    let id = UUID()
    var name: String
    var moons: Int
    var dayHours: Double
    var symbol: String
}

let planets: [Planet] = [
    Planet(name: "Mercury", moons: 0, dayHours: 4222.6, symbol: "circle.fill"),
    Planet(name: "Earth", moons: 1, dayHours: 24, symbol: "globe.asia.australia.fill"),
    Planet(name: "Mars", moons: 2, dayHours: 24.7, symbol: "circle.circle"),
    Planet(name: "Saturn", moons: 146, dayHours: 10.7, symbol: "circle.dashed"),
]
`;

const planetViewsStarter = S`
import SwiftUI

struct PlanetDetail: View {
    let planet: Planet
    var body: some View {
        let _ = print("Building detail for \(planet.name)")
        // TODO: a Form with LabeledContent rows for moons and day length, inline title
        Text(planet.name)
    }
}

// Version 1: the destination view is built inside each link.
struct PlanetGuideV1: View {
    var body: some View {
        NavigationStack {
            List(planets) { planet in
                // TODO: NavigationLink(destination:) { Label(...) }
                Text(planet.name)
            }
            .navigationTitle("Planets")
        }
    }
}

// Version 2: links carry a value; one navigationDestination builds the screen.
struct PlanetGuideV2: View {
    var body: some View {
        NavigationStack {
            List(planets) { planet in
                // TODO: NavigationLink(value: planet) { Label(...) }
                Text(planet.name)
            }
            .navigationTitle("Planets")
            // TODO: .navigationDestination(for: Planet.self)
        }
    }
}

#Preview("V1") { PlanetGuideV1() }
#Preview("V2") { PlanetGuideV2() }
`;

const planetViews = S`
import SwiftUI

struct PlanetDetail: View {
    let planet: Planet

    var body: some View {
        let _ = print("Building detail for \(planet.name)")
        Form {
            Image(systemName: planet.symbol)
                .font(.system(size: 60))
                .frame(maxWidth: .infinity)
            LabeledContent("Moons", value: "\(planet.moons)")
            LabeledContent("Length of day", value: "\(planet.dayHours.formatted()) h")
        }
        .navigationTitle(planet.name)
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct PlanetGuideV1: View {
    var body: some View {
        NavigationStack {
            List(planets) { planet in
                NavigationLink(destination: PlanetDetail(planet: planet)) {
                    Label(planet.name, systemImage: planet.symbol)
                }
            }
            .navigationTitle("Planets")
        }
    }
}

struct PlanetGuideV2: View {
    var body: some View {
        NavigationStack {
            List(planets) { planet in
                NavigationLink(value: planet) {
                    Label(planet.name, systemImage: planet.symbol)
                }
            }
            .navigationTitle("Planets")
            .navigationDestination(for: Planet.self) { planet in
                PlanetDetail(planet: planet)
            }
        }
    }
}

#Preview("V1") { PlanetGuideV1() }
#Preview("V2") { PlanetGuideV2() }
`;

const deptStarter = S`
import SwiftUI

struct Faculty: Identifiable, Hashable {
    let id = UUID()
    var name: String
    var subject: String
    var cabin: String
}

struct Department: Identifiable, Hashable {
    let id = UUID()
    var name: String
    var members: [Faculty]
}

let departments: [Department] = [
    Department(name: "Computer Science", members: [
        Faculty(name: "Dr. Mehra", subject: "Operating Systems", cabin: "CS-104"),
        Faculty(name: "Prof. Iyer", subject: "Compilers", cabin: "CS-210"),
    ]),
    Department(name: "Electronics", members: [
        Faculty(name: "Dr. Kapoor", subject: "Signals", cabin: "EC-012"),
    ]),
]

struct DirectoryView: View {
    var body: some View {
        NavigationStack {
            List(departments) { dept in
                // TODO: NavigationLink(dept.name, value: dept)
                Text(dept.name)
            }
            .navigationTitle("Departments")
            // TODO: register BOTH destinations here: Department.self and Faculty.self
        }
    }
}

struct FacultyListView: View {
    let department: Department
    var body: some View {
        // TODO: List of NavigationLink(value: faculty)
        Text(department.name)
    }
}

struct ProfileView: View {
    let faculty: Faculty
    var body: some View {
        // TODO: Form with subject and cabin
        Text(faculty.name)
    }
}

#Preview { DirectoryView() }
`;

const deptSolution = S`
import SwiftUI

struct Faculty: Identifiable, Hashable {
    let id = UUID()
    var name: String
    var subject: String
    var cabin: String
}

struct Department: Identifiable, Hashable {
    let id = UUID()
    var name: String
    var members: [Faculty]
}

let departments: [Department] = [
    Department(name: "Computer Science", members: [
        Faculty(name: "Dr. Mehra", subject: "Operating Systems", cabin: "CS-104"),
        Faculty(name: "Prof. Iyer", subject: "Compilers", cabin: "CS-210"),
    ]),
    Department(name: "Electronics", members: [
        Faculty(name: "Dr. Kapoor", subject: "Signals", cabin: "EC-012"),
    ]),
]

struct DirectoryView: View {
    var body: some View {
        NavigationStack {
            List(departments) { dept in
                NavigationLink(dept.name, value: dept)
            }
            .navigationTitle("Departments")
            .navigationDestination(for: Department.self) { dept in
                FacultyListView(department: dept)
            }
            .navigationDestination(for: Faculty.self) { person in
                ProfileView(faculty: person)
            }
        }
    }
}

struct FacultyListView: View {
    let department: Department

    var body: some View {
        List(department.members) { person in
            NavigationLink(value: person) {
                VStack(alignment: .leading) {
                    Text(person.name)
                    Text(person.subject).font(.caption).foregroundStyle(.secondary)
                }
            }
        }
        .navigationTitle(department.name)
    }
}

struct ProfileView: View {
    let faculty: Faculty

    var body: some View {
        Form {
            LabeledContent("Teaches", value: faculty.subject)
            LabeledContent("Cabin", value: faculty.cabin)
        }
        .navigationTitle(faculty.name)
        .navigationBarTitleDisplayMode(.inline)
    }
}

#Preview { DirectoryView() }
`;

const ticketStarter = S`
import SwiftUI

enum BookingStep: Hashable {
    case passenger, payment, done
}

struct BookingWizard: View {
    @State private var path: [BookingStep] = []
    @State private var seats = 1
    @State private var passenger = ""

    var body: some View {
        NavigationStack(path: $path) {
            Form {
                Stepper("Seats: \(seats)", value: $seats, in: 1...6)
                Button("Next") { /* TODO: append .passenger */ }
            }
            .navigationTitle("Choose seats")
            // TODO: navigationDestination(for: BookingStep.self) switching over the step
        }
    }
}

struct PassengerStep: View {
    // TODO: @Binding var path: [BookingStep], @Binding var passenger: String
    var body: some View { Text("Passenger") }
}

struct PaymentStep: View {
    // TODO: @Binding var path, let seats: Int; Pay button appends .done
    var body: some View { Text("Payment") }
}

struct DoneStep: View {
    // TODO: hide the back button; "Book another" empties the path
    var body: some View { Text("Done") }
}

#Preview { BookingWizard() }
`;

const ticketSolution = S`
import SwiftUI

enum BookingStep: Hashable {
    case passenger, payment, done
}

struct BookingWizard: View {
    @State private var path: [BookingStep] = []
    @State private var seats = 1
    @State private var passenger = ""

    var body: some View {
        NavigationStack(path: $path) {
            Form {
                Stepper("Seats: \(seats)", value: $seats, in: 1...6)
                Button("Next") { path.append(.passenger) }
            }
            .navigationTitle("Choose seats")
            .navigationDestination(for: BookingStep.self) { step in
                switch step {
                case .passenger: PassengerStep(path: $path, passenger: $passenger)
                case .payment: PaymentStep(path: $path, seats: seats)
                case .done: DoneStep(path: $path, passenger: passenger, seats: seats)
                }
            }
        }
    }
}

struct PassengerStep: View {
    @Binding var path: [BookingStep]
    @Binding var passenger: String

    var body: some View {
        Form {
            TextField("Passenger name", text: $passenger)
            Button("Continue to payment") { path.append(.payment) }
                .disabled(passenger.isEmpty)
        }
        .navigationTitle("Passenger")
    }
}

struct PaymentStep: View {
    @Binding var path: [BookingStep]
    let seats: Int
    private let pricePerSeat = 250

    var body: some View {
        Form {
            LabeledContent("Total", value: "₹\(seats * pricePerSeat)")
            Button("Pay") { path.append(.done) }
        }
        .navigationTitle("Payment")
    }
}

struct DoneStep: View {
    @Binding var path: [BookingStep]
    let passenger: String
    let seats: Int

    var body: some View {
        VStack(spacing: 16) {
            Image(systemName: "checkmark.seal.fill")
                .font(.system(size: 64))
                .foregroundStyle(.green)
            Text("\(seats) seat(s) booked for \(passenger)")
            Button("Book another") { path.removeAll() }
                .buttonStyle(.borderedProminent)
        }
        .navigationTitle("Done")
        .navigationBarBackButtonHidden(true)
    }
}

#Preview { BookingWizard() }
`;

const museumModel = S`
import Foundation

struct Artist: Hashable { var name: String; var born: Int }
struct Artwork: Hashable { var title: String; var year: Int; var artist: Artist }
struct Gallery: Hashable { var name: String; var artworks: [Artwork] }

let painterA = Artist(name: "Mira Kale", born: 1902)
let painterB = Artist(name: "Arun Dev", born: 1931)

let allArtworks = [
    Artwork(title: "Lady with Lamp", year: 1889, artist: painterA),
    Artwork(title: "Village Scene", year: 1938, artist: painterB),
    Artwork(title: "River Bank", year: 1894, artist: painterA),
]

let galleries = [
    Gallery(name: "Hall of Portraits", artworks: [allArtworks[0], allArtworks[1]]),
    Gallery(name: "Landscapes", artworks: [allArtworks[2]]),
]
`;

const museumStarter = S`
import SwiftUI

struct MuseumExplorer: View {
    @State private var path = NavigationPath()

    var body: some View {
        NavigationStack(path: $path) {
            List(galleries, id: \.self) { gallery in
                NavigationLink(gallery.name, value: gallery)
            }
            .navigationTitle("Museum")
            // TODO: one navigationDestination per type: Gallery, Artwork, Artist
            // TODO: give each pushed screen a Home toolbar button: path.removeLast(path.count)
        }
        // TODO: show "Depth: \(path.count)" in a bottom safe-area inset
    }
}

// TODO: GalleryView (links to artworks), ArtworkView (links to its artist), ArtistView (links to their artworks)

#Preview { MuseumExplorer() }
`;

const museumSolution = S`
import SwiftUI

struct MuseumExplorer: View {
    @State private var path = NavigationPath()

    var body: some View {
        NavigationStack(path: $path) {
            List(galleries, id: \.self) { gallery in
                NavigationLink(gallery.name, value: gallery)
            }
            .navigationTitle("Museum")
            .navigationDestination(for: Gallery.self) { gallery in
                GalleryView(gallery: gallery).toolbar { homeButton }
            }
            .navigationDestination(for: Artwork.self) { art in
                ArtworkView(artwork: art).toolbar { homeButton }
            }
            .navigationDestination(for: Artist.self) { artist in
                ArtistView(artist: artist).toolbar { homeButton }
            }
        }
        .safeAreaInset(edge: .bottom) {
            Text("Depth: \(path.count)")
                .font(.footnote.monospacedDigit())
                .padding(8)
                .background(.thinMaterial, in: Capsule())
        }
    }

    private var homeButton: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            Button("Home", systemImage: "house") { path.removeLast(path.count) }
        }
    }
}

struct GalleryView: View {
    let gallery: Gallery
    var body: some View {
        List(gallery.artworks, id: \.self) { art in
            NavigationLink(art.title, value: art)
        }
        .navigationTitle(gallery.name)
    }
}

struct ArtworkView: View {
    let artwork: Artwork
    var body: some View {
        Form {
            LabeledContent("Year", value: "\(artwork.year)")
            NavigationLink("Artist: \(artwork.artist.name)", value: artwork.artist)
        }
        .navigationTitle(artwork.title)
    }
}

struct ArtistView: View {
    let artist: Artist
    var body: some View {
        List {
            LabeledContent("Born", value: "\(artist.born)")
            Section("Works") {
                ForEach(allArtworks.filter { $0.artist == artist }, id: \.self) { art in
                    NavigationLink(art.title, value: art)
                }
            }
        }
        .navigationTitle(artist.name)
    }
}

#Preview { MuseumExplorer() }
`;

const shellStarter = S`
import SwiftUI

struct CampusShell: View {
    @State private var showOnboarding = true

    var body: some View {
        TabView {
            // TODO: Home, Events (badge "New"), Profile tabs with .tabItem
            Text("Home")
        }
        // TODO: .fullScreenCover(isPresented: $showOnboarding) { OnboardingPager(...) }
    }
}

struct HomeTab: View {
    @State private var showProfile = false
    var body: some View {
        NavigationStack {
            Text("Welcome to campus")
                .navigationTitle("Home")
                // TODO: toolbar button that sets showProfile; .sheet shows ProfileSheet
        }
    }
}

struct ProfileSheet: View {
    // TODO: @Environment(\.dismiss) and a Done button
    var body: some View { Text("Profile") }
}

struct OnboardingPager: View {
    let finish: () -> Void
    let pages = ["Find your classes", "Track events", "Stay in touch"]
    var body: some View {
        // TODO: TabView over pages with .tabViewStyle(.page); last page has "Get started"
        Text("Onboarding")
    }
}

#Preview { CampusShell() }
`;

const shellSolution = S`
import SwiftUI

struct CampusShell: View {
    @State private var showOnboarding = true

    var body: some View {
        TabView {
            HomeTab()
                .tabItem { Label("Home", systemImage: "house") }
            NavigationStack {
                List(["Hackathon", "Music night", "Sports day"], id: \.self) { Text($0) }
                    .navigationTitle("Events")
            }
            .tabItem { Label("Events", systemImage: "calendar") }
            .badge("New")
            NavigationStack {
                Text("Your timetable goes here").navigationTitle("Timetable")
            }
            .tabItem { Label("Timetable", systemImage: "clock") }
        }
        .fullScreenCover(isPresented: $showOnboarding) {
            OnboardingPager { showOnboarding = false }
        }
    }
}

struct HomeTab: View {
    @State private var showProfile = false

    var body: some View {
        NavigationStack {
            Text("Welcome to campus")
                .navigationTitle("Home")
                .toolbar {
                    Button("Profile", systemImage: "person.crop.circle") { showProfile = true }
                }
                .sheet(isPresented: $showProfile) { ProfileSheet() }
        }
    }
}

struct ProfileSheet: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                LabeledContent("Programme", value: "B.Tech CSE")
                LabeledContent("Semester", value: "5")
            }
            .navigationTitle("Profile")
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
    }
}

struct OnboardingPager: View {
    let finish: () -> Void
    let pages = ["Find your classes", "Track events", "Stay in touch"]

    var body: some View {
        TabView {
            ForEach(pages.indices, id: \.self) { i in
                VStack(spacing: 20) {
                    Text(pages[i]).font(.largeTitle.bold())
                    if i == pages.count - 1 {
                        Button("Get started", action: finish)
                            .buttonStyle(.borderedProminent)
                    }
                }
            }
        }
        .tabViewStyle(.page)
        .indexViewStyle(.page(backgroundDisplayMode: .always))
    }
}

#Preview { CampusShell() }
`;

const trackerStarter = S`
import SwiftUI
import Observation

struct Assignment: Identifiable {
    let id = UUID()
    var title: String
    var isDone = false
}

@Observable
final class Tracker {
    var items: [Assignment] = [
        Assignment(title: "DBMS lab record"),
        Assignment(title: "OS quiz prep"),
        Assignment(title: "Mini project report", isDone: true),
    ]
    // TODO: var remaining: Int
}

struct TrackerTabs: View {
    @State private var tracker = Tracker()

    var body: some View {
        TabView {
            // TODO: TasksTab with .badge(tracker.remaining); SummaryTab
            Text("Tasks")
        }
    }
}

struct TasksTab: View {
    let tracker: Tracker
    var body: some View {
        NavigationStack {
            // TODO: List of NavigationLink(value: item.id), .onDelete, navigationDestination(for: UUID.self)
            Text("List")
        }
    }
}

struct AssignmentDetail: View {
    // TODO: @Bindable var tracker: Tracker; let id: UUID; Toggle bound to tracker.items[index].isDone
    var body: some View { Text("Detail") }
}

#Preview { TrackerTabs() }
`;

const trackerSolution = S`
import SwiftUI
import Observation

struct Assignment: Identifiable {
    let id = UUID()
    var title: String
    var isDone = false
}

@Observable
final class Tracker {
    var items: [Assignment] = [
        Assignment(title: "DBMS lab record"),
        Assignment(title: "OS quiz prep"),
        Assignment(title: "Mini project report", isDone: true),
    ]

    var remaining: Int { items.filter { !$0.isDone }.count }
}

struct TrackerTabs: View {
    @State private var tracker = Tracker()

    var body: some View {
        TabView {
            TasksTab(tracker: tracker)
                .tabItem { Label("Tasks", systemImage: "checklist") }
                .badge(tracker.remaining)          // 0 hides the badge
            SummaryTab(tracker: tracker)
                .tabItem { Label("Summary", systemImage: "chart.pie") }
        }
    }
}

struct TasksTab: View {
    let tracker: Tracker

    var body: some View {
        NavigationStack {
            List {
                ForEach(tracker.items) { item in
                    NavigationLink(value: item.id) {
                        Label(item.title, systemImage: item.isDone ? "checkmark.circle.fill" : "circle")
                    }
                }
                .onDelete { tracker.items.remove(atOffsets: $0) }
            }
            .navigationTitle("Assignments")
            .navigationDestination(for: UUID.self) { id in
                AssignmentDetail(tracker: tracker, id: id)
            }
        }
    }
}

struct AssignmentDetail: View {
    @Bindable var tracker: Tracker
    let id: UUID

    var body: some View {
        if let index = tracker.items.firstIndex(where: { $0.id == id }) {
            Form {
                TextField("Title", text: $tracker.items[index].title)
                Toggle("Done", isOn: $tracker.items[index].isDone)
            }
            .navigationTitle("Assignment")
        } else {
            ContentUnavailableView("Deleted", systemImage: "trash")
        }
    }
}

struct SummaryTab: View {
    let tracker: Tracker

    var body: some View {
        NavigationStack {
            Form {
                LabeledContent("Total", value: "\(tracker.items.count)")
                LabeledContent("Remaining", value: "\(tracker.remaining)")
            }
            .navigationTitle("Summary")
        }
    }
}

#Preview { TrackerTabs() }
`;

// ---------------------------------------------------------------------------------------------
// Unit 4: Swift Charts
// ---------------------------------------------------------------------------------------------

const brokenChart = S`
import SwiftUI
import Charts

struct Sale: Identifiable {
    // [A]
    let id = UUID() var item: String
    var plates: Int
}

// [B]
let Sale: [Sale] = [
    Sale(item: "Samosa", plates: 42),
    Sale(item: "Dosa", plates: 35),
    Sale(item: "Maggi", plates: 58),
    Sale(item: "Thali", plates: 27),
]

struct CanteenChart: View {
    // [C]
    let caption: String =

    var body: some View {
        VStack(alignment: .leading) {
            Text(caption).font(.headline)
            Chart(Sale) { sale in
                // [D]
                BarMark(x: .value(label: "Item", sale.item),
                        y: .value("Plates", sale.plates))
                    // [E]
                    .foregroundStyle(by: "Item")
            }
            .frame(height: 240)
        }
        .padding()
    }
}

#Preview { CanteenChart() }
`;

const fixedChart = S`
import SwiftUI
import Charts

struct Sale: Identifiable {
    let id = UUID()
    var item: String
    var plates: Int
}

let todaysSales: [Sale] = [
    Sale(item: "Samosa", plates: 42),
    Sale(item: "Dosa", plates: 35),
    Sale(item: "Maggi", plates: 58),
    Sale(item: "Thali", plates: 27),
]

struct CanteenChart: View {
    let caption: String = "Plates sold today"

    var body: some View {
        VStack(alignment: .leading) {
            Text(caption).font(.headline)
            Chart(todaysSales) { sale in
                BarMark(x: .value("Item", sale.item),
                        y: .value("Plates", sale.plates))
                    .foregroundStyle(by: .value("Item", sale.item))
            }
            .frame(height: 240)
        }
        .padding()
    }
}

#Preview { CanteenChart() }
`;

const messStarter = S`
import SwiftUI
import Charts

// Step 1: tuples. A tuple can't conform to Identifiable, so Chart needs an id key path.
let monthlySpend: [(String, Double)] = [
    ("Breakfast", 1800), ("Lunch", 3200), ("Snacks", 950), ("Dinner", 2900),
]

struct MessBarChart: View {
    var body: some View {
        // TODO: Chart(monthlySpend, id: \.0) { BarMark(x: category, y: amount) }
        Text("Bar chart")
    }
}

// Step 2: TODO: struct MealSpend: Identifiable { id, category, amount } and an array with the same values

struct MessPieChart: View {
    var donut = false
    var body: some View {
        // TODO: SectorMark(angle:), innerRadius .ratio(0.6) only when donut is true, coloured by category
        Text("Pie chart")
    }
}

#Preview("Bars") { MessBarChart() }
#Preview("Pie") { MessPieChart() }
#Preview("Donut") { MessPieChart(donut: true) }
`;

const messSolution = S`
import SwiftUI
import Charts

let monthlySpend: [(String, Double)] = [
    ("Breakfast", 1800), ("Lunch", 3200), ("Snacks", 950), ("Dinner", 2900),
]

struct MessBarChart: View {
    var body: some View {
        Chart(monthlySpend, id: \.0) { entry in
            BarMark(x: .value("Meal", entry.0),
                    y: .value("Rupees", entry.1))
        }
        .frame(height: 240)
        .padding()
    }
}

struct MealSpend: Identifiable {
    var id: String { category }   // categories are unique, so the name can be the id
    let category: String
    let amount: Double
}

let mealSpends = monthlySpend.map { MealSpend(category: $0.0, amount: $0.1) }

struct MessPieChart: View {
    var donut = false

    var body: some View {
        VStack {
            Chart(mealSpends) { meal in
                SectorMark(angle: .value("Rupees", meal.amount),
                           innerRadius: .ratio(donut ? 0.6 : 0),
                           angularInset: 1.5)
                    .foregroundStyle(by: .value("Meal", meal.category))
            }
            .frame(height: 260)
            Text("Total: ₹\(Int(mealSpends.reduce(0) { $0 + $1.amount }))")
        }
        .padding()
    }
}

#Preview("Bars") { MessBarChart() }
#Preview("Pie") { MessPieChart() }
#Preview("Donut") { MessPieChart(donut: true) }
`;

const rainStarter = S`
import SwiftUI
import Charts

struct Rainfall: Identifiable {
    let id = UUID()
    let city: String
    let month: String
    let mm: Double
}

let rainfall: [Rainfall] = [
    Rainfall(city: "Dehradun", month: "Jun", mm: 230), Rainfall(city: "Dehradun", month: "Jul", mm: 630),
    Rainfall(city: "Dehradun", month: "Aug", mm: 610), Rainfall(city: "Dehradun", month: "Sep", mm: 290),
    Rainfall(city: "Jaipur", month: "Jun", mm: 60), Rainfall(city: "Jaipur", month: "Jul", mm: 190),
    Rainfall(city: "Jaipur", month: "Aug", mm: 170), Rainfall(city: "Jaipur", month: "Sep", mm: 70),
]

struct RainfallChart: View {
    var body: some View {
        Chart(rainfall) { r in
            // TODO: LineMark x: month, y: mm
            // TODO: colour by city with foregroundStyle(by:)
            // TODO: add a PointMark with the same x/y and colour
        }
        .frame(height: 260)
        .padding()
    }
}

#Preview { RainfallChart() }
`;

const rainSolution = S`
import SwiftUI
import Charts

struct Rainfall: Identifiable {
    let id = UUID()
    let city: String
    let month: String
    let mm: Double
}

let rainfall: [Rainfall] = [
    Rainfall(city: "Dehradun", month: "Jun", mm: 230), Rainfall(city: "Dehradun", month: "Jul", mm: 630),
    Rainfall(city: "Dehradun", month: "Aug", mm: 610), Rainfall(city: "Dehradun", month: "Sep", mm: 290),
    Rainfall(city: "Jaipur", month: "Jun", mm: 60), Rainfall(city: "Jaipur", month: "Jul", mm: 190),
    Rainfall(city: "Jaipur", month: "Aug", mm: 170), Rainfall(city: "Jaipur", month: "Sep", mm: 70),
]

struct RainfallChart: View {
    var body: some View {
        Chart(rainfall) { r in
            LineMark(x: .value("Month", r.month),
                     y: .value("Rainfall (mm)", r.mm))
                .foregroundStyle(by: .value("City", r.city))
            PointMark(x: .value("Month", r.month),
                      y: .value("Rainfall (mm)", r.mm))
                .foregroundStyle(by: .value("City", r.city))
        }
        .chartYAxisLabel("mm")
        .frame(height: 260)
        .padding()
    }
}

#Preview { RainfallChart() }
`;

const attendanceStarter = S`
import SwiftUI
import Charts

struct Attendance: Identifiable {
    let id = UUID()
    let day: String
    let section: String
    let present: Int
}

let attendance: [Attendance] = [
    Attendance(day: "Mon", section: "A", present: 52), Attendance(day: "Mon", section: "B", present: 47),
    Attendance(day: "Tue", section: "A", present: 49), Attendance(day: "Tue", section: "B", present: 50),
    Attendance(day: "Wed", section: "A", present: 55), Attendance(day: "Wed", section: "B", present: 41),
]

enum BarLayout: String, CaseIterable, Identifiable {
    case stacked = "Stacked", grouped = "Grouped"
    var id: Self { self }
}

struct AttendanceChart: View {
    @State private var layout: BarLayout = .stacked

    var body: some View {
        VStack {
            // TODO: segmented Picker for layout
            Chart(attendance) { row in
                // TODO: if layout == .grouped, add .position(by: section); otherwise a plain stacked BarMark
            }
            .frame(height: 260)
            // TODO: Text showing the total of all present values
        }
        .padding()
    }
}

#Preview { AttendanceChart() }
`;

const attendanceSolution = S`
import SwiftUI
import Charts

struct Attendance: Identifiable {
    let id = UUID()
    let day: String
    let section: String
    let present: Int
}

let attendance: [Attendance] = [
    Attendance(day: "Mon", section: "A", present: 52), Attendance(day: "Mon", section: "B", present: 47),
    Attendance(day: "Tue", section: "A", present: 49), Attendance(day: "Tue", section: "B", present: 50),
    Attendance(day: "Wed", section: "A", present: 55), Attendance(day: "Wed", section: "B", present: 41),
]

enum BarLayout: String, CaseIterable, Identifiable {
    case stacked = "Stacked", grouped = "Grouped"
    var id: Self { self }
}

struct AttendanceChart: View {
    @State private var layout: BarLayout = .stacked

    private var total: Int { attendance.reduce(0) { $0 + $1.present } }

    var body: some View {
        VStack {
            Picker("Layout", selection: $layout.animation()) {
                ForEach(BarLayout.allCases) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented)

            Chart(attendance) { row in
                if layout == .grouped {
                    BarMark(x: .value("Day", row.day), y: .value("Present", row.present))
                        .foregroundStyle(by: .value("Section", row.section))
                        .position(by: .value("Section", row.section))
                } else {
                    BarMark(x: .value("Day", row.day), y: .value("Present", row.present))
                        .foregroundStyle(by: .value("Section", row.section))
                }
            }
            .frame(height: 260)

            Text("Students present this week: \(total)")
                .font(.footnote)
        }
        .padding()
    }
}

#Preview { AttendanceChart() }
`;

const stepsStarter = S`
import SwiftUI
import Charts

struct DaySteps: Identifiable {
    var id: Int { day }
    let day: Int        // 1...14
    let steps: Int
}

let fortnight: [DaySteps] = (1...14).map { DaySteps(day: $0, steps: 4000 + ($0 * 1373) % 7000) }

struct StepExplorer: View {
    // TODO: @State private var selectedDay: Int?

    var body: some View {
        VStack(alignment: .leading) {
            // TODO: a Text that shows the selected day's steps, or a hint when nothing is selected
            Chart {
                ForEach(fortnight) { d in
                    BarMark(x: .value("Day", d.day), y: .value("Steps", d.steps))
                }
                // TODO: if a day is selected, a RuleMark at that day with an annotation
            }
            // TODO: .chartXSelection(value: $selectedDay)
            .frame(height: 260)
        }
        .padding()
    }
}

#Preview { StepExplorer() }
`;

const stepsSolution = S`
import SwiftUI
import Charts

struct DaySteps: Identifiable {
    var id: Int { day }
    let day: Int        // 1...14
    let steps: Int
}

let fortnight: [DaySteps] = (1...14).map { DaySteps(day: $0, steps: 4000 + ($0 * 1373) % 7000) }

struct StepExplorer: View {
    @State private var selectedDay: Int?

    private var selected: DaySteps? {
        guard let selectedDay else { return nil }
        return fortnight.first { $0.day == selectedDay }
    }

    var body: some View {
        VStack(alignment: .leading) {
            if let selected {
                Text("Day \(selected.day): \(selected.steps) steps").font(.headline)
            } else {
                Text("Touch and drag across the chart").foregroundStyle(.secondary)
            }

            Chart {
                ForEach(fortnight) { d in
                    BarMark(x: .value("Day", d.day), y: .value("Steps", d.steps))
                        .opacity(selected == nil || selected?.day == d.day ? 1 : 0.4)
                }
                if let selected {
                    RuleMark(x: .value("Day", selected.day))
                        .foregroundStyle(.gray)
                        .annotation(position: .top) {
                            Text("\(selected.steps)").font(.caption.bold())
                        }
                }
            }
            .chartXSelection(value: $selectedDay)
            .frame(height: 260)
        }
        .padding()
    }
}

#Preview { StepExplorer() }
`;

export const UNITS = [
  {
    id: "lab-trees-forms",
    title: "Trees and Forms",
    session: "s4",
    intro: "Two builds that stretch List and Form: a recursive campus map shown as an expandable tree, and a hostel application form with pickers, toggles and conditional fields.",
    projects: [
      {
        id: "lab-b-campus-tree", title: "Campus Map Tree", level: "Lab", minutes: 25,
        goal: "Model a campus as a recursive tree (campus, block, floor, room) and display it two ways: OutlineGroup inside a List section, and List(_:children:). Count rooms with a recursive function.",
        concepts: ["Recursive struct with an optional children array", "OutlineGroup(_:children:)", "List(_:children:)", "nil vs empty children", "Recursion over a tree"],
        steps: [
          "Create an iOS 17 App project called CampusMap and add Place.swift and CampusMapView.swift.",
          "Give every kind its own SF Symbol in `icon` using a `switch` expression.",
          "Write `roomCount(in:)`: add 1 for each room, then recurse into `children ?? []`.",
          "Show the tree with `OutlineGroup(campus, children: \\.children)` inside a Section, with a LabeledContent row for the room count below it.",
          "Build `CampusTreeList` with `List(sampleCampus, children: \\.children)` and colour room rows differently.",
          "Run both previews and expand every level.",
        ],
        tests: [
          "Rooms (Physics Lab, Chemistry Lab, Lecture Hall 1) show no disclosure arrow.",
          "Reading Floor has `children: []`: it shows an arrow that opens onto nothing. Change it to `nil` and the arrow disappears.",
          "The room count reads 3. Add a room under Reading Floor and it reads 4.",
          "Both previews show the same tree in the same order.",
        ],
        files: [
          { name: "Place.swift", code: campusModelStarter },
          { name: "CampusMapView.swift", code: campusViewStarter },
        ],
        solution: [
          { name: "Place.swift", code: campusModel },
          { name: "CampusMapView.swift", code: campusView },
        ],
        why: [
          ["Why is `children` optional instead of always an array?", "SwiftUI uses `nil` to mean \"this row is a leaf\". An empty array means \"a container that happens to be empty\", so it still gets a disclosure arrow."],
          ["When would you pick OutlineGroup over List(_:children:)?", "OutlineGroup is a view you can put inside an existing List or Section next to other rows. List(_:children:) is a quick whole-list tree with nothing else around it."],
          ["What stops `roomCount(in:)` from recursing forever?", "Each call goes one level deeper and leaves have no children, so `children ?? []` returns an empty array and the reduce does nothing. The tree is finite, so recursion ends."],
        ],
      },
      {
        id: "lab-b-hostel-form", title: "Hostel Application Form", level: "Lab", minutes: 25,
        goal: "Build a grouped Form with text fields, a stepper, two pickers that use implicit tags from ForEach, and a toggle that reveals an extra field. Submitting shows a summary alert.",
        concepts: ["Form and Section", "Picker with .navigationLink style", "Implicit tags from ForEach(id: \\.self)", "Toggle that shows a field", "Disabling a button", "alert with a message"],
        steps: [
          "Add HostelFormView.swift to a new iOS 17 project.",
          "Fill the Student section: two TextFields and a `Stepper` for year 1...4.",
          "Add a Block picker using `ForEach(blocks, id: \\.self)` and `.pickerStyle(.navigationLink)`. The form must be inside a NavigationStack for this style to push.",
          "Add a Room type picker over `RoomType.allCases` with `id: \\.self` and no explicit `.tag`.",
          "Add the vehicle Toggle and show the vehicle field only when it is on.",
          "Add a Submit button that is disabled until name and roll number are filled, and an alert that summarises the choices.",
        ],
        tests: [
          "Choose Block C on the pushed list, go back: the row shows Block C.",
          "Change the room type; the alert message shows the new type.",
          "Turning the toggle on shows the vehicle field; turning it off hides it.",
          "Submit is greyed out with an empty name.",
          "Change `@State private var roomType: RoomType` to `String` with value \"Double\". The picker now shows nothing selected: the implicit tags are `RoomType` values, which never equal a `String`.",
        ],
        files: [{ name: "HostelFormView.swift", code: hostelStarter }],
        solution: [{ name: "HostelFormView.swift", code: hostelView }],
        why: [
          ["Where does each picker row's tag come from when you don't write `.tag`?", "ForEach with `id: \\.self` tags each row with its element, so the Block rows are tagged with Strings and the room rows with RoomType values."],
          ["Why does `.pickerStyle(.navigationLink)` need a NavigationStack?", "It pushes a new screen with the options. Without a stack there is nothing to push onto, so the row doesn't open."],
          ["Why is `canSubmit` a computed property and not more @State?", "It can always be worked out from the fields. Storing it separately could fall out of sync."],
        ],
      },
    ],
  },
  {
    id: "lab-observation",
    title: "Observation in Practice",
    session: "s5",
    intro: "Five builds on the Observation framework: who owns a model, who gets a binding, who only reads, how the environment shares one object, and how to move old ObservableObject code over.",
    projects: [
      {
        id: "lab-b-recipe-preview", title: "Recipe Editor with Live Preview", level: "Lab", minutes: 20,
        goal: "One @Observable Recipe owned with @State, edited by a child through @Bindable, and shown by two read-only children. Use Self._printChanges() to see which bodies re-run.",
        concepts: ["@Observable class", "@State to own a reference model", "@Bindable for bindings", "Plain let for read-only children", "Per-property tracking", "Self._printChanges()"],
        steps: [
          "Mark `Recipe` with `@Observable` and own it with `@State private var recipe = Recipe()`.",
          "Give `RecipeEditor` a `@Bindable var recipe` and bind a TextField to `$recipe.title` and a Stepper to `$recipe.servings`.",
          "Give `TitlePreview` and `ServingsPreview` a plain `let recipe: Recipe`.",
          "Before running, write down which bodies you expect to re-run when only servings changes.",
          "Run in the simulator with the console open and compare.",
        ],
        tests: [
          "Tapping + on the stepper logs RecipeEditor and ServingsPreview, but not TitlePreview.",
          "Typing in the title logs RecipeEditor and TitlePreview, but not ServingsPreview.",
          "RecipeScreen's body does not run again after the first render: it never reads title or servings.",
        ],
        files: [{ name: "RecipeScreen.swift", code: recipeStarter }],
        solution: [{ name: "RecipeScreen.swift", code: recipeSolution }],
        why: [
          ["Why can TitlePreview use a plain `let` and still update?", "Observation tracks which properties each body reads. Reading `recipe.title` through a `let` is enough to subscribe to it. A wrapper is only needed to own the object or make bindings."],
          ["Why does the editor need @Bindable?", "`$recipe.title` needs a binding. `@Bindable` is what gives an observable object the `$` projection."],
          ["What would change if Recipe were a struct held in @State?", "Any change would replace the whole value, so every view that received the recipe would be rebuilt, not just the ones that read the changed property."],
        ],
      },
      {
        id: "lab-b-reading-list", title: "Reading List Tracker", level: "Lab", minutes: 30,
        goal: "An @Observable store of @Observable books with a filter, an add field, swipe-to-delete that works through the filtered list, and @Bindable rows with a read toggle.",
        concepts: ["Nested @Observable objects", "Filtering a list", "onDelete with a filtered array", "@Bindable rows", "Navigation title from state"],
        steps: [
          "Implement `books(for:)` with a `switch` and `remove(_:)` with `removeAll { $0.id == book.id }`.",
          "In the view, compute `let visible = list.books(for: filter)` once at the top of body.",
          "Add the segmented picker, the add row, and `ForEach(visible)` of `BookRow`.",
          "In `.onDelete`, turn offsets into books with `offsets.map { visible[$0] }` and remove each by id.",
          "Make `BookRow` a `@Bindable` view with `Toggle(isOn: $book.isRead)`.",
        ],
        tests: [
          "Filter to Unread, swipe-delete the second row: that exact book disappears from All too, and no other book is lost.",
          "Tick a book as read while on Unread: it leaves the list and the title count drops by one.",
          "Add a book: it appears under All and Unread and the count goes up.",
        ],
        files: [{ name: "ReadingListView.swift", code: readingStarter }],
        solution: [{ name: "ReadingListView.swift", code: readingSolution }],
        why: [
          ["What goes wrong with `list.books.remove(atOffsets: offsets)` while filtered?", "The offsets are positions in the filtered array. Using them on the full array deletes whichever book happens to be at that position there, often the wrong one."],
          ["Why does ticking a row update the count even though the row changes `book`, not `list`?", "The body read `isRead` on each book while filtering, so Observation tracks those properties and re-runs the body when one changes."],
        ],
      },
      {
        id: "lab-b-theme-env", title: "Theme Settings via Environment", level: "Lab", minutes: 25,
        goal: "Create one AppSettings object in the App, inject it with .environment, read it in two tabs, and edit it in a Form through a local @Bindable.",
        concepts: ["@State in App", ".environment(object)", "@Environment(Type.self)", "Local @Bindable inside body", "Previews need the environment too"],
        steps: [
          "Own `AppSettings` with `@State` in the App and inject it with `.environment(settings)`.",
          "Read it in RootTabs (for `.tint`), HomeTab and SettingsTab with `@Environment(AppSettings.self)`.",
          "In SettingsTab write `@Bindable var settings = settings` as the first line of body, then bind the Form controls.",
          "Fix the preview so it injects `AppSettings()`.",
        ],
        tests: [
          "Change the accent in Settings: the tab bar tint and the Home icon both change.",
          "Toggle Large text and switch tabs: the greeting is bigger.",
          "Remove `.environment(AppSettings())` from the preview: it crashes with a message about no Observable object of type AppSettings. Explain why.",
          "Move `.navigationTitle(\"Settings\")` outside the NavigationStack: the title disappears.",
        ],
        files: [{ name: "ThemeDemo.swift", code: themeStarter }],
        solution: [{ name: "ThemeDemo.swift", code: themeSolution }],
        why: [
          ["Why does a missing `.environment` crash instead of giving a default?", "`@Environment(AppSettings.self)` (non-optional) promises the object is there. SwiftUI has no way to make one, so it stops. Declaring it as `AppSettings?` would give nil instead."],
          ["Why make the @Bindable copy inside body?", "`@Environment` gives a plain reference without `$`. A local `@Bindable` wraps that same object so you can make bindings. It isn't a copy of the data."],
          ["Why is the settings object created with @State in the App, not as a `let`?", "@State keeps the same instance for the life of the scene. A plain property could be recreated, losing the user's choices."],
        ],
      },
      {
        id: "lab-b-bug-hunt-observation", title: "Bug Hunt: Observation", level: "Lab", minutes: 20,
        goal: "The file below mixes Observation mistakes. Find the five labelled defects, write what is wrong and how you know (compiler error or wrong behaviour), then fix the file.",
        concepts: ["@Observable works only on classes", "@StateObject vs @State", "$ needs @Bindable", "Never create a model with let inside a view", "@ObservationIgnored"],
        steps: [
          "Read the starter and make a table: label, what's wrong, fix, how you know.",
          "Try to build. Note which defects are compiler errors and which compile but misbehave.",
          "Fix them one at a time and rebuild after each.",
          "Compare with the key, then with the fixed file.",
        ],
        tests: [
          "The fixed file builds with no warnings about Observation.",
          "Tapping +3 updates the score and the history strip shows the same numbers.",
          "Editing the team name changes the large title.",
          "Your table matches the key for all five labels.",
        ],
        files: [{ name: "MatchScreen.swift", code: bugObsStarter }],
        solution: [{ name: "MatchScreen.swift", code: bugObsSolution }],
        bugs: [
          ["A", "`@Observable` is applied to a struct. The macro only works on classes, so this is a compiler error. Structs are values and can't be shared and observed by reference.", "Make it `final class Scoreboard` and drop `mutating` from `score(_:)`."],
          ["B", "`@StateObject` requires an `ObservableObject`. An `@Observable` class doesn't conform, so this doesn't compile.", "Use `@State private var board = Scoreboard()`."],
          ["C", "`$board.team` needs a binding, but a plain `var` property has no `$` projection. Compiler error.", "Declare it `@Bindable var board: Scoreboard`."],
          ["D", "`let board = Scoreboard()` creates a new, separate scoreboard each time the view is created. It compiles, but the strip never shows the real history.", "Pass the shared object in: `let board: Scoreboard` and `HistoryStrip(board: board)`."],
          ["E", "A private cache is tracked like every other property, so writing to it would redraw views that read it. It compiles, but causes needless updates.", "Mark it `@ObservationIgnored`."],
        ],
        why: [
          ["Which of the five bugs would you only catch by running the app?", "D and E. Both compile; D shows stale data and E causes extra redraws."],
          ["Why was `mutating` a hint for bug A?", "`mutating` only exists on value types. A shared observable model is a class, where methods can change properties directly."],
        ],
      },
      {
        id: "lab-b-migrate-wallet", title: "Migrate the Wallet", level: "Lab", minutes: 25,
        goal: "The starter is a working pre-iOS 17 app using ObservableObject, @Published, @StateObject, @EnvironmentObject and @ObservedObject. Convert it to Observation with six changes and keep the behaviour identical.",
        concepts: ["ObservableObject to @Observable", "@StateObject to @State", "environmentObject to environment", "@EnvironmentObject to @Environment(Type.self)", "@ObservedObject to @Bindable"],
        steps: [
          "Run the starter and note what each screen does.",
          "Change 1: replace `ObservableObject` and every `@Published` with `@Observable` on the class (add `import Observation`).",
          "Changes 2 to 6 are marked with comments: work through them in order.",
          "Build after each change; read any error before moving on.",
        ],
        tests: [
          "Checklist: @Observable, no @Published, @State in App, `.environment(wallet)`, `@Environment(Wallet.self)`, `@Bindable` in LimitEditor. All six are done.",
          "Pay 50 adds a row and the section header total goes up.",
          "The limit stepper changes the header.",
          "The preview runs (it must inject with `.environment`).",
        ],
        files: [{ name: "WalletApp.swift", code: walletOld }],
        solution: [{ name: "WalletApp.swift", code: walletNew }],
        why: [
          ["Why does LimitEditor become @Bindable and not just `let`?", "It uses `$wallet.limit`. It only needs a wrapper because it makes a binding; read-only views can use `let`."],
          ["What practical difference does the migration make to redraws?", "With ObservableObject any @Published change notifies every observing view. With @Observable a view only updates when a property its body read changes."],
        ],
      },
    ],
  },
  {
    id: "lab-navigation",
    title: "Navigation and Tabs",
    session: "s6",
    intro: "Six builds covering NavigationStack from the simplest link to typed paths and NavigationPath, then TabView shells with badges, sheets and a page-style pager.",
    projects: [
      {
        id: "lab-b-planet-guide", title: "Planet Guide", level: "Lab", minutes: 20,
        goal: "Build the same list-to-detail app twice: first with NavigationLink(destination:), then with NavigationLink(value:) and navigationDestination(for:). Compare when the detail views are built.",
        concepts: ["NavigationStack", "NavigationLink(destination:)", "NavigationLink(value:)", "navigationDestination(for:)", "Hashable models", "Inline titles"],
        steps: [
          "Add Planet.swift and PlanetViews.swift.",
          "Finish PlanetDetail with a Form, LabeledContent rows and `.navigationBarTitleDisplayMode(.inline)`.",
          "Finish PlanetGuideV1 with destination links.",
          "Finish PlanetGuideV2 with value links and one `navigationDestination(for: Planet.self)`.",
          "Run each version with the console open.",
        ],
        tests: [
          "Both versions push the right planet with an inline title.",
          "Watch the `Building detail for…` log in each version. Note when it prints, and how often, before you tap anything.",
          "In V2, delete the `navigationDestination`: the rows still look tappable but nothing is pushed (Xcode logs a warning about a missing destination).",
        ],
        files: [
          { name: "Planet.swift", code: planetModel },
          { name: "PlanetViews.swift", code: planetViewsStarter },
        ],
        solution: [
          { name: "Planet.swift", code: planetModel },
          { name: "PlanetViews.swift", code: planetViews },
        ],
        why: [
          ["What is the main difference between the two link styles?", "A destination link holds a ready-made view for each row. A value link holds only data, and one place in the stack decides how to turn that data into a screen."],
          ["Why does Planet need Hashable for V2 but not for V1?", "Value-based navigation stores values in the stack's path and matches them to destinations by type, which requires Hashable."],
        ],
      },
      {
        id: "lab-b-dept-faculty", title: "Department → Faculty → Profile", level: "Lab", minutes: 20,
        goal: "A two-level drill-down where the root registers both destinations: departments push a faculty list, and faculty push a profile.",
        concepts: ["Multiple navigationDestination modifiers", "Two Hashable types", "Where destinations are registered"],
        steps: [
          "Make the department rows `NavigationLink(dept.name, value: dept)`.",
          "On the root List register `navigationDestination(for: Department.self)` and `(for: Faculty.self)`.",
          "Build FacultyListView with value links and ProfileView with LabeledContent rows.",
        ],
        tests: [
          "Root → Computer Science → Prof. Iyer shows Compilers, CS-210.",
          "Back twice returns to Departments.",
          "Move the `Faculty.self` destination onto FacultyListView's List. It still works, because that view is in the stack when you tap. Explain why keeping all destinations on the root is easier to follow.",
        ],
        files: [{ name: "DirectoryView.swift", code: deptStarter }],
        solution: [{ name: "DirectoryView.swift", code: deptSolution }],
        why: [
          ["How does the stack know which destination to use?", "It matches the type of the pushed value against the registered `for:` types."],
          ["Why not put a `navigationDestination` inside each List row?", "Destinations are meant to be registered once on a view in the stack, not repeated per row. Repeating them in a lazy container gives warnings and unreliable behaviour."],
        ],
      },
      {
        id: "lab-b-ticket-wizard", title: "Ticket Booking Wizard", level: "Lab", minutes: 30,
        goal: "A multi-step flow driven by a typed path of enum steps. Child screens receive the path as a @Binding and push the next step; the final screen hides the back button and returns to the start in one tap.",
        concepts: ["NavigationStack(path:)", "Enum route type", "@Binding to the path", "navigationBarBackButtonHidden", "Pop to root with removeAll()"],
        steps: [
          "Make the root a Form for seats. Next appends `.passenger`.",
          "Add one `navigationDestination(for: BookingStep.self)` with a `switch` over the step.",
          "Each step view takes `@Binding var path` and appends the next step.",
          "DoneStep hides the back button and calls `path.removeAll()`.",
        ],
        tests: [
          "Seats → Passenger → Payment → Done works; the total equals seats × 250.",
          "Back buttons appear on Passenger and Payment but not on Done.",
          "Book another returns to Choose seats in a single tap, with the seat count kept.",
          "Continue is disabled while the name is empty.",
        ],
        files: [{ name: "BookingWizard.swift", code: ticketStarter }],
        solution: [{ name: "BookingWizard.swift", code: ticketSolution }],
        why: [
          ["Why pass the path as a @Binding rather than a copy?", "The children change the path (append, remove). A copy would change only their own value and the stack would never move."],
          ["What does `path.removeAll()` do that the back button can't?", "It removes every pushed step at once, going straight to the root."],
          ["Why is hiding the back button important on Done?", "Going back to Payment after paying would let the user pay twice. The flow should only go forward or restart."],
        ],
      },
      {
        id: "lab-b-museum-path", title: "Museum Explorer", level: "Lab", minutes: 30,
        goal: "Navigate between three different types (Gallery, Artwork, Artist) with one NavigationPath. Show the current depth and give every pushed screen a Home button.",
        concepts: ["NavigationPath for mixed types", "Several navigationDestination types", "path.count", "removeLast(_:)", "ToolbarContent", "safeAreaInset"],
        steps: [
          "Add Museum.swift (the data) and MuseumExplorer.swift.",
          "Register a destination for each of the three types on the root List.",
          "Write a `homeButton` property returning `some ToolbarContent` and attach it in each destination.",
          "Add a bottom `safeAreaInset` that shows `path.count`.",
          "Build GalleryView, ArtworkView and ArtistView so you can go Artist → Artwork → Artist again.",
        ],
        tests: [
          "Depth reads 0, 1, 2, 3 as you go Gallery → Artwork → Artist.",
          "Home from depth 3 returns to the root and depth reads 0.",
          "Going Artist → Artwork → Artist keeps increasing the depth (the same type can appear twice in the path).",
        ],
        files: [
          { name: "Museum.swift", code: museumModel },
          { name: "MuseumExplorer.swift", code: museumStarter },
        ],
        solution: [
          { name: "Museum.swift", code: museumModel },
          { name: "MuseumExplorer.swift", code: museumSolution },
        ],
        why: [
          ["Why NavigationPath instead of `[Artwork]`?", "The stack holds three different types. An array can only hold one; NavigationPath erases the type and holds any Hashable value."],
          ["Why `removeLast(path.count)` and not `path = NavigationPath()`?", "Both pop to root. removeLast is explicit about what it does; replacing the path also works. Pick one and be consistent."],
        ],
      },
      {
        id: "lab-b-campus-shell", title: "Campus App Shell", level: "Lab", minutes: 25,
        goal: "A three-tab app with a text badge, a profile sheet opened from a toolbar button and closed with dismiss, and a page-style onboarding pager shown as a full-screen cover.",
        concepts: ["TabView with .tabItem", ".badge(String)", "sheet + @Environment(\\.dismiss)", "confirmationAction toolbar placement", ".tabViewStyle(.page)", "fullScreenCover"],
        steps: [
          "Build the three tabs. Each tab that shows a title wraps its content in its own NavigationStack.",
          "Add `.badge(\"New\")` to the Events tab.",
          "In HomeTab, add a toolbar button that opens ProfileSheet; the sheet has its own NavigationStack and a Done button that calls `dismiss()`.",
          "Build OnboardingPager with `.tabViewStyle(.page)` and `.indexViewStyle(.page(backgroundDisplayMode: .always))`.",
          "Present it with `fullScreenCover`; Get started on the last page closes it.",
        ],
        tests: [
          "On launch the pager shows, with dots that follow your swipes.",
          "Get started appears only on the last page and closes the pager.",
          "The Events tab shows a New badge.",
          "Profile opens as a sheet; Done closes it; swiping down also closes it.",
        ],
        files: [{ name: "CampusShell.swift", code: shellStarter }],
        solution: [{ name: "CampusShell.swift", code: shellSolution }],
        why: [
          ["Why does the sheet need its own NavigationStack?", "A sheet is a separate presentation. The Home tab's stack doesn't extend into it, so the title and toolbar need a new stack."],
          ["Why pass `finish` as a closure to the pager?", "The pager doesn't need to know how it was presented. The parent decides what finishing means (here, setting `showOnboarding` to false)."],
        ],
      },
      {
        id: "lab-b-assignment-tabs", title: "Assignment Tracker Tabs", level: "Lab", minutes: 30,
        goal: "A tabbed tracker where each tab has its own NavigationStack, the Tasks badge shows the remaining count, deletes update the badge, and a pushed detail screen survives switching tabs.",
        concepts: ["NavigationStack per tab", ".badge(Int)", "Computed property on an @Observable model", "Navigating by id", "Bindings into an array element", "ContentUnavailableView"],
        steps: [
          "Add `remaining` as a computed property on Tracker.",
          "Give the Tasks tab `.badge(tracker.remaining)`.",
          "Push `item.id` values and look the item up in AssignmentDetail, binding to `$tracker.items[index]`.",
          "Show ContentUnavailableView if the item no longer exists.",
          "Add a Summary tab with counts.",
        ],
        tests: [
          "The badge starts at 2. Swipe-delete an unfinished item: it shows 1.",
          "Open an assignment, mark it Done: the badge drops before you go back.",
          "Open a detail, switch to Summary and back: the detail is still showing.",
          "Mark every item done: the badge disappears.",
        ],
        files: [{ name: "TrackerTabs.swift", code: trackerStarter }],
        solution: [{ name: "TrackerTabs.swift", code: trackerSolution }],
        why: [
          ["Why push the id instead of the Assignment itself?", "A pushed struct is a copy. Editing it wouldn't change the list. Pushing the id lets the detail find and bind to the real element."],
          ["Why does the pushed screen survive a tab switch?", "TabView keeps each tab's view, including its NavigationStack and path, alive while you're on another tab."],
        ],
      },
    ],
  },
  {
    id: "lab-charts",
    title: "Swift Charts",
    session: "s8",
    intro: "Five chart builds: fix a broken file, bars and pies, multi-series lines, stacked vs grouped bars, and touch selection with a rule mark. All need `import Charts` and iOS 17.",
    projects: [
      {
        id: "lab-b-broken-chart", title: "Fix the Broken Chart File", level: "Lab", minutes: 15,
        goal: "This canteen bar chart has five compile errors. Find each one, write down what the compiler says, fix it, and get the chart to render.",
        concepts: ["Reading compiler errors", "Declarations on one line", "Type and value name clash", "PlottableValue.value(_:_:)", "foregroundStyle(by:)"],
        steps: [
          "Paste the starter into a new SwiftUI file in an iOS 17 project.",
          "Build. Fix the first error only, then build again: one error can hide others.",
          "For each label write: the compiler message (in your own words), the cause, the fix.",
          "When it builds, check the preview.",
        ],
        tests: [
          "The file builds and the preview shows four coloured bars with a legend.",
          "Maggi is the tallest bar (58).",
          "Your notes have an entry for each of A to E.",
        ],
        files: [{ name: "CanteenChart.swift", code: brokenChart }],
        solution: [{ name: "CanteenChart.swift", code: fixedChart }],
        bugs: [
          ["A", "Two declarations on one line with no separator. The compiler says consecutive declarations must be separated by `;`.", "Put `var item: String` on its own line."],
          ["B", "The constant `Sale` has the same name as the type `Sale`, so it's an invalid redeclaration, and later uses of `Sale` are ambiguous.", "Rename the data to a lowercase name such as `todaysSales` and use it in `Chart(todaysSales)`."],
          ["C", "`let caption: String =` has no value after `=`. The compiler expects an expression.", "Give it a value, e.g. `= \"Plates sold today\"`."],
          ["D", "`.value(label:_:)` doesn't exist. The label parameter has no argument label, so the compiler reports an extraneous argument label.", "Write `.value(\"Item\", sale.item)`."],
          ["E", "`foregroundStyle(by:)` takes a plottable value, not a String.", "Write `.foregroundStyle(by: .value(\"Item\", sale.item))`."],
        ],
        why: [
          ["Why fix one error and rebuild instead of fixing all at once?", "A syntax error early in a file can confuse the parser so later messages are wrong or missing. Fixing in order gives honest messages."],
          ["Why do Swift naming conventions (types UpperCamelCase, values lowerCamelCase) prevent bug B?", "If you follow them, a type and a value can never share a name."],
        ],
      },
      {
        id: "lab-b-mess-spending", title: "Hostel Mess Spending", level: "Lab", minutes: 25,
        goal: "Chart a month of mess spending as bars from tuple data (with an explicit id), then convert to an Identifiable struct and draw a pie and a donut with SectorMark.",
        concepts: ["Chart(_:id:) with tuples", "Identifiable struct", "BarMark", "SectorMark (iOS 17)", "innerRadius and angularInset", "foregroundStyle(by:)"],
        steps: [
          "Draw the bar chart with `Chart(monthlySpend, id: \\.0)`.",
          "Create `MealSpend: Identifiable` and map the tuples into it.",
          "Draw the pie with `SectorMark(angle:)` coloured by category.",
          "Add `innerRadius: .ratio(0.6)` when `donut` is true and `angularInset: 1.5` for gaps.",
        ],
        tests: [
          "Bars and slices show the same four categories; Lunch is the largest in both.",
          "The donut preview has a hole; the pie preview doesn't.",
          "The total reads ₹8850.",
          "Remove `id: \\.0` from the bar chart: it no longer compiles. Explain why.",
        ],
        files: [{ name: "MessCharts.swift", code: messStarter }],
        solution: [{ name: "MessCharts.swift", code: messSolution }],
        why: [
          ["Why do tuples need an explicit id?", "Chart (like ForEach) has to tell elements apart. Tuples can't conform to Identifiable, so you give it a key path to something unique, here the category name."],
          ["When is a pie chart a poor choice?", "When there are many slices or values are close: people compare lengths far better than angles. Bars are usually clearer."],
        ],
      },
      {
        id: "lab-b-two-city-rain", title: "Two-City Rainfall", level: "Lab", minutes: 20,
        goal: "A multi-series line chart: monsoon rainfall in two cities, one coloured line per city with a point on each month.",
        concepts: ["LineMark", "PointMark overlay", "Series from foregroundStyle(by:)", "Automatic legend", "chartYAxisLabel"],
        steps: [
          "Add a LineMark with month on x and mm on y.",
          "Colour it with `.foregroundStyle(by: .value(\"City\", r.city))`. This also splits the data into one line per city.",
          "Add a PointMark with the same x, y and colour.",
          "Add a y-axis label.",
        ],
        tests: [
          "The legend shows Dehradun and Jaipur.",
          "There are exactly two lines, not one line zig-zagging between cities.",
          "Remove `foregroundStyle(by:)` from the LineMark only: one line now jumps between the cities. Explain why.",
        ],
        files: [{ name: "RainfallChart.swift", code: rainStarter }],
        solution: [{ name: "RainfallChart.swift", code: rainSolution }],
        why: [
          ["How does Charts know to draw two lines?", "`foregroundStyle(by:)` groups marks into series by the value given; each series gets its own line and colour."],
          ["Why is a line chart a sensible choice here?", "The x-axis is ordered time (months), and the question is how rainfall rises and falls across them."],
        ],
      },
      {
        id: "lab-b-attendance-bars", title: "Attendance by Section", level: "Lab", minutes: 20,
        goal: "Show daily attendance for two sections and switch between stacked and grouped bars with a segmented picker, using an `if` inside the chart builder.",
        concepts: ["Stacked BarMark (default)", "position(by:) for grouped bars", "if/else in a chart builder", "Animated picker binding"],
        steps: [
          "Add a segmented picker bound to `$layout.animation()`.",
          "Inside `Chart(attendance)`, use `if layout == .grouped` to add `.position(by: .value(\"Section\", row.section))`.",
          "Show the week's total below the chart.",
        ],
        tests: [
          "Stacked: one bar per day, split into A and B.",
          "Grouped: two bars side by side per day.",
          "The total (294) is the same in both modes, and the Mon stack height equals Mon A + Mon B.",
        ],
        files: [{ name: "AttendanceChart.swift", code: attendanceStarter }],
        solution: [{ name: "AttendanceChart.swift", code: attendanceSolution }],
        why: [
          ["Which layout answers \"which day had more students overall?\" and which answers \"which section did better on Wednesday?\"", "Stacked shows daily totals best; grouped makes comparing sections on the same day easier."],
          ["Why does `if` work inside `Chart { }`?", "The chart content builder is a result builder that supports `if`/`else`, just like a view builder."],
        ],
      },
      {
        id: "lab-b-step-explorer", title: "Step Count Explorer", level: "Lab", minutes: 25,
        goal: "Let the user drag across a two-week step chart. Selecting a day draws a RuleMark with an annotation and fills a label above the chart; letting go clears it.",
        concepts: ["chartXSelection(value:) (iOS 17)", "Optional selection state", "RuleMark", "annotation(position:)", "if let in a chart builder"],
        steps: [
          "Add `@State private var selectedDay: Int?` and attach `.chartXSelection(value: $selectedDay)`.",
          "Write a `selected` computed property that finds the matching DaySteps.",
          "Inside the chart, `if let selected`, add a RuleMark at that day with a `.top` annotation.",
          "Dim the other bars while a day is selected.",
          "Show the selected value, or a hint, above the chart.",
        ],
        tests: [
          "Touch and drag: the rule and the label follow your finger.",
          "Let go: the rule and the annotation disappear and the hint returns.",
          "The label's number matches the annotation and the bar height.",
        ],
        files: [{ name: "StepExplorer.swift", code: stepsStarter }],
        solution: [{ name: "StepExplorer.swift", code: stepsSolution }],
        why: [
          ["Why is the selection an optional `Int?`?", "There may be no selection. Charts sets it to nil when the touch ends, and the type must match the x values (Int here)."],
          ["Why look the entry up again instead of storing it?", "The chart only reports an x value. Looking it up keeps one source of truth: the data array."],
        ],
      },
    ],
  },
];
