public typealias ElementID = Int

/// The only thing the core knows about the platform. The DOM backend implements it
/// with JavaScriptKit; tests implement it with an in-memory tree.
public protocol Renderer: AnyObject {
    func createElement(tag: String) -> ElementID
    func setText(_ element: ElementID, _ text: String)
    func setStyle(_ element: ElementID, name: String, value: String?)
    func setAttribute(_ element: ElementID, name: String, value: String?)
    func setProperty(_ element: ElementID, name: String, value: PropertyValue)
    /// Called once per (element, event). The core routes to the latest handler itself.
    func addEventListener(_ element: ElementID, event: String, handler: @escaping (EventData) -> Void)
    /// Move or insert `child` so it ends up at `index` among `parent`'s children.
    func insert(_ child: ElementID, into parent: ElementID, at index: Int)
    func remove(_ element: ElementID)
    /// Run `work` soon (e.g. on a microtask) — used to batch state changes.
    func schedule(_ work: @escaping () -> Void)
}

public final class Runtime {
    let renderer: Renderer
    private(set) var root: Node?
    private var dirty: [Node] = []
    private var flushScheduled = false

    public init(renderer: Renderer) {
        self.renderer = renderer
    }

    public func mount<V: View>(_ view: V, in container: ElementID) {
        let node = Node(runtime: self, key: "root", view: view, depth: 0)
        renderer.insert(node.element, into: container, at: 0)
        root = node
    }

    func enqueue(_ node: Node) {
        dirty.append(node)
        if !flushScheduled {
            flushScheduled = true
            renderer.schedule { [weak self] in self?.flush() }
        }
    }

    /// Re-render every invalidated node, parents before children.
    public func flush() {
        flushScheduled = false
        while !dirty.isEmpty {
            let batch = dirty.sorted { $0.depth < $1.depth }
            dirty.removeAll()
            for node in batch where node.isDirty && node.isMounted {
                node.render()
            }
        }
    }
}
