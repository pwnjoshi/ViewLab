@resultBuilder
public enum ViewBuilder {
    public static func buildBlock() -> EmptyView { EmptyView() }

    public static func buildBlock<Content: View>(_ content: Content) -> Content { content }

    public static func buildBlock<each Content: View>(_ content: repeat each Content) -> TupleView<(repeat each Content)> {
        TupleView((repeat each content))
    }

    public static func buildIf<Content: View>(_ content: Content?) -> Content? { content }

    public static func buildEither<T: View, F: View>(first: T) -> _ConditionalContent<T, F> {
        _ConditionalContent(storage: .trueContent(first))
    }

    public static func buildEither<T: View, F: View>(second: F) -> _ConditionalContent<T, F> {
        _ConditionalContent(storage: .falseContent(second))
    }

    public static func buildLimitedAvailability<Content: View>(_ content: Content) -> Content { content }
}

public struct EmptyView: _GroupView {
    public init() {}
    public func _children() -> [_Child] { [] }
}

public struct TupleView<T>: _GroupView {
    public let value: T
    public init(_ value: T) { self.value = value }

    public func _children() -> [_Child] {
        // Tuple elements, in order. Mirror is the simplest way to walk a tuple of any arity.
        Mirror(reflecting: value).children.enumerated().compactMap { index, child in
            guard let view = child.value as? any View else { return nil }
            return _Child(key: "\(index)", view: view)
        }
    }
}

public struct _ConditionalContent<TrueContent: View, FalseContent: View>: _GroupView {
    enum Storage {
        case trueContent(TrueContent)
        case falseContent(FalseContent)
    }
    let storage: Storage

    public func _children() -> [_Child] {
        switch storage {
        case .trueContent(let v): return [_Child(key: "t", view: v)]
        case .falseContent(let v): return [_Child(key: "f", view: v)]
        }
    }
}

extension Optional: View, _PrimitiveView, _GroupView where Wrapped: View {
    public typealias Body = Never
    public func _children() -> [_Child] {
        switch self {
        case .some(let v): return [_Child(key: "s", view: v)]
        case .none: return []
        }
    }
}

public struct Group<Content: View>: _GroupView {
    let content: Content
    public init(@ViewBuilder content: () -> Content) { self.content = content() }
    public func _children() -> [_Child] { [_Child(key: "g", view: content)] }
}

public struct ForEach<Data: RandomAccessCollection, ID: Hashable, Content: View>: _GroupView {
    let data: Data
    let id: KeyPath<Data.Element, ID>
    let content: (Data.Element) -> Content

    public init(_ data: Data, id: KeyPath<Data.Element, ID>, @ViewBuilder content: @escaping (Data.Element) -> Content) {
        self.data = data
        self.id = id
        self.content = content
    }

    public func _children() -> [_Child] {
        // Key = the element's id, so reordering/removing keeps each row's identity (and its @State).
        data.map { element in _Child(key: "#\(element[keyPath: id])", view: content(element)) }
    }
}

extension ForEach where Data.Element: Identifiable, ID == Data.Element.ID {
    public init(_ data: Data, @ViewBuilder content: @escaping (Data.Element) -> Content) {
        self.init(data, id: \.id, content: content)
    }
}

extension ForEach where Data == Range<Int>, ID == Int {
    public init(_ data: Range<Int>, @ViewBuilder content: @escaping (Int) -> Content) {
        self.init(data, id: \.self, content: content)
    }
}
