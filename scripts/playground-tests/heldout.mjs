import { runSwift } from "./runtime.js";
const T = [];
const t = (name, src, out) => T.push({ name, src, out });

t("class hierarchy with super.init and convenience", `
class Vehicle {
    var wheels: Int
    var name: String
    init(name: String, wheels: Int) {
        self.name = name
        self.wheels = wheels
    }
    convenience init() { self.init(name: "Generic", wheels: 4) }
    var info: String { "\\(name) has \\(wheels) wheels" }
}
class Bike: Vehicle {
    var hasBell: Bool
    init(hasBell: Bool) {
        self.hasBell = hasBell
        super.init(name: "Bike", wheels: 2)
    }
    override var info: String { super.info + (hasBell ? " and a bell" : "") }
}
print(Vehicle().info)
print(Bike(hasBell: true).info)
`, "Generic has 4 wheels\nBike has 2 wheels and a bell\n");

t("Comparable + CustomStringConvertible", `
struct Version: Comparable, CustomStringConvertible {
    let major: Int, minor: Int
    static func < (a: Version, b: Version) -> Bool {
        (a.major, a.minor) < (b.major, b.minor)
    }
    var description: String { "v\\(major).\\(minor)" }
}
let vs = [Version(major: 2, minor: 1), Version(major: 1, minor: 9), Version(major: 2, minor: 0)]
print(vs.sorted())
print(vs.max()!, Version(major: 1, minor: 0) < Version(major: 1, minor: 1))
`, "[v1.9, v2.0, v2.1]\nv2.1 true\n");

t("stack with while let, defer order", `
var stack = [1, 2, 3]
while let top = stack.popLast() { print(top, terminator: " ") }
print()
func work() {
    defer { print("cleanup 1") }
    defer { print("cleanup 2") }
    print("working")
}
work()
`, "3 2 1 \nworking\ncleanup 2\ncleanup 1\n");

t("reduce(into:), compactMap, zip, flatMap", `
let words = ["apple", "avocado", "banana", "blueberry", "cherry"]
let grouped = words.reduce(into: [Character: [String]]()) { result, w in
    result[w.first!, default: []].append(w)
}
print(grouped["b"]!)
print(["1", "x", "3"].compactMap { Int($0) })
for (n, w) in zip([1, 2], ["one", "two", "three"]) { print(n, w) }
print([[1, 2], [3]].flatMap { $0 })
`, "[\"banana\", \"blueberry\"]\n[1, 3]\n1 one\n2 two\n[1, 2, 3]\n");

t("optional chaining through classes", `
class Address { var city = "Dehradun" }
class Person { var address: Address? }
let p = Person()
print(p.address?.city ?? "unknown")
p.address = Address()
print(p.address?.city ?? "unknown")
p.address?.city = "Delhi"
print(p.address!.city)
`, "unknown\nDehradun\nDelhi\n");

t("enum with mutating method and Int raw values", `
enum Light: Int {
    case red = 1, yellow, green
    mutating func next() {
        switch self {
        case .red: self = .green
        case .green: self = .yellow
        case .yellow: self = .red
        }
    }
}
var l = Light.red
l.next()
print(l, l.rawValue)
l.next(); l.next()
print(l)
`, "green 3\nred\n");

t("nested types and static factory", `
struct Game {
    enum Level { case easy, hard }
    struct Player { var name: String; var score = 0 }
    var level: Level
    var players: [Player] = []
    static func quick() -> Game { Game(level: .easy) }
    mutating func add(_ name: String) { players.append(Player(name: name)) }
}
var g = Game.quick()
g.add("A"); g.add("B")
g.players[1].score += 10
print(g.level, g.players.map { $0.score })
`, "easy [0, 10]\n");

t("closures stored in properties and escaping", `
class Button {
    var onTap: (() -> Void)?
    func tap() { onTap?() }
}
var log: [String] = []
let b = Button()
b.tap()
b.onTap = { log.append("tapped") }
b.tap(); b.tap()
print(log)
var handlers: [(Int) -> Int] = []
handlers.append { $0 + 1 }
handlers.append { x in x * 10 }
print(handlers.map { $0(5) })
`, "[\"tapped\", \"tapped\"]\n[6, 50]\n");

t("lazy var and computed setter", `
struct Temp {
    var celsius = 0.0
    var fahrenheit: Double {
        get { celsius * 9 / 5 + 32 }
        set { celsius = (newValue - 32) * 5 / 9 }
    }
}
var t = Temp()
t.fahrenheit = 212
print(t.celsius, t.fahrenheit)
class Report {
    lazy var text: String = { print("building"); return "done" }()
}
let r = Report()
print("before")
print(r.text)
print(r.text)
`, "100.0 212.0\nbefore\nbuilding\ndone\ndone\n");

t("string indices", `
let s = "Swift"
let i = s.index(s.startIndex, offsetBy: 2)
print(s[i], s[s.startIndex..<i], s.prefix(3), s.suffix(2))
if let idx = s.firstIndex(of: "f") { print(s[idx...]) }
`, "i Sw Swi ft\nft\n");

t("type checks and Any", `
let things: [Any] = [1, "two", 3.0, true]
for x in things {
    switch x {
    case let n as Int: print("Int \\(n)")
    case let s as String: print("String \\(s)")
    case is Double: print("a Double")
    default: print("something else")
    }
}
`, "Int 1\nString two\na Double\nsomething else\n");

t("inout arrays and sorting algorithm", `
func bubbleSort(_ a: inout [Int]) {
    for i in 0..<a.count {
        for j in 0..<(a.count - i - 1) where a[j] > a[j + 1] {
            a.swapAt(j, j + 1)
        }
    }
}
var arr = [5, 2, 9, 1, 5, 6]
bubbleSort(&arr)
print(arr)
func binarySearch(_ a: [Int], _ target: Int) -> Int? {
    var lo = 0, hi = a.count - 1
    while lo <= hi {
        let mid = (lo + hi) / 2
        if a[mid] == target { return mid }
        if a[mid] < target { lo = mid + 1 } else { hi = mid - 1 }
    }
    return nil
}
print(binarySearch(arr, 6) ?? -1, binarySearch(arr, 7) ?? -1)
`, "[1, 2, 5, 5, 6, 9]\n4 -1\n");

t("Result type", `
enum NetErr: Error { case offline }
func fetch(_ ok: Bool) -> Result<String, NetErr> { ok ? .success("data") : .failure(.offline) }
switch fetch(false) {
case .success(let s): print(s)
case .failure(let e): print("failed:", e)
}
print((try? fetch(true).get()) ?? "none")
`, "failed: offline\ndata\n");

t("print formatting of doubles and collections", `
print(0.1 + 0.2, 1.0, 2.5e-5, 1e16, 100.0 / 3)
print([1.5, 2], ["a": [1]], [Int](), [String: Int]())
let o: Int? = 4
print(o as Any, [o, nil])
`, "0.30000000000000004 1.0 2.5e-05 1e+16 33.333333333333336\n[1.5, 2.0] [\"a\": [1]] [] [:]\nOptional(4) [Optional(4), nil]\n");

t("raw strings", String.raw`
let n = 3
print(#"a\nb "quoted" \#(n)"#)
print(##"one "# inside"##)
let block = #"""
    path: C:\temp
    count: \#(n + 1)
    """#
print(block)
`, 'a\\nb "quoted" 3\none "# inside\npath: C:\\temp\ncount: 4\n');

t("Codable with JSONDecoder and JSONEncoder", String.raw`
struct Book: Codable {
    let title: String
    var pages: Int
    var tags: [String]
    var rating: Double?
    enum CodingKeys: String, CodingKey { case title, pages = "page_count", tags, rating }
}
let json = #"{"title": "Swift", "page_count": 300, "tags": ["ios", "ui/ux"]}"#
let book = try JSONDecoder().decode(Book.self, from: Data(json.utf8))
print(book.title, book.pages, book.tags, book.rating as Any)
let many = try JSONDecoder().decode([Book].self, from: Data(#"[{"title": "A", "page_count": 1, "tags": []}]"#.utf8))
print(many.count, many[0].title)
let encoder = JSONEncoder()
encoder.outputFormatting = .sortedKeys
let data = try encoder.encode(book)
print(data)
print(String(data: data, encoding: .utf8)!)
let bad = try? JSONDecoder().decode(Book.self, from: Data("{}".utf8))
print(bad == nil)
`, 'Swift 300 ["ios", "ui/ux"] nil\n1 A\n58 bytes\n{"page_count":300,"tags":["ios","ui\\/ux"],"title":"Swift"}\ntrue\n');

t("async let", String.raw`
func double(_ n: Int) async -> Int { n * 2 }
func total() async -> Int {
    async let a = double(2)
    async let b = double(5)
    return await a + b
}
print(await total())
`, "14\n");

t("custom subscripts", String.raw`
struct Grid {
    var cells = [0, 0, 0, 0]
    subscript(i: Int) -> Int {
        get { cells[i] }
        set { cells[i] = newValue }
    }
    subscript(row r: Int, col c: Int) -> Int { r * 10 + c }
}
var g = Grid()
g[2] = 7
g[3] += 1
print(g[2], g.cells, g[row: 1, col: 2])
`, "7 [0, 0, 7, 1] 12\n");

t("String(format:) rounds ties to even", String.raw`
import Foundation
print(String(format: "%.1f %.0f %.0f %.2f %05.1f", 2.25, 0.5, 1.5, 1.005, 3.14159))
`, "2.2 0 2 1.00 003.1\n");

t("labelled break and continue", String.raw`
var found = ""
outer: for i in 1...4 {
    for j in 1...4 {
        if j > i { continue outer }
        if i * j == 6 { found = "\(i)x\(j)"; break outer }
    }
}
var n = 0
loop: while true { n += 1; switch n { case 3: break loop; default: continue loop } }
print(found, n)
`, "3x2 3\n");

t("LocalizedError's errorDescription is the localizedDescription", String.raw`
import Foundation
enum Failure: LocalizedError {
    case offline, server(Int)
    var errorDescription: String? {
        switch self {
        case .offline: return "No connection"
        case .server(let c): return "Server error \(c)"
        }
    }
}
do { throw Failure.server(503) } catch { print(error.localizedDescription) }
print(Failure.offline.localizedDescription)
`, "Server error 503\nNo connection\n");

t("capture lists copy the value; a leading .pi takes its type from the other side", String.raw`
var n = 1
let f = { [n] in "captured \(n)" }
let g = { [m = n * 10] in m }
n = 5
print(f(), n, g())
let r = 2.0
print(.pi * r * r > 12)
`, "captured 1 5 10\ntrue\n");

t("a custom property wrapper clamps through init, assignment and copies; value[keyPath:]", String.raw`
@propertyWrapper
struct Clamped {
    private var value: Int
    let range: ClosedRange<Int>
    init(wrappedValue: Int, _ range: ClosedRange<Int>) {
        self.range = range
        value = min(max(wrappedValue, range.lowerBound), range.upperBound)
    }
    var wrappedValue: Int {
        get { value }
        set { value = min(max(newValue, range.lowerBound), range.upperBound) }
    }
}
struct Volume { @Clamped(0...10) var level = 50 }
var a = Volume()
print(a.level)
a.level = -3
var b = a
b.level = 7
print(a.level, b.level)
struct P { let name: String }
let kp = \P.name
print(P(name: "Ann")[keyPath: kp])
`, "10\n0 7\nAnn\n");

t("a property wrapper's _name and $name (projectedValue)", String.raw`
@propertyWrapper
struct Logged {
    private(set) var history: [Int] = []
    private var value: Int
    init(wrappedValue: Int) { value = wrappedValue }
    var wrappedValue: Int { get { value } set { history.append(newValue); value = newValue } }
    var projectedValue: [Int] { history }
}
struct Score {
    @Logged var points = 0
    func report() -> String { "\(points) after \(_points.projectedValue.count) changes, \($points)" }
}
var s = Score()
s.points = 3
s.points = 8
print(s.report())
print(s.$points.count)
`, "8 after 2 changes, [3, 8]\n2\n");

t("if and switch as expressions", String.raw`
let n = 7
let size = if n > 10 { "big" } else if n > 5 { "medium" } else { "small" }
let word: String = switch n % 3 {
case 0: "fizz"
case 1: "one"
default: "other"
}
func grade(_ s: Int) -> String { if s >= 50 { "pass" } else { "fail" } }
print(size, word, grade(70))
`, "medium one pass\n");

// PG_DUMP=<dir>: write the programs and expected output as files, to check them with the real Swift compiler
if (process.env.PG_DUMP) {
  const { writeFileSync, mkdirSync } = await import("node:fs");
  mkdirSync(process.env.PG_DUMP, { recursive: true });
  T.forEach((c, i) => { if (c.out === null) return; const n = `ho${String(i).padStart(2, "0")}`; writeFileSync(`${process.env.PG_DUMP}/${n}.swift`, c.src); writeFileSync(`${process.env.PG_DUMP}/${n}.out`, c.out); writeFileSync(`${process.env.PG_DUMP}/${n}.name`, c.name); });
  process.exit(0);
}
let pass = 0;
for (const c of T) {
  const r = runSwift(c.src, { timeLimit: 3000 });
  const got = r.output.map((o) => o.text).join("");
  const ok = !r.error && got === c.out;
  if (ok) pass++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${c.name}`);
  if (!ok) console.log("   error:", r.error && `${r.error.message} (line ${r.error.line})`, "\n   got:  ", JSON.stringify(got), "\n   want: ", JSON.stringify(c.out));
}
console.log(`\n${pass}/${T.length} held-out passed`);
