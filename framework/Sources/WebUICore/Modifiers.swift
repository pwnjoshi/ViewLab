/// Built-in modifiers wrap their content in one element, in call order.
/// That keeps SwiftUI's ordering semantics: `.padding().background(.red)`
/// differs from `.background(.red).padding()`.
public struct _ModifiedElement<Content: View>: _HostView {
    let content: Content
    let props: _ElementProps

    public static var _tag: String { "div" }
    public func _props() -> _ElementProps { props }
    public var _content: (any View)? { content }
}

extension View {
    func _wrap(_ configure: (inout _ElementProps) -> Void) -> _ModifiedElement<Self> {
        var p = _ElementProps()
        p.classes = ["webui-mod"]
        configure(&p)
        return _ModifiedElement(content: self, props: p)
    }

    public func padding(_ length: Double) -> some View {
        padding(.all, length)
    }

    public func padding(_ edges: Edge.Set = .all, _ length: Double? = nil) -> some View {
        let value = px(length ?? 16)
        return _wrap { p in
            if edges.contains(.top) { p.styles["padding-top"] = value }
            if edges.contains(.leading) { p.styles["padding-left"] = value }
            if edges.contains(.bottom) { p.styles["padding-bottom"] = value }
            if edges.contains(.trailing) { p.styles["padding-right"] = value }
        }
    }

    public func background(_ color: Color) -> some View {
        _wrap { $0.styles["background-color"] = color.css }
    }

    public func foregroundStyle(_ color: Color) -> some View {
        _wrap { p in
            p.classes.append("webui-fg")
            p.styles["color"] = color.css
        }
    }

    public func foregroundColor(_ color: Color?) -> some View {
        _wrap { p in
            guard let color else { return }
            p.classes.append("webui-fg")
            p.styles["color"] = color.css
        }
    }

    public func font(_ font: Font?) -> some View {
        _wrap { p in
            guard let font else { return }
            p.styles["font-size"] = px(font.size)
            p.styles["font-weight"] = font.weight.css
        }
    }

    public func fontWeight(_ weight: Font.Weight?) -> some View {
        _wrap { p in if let weight { p.styles["font-weight"] = weight.css } }
    }

    public func bold(_ isActive: Bool = true) -> some View {
        fontWeight(isActive ? .bold : nil)
    }

    public func italic(_ isActive: Bool = true) -> some View {
        _wrap { p in if isActive { p.styles["font-style"] = "italic" } }
    }

    public func frame(width: Double? = nil, height: Double? = nil, alignment: Alignment = .center) -> some View {
        _wrap { p in
            p.classes.append("webui-frame")
            if let width { p.styles["width"] = px(width) }
            if let height { p.styles["height"] = px(height) }
            p.styles["justify-content"] = alignment.vertical.css
            p.styles["align-items"] = alignment.horizontal.css
        }
    }

    /// Flexible frame. `maxWidth: .infinity` / `maxHeight: .infinity` fill the parent stack.
    public func frame(
        minWidth: Double? = nil, maxWidth: Double? = nil,
        minHeight: Double? = nil, maxHeight: Double? = nil,
        alignment: Alignment = .center
    ) -> some View {
        _wrap { p in
            p.classes.append("webui-frame")
            if let minWidth { p.styles["min-width"] = px(minWidth) }
            if let minHeight { p.styles["min-height"] = px(minHeight) }
            if let maxWidth {
                if maxWidth == .infinity { p.classes.append("webui-fill-w") } else { p.styles["max-width"] = px(maxWidth) }
            }
            if let maxHeight {
                if maxHeight == .infinity { p.classes.append("webui-fill-h") } else { p.styles["max-height"] = px(maxHeight) }
            }
            p.styles["justify-content"] = alignment.vertical.css
            p.styles["align-items"] = alignment.horizontal.css
        }
    }

    public func cornerRadius(_ radius: Double) -> some View {
        _wrap { p in
            p.styles["border-radius"] = px(radius)
            p.styles["overflow"] = "hidden"
        }
    }

    public func opacity(_ value: Double) -> some View {
        _wrap { $0.styles["opacity"] = "\(value)" }
    }

    public func onTapGesture(perform action: @escaping () -> Void) -> some View {
        _wrap { p in
            p.styles["cursor"] = "pointer"
            p.events["click"] = { _ in action() }
        }
    }
}

// MARK: - Custom modifiers (SwiftUI's ViewModifier)

public protocol ViewModifier {
    associatedtype Body: View
    typealias Content = _ViewModifier_Content
    @ViewBuilder func body(content: Content) -> Body
}

/// Stands in for the modified view inside `ViewModifier.body(content:)`.
public struct _ViewModifier_Content: _GroupView {
    let view: any View
    public func _children() -> [_Child] { [_Child(key: "c", view: view)] }
}

public struct ModifiedContent<Content: View, Modifier: ViewModifier>: View, _StateHost {
    public let content: Content
    public let modifier: Modifier

    public init(content: Content, modifier: Modifier) {
        self.content = content
        self.modifier = modifier
    }

    public var body: Modifier.Body {
        modifier.body(content: _ViewModifier_Content(view: content))
    }

    var _stateHostValue: Any { modifier }
}

extension View {
    public func modifier<M: ViewModifier>(_ modifier: M) -> ModifiedContent<Self, M> {
        ModifiedContent(content: self, modifier: modifier)
    }
}
