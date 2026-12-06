/// SwiftUI-style app entry point: `@main struct MyApp: App { ... }`.
public protocol App {
    associatedtype Body: Scene
    @SceneBuilder var body: Body { get }
    init()
}

extension App {
    public static func main() {
        let app = Self()
        guard let root = app.body as? _RootScene else {
            fatalError("WebUI: only WindowGroup scenes are supported")
        }
        root._mount()
    }
}

public protocol Scene {}

protocol _RootScene {
    func _mount()
}

@resultBuilder
public enum SceneBuilder {
    public static func buildBlock<S: Scene>(_ scene: S) -> S { scene }
}

public struct WindowGroup<Content: View>: Scene, _RootScene {
    let content: Content

    public init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    func _mount() {
        WebUIHost.mount(content)
    }
}
