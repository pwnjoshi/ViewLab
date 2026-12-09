import SwiftUI

@main
struct RecipeBoxApp: App {
    @State private var store = RecipeStore()
    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(store)
        }
    }
}
