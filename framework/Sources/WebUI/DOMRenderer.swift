@_exported import WebUICore
import JavaScriptKit

/// Applies the core's element operations to the real DOM through JavaScriptKit.
public final class DOMRenderer: Renderer {
    private let document = JSObject.global.document.object!
    private var elements: [JSObject] = []
    private var closures: [JSClosure] = []
    private var pending: [() -> Void] = []
    private var flushClosure: JSClosure!

    public init() {
        flushClosure = JSClosure { [weak self] _ in
            guard let self else { return .undefined }
            let work = self.pending
            self.pending.removeAll()
            for item in work { item() }
            return .undefined
        }
    }

    /// Registers an existing DOM element (e.g. the mount container).
    public func adopt(_ object: JSObject) -> ElementID {
        elements.append(object)
        return elements.count - 1
    }

    public func createElement(tag: String) -> ElementID {
        adopt(document.createElement!(tag).object!)
    }

    public func setText(_ element: ElementID, _ text: String) {
        elements[element]["textContent"] = .string(text)
    }

    public func setStyle(_ element: ElementID, name: String, value: String?) {
        let style = elements[element]["style"].object!
        if let value {
            _ = style.setProperty!(name, value)
        } else {
            _ = style.removeProperty!(name)
        }
    }

    public func setAttribute(_ element: ElementID, name: String, value: String?) {
        let el = elements[element]
        if let value {
            _ = el.setAttribute!(name, value)
        } else {
            _ = el.removeAttribute!(name)
        }
    }

    public func setProperty(_ element: ElementID, name: String, value: PropertyValue) {
        let el = elements[element]
        let jsValue: JSValue
        switch value {
        case .string(let s): jsValue = .string(s)
        case .bool(let b): jsValue = .boolean(b)
        }
        // Skip no-op writes so we don't move the caret in a focused <input>.
        if el[name] != jsValue {
            el[name] = jsValue
        }
    }

    public func addEventListener(_ element: ElementID, event: String, handler: @escaping (EventData) -> Void) {
        let closure = JSClosure { args in
            var data = EventData()
            if let target = args.first?.object?["target"].object {
                data.value = target["value"].string
                data.checked = target["checked"].boolean
            }
            handler(data)
            return .undefined
        }
        closures.append(closure)
        _ = elements[element].addEventListener!(event, closure)
    }

    public func insert(_ child: ElementID, into parent: ElementID, at index: Int) {
        let parentEl = elements[parent]
        let reference = parentEl["childNodes"].object![index]
        _ = parentEl.insertBefore!(elements[child], reference.isUndefined ? JSValue.null : reference)
    }

    public func remove(_ element: ElementID) {
        _ = elements[element].remove!()
    }

    public func schedule(_ work: @escaping () -> Void) {
        pending.append(work)
        if pending.count == 1 {
            _ = JSObject.global.queueMicrotask!(flushClosure)
        }
    }
}

/// Keeps runtimes alive after `main` returns; the page keeps calling into them.
nonisolated(unsafe) private var liveRuntimes: [Runtime] = []

public enum WebUIHost {
    /// Mounts `view` into the first element matching `selector`.
    public static func mount<V: View>(_ view: V, selector: String = "#root") {
        let renderer = DOMRenderer()
        guard let container = JSObject.global.document.object!.querySelector!(selector).object else {
            fatalError("WebUI: no element matches \(selector)")
        }
        let runtime = Runtime(renderer: renderer)
        runtime.mount(view, in: renderer.adopt(container))
        liveRuntimes.append(runtime)
    }
}
