/// Lets a composite view expose extra values whose @State should be tracked
/// (used by ModifiedContent so custom ViewModifiers can have @State).
protocol _StateHost {
    var _stateHostValue: Any { get }
}

/// One node of the persistent view graph. Owns one DOM element and the @State
/// of its view. View structs are thrown away every render; nodes are not.
final class Node {
    unowned let runtime: Runtime
    let key: String
    let typeID: ObjectIdentifier
    let element: ElementID
    let depth: Int
    let isHost: Bool

    private(set) var view: any View
    private var children: [Node] = []
    private var storages: [StateStorage] = []
    private var applied = _ElementProps()
    private var handlers: [String: (EventData) -> Void] = [:]
    private var listening: Set<String> = []

    private(set) var isDirty = false
    private(set) var isMounted = true

    init(runtime: Runtime, key: String, view: any View, depth: Int) {
        self.runtime = runtime
        self.key = key
        self.view = view
        self.depth = depth
        self.typeID = ObjectIdentifier(type(of: view))

        if let host = view as? any _HostView {
            isHost = true
            element = runtime.renderer.createElement(tag: type(of: host)._tag)
        } else {
            // Composite views get a `display: contents` wrapper so their body's
            // children take part in the parent's layout directly.
            isHost = false
            element = runtime.renderer.createElement(tag: "div")
            runtime.renderer.setAttribute(element, name: "class", value: "webui-view")
            runtime.renderer.setAttribute(element, name: "data-view", value: "\(type(of: view))")
        }
        render()
    }

    func update(with newView: any View) {
        view = newView
        render()
    }

    func setNeedsRender() {
        guard isMounted, !isDirty else { return }
        isDirty = true
        runtime.enqueue(self)
    }

    func render() {
        isDirty = false
        let childViews: [_Child]
        if let host = view as? any _HostView {
            apply(host._props())
            childViews = host._content.map { flatten($0, prefix: "") } ?? []
        } else {
            bindState()
            childViews = flatten(_evaluateBody(view), prefix: "")
        }
        reconcile(childViews)
    }

    func unmount() {
        isMounted = false
        for storage in storages { storage.node = nil }
        for child in children { child.unmount() }
    }

    // MARK: - State

    private func bindState() {
        var props: [_StateProperty] = []
        Node.collectState(Mirror(reflecting: view), into: &props)
        if let host = view as? _StateHost {
            Node.collectState(Mirror(reflecting: host._stateHostValue), into: &props)
        }
        for (index, prop) in props.enumerated() {
            if index < storages.count {
                prop._install(storages[index])
            } else {
                let storage = prop._makeStorage()
                storage.node = self
                storages.append(storage)
                prop._install(storage)
            }
        }
    }

    private static func collectState(_ mirror: Mirror, into props: inout [_StateProperty]) {
        for child in mirror.children {
            if let prop = child.value as? _StateProperty { props.append(prop) }
        }
    }

    // MARK: - Element props

    private func apply(_ new: _ElementProps) {
        let r = runtime.renderer

        if new.text != applied.text, let text = new.text {
            r.setText(element, text)
        }

        let newClass = new.classes.joined(separator: " ")
        if newClass != applied.classes.joined(separator: " ") {
            r.setAttribute(element, name: "class", value: newClass.isEmpty ? nil : newClass)
        }

        for (name, value) in new.styles where applied.styles[name] != value {
            r.setStyle(element, name: name, value: value)
        }
        for name in applied.styles.keys where new.styles[name] == nil {
            r.setStyle(element, name: name, value: nil)
        }

        for (name, value) in new.attributes where applied.attributes[name] != value {
            r.setAttribute(element, name: name, value: value)
        }
        for name in applied.attributes.keys where new.attributes[name] == nil {
            r.setAttribute(element, name: name, value: nil)
        }

        // Properties (input value, checked) are always pushed: the user may have
        // changed the DOM since our last render. The renderer skips no-op writes.
        for (name, value) in new.properties {
            r.setProperty(element, name: name, value: value)
        }

        handlers = new.events
        for name in new.events.keys where !listening.contains(name) {
            listening.insert(name)
            r.addEventListener(element, event: name) { [weak self] data in
                self?.handle(name, data)
            }
        }

        applied = new
    }

    private func handle(_ event: String, _ data: EventData) {
        guard isMounted, let handler = handlers[event] else { return }
        handler(data)
        runtime.flush()
    }

    // MARK: - Children

    /// Expands group views (tuples, ForEach, if/else...) into a flat, keyed list.
    private func flatten(_ view: any View, prefix: String) -> [_Child] {
        if let group = view as? any _GroupView {
            return group._children().flatMap { flatten($0.view, prefix: prefix + $0.key + "/") }
        }
        return [_Child(key: prefix, view: view)]
    }

    /// Keyed diff: reuse a node when key and view type match, otherwise replace it.
    private func reconcile(_ newChildren: [_Child]) {
        let r = runtime.renderer
        var old: [String: Node] = [:]
        for child in children where old[child.key] == nil {
            old[child.key] = child
        }

        var next: [Node] = []
        next.reserveCapacity(newChildren.count)
        for item in newChildren {
            let typeID = ObjectIdentifier(type(of: item.view))
            if let existing = old[item.key], existing.typeID == typeID {
                old[item.key] = nil
                existing.update(with: item.view)
                next.append(existing)
            } else {
                next.append(Node(runtime: runtime, key: item.key, view: item.view, depth: depth + 1))
            }
        }

        // Remove nodes that disappeared.
        var current = children.map(\.element)
        for gone in old.values {
            r.remove(gone.element)
            gone.unmount()
            current.removeAll { $0 == gone.element }
        }
        // Also drop duplicate-key leftovers that were never put in `old`.
        let kept = Set(next.map(\.element))
        for child in children where !kept.contains(child.element) && current.contains(child.element) {
            r.remove(child.element)
            child.unmount()
            current.removeAll { $0 == child.element }
        }

        // Fix up order with minimal moves. Positions < i are already correct,
        // so the node we want at i is never before i in the DOM.
        for (i, node) in next.enumerated() {
            if i < current.count, current[i] == node.element { continue }
            r.insert(node.element, into: element, at: i)
            current.removeAll { $0 == node.element }
            current.insert(node.element, at: i)
        }

        children = next
    }
}
