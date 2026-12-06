// Session 1: Swift fundamentals. Format reference for all sessions: see learn/README.md.
const S = String.raw;

export default {
  id: "s1", n: 1, minutes: 25,
  title: "Swift fundamentals",
  covers: "Data types, collections, operators, control flow, functions, closures, optionals",
  summary: "The Swift you need before SwiftUI makes sense: types, collections, closures and optionals, with the exam traps that catch people.",
  goals: [
    "Choose let or var, and predict the type Swift infers",
    "Use arrays, sets, dictionaries and tuples, and know which return optionals",
    "Write switch statements Swift accepts (exhaustive, no fall-through)",
    "Read and write closures in every shorthand form",
    "Unwrap optionals five ways and know which one can crash",
  ],
  sections: [
    { id: "values", title: "Constants, variables and types", blocks: [
      { p: "`let` declares a constant: it is set once and can't be reassigned. `var` declares a variable. Prefer `let`; Swift warns when a `var` is never changed." },
      { run: S`
let course = "Swift"
var year = 2014
year += 12
print(course, year)`, out: "Swift 2026" },
      { fails: S`
let name = "Asha"
name = "Ravi"`, why: "A `let` constant can't be reassigned. Swift reports this at compile time, so the program never runs." },
      { table: [["Type", "Holds", "Example"],
        ["Int", "Whole numbers (64-bit on modern devices)", "`42`"],
        ["Double", "64-bit decimals: the default for decimal literals", "`3.14`"],
        ["Float", "32-bit decimals: only when you write the type", "`let f: Float = 3.14`"],
        ["String", "Text", "`\"Swift\"`"],
        ["Character", "One character: needs a type annotation", "`let c: Character = \"A\"`"],
        ["Bool", "`true` or `false`", "`true`"]] },
      { p: "**Type inference:** Swift works out the type from the value. **Type annotation:** you write it, `let x: Int = 5`. Swift is **statically typed** and **type-safe**: a variable's type never changes." },
      { predict: S`
let a = 10
let b = 10.5
let c = "A"
print(type(of: a), type(of: b), type(of: c))`, out: "Int Double String", options: ["Int Double String", "Int Float Character", "Int Double Character", "Int Float String"] },
      { trap: "Decimal literals are `Double`, not `Float`, and `\"A\"` is a `String` unless you annotate it as `Character`." },
      { h: "Type conversion" },
      { p: "Swift never converts between number types for you. Convert explicitly. Converting a `Double` to `Int` **truncates** (drops the decimals). Converting a `String` to a number returns an **optional**, because the text might not be a number." },
      { fails: S`
let count = 3
let price = 2.5
let total = count * price`, why: "`Int` and `Double` can't be mixed. Write `Double(count) * price`." },
      { run: S`
let count = 3
let price = 2.5
print(Double(count) * price)
print(Int(9.99))
print(Int(-9.99))
print(Int("123"))
print(Int("abc"))
print(String(42) + "!")`, out: "7.5\n9\n-9\nOptional(123)\nnil\n42!" },
      { h: "Strings" },
      { run: S`
let name = "Swift"
let version = 6
print("Hello, \(name) \(version)!")
print(name.count, name.isEmpty)
print(name.uppercased(), name.lowercased())
print(name.hasPrefix("Sw"), name.hasSuffix("ft"), name.contains("if"))
print(name.first!, name.last!)
print(String(name.reversed()))`, out: "Hello, Swift 6!\n5 false\nSWIFT swift\ntrue true true\nS t\ntfiwS" },
      { trap: "Swift strings can't be indexed with integers: `name[0]` doesn't compile. Characters can take different amounts of storage (think emoji), so use `name.first`, `name[name.startIndex]`, or `Array(name)[0]`." },
      { fails: S`
let name = "Swift"
print(name[0])`, why: "`String` has no integer subscript." },
      { run: S`
let word = "Swift"
print(word[word.startIndex])
let third = word.index(word.startIndex, offsetBy: 2)
print(word[third])
print(Array(word)[0])`, out: "S\ni\nS" },
    ] },

    { id: "operators", title: "Operators", blocks: [
      { table: [["Kind", "Operators"],
        ["Arithmetic", "`+ - * / %`"], ["Compound assignment", "`+= -= *= /= %=`"],
        ["Comparison", "`== != < > <= >=`"], ["Logical", "`&& || !`"],
        ["Ternary", "`condition ? a : b`"], ["Nil-coalescing", "`optional ?? fallback`"],
        ["Ranges", "`a...b` (closed), `a..<b` (half-open), `a...` and `..<b` (one-sided)"],
        ["Identity (classes)", "`===` and `!==`"]] },
      { predict: S`
print(7 / 2)
print(7.0 / 2)
print(7 % 2)
print(-7 % 2)`, out: "3\n3.5\n1\n-1", options: ["3\n3.5\n1\n-1", "3.5\n3.5\n1\n1", "3\n3.5\n1\n1", "3\n3\n1\n-1"] },
      { trap: "`Int / Int` is integer division: `7 / 2` is `3`. The remainder keeps the sign of the left side: `-7 % 2` is `-1`. And `7.0 / 2` works because the literal `2` becomes a `Double`." },
      { trap: "Swift has no `++` or `--`. Write `count += 1`." },
      { fails: S`
var count = 0
count++`, why: "The `++` operator was removed in Swift 3." },
      { run: S`
let marks = 72
let result = marks >= 40 ? "Pass" : "Fail"
print(result)

for i in 1...3 { print("closed", i) }
for i in 1..<3 { print("half-open", i) }
print((0...10).count, (0..<10).count)`, out: "Pass\nclosed 1\nclosed 2\nclosed 3\nhalf-open 1\nhalf-open 2\n11 10" },
      { trap: "Integer overflow is a **runtime crash** in Swift, not a silent wrap-around. `Int.max + 1` traps. Use `&+` only when you want wrapping." },
      { run: S`
let big = Int.max
print(big &+ 1 == Int.min)`, out: "true" },
    ] },

    { id: "collections", title: "Collections: arrays, sets, dictionaries, tuples", blocks: [
      { table: [["", "Array", "Set", "Dictionary"],
        ["Type", "`[Int]`", "`Set<Int>`", "`[String: Int]`"],
        ["Order", "Kept", "No order", "No order"],
        ["Duplicates", "Allowed", "Removed", "Keys unique"],
        ["Access", "By index (`a[0]`)", "Membership (`contains`)", "By key (returns optional)"],
        ["Elements must be", "Any type", "`Hashable`", "Keys `Hashable`"]] },
      { p: "All three are **value types**: assigning one to another variable copies it. A `let` collection can't be changed at all." },
      { h: "Arrays" },
      { run: S`
var fruits = ["Apple", "Mango", "Banana"]
fruits.append("Orange")
fruits.insert("Grapes", at: 1)
fruits[0] = "Kiwi"
fruits.remove(at: 2)
print(fruits)
print(fruits.count, fruits.first ?? "none", fruits.contains("Banana"))`, out: `["Kiwi", "Grapes", "Banana", "Orange"]\n4 Kiwi true` },
      { predict: S`
var numbers = [3, 1, 2]
let sortedCopy = numbers.sorted()
print(numbers, sortedCopy)
numbers.sort()
print(numbers)`, out: "[3, 1, 2] [1, 2, 3]\n[1, 2, 3]", options: ["[3, 1, 2] [1, 2, 3]\n[1, 2, 3]", "[1, 2, 3] [1, 2, 3]\n[1, 2, 3]", "[3, 1, 2] [1, 2, 3]\n[3, 1, 2]"] },
      { table: [["Mutates in place (needs `var`)", "Returns a new value"],
        ["`sort()`", "`sorted()`"], ["`reverse()`", "`reversed()`"], ["`shuffle()`", "`shuffled()`"], ["`append(_:)`", "`+` (`a + [4]`)"]] },
      { trap: "`array.first` and `array.last` are optionals (the array might be empty), but `array[5]` on a short array is a **runtime crash** (index out of range), not `nil`." },
      { run: S`
var a = [1, 2, 3]
var b = a      // a copy: arrays are value types
b.append(4)
print(a, b)
let empty: [Int] = []
print(empty.first, empty.isEmpty)`, out: "[1, 2, 3] [1, 2, 3, 4]\nnil true" },
      { h: "Sets" },
      { run: S`
var ids: Set = [1, 2, 2, 3, 3, 4]
print(ids.count)
ids.insert(5)
ids.remove(2)
print(ids.contains(3), ids.sorted())

let a: Set = [1, 2, 3]
let b: Set = [3, 4, 5]
print(a.union(b).sorted())
print(a.intersection(b).sorted())
print(a.subtracting(b).sorted())
print(a.symmetricDifference(b).sorted())`, out: "4\ntrue [1, 3, 4, 5]\n[1, 2, 3, 4, 5]\n[3]\n[1, 2]\n[1, 2, 4, 5]" },
      { tip: "Sets have no order, so printing a set can show its elements in any order. Call `.sorted()` before printing when the order matters (and in exam answers)." },
      { h: "Dictionaries" },
      { run: S`
var marks = ["Asha": 90, "Ravi": 80]
marks["Ravi"] = 85          // update
marks["Meera"] = 75         // insert
print(marks["Asha"])        // Optional: the key might be missing
print(marks["Zoya"])
print(marks["Zoya", default: 0])
marks["Meera"] = nil        // remove
print(marks.count)
for name in marks.keys.sorted() {
    print(name, marks[name]!)
}`, out: "Optional(90)\nnil\n0\n2\nAsha 90\nRavi 85" },
      { trap: "A dictionary lookup always returns an **optional**: `marks[\"Asha\"]` is `Int?`, so it prints `Optional(90)`. Unwrap it, or use `default:`." },
      { h: "Tuples" },
      { p: "A tuple groups a **fixed** number of values, which can have **different** types. Use it to return several values from a function. Use a struct instead when the data has meaning beyond one function call." },
      { run: S`
let student = (name: "Asha", age: 20, cgpa: 8.7)
print(student.name, student.1, student.cgpa)
let (name, _, cgpa) = student
print(name, cgpa)
let point = (3, 4)
print(point.0 + point.1)`, out: "Asha 20 8.7\nAsha 8.7\n7" },
    ] },

    { id: "control", title: "Control flow", blocks: [
      { p: "Conditions need no parentheses, but the **braces are always required**, even for one line. Conditions must be `Bool`: `if count { }` doesn't compile when `count` is an `Int`." },
      { h: "switch" },
      { list: [
        "**Exhaustive:** every possible value must be handled, usually with `default`.",
        "**No implicit fall-through:** only the matching case runs, so no `break` needed.",
        "Every case needs at least one statement.",
        "Cases can match several values (`case 1, 2:`), ranges, tuples, and `where` conditions.",
        "`fallthrough` runs the next case's body **without checking its pattern**.",
      ] },
      { run: S`
func grade(_ marks: Int) -> String {
    switch marks {
    case 90...100: return "A"
    case 75..<90: return "B"
    case 40..<75: return "C"
    case 0..<40: return "Fail"
    default: return "Invalid"
    }
}
print(grade(95), grade(80), grade(12), grade(140))

let point = (0, 5)
switch point {
case (0, 0): print("origin")
case (0, _): print("on the y-axis")
case (_, 0): print("on the x-axis")
case let (x, y) where x == y: print("diagonal")
default: print("somewhere else")
}`, out: "A B Fail Invalid\non the y-axis" },
      { predict: S`
let n = 1
switch n {
case 1:
    print("One")
    fallthrough
case 2:
    print("Two")
case 3:
    print("Three")
default:
    print("Other")
}`, out: "One\nTwo", options: ["One", "One\nTwo", "One\nTwo\nThree\nOther", "Compile error"] },
      { fails: S`
let day = 3
switch day {
case 1: print("Mon")
case 2: print("Tue")
}`, why: "The switch isn't exhaustive: an `Int` has many more values. Add `default:`." },
      { h: "Loops" },
      { run: S`
for i in stride(from: 10, through: 0, by: -5) { print(i) }

let names = ["Aman", "Ravi", "Priya"]
for (index, name) in names.enumerated() {
    print(index, name)
}
for i in 1...10 where i % 4 == 0 { print("multiple of 4:", i) }

var i = 10
repeat {
    print("repeat runs once:", i)
    i += 1
} while i < 5`, out: "10\n5\n0\n0 Aman\n1 Ravi\n2 Priya\nmultiple of 4: 4\nmultiple of 4: 8\nrepeat runs once: 10" },
      { table: [["while", "repeat-while"], ["Checks first (entry-controlled)", "Checks after (exit-controlled)"], ["May run 0 times", "Runs at least once"]] },
      { predict: S`
for i in 1...5 {
    if i == 3 { continue }
    if i == 5 { break }
    print(i)
}`, out: "1\n2\n4", options: ["1\n2\n4", "1\n2", "1\n2\n4\n5", "1\n2\n3\n4"] },
    ] },

    { id: "functions", title: "Functions", blocks: [
      { p: "Each parameter has an **argument label** (used by the caller) and a **parameter name** (used inside). Write one name and it's both. Write `_` as the label to call without one." },
      { run: S`
func greet(person name: String, from city: String = "Dehradun") -> String {
    "Hello \(name) from \(city)"   // one expression: return is implicit
}
print(greet(person: "Asha"))
print(greet(person: "Ravi", from: "Pune"))

func add(_ a: Int, _ b: Int) -> Int { a + b }
print(add(2, 3))`, out: "Hello Asha from Dehradun\nHello Ravi from Pune\n5" },
      { fails: S`
func add(a: Int, b: Int) -> Int { a + b }
print(add(2, 3))`, why: "The labels are required: call it as `add(a: 2, b: 3)`, or declare `_ a: Int`." },
      { h: "Several return values, variadic and inout" },
      { run: S`
func stats(_ values: Int...) -> (min: Int, max: Int, sum: Int) {
    (values.min()!, values.max()!, values.reduce(0, +))
}
let s = stats(5, 3, 9, 1)
print(s.min, s.max, s.sum)

func double(_ number: inout Int) {
    number *= 2
}
var score = 21
double(&score)
print(score)`, out: "1 9 18\n42" },
      { list: [
        "**Variadic** `Int...` arrives inside the function as an `[Int]`.",
        "Parameters are constants. To change the caller's variable, mark the parameter `inout` and pass `&variable`.",
        "You can't pass a `let` constant or a literal as an `inout` argument.",
      ] },
      { fails: S`
func double(_ number: inout Int) { number *= 2 }
let fixed = 5
double(&fixed)`, why: "`fixed` is a constant, so it can't be passed as `inout`." },
    ] },

    { id: "closures", title: "Closures", blocks: [
      { p: "A closure is a block of code you can store in a variable and pass around, like a lambda. Functions are named closures. The syntax is `{ (parameters) -> ReturnType in statements }`; the word `in` separates the signature from the body." },
      { run: S`
let multiply = { (a: Int, b: Int) -> Int in
    return a * b
}
print(multiply(6, 7))

let numbers = [5, 2, 8, 1]
print(numbers.sorted(by: { (a: Int, b: Int) -> Bool in return a < b }))
print(numbers.sorted(by: { a, b in a < b }))
print(numbers.sorted(by: { $0 < $1 }))
print(numbers.sorted { $0 > $1 })
print(numbers.sorted(by: <))`, out: "42\n[1, 2, 5, 8]\n[1, 2, 5, 8]\n[1, 2, 5, 8]\n[8, 5, 2, 1]\n[1, 2, 5, 8]" },
      { table: [["Shorthand step", "What changed"],
        ["`{ (a: Int, b: Int) -> Bool in return a < b }`", "Full form"],
        ["`{ a, b in a < b }`", "Types inferred; one expression, so `return` is implicit"],
        ["`{ $0 < $1 }`", "Shorthand argument names: `$0` is the first argument"],
        ["`sorted { $0 < $1 }`", "Trailing closure: written after the parentheses"],
        ["`sorted(by: <)`", "An operator is a function too"]] },
      { trap: "`$0` in a closure (the first argument) has nothing to do with `$name` in SwiftUI (a binding to a `@State` property)." },
      { h: "Capturing" },
      { run: S`
func makeCounter() -> () -> Int {
    var count = 0
    return {
        count += 1
        return count
    }
}
let next = makeCounter()
let other = makeCounter()
print(next(), next(), next(), other())`, out: "1 2 3 1" },
      { p: "The closure **captures** `count` and keeps it alive after `makeCounter` returns. Each call to `makeCounter` creates a separate `count`." },
      { p: "**Escaping:** a closure parameter is non-escaping by default: it must finish before the function returns. Mark it `@escaping` if the function stores it to call later (like a completion handler). Inside an escaping closure in a class, you must write `self.` explicitly." },
      { tip: "SwiftUI is full of trailing closures: `Button(\"Save\") { save() }` passes the action closure, and `VStack { Text(\"A\") }` passes the content closure." },
    ] },

    { id: "hof", title: "Higher-order functions", blocks: [
      { p: "A **higher-order function** takes a function or returns one. These replace most loops in Swift and SwiftUI code." },
      { run: S`
let numbers = [1, 2, 3, 4, 5]
print(numbers.map { $0 * 2 })
print(numbers.filter { $0 % 2 == 0 })
print(numbers.reduce(0, +))
print(numbers.reduce(10) { $0 + $1 })
print(numbers.contains { $0 > 4 })
print(numbers.first { $0 > 2 }!)
print(numbers.allSatisfy { $0 > 0 })

let texts = ["10", "hello", "20"]
print(texts.compactMap { Int($0) })
print(texts.map { Int($0) })
print([[1, 2], [3, 4]].flatMap { $0 })`, out: "[2, 4, 6, 8, 10]\n[2, 4]\n15\n25\ntrue\n3\ntrue\n[10, 20]\n[Optional(10), nil, Optional(20)]\n[1, 2, 3, 4]" },
      { table: [["Function", "Returns", "Use it to"],
        ["`map`", "Array of the same length", "Transform every element"],
        ["`filter`", "Array, maybe shorter", "Keep matching elements"],
        ["`reduce(initial, combine)`", "One value", "Combine into a total"],
        ["`compactMap`", "Array without the `nil`s", "Transform and drop failures"],
        ["`flatMap`", "Flattened array", "Join nested arrays"],
        ["`forEach`", "Nothing", "Side effects (like `print`)"]] },
      { predict: S`
let words = ["swift", "ui", "code"]
let result = words.filter { $0.count > 2 }.map { $0.uppercased() }
print(result)`, out: `["SWIFT", "CODE"]`, options: [`["SWIFT", "CODE"]`, `["SWIFT", "UI", "CODE"]`, `["swift", "code"]`, `["CODE", "SWIFT"]`] },
    ] },

    { id: "optionals", title: "Optionals", blocks: [
      { p: "An ordinary variable can never be `nil`. An **optional** (`Int?`) holds either a value or `nil`. It's an enum with two cases: `.some(value)` and `.none`." },
      { fails: S`
var age: Int = 20
age = nil`, why: "Only optional types can be `nil`. Declare `var age: Int? = 20`." },
      { run: S`
let input: String? = "42"
let missing: String? = nil

// 1. Optional binding
if let text = input, let number = Int(text) {
    print("Number:", number)
}
if let missing { print(missing) } else { print("missing is nil") }

// 2. Nil-coalescing
print(missing ?? "default")

// 3. Optional chaining: the result is optional too
print(input?.count, missing?.count)

// 4. Force unwrapping: only when you're certain
print(input!)

// 5. guard let: unwrap or leave early
func show(_ value: String?) {
    guard let value else {
        print("no value")
        return
    }
    print("value:", value)
}
show(input)
show(missing)`, out: "Number: 42\nmissing is nil\ndefault\nOptional(2) nil\n42\nvalue: 42\nno value" },
      { table: [["Technique", "If the value is nil"],
        ["`value!`", "**Crash** at runtime"],
        ["`if let v = value`", "Skips the `if` body (runs `else`)"],
        ["`guard let v = value else { return }`", "Runs the `else`, which must exit the scope"],
        ["`value ?? fallback`", "Uses the fallback"],
        ["`value?.property`", "The whole chain is `nil`"]] },
      { table: [["if let", "guard let"],
        ["Unwrapped name exists only inside the `if` block", "Unwrapped name exists after the guard, for the rest of the scope"],
        ["`else` is optional", "`else` is required and must leave the scope (`return`, `break`, `continue` or `throw`)"],
        ["Good for 'do this if present'", "Good for early exit at the top of a function"]] },
      { predict: S`
let x: Int? = nil
let y: Int? = 5
print(x ?? 50, y ?? 50)
print((y ?? 0) + 1)`, out: "50 5\n6", options: ["50 5\n6", "nil 5\n6", "50 Optional(5)\n6", "Crash"] },
      { trap: "`String!` (implicitly unwrapped optional) can still be `nil`. Swift unwraps it automatically where a non-optional is needed, and crashes if it's `nil` there. You'll see it mostly in older UIKit code (`@IBOutlet`)." },
    ] },

    { id: "together", title: "Putting it together", blocks: [
      { p: "A typical practical question: marks come in as text, some are invalid. Keep the valid ones, find who passed, and average the passing marks." },
      { run: S`
let marks = ["85", "35", "90", "Absent", "60"]

let valid = marks.compactMap { Int($0) }
let passed = valid.filter { $0 >= 40 }
let total = passed.reduce(0, +)
let average = passed.isEmpty ? 0.0 : Double(total) / Double(passed.count)

print("Valid:", valid)
print("Passed:", passed)
print("Average:", average)`, out: "Valid: [85, 35, 90, 60]\nPassed: [85, 90, 60]\nAverage: 78.33333333333333" },
      { p: "It uses constants, arrays, closures, `compactMap`, `filter`, `reduce`, type conversion, the ternary operator and an empty check that avoids dividing by zero." },
    ] },
  ],

  projects: [
    { id: "gradebook", title: "Gradebook in plain Swift", level: "Practice", playground: true,
      goal: "Build a small console gradebook: store students, compute grades, rank them and report statistics. Runs in the Playground.",
      concepts: ["Tuples", "Dictionaries", "switch with ranges", "map/filter/reduce", "Optionals", "Functions with labels"],
      steps: [
        "Store students as an array of `(name: String, marks: [Int])` tuples.",
        "Write `average(_:)` that returns `Double?`: `nil` for an empty array.",
        "Write `grade(for:)` using a `switch` on ranges.",
        "Sort students by average, highest first, and print a ranked report.",
        "Count how many got each grade with a dictionary and `default:`.",
        "Extend it: add a student with no marks and check nothing crashes.",
      ],
      files: [{ name: "Gradebook.swift", code: S`
let students: [(name: String, marks: [Int])] = [
    ("Asha", [91, 88, 95]),
    ("Ravi", [72, 65, 80]),
    ("Meera", [55, 48, 62]),
    ("Kabir", []),
]

func average(_ marks: [Int]) -> Double? {
    guard !marks.isEmpty else { return nil }
    return Double(marks.reduce(0, +)) / Double(marks.count)
}

func grade(for average: Double) -> String {
    switch average {
    case 90...: return "A"
    case 75..<90: return "B"
    case 50..<75: return "C"
    default: return "F"
    }
}

let ranked = students
    .compactMap { s in average(s.marks).map { (name: s.name, avg: $0) } }
    .sorted { $0.avg > $1.avg }

var counts: [String: Int] = [:]
for (rank, s) in ranked.enumerated() {
    let g = grade(for: s.avg)
    counts[g, default: 0] += 1
    print("\(rank + 1). \(s.name): \(Int(s.avg)) (\(g))")
}

let noMarks = students.filter { $0.marks.isEmpty }.map { $0.name }
print("No marks yet:", noMarks)
for g in ["A", "B", "C", "F"] {
    print(g, counts[g] ?? 0)
}`, out: "1. Asha: 91 (A)\n2. Ravi: 72 (C)\n3. Meera: 55 (C)\nNo marks yet: [\"Kabir\"]\nA 1\nB 0\nC 2\nF 0" }],
      tests: [
        "Ranks are in order of average, highest first.",
        "Kabir (no marks) is reported, not crashed on.",
        "Change Ravi's marks to `[80, 85, 90]` and check his grade becomes B.",
        "Change `90...` to `90..<100` and explain what happens to a perfect 100 average.",
      ] },
  ],

  traps: [
    ["`let x = 10; x = 20`", "Compile error: constants can't be reassigned"],
    ["`7 / 2`", "`3` (integer division)"],
    ["`-7 % 2`", "`-1` (sign follows the left side)"],
    ["`Int(4.9)` and `Int(-4.9)`", "`4` and `-4` (truncates toward zero)"],
    ["`Int(\"abc\")`", "`nil` (the result is `Int?`)"],
    ["`let x = 10.5`", "`Double`, not `Float`"],
    ["`1...5` and `1..<5`", "5 values and 4 values"],
    ["`count++`", "Compile error: no `++` in Swift"],
    ["`Int.max + 1`", "Runtime crash (overflow)"],
    ["`Set([1, 1, 2]).count`", "`2`"],
    ["`dict[\"missing\"]`", "`nil`; present keys give `Optional(value)`"],
    ["`array[99]` on a short array", "Runtime crash, not `nil`"],
    ["`array.first` on an empty array", "`nil`"],
    ["`sort()` vs `sorted()`", "`sort()` mutates; `sorted()` returns a copy"],
    ["switch without `default` on an `Int`", "Compile error: not exhaustive"],
    ["`fallthrough`", "Runs the next case without checking it"],
    ["`repeat { } while false`", "Body runs once"],
    ["`inout` argument", "Must pass `&variable`, never a `let`"],
    ["`nilOptional!`", "Runtime crash"],
    ["`name[0]` on a String", "Compile error: no integer subscript"],
  ],

  quiz: [
    { q: "What type does Swift infer for `let x = 10.5`?", options: ["Float", "Double", "Decimal", "CGFloat"], answer: 1, why: "Decimal literals default to `Double`." },
    { q: "What does this print?", code: "print(9 / 4)", options: ["2.25", "2", "3", "Compile error"], answer: 1, why: "Both are `Int`, so it's integer division." },
    { q: "How many values are in `0..<5`?", options: ["4", "5", "6", "0"], answer: 1, why: "0, 1, 2, 3, 4: the half-open range excludes 5." },
    { q: "What is `Set([1, 1, 2, 3, 3]).count`?", options: ["5", "4", "3", "2"], answer: 2, why: "A set removes duplicates: {1, 2, 3}." },
    { q: "What does a dictionary subscript return for a missing key?", options: ["0", "An empty value", "nil", "It crashes"], answer: 2, why: "Subscripts return an optional; a missing key gives `nil`." },
    { q: "What does this print?", code: "print([1, 2, 3].reduce(10, +))", options: ["6", "10", "16", "15"], answer: 2, why: "Starts at 10, then adds 1, 2 and 3." },
    { q: "What does this return?", code: `["1", "abc", "3"].compactMap { Int($0) }`, options: ["[1, 0, 3]", "[1, 3]", "[1, nil, 3]", "Runtime error"], answer: 1, why: "`compactMap` drops the `nil` from `Int(\"abc\")`." },
    { q: "What happens when you force-unwrap a nil optional?", options: ["It returns 0", "It returns nil", "Runtime crash", "Compile error"], answer: 2, why: "The compiler can't know it's nil; the program traps when it runs." },
    { q: "Which statement unwraps an optional and requires the else branch to exit the scope?", options: ["if let", "guard let", "switch", "while let"], answer: 1 },
    { q: "Which symbol do you write before a variable passed to an `inout` parameter?", options: ["$", "@", "&", "*"], answer: 2 },
    { q: "Inside a closure, what is `$1`?", options: ["The first argument", "The second argument", "A binding", "The return value"], answer: 1, why: "Shorthand arguments count from `$0`." },
    { q: "Which loop always runs its body at least once?", options: ["for-in", "while", "repeat-while", "forEach"], answer: 2 },
    { q: "What does this print?", code: "let x: Int? = nil\nprint(x ?? 50)", options: ["nil", "Optional(50)", "50", "Crash"], answer: 2 },
    { q: "What does this print?", code: "var a = [1, 2]\nvar b = a\nb.append(3)\nprint(a.count)", options: ["2", "3", "Compile error", "1"], answer: 0, why: "Arrays are value types: `b` is a copy." },
    { q: "Which is true of Swift's `switch`?", options: ["Cases fall through unless you write break", "It must be exhaustive", "It only works on Int and String", "Cases can be empty"], answer: 1 },
    { q: "What does this print?", code: "let name: String? = \"Swift\"\nprint(name?.count)", options: ["5", "Optional(5)", "nil", "Compile error"], answer: 1, why: "Optional chaining always produces an optional." },
    { q: "What is `Int(-3.7)`?", options: ["-4", "-3", "-3.7", "nil"], answer: 1, why: "Converting to `Int` truncates toward zero." },
    { q: "Which of these compiles?", options: ["let c: Character = \"AB\"", "var n: Int = nil", "let t = (1, \"a\", true)", "count++"], answer: 2, why: "Tuples can mix types. The others: two characters, non-optional nil, no `++`." },
  ],

  viva: [
    ["Is Swift statically typed?", "Yes. Every value's type is known at compile time and never changes. Type inference only means you don't always have to write the type."],
    ["What's the difference between let and var?", "`let` is a constant that can't be reassigned; `var` can change. For value types, `let` also makes the whole value (including an array's elements) immutable."],
    ["What is an optional?", "A type that holds either a value or `nil`. It's an enum, `Optional<Wrapped>`, with cases `.some` and `.none`. It makes 'no value' explicit, so the compiler forces you to handle it."],
    ["Name ways to unwrap an optional.", "`if let`, `guard let`, `??` (nil-coalescing), `?.` (optional chaining), `!` (force unwrap), and `switch` on the optional."],
    ["if let vs guard let?", "`if let` unwraps inside its block. `guard let` unwraps for the rest of the scope, and its `else` must exit. Use `guard` for early exits."],
    ["What is a closure?", "A self-contained block of code that can be stored and passed around, and can capture variables from its surrounding scope. Functions are named closures."],
    ["What is a trailing closure?", "A closure argument written after the call's parentheses, used when the closure is the last argument: `numbers.sorted { $0 < $1 }`."],
    ["What does @escaping mean?", "The closure may be called after the function returns, so the function can store it. Closure parameters are non-escaping by default."],
    ["What is a higher-order function?", "A function that takes or returns a function: `map`, `filter`, `reduce`, `sorted(by:)`, `compactMap`."],
    ["map vs compactMap vs flatMap?", "`map` transforms each element. `compactMap` transforms and removes `nil` results. `flatMap` transforms each element into a sequence and joins them."],
    ["Array vs Set vs Dictionary?", "Array: ordered, allows duplicates, indexed. Set: unordered, unique, fast membership tests. Dictionary: unordered key-value pairs with unique keys."],
    ["Array vs tuple?", "An array is a variable-length list of one type. A tuple is a fixed group of values that can have different types."],
    ["Are arrays value types or reference types?", "Value types: assigning or passing one copies it (Swift copies lazily, only when one copy changes)."],
    ["What is inout?", "A parameter the function can modify, with the change visible to the caller. The caller passes `&variable`."],
    ["Why doesn't Swift have implicit fall-through?", "To prevent the classic bug of a missing `break`. When you really want it, write `fallthrough`."],
    ["What happens on integer overflow?", "A runtime trap (crash). Swift prefers crashing to silently wrong numbers. Wrapping operators `&+`, `&-` and `&*` exist when you want wrap-around."],
  ],
};
