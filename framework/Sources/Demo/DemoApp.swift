import WebUI

@main
struct DemoApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}

struct ContentView: View {
    @State private var count = 0
    @State private var name = ""
    @State private var showTodos = true

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("WebUI spike").font(.largeTitle).bold()
            Text("SwiftUI-style code → WebAssembly → DOM")
                .foregroundStyle(.secondary)

            Divider()

            HStack(spacing: 12) {
                Button("−") { count -= 1 }
                Text("Count: \(count)").font(.title2)
                Button("+") { count += 1 }
            }

            TextField("Your name", text: $name)
            if !name.isEmpty {
                Text("Hello, \(name)!").foregroundStyle(.blue)
            }

            Toggle("Show todo list", isOn: $showTodos)
            if showTodos {
                TodoList()
            }
        }
        .padding(24)
        .background(.white)
        .cornerRadius(16)
        .frame(width: 380)
    }
}

struct Todo: Identifiable {
    let id: Int
    var title: String
    var done = false
}

struct TodoList: View {
    @State private var todos = [
        Todo(id: 1, title: "Compile Swift to Wasm"),
        Todo(id: 2, title: "Diff the view graph"),
        Todo(id: 3, title: "Write a layout engine"),
    ]
    @State private var nextID = 4

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(todos) { todo in
                TodoRow(todo: todo, onToggle: { toggle(todo.id) }, onDelete: { delete(todo.id) })
            }
            HStack {
                Button("Add") {
                    todos.append(Todo(id: nextID, title: "Task #\(nextID)"))
                    nextID += 1
                }
                Spacer()
                Button("Reverse") { todos.reverse() }
            }
        }
    }

    private func toggle(_ id: Int) {
        if let i = todos.firstIndex(where: { $0.id == id }) { todos[i].done.toggle() }
    }

    private func delete(_ id: Int) {
        todos.removeAll { $0.id == id }
    }
}

/// Has its own @State (hover-free "tap count") to show that row identity
/// follows the todo's id when the list is reversed.
struct TodoRow: View {
    let todo: Todo
    let onToggle: () -> Void
    let onDelete: () -> Void
    @State private var taps = 0

    var body: some View {
        HStack(spacing: 10) {
            Button(todo.done ? "☑" : "☐") { onToggle() }
            Text(todo.title).opacity(todo.done ? 0.4 : 1)
            Spacer()
            Text("taps: \(taps)").font(.caption).foregroundStyle(.secondary)
                .onTapGesture { taps += 1 }
            Button("✕") { onDelete() }.foregroundStyle(.red)
        }
    }
}
