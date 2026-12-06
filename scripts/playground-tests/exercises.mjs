// Intro-course Swift exercises with the output real Swift prints. Success bar for the Playground.
import { runSwift } from "./runtime.js";

const T = [];
const t = (name, src, out) => T.push({ name, src, out });

t("variables and interpolation", `
let name = "Asha"
var age = 19
age += 1
print("Hello, \\(name)! Next year you'll be \\(age + 1).")
`, "Hello, Asha! Next year you'll be 21.\n");

t("Int vs Double division", `
let a = 7 / 2
let b = 7.0 / 2
let c = Double(7) / 2
print(a, b, c)
print(7 % 3, -7 % 3)
`, "3 3.5 3.5\n1 -1\n");

t("if / else if / else", `
func grade(_ score: Int) -> String {
    if score >= 90 { return "A" }
    else if score >= 75 { return "B" }
    else { return "C" }
}
for s in [95, 80, 40] { print(grade(s), terminator: " ") }
print()
`, "A B C \n");

t("loops: ranges, stride, while, repeat", `
var total = 0
for i in 1...10 { total += i }
print(total)
for i in stride(from: 10, to: 0, by: -3) { print(i, terminator: ",") }
print("")
var n = 5
while n > 0 { n -= 2 }
print(n)
var k = 0
repeat { k += 1 } while k < 3
print(k)
`, "55\n10,7,4,1,\n-1\n3\n");

t("FizzBuzz", `
for i in 1...15 {
    if i % 15 == 0 { print("FizzBuzz") }
    else if i % 3 == 0 { print("Fizz") }
    else if i % 5 == 0 { print("Buzz") }
    else { print(i) }
}
`, "1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz\nBuzz\n11\nFizz\n13\n14\nFizzBuzz\n");

t("arrays", `
var nums = [3, 1, 4, 1, 5]
nums.append(9)
nums.insert(2, at: 0)
print(nums, nums.count)
print(nums.sorted(), nums.max()!, nums.min() ?? 0)
print(nums.filter { $0 > 2 }.map { $0 * 10 })
print(nums.reduce(0, +))
print(nums.contains(4), nums.firstIndex(of: 1)!)
nums.removeLast()
print(nums)
`, "[2, 3, 1, 4, 1, 5, 9] 7\n[1, 1, 2, 3, 4, 5, 9] 9 1\n[30, 40, 50, 90]\n25\ntrue 2\n[2, 3, 1, 4, 1, 5]\n");

t("dictionaries", `
var scores = ["Ann": 90, "Ben": 72]
scores["Cy"] = 85
scores["Ben"] = nil
print(scores["Ann"]!, scores["Zed"] ?? -1, scores.count)
for (name, s) in scores.sorted(by: { $0.key < $1.key }) { print("\\(name): \\(s)") }
var counts: [Character: Int] = [:]
for ch in "banana" { counts[ch, default: 0] += 1 }
print(counts["a"]!, counts["n"]!, counts["b"]!)
`, "90 -1 2\nAnn: 90\nCy: 85\n3 2 1\n");

t("optionals", `
let input = "42"
if let n = Int(input) { print("Number:", n) }
let bad = Int("4x2")
print(bad == nil, bad ?? 0)
var middle: String? = nil
print(middle)
middle = "Lee"
print(middle!)
print(middle?.count)
func first(_ a: [Int]) -> Int? { a.first }
guard let f = first([7, 8]) else { fatalError() }
print(f)
`, "Number: 42\ntrue 0\nnil\nLee\nOptional(3)\n7\n");

t("functions: labels, defaults, variadic, inout", `
func greet(_ name: String, from place: String = "Dehradun") -> String {
    "Hi \\(name) from \\(place)"
}
print(greet("Mo"))
print(greet("Mo", from: "Pune"))
func sum(_ xs: Int...) -> Int { xs.reduce(0, +) }
print(sum(1, 2, 3, 4))
func double(_ x: inout Int) { x *= 2 }
var v = 21
double(&v)
print(v)
var p = 1, q = 2
swap(&p, &q)
print(p, q)
`, "Hi Mo from Dehradun\nHi Mo from Pune\n10\n42\n2 1\n");

t("recursion", `
func factorial(_ n: Int) -> Int { n <= 1 ? 1 : n * factorial(n - 1) }
func fib(_ n: Int) -> Int { n < 2 ? n : fib(n - 1) + fib(n - 2) }
print(factorial(10), fib(15))
`, "3628800 610\n");

t("closures and capturing", `
func makeCounter() -> () -> Int {
    var count = 0
    return {
        count += 1
        return count
    }
}
let next = makeCounter()
_ = next()
_ = next()
print(next())
let words = ["pear", "fig", "banana"]
print(words.sorted { $0.count < $1.count })
let lengths = words.map { word in word.count }
print(lengths)
`, "3\n[\"fig\", \"pear\", \"banana\"]\n[4, 3, 6]\n");

t("strings", `
import Foundation
let s = "Hello, World"
print(s.count, s.uppercased(), s.lowercased())
print(s.hasPrefix("Hell"), s.contains("World"))
print(String(s.reversed()))
let parts = "a,b,,c".split(separator: ",")
print(parts.count)
print("one two three".components(separatedBy: " "))
print("  trim me  ".trimmingCharacters(in: .whitespaces) + "!")
var t = "ab"
t += "cd"
t.append("e")
print(t, t.first!, t.last!)
let vowels = s.lowercased().filter { "aeiou".contains($0) }
print(vowels.count)
print(String(repeating: "-", count: 5))
`, "12 HELLO, WORLD hello, world\ntrue true\ndlroW ,olleH\n3\n[\"one\", \"two\", \"three\"]\ntrim me!\nabcde a e\n3\n-----\n");

t("structs: memberwise init, methods, mutating, value semantics", `
struct Point {
    var x: Double
    var y: Double
    func distance(to other: Point) -> Double {
        let dx = x - other.x, dy = y - other.y
        return (dx * dx + dy * dy).squareRoot()
    }
    mutating func moveBy(dx: Double, dy: Double) {
        x += dx
        y += dy
    }
}
var a = Point(x: 0, y: 0)
let b = Point(x: 3, y: 4)
print(a.distance(to: b))
var c = a
c.moveBy(dx: 1, dy: 1)
print(a.x, c.x)
print(c)
`, "5.0\n0.0 1.0\nPoint(x: 1.0, y: 1.0)\n");

t("classes: reference semantics, init, inheritance, override", `
class Animal {
    let name: String
    init(name: String) { self.name = name }
    func sound() -> String { "..." }
    func describe() -> String { "\\(name) says \\(sound())" }
}
class Dog: Animal {
    override func sound() -> String { "Woof" }
}
class Cat: Animal {
    var lives = 9
    override func sound() -> String { "Meow" }
}
let pets: [Animal] = [Dog(name: "Rex"), Cat(name: "Tom")]
for p in pets { print(p.describe()) }
let c1 = Cat(name: "Kit")
let c2 = c1
c2.lives -= 1
print(c1.lives, c1 === c2)
print(pets[1] is Cat, pets[0] is Cat)
if let cat = pets[1] as? Cat { print(cat.lives) }
`, "Rex says Woof\nTom says Meow\n8 true\ntrue false\n9\n");

t("enums: switch, raw values, associated values, CaseIterable", `
enum Direction: String, CaseIterable {
    case north, south, east, west
    var opposite: Direction {
        switch self {
        case .north: return .south
        case .south: return .north
        case .east: return .west
        case .west: return .east
        }
    }
}
print(Direction.north.opposite, Direction.east.rawValue)
print(Direction.allCases.count, Direction(rawValue: "west") == .west)
enum Shape {
    case circle(radius: Double)
    case rect(w: Double, h: Double)
}
func area(_ s: Shape) -> Double {
    switch s {
    case .circle(let r): return 3.0 * r * r
    case let .rect(w, h): return w * h
    }
}
print(area(.circle(radius: 2)), area(.rect(w: 2, h: 5)))
`, "south east\n4 true\n12.0 10.0\n");

t("switch: ranges, tuples, where, fallthrough", `
func classify(_ n: Int) -> String {
    switch n {
    case ..<0: return "negative"
    case 0: return "zero"
    case 1...9: return "digit"
    case let x where x % 2 == 0: return "big even"
    default: return "big odd"
    }
}
print([-5, 0, 7, 12, 13].map(classify))
let point = (0, 3)
switch point {
case (0, 0): print("origin")
case (0, _): print("on y-axis")
case (_, 0): print("on x-axis")
default: print("elsewhere")
}
switch 1 {
case 1:
    print("one")
    fallthrough
case 2:
    print("two")
default:
    print("other")
}
`, "[\"negative\", \"zero\", \"digit\", \"big even\", \"big odd\"]\non y-axis\none\ntwo\n");

t("protocols and extensions", `
protocol Shape {
    var area: Double { get }
    func describe() -> String
}
extension Shape {
    func describe() -> String { "Area: \\(area)" }
}
struct Square: Shape {
    var side: Double
    var area: Double { side * side }
}
struct Circle: Shape {
    var r: Double
    var area: Double { 3.0 * r * r }
    func describe() -> String { "Circle with area \\(area)" }
}
let shapes: [Shape] = [Square(side: 2), Circle(r: 1)]
for s in shapes { print(s.describe()) }
extension Int {
    var squared: Int { self * self }
    func times(_ f: () -> Void) { for _ in 0..<self { f() } }
}
print(5.squared)
3.times { print("hi", terminator: " ") }
print("")
`, "Area: 4.0\nCircle with area 3.0\n25\nhi hi hi \n");

t("error handling", `
enum BankError: Error {
    case insufficientFunds(needed: Int)
    case invalidAmount
}
func withdraw(_ amount: Int, from balance: Int) throws -> Int {
    guard amount > 0 else { throw BankError.invalidAmount }
    guard amount <= balance else { throw BankError.insufficientFunds(needed: amount - balance) }
    return balance - amount
}
do {
    print(try withdraw(30, from: 100))
    print(try withdraw(200, from: 100))
} catch BankError.insufficientFunds(let needed) {
    print("Need \\(needed) more")
} catch {
    print("Other error: \\(error)")
}
let r = try? withdraw(-5, from: 10)
print(r == nil)
do { _ = try withdraw(0, from: 1) } catch { print(error) }
`, "70\nNeed 100 more\ntrue\ninvalidAmount\n");

t("generics", `
func largest<T: Comparable>(_ items: [T]) -> T? {
    guard var best = items.first else { return nil }
    for x in items where x > best { best = x }
    return best
}
print(largest([3, 9, 2])!, largest(["kiwi", "apple"])!)
struct Stack<Element> {
    private var items: [Element] = []
    mutating func push(_ x: Element) { items.append(x) }
    mutating func pop() -> Element? { items.popLast() }
    var isEmpty: Bool { items.isEmpty }
}
var st = Stack<Int>()
st.push(1); st.push(2)
print(st.pop()!, st.isEmpty)
`, "9 kiwi\n2 false\n");

t("sets and tuples", `
let a: Set = [1, 2, 3, 4]
let b: Set = [3, 4, 5]
print(a.intersection(b).sorted(), a.union(b).count, a.subtracting(b).sorted())
print(a.contains(2), b.isSubset(of: a))
func minMax(_ xs: [Int]) -> (min: Int, max: Int) { (xs.min()!, xs.max()!) }
let r = minMax([4, 8, 1])
print(r.min, r.max, r)
let (q, rem) = (17 / 5, 17 % 5)
print(q, rem)
`, "[3, 4] 5 [1, 2]\ntrue false\n1 8 (min: 1, max: 8)\n3 2\n");

t("higher-order functions on custom data", `
struct Student { let name: String; let marks: Int }
let cls = [Student(name: "Ria", marks: 82), Student(name: "Om", marks: 67), Student(name: "Zoe", marks: 91)]
let toppers = cls.filter { $0.marks >= 80 }.map(\\.name)
print(toppers)
`, "[\"Ria\", \"Zoe\"]\n"); // key paths used as functions

t("higher-order functions on custom data (closures)", `
import Foundation
struct Student { let name: String; let marks: Int }
let cls = [Student(name: "Ria", marks: 82), Student(name: "Om", marks: 67), Student(name: "Zoe", marks: 91)]
let toppers = cls.filter { $0.marks >= 80 }.map { $0.name }
print(toppers)
let avg = Double(cls.reduce(0) { $0 + $1.marks }) / Double(cls.count)
print(String(format: "%.2f", avg))
let byInitial = Dictionary(grouping: cls.map { $0.name }, by: { $0.first! })
print(byInitial["O"]!)
for (i, s) in cls.enumerated() { print(i + 1, s.name) }
`, "[\"Ria\", \"Zoe\"]\n80.00\n[\"Om\"]\n1 Ria\n2 Om\n3 Zoe\n");

t("property observers, computed, static", `
struct Account {
    static var created = 0
    var balance: Int = 0 {
        didSet { print("balance \\(oldValue) -> \\(balance)") }
    }
    var isRich: Bool { balance > 1000 }
    init() { Account.created += 1 }
}
var acc = Account()
acc.balance = 50
acc.balance += 2000
print(acc.isRich, Account.created)
`, "balance 0 -> 50\nbalance 50 -> 2050\ntrue 1\n");

t("2D arrays and nested loops", `
var grid = Array(repeating: Array(repeating: 0, count: 3), count: 2)
grid[1][2] = 5
for row in grid { print(row) }
var table = ""
for i in 1...3 {
    for j in 1...3 { table += "\\(i * j)\\t" }
    table += "\\n"
}
print(table, terminator: "")
`, "[0, 0, 0]\n[0, 0, 5]\n1\t2\t3\t\n2\t4\t6\t\n3\t6\t9\t\n");

t("string characters and unicode", `
let word = "café👋🏽"
print(word.count)
var caps = 0
for ch in "Hello World" where ch.isUppercase { caps += 1 }
print(caps)
print(Array("abc"), "abc".map { String($0).uppercased() })
let isPal = { (s: String) -> Bool in let c = s.lowercased().filter { $0.isLetter }; return c == String(c.reversed()) }
print(isPal("Never odd or even"))
`, "5\n2\n[\"a\", \"b\", \"c\"] [\"A\", \"B\", \"C\"]\ntrue\n");

// --- errors a learner should see, with Swift's wording
const E = [];
const e = (name, src, msg, line) => E.push({ name, src, msg, line });
e("let is immutable", `let x = 1\nx = 2`, "Cannot assign to value: 'x' is a 'let' constant", 2);
e("Int + Double variables", `let a = 2\nlet b = 1.5\nprint(a * b)`, "Binary operator '*' cannot be applied to operands of type 'Int' and 'Double'", 3);
e("String + Int", `let s = "n: " + 5`, "Binary operator '+' cannot be applied to operands of type 'String' and 'Int'", 1);
e("index out of range", `let a = [1, 2]\nprint(a[2])`, "Index out of range (index 2, count 2)", 2);
e("force unwrap nil", `let n = Int("x")\nprint(n!)`, "Unexpectedly found nil while unwrapping an Optional value", 2);
e("optional not unwrapped", `let n = Int("5")\nprint(n + 1)`, "must be unwrapped", 2);
e("undefined name", `print(total)`, "Cannot find 'total' in scope", 1);
e("missing argument label", `func f(x: Int) {}\nf(3)`, "Missing argument label 'x:' in call", 2);
e("mutating on let struct", `struct P { var x = 0; mutating func bump() { x += 1 } }\nlet p = P()\np.bump()`, "'p' is a 'let' constant", 3);
e("non-exhaustive switch", `let n = 3\nswitch n {\ncase 1: print(1)\n}`, "Switch must be exhaustive", 2);
e("overflow", `let big = Int.max\nprint(big + 1)`, "Arithmetic overflow", 2);
e("syntax: consecutive statements", `let a = 1 let b = 2`, "Consecutive statements on a line must be separated by ';'", 1);
e("SwiftUI import", `import SwiftUI`, "No such module 'SwiftUI'", 1);
e("infinite loop guard", `var i = 0\nwhile true { i += 1 }`, "infinite loop", 2);
e("Foundation method without import", `print("a b".components(separatedBy: " "))`, "add 'import Foundation'", 1);
e("Foundation function without import", `print(sqrt(16.0))`, "Cannot find 'sqrt' in scope", 1);
e("string Int subscript", `let s = "abc"\nprint(s[0])`, "cannot subscript String with an Int", 2);

// PG_DUMP=<dir>: write the programs and expected output as files, to check them with the real Swift compiler
if (process.env.PG_DUMP) {
  const { writeFileSync, mkdirSync } = await import("node:fs");
  mkdirSync(process.env.PG_DUMP, { recursive: true });
  T.forEach((c, i) => { if (c.out === null) return; const n = `ex${String(i).padStart(2, "0")}`; writeFileSync(`${process.env.PG_DUMP}/${n}.swift`, c.src); writeFileSync(`${process.env.PG_DUMP}/${n}.out`, c.out); writeFileSync(`${process.env.PG_DUMP}/${n}.name`, c.name); });
  process.exit(0);
}
let pass = 0, fail = 0;
for (const c of T) {
  const r = runSwift(c.src, { timeLimit: 3000 });
  const got = r.output.map((o) => o.text).join("");
  const ok = c.out === null ? !!r.error && /Key paths/.test(r.error.message) : !r.error && got === c.out;
  ok ? pass++ : fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${c.name}  (${r.ms} ms)`);
  if (!ok) console.log("   error:", r.error, "\n   got:  ", JSON.stringify(got), "\n   want: ", JSON.stringify(c.out));
}
for (const c of E) {
  const r = runSwift(c.src, { timeLimit: 1500 });
  const ok = r.error && r.error.message.includes(c.msg) && r.error.line === c.line;
  ok ? pass++ : fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  error: ${c.name}`);
  if (!ok) console.log("   got:", r.error, "\n   want:", c.msg, "line", c.line);
}
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
