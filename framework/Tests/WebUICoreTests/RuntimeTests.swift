import XCTest
@testable import WebUICore

private func mount<V: View>(_ view: V) -> TestRenderer {
    let renderer = TestRenderer()
    let runtime = Runtime(renderer: renderer)
    runtime.mount(view, in: 0)
    retained.append(runtime)
    return renderer
}

private var retained: [Runtime] = []

final class RuntimeTests: XCTestCase {
    func testStaticTree() {
        struct V: View {
            var body: some View {
                VStack {
                    Text("a")
                    HStack { Text("b"); Text("c") }
                }
            }
        }
        let r = mount(V())
        XCTAssertEqual(r.texts(), ["a", "b", "c"])
    }

    func testStateUpdateReusesElements() {
        struct Counter: View {
            @State var count = 0
            var body: some View {
                VStack {
                    Text("Count: \(count)")
                    Button("+") { count += 1 }
                }
            }
        }
        let r = mount(Counter())
        let created = r.createCount
        r.fire("click", on: "+")
        r.fire("click", on: "+")
        XCTAssertEqual(r.texts(), ["Count: 2", "+"])
        XCTAssertEqual(r.createCount, created, "a state change must patch, not recreate, elements")
    }

    func testConditionalSwapsBranches() {
        struct V: View {
            @State var on = false
            var body: some View {
                VStack {
                    if on { Text("yes") } else { Text("no") }
                    Button("flip") { on.toggle() }
                }
            }
        }
        let r = mount(V())
        XCTAssertEqual(r.texts(), ["no", "flip"])
        r.fire("click", on: "flip")
        XCTAssertEqual(r.texts(), ["yes", "flip"])
    }

    func testChildStateSurvivesParentRerender() {
        struct Child: View {
            @State var n = 0
            var body: some View { Button("child \(n)") { n += 1 } }
        }
        struct Parent: View {
            @State var p = 0
            var body: some View {
                VStack {
                    Child()
                    Button("parent \(p)") { p += 1 }
                }
            }
        }
        let r = mount(Parent())
        r.fire("click", on: "child 0")
        r.fire("click", on: "parent 0")
        XCTAssertEqual(r.texts(), ["child 1", "parent 1"])
    }

    func testForEachKeepsIdentityOnReorder() {
        struct Row: View {
            let label: String
            @State var taps = 0
            var body: some View { Button("\(label):\(taps)") { taps += 1 } }
        }
        struct List: View {
            @State var items = ["a", "b", "c"]
            var body: some View {
                VStack {
                    ForEach(items, id: \.self) { Row(label: $0) }
                    Button("reverse") { items.reverse() }
                }
            }
        }
        let r = mount(List())
        r.fire("click", on: "a:0")
        let created = r.createCount
        r.fire("click", on: "reverse")
        XCTAssertEqual(r.texts(), ["c:0", "b:0", "a:1", "reverse"])
        XCTAssertEqual(r.createCount, created, "reordering must move elements, not recreate them")
    }

    func testTextFieldBinding() {
        struct V: View {
            @State var name = ""
            var body: some View {
                VStack {
                    TextField("name", text: $name)
                    Text("hi \(name)")
                }
            }
        }
        let r = mount(V())
        let input = r.all().first { $0.tag == "input" }!
        input.listeners["input"]!(EventData(value: "Ada"))
        XCTAssertEqual(r.texts(), ["hi Ada"])
        XCTAssertEqual(input.properties["value"], .string("Ada"))
    }

    func testStateChangeOutsideEventIsBatched() {
        final class Box { var bump: (() -> Void)? }
        struct V: View {
            let box: Box
            @State var n = 0
            var body: some View {
                box.bump = { n += 1 }
                return Text("n=\(n)")
            }
        }
        let box = Box()
        let r = mount(V(box: box))
        box.bump?()
        box.bump?()
        XCTAssertEqual(r.texts(), ["n=0"], "no render until the scheduled flush")
        r.runScheduled()
        XCTAssertEqual(r.texts(), ["n=2"])
    }

    func testCustomViewModifierWithState() {
        struct Tappable: ViewModifier {
            @State var count = 0
            func body(content: Content) -> some View {
                VStack {
                    content
                    Button("mod \(count)") { count += 1 }
                }
            }
        }
        let r = mount(Text("x").modifier(Tappable()))
        r.fire("click", on: "mod 0")
        XCTAssertEqual(r.texts(), ["x", "mod 1"])
    }
}
