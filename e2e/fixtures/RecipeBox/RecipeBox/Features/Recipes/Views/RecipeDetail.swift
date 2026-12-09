import SwiftUI

struct RecipeDetail: View {
    let recipe: Recipe
    var body: some View {
        VStack {
            Image("Pancake").resizable().scaledToFit().frame(height: 120)
            Text(recipe.name).font(.largeTitle)
        }
        .navigationTitle(recipe.name)
    }
}
