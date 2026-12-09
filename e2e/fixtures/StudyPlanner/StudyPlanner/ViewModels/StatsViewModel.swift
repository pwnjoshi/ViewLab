import Foundation
import Observation

@Observable
final class StatsViewModel {
    var grades: [Grade] = []

    var average: Double {
        guard !grades.isEmpty else { return 0 }
        return grades.map(\.percent).reduce(0, +) / Double(grades.count)
    }

    var best: Grade? { grades.max(by: { $0.percent < $1.percent }) }

    func load(from store: PlannerStore) {
        grades = store.grades
    }
}
