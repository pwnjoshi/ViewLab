// Starter playgrounds, roughly in the order an intro course meets them.
export const EXAMPLES = [
  { id: "welcome", title: "Welcome", summary: "Values, strings and print", code: `// Welcome to the Swift Playground.
// Edit the code: it runs as you type. Results appear on the right, print() output below.

let name = "Swift"
var year = 2014
year += 12

print("Hello, \\(name)! It's \\(year).")

let pi = 3.14159
let radius = 2.0
let area = pi * radius * radius

let numbers = [4, 8, 15, 16, 23, 42]
let total = numbers.reduce(0, +)
let average = Double(total) / Double(numbers.count)
` },
  { id: "control", title: "Control flow", summary: "if, switch, loops", code: `// Control flow

let temperature = 31
if temperature > 30 {
    print("Hot")
} else if temperature > 18 {
    print("Pleasant")
} else {
    print("Cold")
}

for i in 1...15 {
    if i % 15 == 0 { print("FizzBuzz") }
    else if i % 3 == 0 { print("Fizz") }
    else if i % 5 == 0 { print("Buzz") }
    else { print(i) }
}

func describe(_ n: Int) -> String {
    switch n {
    case ..<0: return "negative"
    case 0: return "zero"
    case 1...9: return "one digit"
    case let x where x.isMultiple(of: 2): return "big and even"
    default: return "big and odd"
    }
}
print([-3, 0, 7, 40, 99].map(describe))

var countdown = 3
while countdown > 0 {
    print(countdown)
    countdown -= 1
}
print("Liftoff!")
` },
  { id: "optionals", title: "Optionals", summary: "nil, if let, guard, ??", code: `// Optionals: a value that might be missing

let input = "42"
let number = Int(input)        // Int? because the text might not be a number

if let n = number {
    print("Got \\(n)")
}

let missing = Int("forty-two")
print(missing ?? 0)             // a default when it's nil

func firstEven(in values: [Int]) -> Int? {
    for v in values where v % 2 == 0 { return v }
    return nil
}

func report(_ values: [Int]) {
    guard let even = firstEven(in: values) else {
        print("No even numbers in \\(values)")
        return
    }
    print("First even: \\(even)")
}
report([3, 5, 8, 9])
report([1, 3])

var nickname: String? = nil
print(nickname?.count)          // optional chaining gives nil
nickname = "Ace"
print(nickname?.count)
` },
  { id: "collections", title: "Collections", summary: "Arrays, dictionaries, sets", code: `// Arrays, dictionaries and sets

var fruits = ["apple", "banana", "cherry"]
fruits.append("date")
fruits.insert("apricot", at: 1)
print(fruits.count, fruits.first!, fruits.last!)

let lengths = fruits.map { $0.count }
let long = fruits.filter { $0.count > 5 }
let sorted = fruits.sorted { $0.count < $1.count }

var stock = ["apple": 3, "banana": 0]
stock["cherry"] = 12
stock["banana"] = nil
for (fruit, count) in stock.sorted(by: { $0.key < $1.key }) {
    print("\\(fruit): \\(count)")
}

var letterCounts: [Character: Int] = [:]
for ch in "mississippi" {
    letterCounts[ch, default: 0] += 1
}
print(letterCounts["s"]!, letterCounts["p"]!)

let a: Set = [1, 2, 3, 4]
let b: Set = [3, 4, 5]
print(a.intersection(b).sorted(), a.union(b).count)
` },
  { id: "functions", title: "Functions & closures", summary: "Labels, defaults, closures", code: `// Functions and closures

func greet(_ person: String, from city: String = "Dehradun") -> String {
    "Hello \\(person) from \\(city)!"
}
print(greet("Asha"))
print(greet("Ravi", from: "Pune"))

func stats(_ values: Int...) -> (min: Int, max: Int, sum: Int) {
    (values.min()!, values.max()!, values.reduce(0, +))
}
let s = stats(5, 3, 9, 1)
print(s.min, s.max, s.sum)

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

func applyTwice(_ f: (Int) -> Int, to x: Int) -> Int { f(f(x)) }
print(applyTwice({ $0 * 3 }, to: 2))

func factorial(_ n: Int) -> Int { n <= 1 ? 1 : n * factorial(n - 1) }
print(factorial(12))
` },
  { id: "types", title: "Structs & classes", summary: "Value vs reference types", code: `// Structs are copied, classes are shared

struct Point {
    var x: Double
    var y: Double

    func distance(to other: Point) -> Double {
        let dx = x - other.x, dy = y - other.y
        return (dx * dx + dy * dy).squareRoot()
    }

    mutating func move(by dx: Double, _ dy: Double) {
        x += dx
        y += dy
    }
}

let a = Point(x: 0, y: 0)
var b = a              // a copy
b.move(by: 3, 4)
print(a, b, a.distance(to: b))

class Counter {
    var value = 0
    func increment() { value += 1 }
}

let c1 = Counter()
let c2 = c1            // the same object
c2.increment()
print(c1.value, c1 === c2)

class Animal {
    let name: String
    init(name: String) { self.name = name }
    func sound() -> String { "..." }
}
class Dog: Animal {
    override func sound() -> String { "Woof" }
}
let pets: [Animal] = [Dog(name: "Rex"), Animal(name: "Generic")]
for pet in pets { print("\\(pet.name): \\(pet.sound())") }
` },
  { id: "enums", title: "Enums & protocols", summary: "Cases, switch, protocols", code: `// Enums and protocols

enum Shape {
    case circle(radius: Double)
    case rectangle(width: Double, height: Double)

    var area: Double {
        switch self {
        case .circle(let r): return Double.pi * r * r
        case let .rectangle(w, h): return w * h
        }
    }
}
let shapes: [Shape] = [.circle(radius: 1), .rectangle(width: 2, height: 3)]
print(shapes.map { $0.area })

enum Weekday: Int, CaseIterable {
    case mon = 1, tue, wed, thu, fri
}
print(Weekday.allCases.count, Weekday.wed.rawValue, Weekday(rawValue: 5)!)

protocol Describable {
    var summary: String { get }
}
extension Describable {
    func shout() -> String { summary.uppercased() + "!" }
}
struct Book: Describable {
    let title: String
    var summary: String { "Book: \\(title)" }
}
print(Book(title: "Swift").shout())
` },
  { id: "errors", title: "Errors", summary: "throw, do / catch, try?", code: `// Error handling

enum BankError: Error {
    case invalidAmount
    case insufficientFunds(needed: Int)
}

struct Account {
    private(set) var balance = 100

    mutating func withdraw(_ amount: Int) throws {
        guard amount > 0 else { throw BankError.invalidAmount }
        guard amount <= balance else {
            throw BankError.insufficientFunds(needed: amount - balance)
        }
        balance -= amount
    }
}

var account = Account()
do {
    try account.withdraw(30)
    try account.withdraw(500)
} catch BankError.insufficientFunds(let needed) {
    print("Need \\(needed) more")
} catch {
    print("Something else went wrong: \\(error)")
}
print(account.balance)

let ok = (try? account.withdraw(-1)) != nil
print(ok)
` },
];
