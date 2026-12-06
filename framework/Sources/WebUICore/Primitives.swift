// Built-in views. Layout in this spike is CSS flexbox (see web/webui.css);
// Phase 2 replaces it with a SwiftUI-style layout engine written in Swift.

public struct Text: _HostView {
    let content: String
    public init(_ content: String) { self.content = content }
    public init(verbatim content: String) { self.content = content }

    public static var _tag: String { "span" }
    public func _props() -> _ElementProps {
        var p = _ElementProps()
        p.text = content
        p.classes = ["webui-text"]
        return p
    }
}

public enum HorizontalAlignment {
    case leading, center, trailing
    var css: String {
        switch self {
        case .leading: return "flex-start"
        case .center: return "center"
        case .trailing: return "flex-end"
        }
    }
}

public enum VerticalAlignment {
    case top, center, bottom
    var css: String {
        switch self {
        case .top: return "flex-start"
        case .center: return "center"
        case .bottom: return "flex-end"
        }
    }
}

public struct Alignment {
    public var horizontal: HorizontalAlignment
    public var vertical: VerticalAlignment
    public init(horizontal: HorizontalAlignment, vertical: VerticalAlignment) {
        self.horizontal = horizontal
        self.vertical = vertical
    }
    public static let center = Alignment(horizontal: .center, vertical: .center)
    public static let leading = Alignment(horizontal: .leading, vertical: .center)
    public static let trailing = Alignment(horizontal: .trailing, vertical: .center)
    public static let top = Alignment(horizontal: .center, vertical: .top)
    public static let bottom = Alignment(horizontal: .center, vertical: .bottom)
    public static let topLeading = Alignment(horizontal: .leading, vertical: .top)
    public static let topTrailing = Alignment(horizontal: .trailing, vertical: .top)
    public static let bottomLeading = Alignment(horizontal: .leading, vertical: .bottom)
    public static let bottomTrailing = Alignment(horizontal: .trailing, vertical: .bottom)
}

func px(_ value: Double) -> String { "\(value)px" }

public struct VStack<Content: View>: _HostView {
    let alignment: HorizontalAlignment
    let spacing: Double?
    let content: Content

    public init(alignment: HorizontalAlignment = .center, spacing: Double? = nil, @ViewBuilder content: () -> Content) {
        self.alignment = alignment
        self.spacing = spacing
        self.content = content()
    }

    public static var _tag: String { "div" }
    public func _props() -> _ElementProps {
        var p = _ElementProps()
        p.classes = ["webui-vstack"]
        p.styles["align-items"] = alignment.css
        p.styles["gap"] = px(spacing ?? 8)
        return p
    }
    public var _content: (any View)? { content }
}

public struct HStack<Content: View>: _HostView {
    let alignment: VerticalAlignment
    let spacing: Double?
    let content: Content

    public init(alignment: VerticalAlignment = .center, spacing: Double? = nil, @ViewBuilder content: () -> Content) {
        self.alignment = alignment
        self.spacing = spacing
        self.content = content()
    }

    public static var _tag: String { "div" }
    public func _props() -> _ElementProps {
        var p = _ElementProps()
        p.classes = ["webui-hstack"]
        p.styles["align-items"] = alignment.css
        p.styles["gap"] = px(spacing ?? 8)
        return p
    }
    public var _content: (any View)? { content }
}

public struct ZStack<Content: View>: _HostView {
    let alignment: Alignment
    let content: Content

    public init(alignment: Alignment = .center, @ViewBuilder content: () -> Content) {
        self.alignment = alignment
        self.content = content()
    }

    public static var _tag: String { "div" }
    public func _props() -> _ElementProps {
        var p = _ElementProps()
        p.classes = ["webui-zstack"]
        p.styles["align-items"] = alignment.vertical.css
        p.styles["justify-items"] = alignment.horizontal.css
        return p
    }
    public var _content: (any View)? { content }
}

public struct Spacer: _HostView {
    let minLength: Double?
    public init(minLength: Double? = nil) { self.minLength = minLength }

    public static var _tag: String { "div" }
    public func _props() -> _ElementProps {
        var p = _ElementProps()
        p.classes = ["webui-spacer"]
        if let minLength { p.styles["--webui-spacer-min"] = px(minLength) }
        return p
    }
}

public struct Divider: _HostView {
    public init() {}
    public static var _tag: String { "div" }
    public func _props() -> _ElementProps {
        var p = _ElementProps()
        p.classes = ["webui-divider"]
        return p
    }
}

public struct ScrollView<Content: View>: _HostView {
    public enum Axis { case vertical, horizontal }
    let axis: Axis
    let content: Content

    public init(_ axis: Axis = .vertical, @ViewBuilder content: () -> Content) {
        self.axis = axis
        self.content = content()
    }

    public static var _tag: String { "div" }
    public func _props() -> _ElementProps {
        var p = _ElementProps()
        p.classes = ["webui-scroll", axis == .vertical ? "webui-scroll-v" : "webui-scroll-h"]
        return p
    }
    public var _content: (any View)? { content }
}

public struct Button<Label: View>: _HostView {
    let action: () -> Void
    let label: Label

    public init(action: @escaping () -> Void, @ViewBuilder label: () -> Label) {
        self.action = action
        self.label = label()
    }

    public static var _tag: String { "button" }
    public func _props() -> _ElementProps {
        var p = _ElementProps()
        p.classes = ["webui-button"]
        p.attributes["type"] = "button"
        let action = self.action
        p.events["click"] = { _ in action() }
        return p
    }
    public var _content: (any View)? { label }
}

extension Button where Label == Text {
    public init(_ title: String, action: @escaping () -> Void) {
        self.init(action: action) { Text(title) }
    }
}

public struct TextField: _HostView {
    let placeholder: String
    let text: Binding<String>

    public init(_ placeholder: String, text: Binding<String>) {
        self.placeholder = placeholder
        self.text = text
    }

    public static var _tag: String { "input" }
    public func _props() -> _ElementProps {
        var p = _ElementProps()
        p.classes = ["webui-textfield"]
        p.attributes["type"] = "text"
        p.attributes["placeholder"] = placeholder
        p.properties["value"] = .string(text.wrappedValue)
        let text = self.text
        p.events["input"] = { data in text.wrappedValue = data.value ?? "" }
        return p
    }
}

public struct Toggle<Label: View>: View {
    let isOn: Binding<Bool>
    let label: Label

    public init(isOn: Binding<Bool>, @ViewBuilder label: () -> Label) {
        self.isOn = isOn
        self.label = label()
    }

    public var body: some View {
        HStack {
            label
            Spacer()
            _Switch(isOn: isOn)
        }
    }
}

extension Toggle where Label == Text {
    public init(_ title: String, isOn: Binding<Bool>) {
        self.init(isOn: isOn) { Text(title) }
    }
}

struct _Switch: _HostView {
    let isOn: Binding<Bool>

    static var _tag: String { "input" }
    func _props() -> _ElementProps {
        var p = _ElementProps()
        p.classes = ["webui-switch"]
        p.attributes["type"] = "checkbox"
        p.attributes["role"] = "switch"
        p.properties["checked"] = .bool(isOn.wrappedValue)
        let isOn = self.isOn
        p.events["change"] = { data in isOn.wrappedValue = data.checked ?? false }
        return p
    }
}
