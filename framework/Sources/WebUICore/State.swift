/// Where a piece of `@State` actually lives. Owned by the view-graph node,
/// so it survives the view struct being recreated on every parent render.
final class StateStorage {
    var value: Any
    weak var node: Node?
    init(value: Any) { self.value = value }
}

final class StateCell<Value> {
    let initial: Value
    var storage: StateStorage?
    init(initial: Value) { self.initial = initial }
}

protocol _StateProperty {
    func _makeStorage() -> StateStorage
    func _install(_ storage: StateStorage)
}

@propertyWrapper
public struct State<Value> {
    let cell: StateCell<Value>

    public init(wrappedValue: Value) {
        cell = StateCell(initial: wrappedValue)
    }

    public init(initialValue: Value) {
        self.init(wrappedValue: initialValue)
    }

    public var wrappedValue: Value {
        get {
            guard let storage = cell.storage else { return cell.initial }
            return storage.value as! Value
        }
        nonmutating set {
            guard let storage = cell.storage else {
                // Same as SwiftUI: writing @State outside of a rendered view has no effect.
                return
            }
            storage.value = newValue
            storage.node?.setNeedsRender()
        }
    }

    public var projectedValue: Binding<Value> {
        Binding(get: { self.wrappedValue }, set: { self.wrappedValue = $0 })
    }
}

extension State: _StateProperty {
    func _makeStorage() -> StateStorage { StateStorage(value: cell.initial) }
    func _install(_ storage: StateStorage) { cell.storage = storage }
}

@propertyWrapper
@dynamicMemberLookup
public struct Binding<Value> {
    let getValue: () -> Value
    let setValue: (Value) -> Void

    public init(get: @escaping () -> Value, set: @escaping (Value) -> Void) {
        getValue = get
        setValue = set
    }

    public init(projectedValue: Binding<Value>) {
        self = projectedValue
    }

    public static func constant(_ value: Value) -> Binding<Value> {
        Binding(get: { value }, set: { _ in })
    }

    public var wrappedValue: Value {
        get { getValue() }
        nonmutating set { setValue(newValue) }
    }

    public var projectedValue: Binding<Value> { self }

    public subscript<T>(dynamicMember keyPath: WritableKeyPath<Value, T>) -> Binding<T> {
        Binding<T>(
            get: { self.wrappedValue[keyPath: keyPath] },
            set: { newValue in
                var copy = self.wrappedValue
                copy[keyPath: keyPath] = newValue
                self.wrappedValue = copy
            }
        )
    }
}
