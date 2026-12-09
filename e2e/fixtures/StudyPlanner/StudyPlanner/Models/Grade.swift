import Foundation

struct Grade: Identifiable {
    let id = UUID()
    let courseCode: String
    let score: Double
    let outOf: Double

    var percent: Double { outOf == 0 ? 0 : score / outOf }

    var letter: String {
        switch percent {
        case 0.9...: return "A"
        case 0.8..<0.9: return "B"
        case 0.7..<0.8: return "C"
        case 0.6..<0.7: return "D"
        default: return "F"
        }
    }
}
