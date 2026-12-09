import SwiftUI

struct ContentView: View {
    @Environment(RecipeStore.self) private var store
    var body: some View {
        NavigationStack {
            List(store.recipes) { recipe in
                NavigationLink(value: recipe) { RecipeRow(recipe: recipe) }
            }
            .navigationTitle("Recipes")
            .navigationDestination(for: Recipe.self) { RecipeDetail(recipe: $0) }
        }
    }
}
