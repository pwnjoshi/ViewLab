/// A color. Also a view that fills the space it is offered, like SwiftUI's `Color`.
public struct Color: _HostView, Equatable {
    public let css: String
    public init(css: String) { self.css = css }

    public init(red: Double, green: Double, blue: Double, opacity: Double = 1) {
        func c(_ v: Double) -> Int { Int((min(max(v, 0), 1) * 255).rounded()) }
        css = "rgba(\(c(red)), \(c(green)), \(c(blue)), \(min(max(opacity, 0), 1)))"
    }

    public func opacity(_ value: Double) -> Color {
        Color(css: "color-mix(in srgb, \(css) \(Int((value * 100).rounded()))%, transparent)")
    }

    // iOS light-mode system colors.
    public static let red = Color(css: "#FF3B30")
    public static let orange = Color(css: "#FF9500")
    public static let yellow = Color(css: "#FFCC00")
    public static let green = Color(css: "#34C759")
    public static let mint = Color(css: "#00C7BE")
    public static let teal = Color(css: "#30B0C7")
    public static let cyan = Color(css: "#32ADE6")
    public static let blue = Color(css: "#007AFF")
    public static let indigo = Color(css: "#5856D6")
    public static let purple = Color(css: "#AF52DE")
    public static let pink = Color(css: "#FF2D55")
    public static let brown = Color(css: "#A2845E")
    public static let gray = Color(css: "#8E8E93")
    public static let black = Color(css: "#000000")
    public static let white = Color(css: "#FFFFFF")
    public static let clear = Color(css: "transparent")
    public static let primary = Color(css: "#000000")
    public static let secondary = Color(css: "rgba(60, 60, 67, 0.6)")
    public static let accentColor = blue

    public static var _tag: String { "div" }
    public func _props() -> _ElementProps {
        var p = _ElementProps()
        p.classes = ["webui-color"]
        p.styles["background-color"] = css
        return p
    }
}

public struct Font: Equatable {
    public enum Weight: Equatable {
        case ultraLight, thin, light, regular, medium, semibold, bold, heavy, black
        var css: String {
            switch self {
            case .ultraLight: return "100"
            case .thin: return "200"
            case .light: return "300"
            case .regular: return "400"
            case .medium: return "500"
            case .semibold: return "600"
            case .bold: return "700"
            case .heavy: return "800"
            case .black: return "900"
            }
        }
    }

    public var size: Double
    public var weight: Weight

    public static func system(size: Double, weight: Weight = .regular) -> Font {
        Font(size: size, weight: weight)
    }

    public func weight(_ weight: Weight) -> Font { Font(size: size, weight: weight) }
    public func bold() -> Font { weight(.bold) }

    // iOS default Dynamic Type sizes.
    public static let largeTitle = Font(size: 34, weight: .regular)
    public static let title = Font(size: 28, weight: .regular)
    public static let title2 = Font(size: 22, weight: .regular)
    public static let title3 = Font(size: 20, weight: .regular)
    public static let headline = Font(size: 17, weight: .semibold)
    public static let body = Font(size: 17, weight: .regular)
    public static let callout = Font(size: 16, weight: .regular)
    public static let subheadline = Font(size: 15, weight: .regular)
    public static let footnote = Font(size: 13, weight: .regular)
    public static let caption = Font(size: 12, weight: .regular)
    public static let caption2 = Font(size: 11, weight: .regular)
}

public struct Edge {
    public struct Set: OptionSet {
        public let rawValue: Int
        public init(rawValue: Int) { self.rawValue = rawValue }
        public static let top = Set(rawValue: 1)
        public static let leading = Set(rawValue: 2)
        public static let bottom = Set(rawValue: 4)
        public static let trailing = Set(rawValue: 8)
        public static let horizontal: Set = [.leading, .trailing]
        public static let vertical: Set = [.top, .bottom]
        public static let all: Set = [.top, .leading, .bottom, .trailing]
    }
}
