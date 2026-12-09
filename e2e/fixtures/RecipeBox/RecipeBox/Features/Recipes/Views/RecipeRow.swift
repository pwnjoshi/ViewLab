import SwiftUI

struct RecipeRow: View {
    let recipe: Recipe
    var body: some View {
        HStack {
            Text(recipe.name)
            Spacer()
            Text("\(recipe.minutes) min").foregroundStyle(.secondary)
        }
    }
}
