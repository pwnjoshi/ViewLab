import SwiftUI

struct Course: Identifiable, Hashable {
    let id: UUID
    var code: String
    var name: String
    var credits: Int
    var colorHex: String

    init(id: UUID = UUID(), code: String, name: String, credits: Int, colorHex: String) {
        self.id = id
        self.code = code
        self.name = name
        self.credits = credits
        self.colorHex = colorHex
    }

    var tint: Color { Color(hex: colorHex) }
}
