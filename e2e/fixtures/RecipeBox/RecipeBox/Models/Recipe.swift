import Foundation
import Observation

struct Recipe: Identifiable, Hashable {
    let id = UUID()
    var name: String
    var minutes: Int
}

@Observable class RecipeStore {
    var recipes = [Recipe(name: "Pancakes", minutes: 20), Recipe(name: "Dal", minutes: 35)]
}
