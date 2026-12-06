@testable import WebUICore

/// In-memory DOM so the core can be tested natively, without a browser.
final class TestRenderer: Renderer {
    final class Element {
        let id: ElementID
        let tag: String
        var text = ""
        var styles: [String: String] = [:]
        var attributes: [String: String] = [:]
        var properties: [String: PropertyValue] = [:]
        var listeners: [String: (EventData) -> Void] = [:]
        var children: [Element] = []
        weak var parent: Element?
        init(id: ElementID, tag: String) { self.id = id; self.tag = tag }
    }

    private(set) var elements: [Element] = []
    private(set) var createCount = 0
    private var scheduled: [() -> Void] = []

    let root: Element

    init() {
        root = Element(id: 0, tag: "root")
        elements.append(root)
    }

    func createElement(tag: String) -> ElementID {
        createCount += 1
        let el = Element(id: elements.count, tag: tag)
        elements.append(el)
        return el.id
    }

    func setText(_ element: ElementID, _ text: String) { elements[element].text = text }
    func setStyle(_ element: ElementID, name: String, value: String?) { elements[element].styles[name] = value }
    func setAttribute(_ element: ElementID, name: String, value: String?) { elements[element].attributes[name] = value }
    func setProperty(_ element: ElementID, name: String, value: PropertyValue) { elements[element].properties[name] = value }
    func addEventListener(_ element: ElementID, event: String, handler: @escaping (EventData) -> Void) {
        elements[element].listeners[event] = handler
    }

    func insert(_ child: ElementID, into parent: ElementID, at index: Int) {
        let c = elements[child], p = elements[parent]
        c.parent?.children.removeAll { $0 === c }
        p.children.insert(c, at: min(index, p.children.count))
        c.parent = p
    }

    func remove(_ element: ElementID) {
        let el = elements[element]
        el.parent?.children.removeAll { $0 === el }
        el.parent = nil
    }

    func schedule(_ work: @escaping () -> Void) { scheduled.append(work) }

    func runScheduled() {
        let work = scheduled
        scheduled.removeAll()
        work.forEach { $0() }
    }

    // MARK: - Queries

    /// Visible text in document order, skipping wrapper-only elements.
    func texts(_ el: Element? = nil) -> [String] {
        let el = el ?? root
        return (el.text.isEmpty ? [] : [el.text]) + el.children.flatMap { texts($0) }
    }

    func all(_ el: Element? = nil) -> [Element] {
        let el = el ?? root
        return [el] + el.children.flatMap { all($0) }
    }

    /// The first element whose subtree text equals `label` and that listens for `event`.
    func target(_ label: String, event: String = "click") -> Element? {
        all().last { $0.listeners[event] != nil && texts($0).joined() == label }
    }

    func fire(_ event: String, on label: String, data: EventData = EventData()) {
        guard let el = target(label, event: event) else { fatalError("no \(event) target labelled \(label)") }
        el.listeners[event]!(data)
    }
}
