/// A piece of UI. Same shape as SwiftUI's `View`.
public protocol View {
    associatedtype Body: View
    @ViewBuilder var body: Self.Body { get }
}

extension Never: View {
    public var body: Never { fatalError("Never has no body") }
}

/// Views implemented by the framework itself (they have no `body`).
public protocol _PrimitiveView: View where Body == Never {}

extension _PrimitiveView {
    public var body: Never { fatalError("\(Self.self) is a primitive view and has no body") }
}

/// A primitive view that becomes exactly one DOM element.
public protocol _HostView: _PrimitiveView {
    static var _tag: String { get }
    func _props() -> _ElementProps
    /// Child content rendered inside the element, if any.
    var _content: (any View)? { get }
}

extension _HostView {
    public var _content: (any View)? { nil }
}

/// A primitive view that expands into zero or more sibling views
/// (TupleView, ForEach, if/else, Optional, Group, EmptyView).
/// It never gets a DOM element of its own.
public protocol _GroupView: _PrimitiveView {
    func _children() -> [_Child]
}

public struct _Child {
    public let key: String
    public let view: any View
    public init(key: String, view: any View) {
        self.key = key
        self.view = view
    }
}

/// Everything the renderer needs to know about one element.
public struct _ElementProps {
    public var text: String?
    public var classes: [String] = []
    public var styles: [String: String] = [:]
    public var attributes: [String: String] = [:]
    public var properties: [String: PropertyValue] = [:]
    public var events: [String: (EventData) -> Void] = [:]
    public init() {}
}

public enum PropertyValue: Equatable {
    case string(String)
    case bool(Bool)
}

public struct EventData {
    public var value: String?
    public var checked: Bool?
    public init(value: String? = nil, checked: Bool? = nil) {
        self.value = value
        self.checked = checked
    }
}

/// Calls `body` on an existential by opening it.
func _evaluateBody<V: View>(_ view: V) -> any View {
    view.body
}
