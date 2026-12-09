import SwiftUI
import Observation

@Observable
final class PlannerStore {
    var courses: [Course] = SampleData.courses
    var assignments: [Assignment] = SampleData.assignments
    var grades: [Grade] = SampleData.grades
    var showCompleted = false

    var pending: [Assignment] {
        assignments.filter { !$0.isDone }.sorted { $0.daysLeft < $1.daysLeft }
    }

    var visibleToday: [Assignment] {
        showCompleted ? assignments.sorted { $0.daysLeft < $1.daysLeft } : pending
    }

    func course(for code: String) -> Course? {
        courses.first { $0.code == code }
    }

    func assignments(in course: Course) -> [Assignment] {
        assignments.filter { $0.courseCode == course.code }
    }

    func toggle(_ assignment: Assignment) {
        guard let index = assignments.firstIndex(where: { $0.id == assignment.id }) else { return }
        assignments[index].isDone.toggle()
    }

    func add(_ assignment: Assignment) {
        assignments.append(assignment)
    }

    func delete(at offsets: IndexSet, in list: [Assignment]) {
        let ids = offsets.map { list[$0].id }
        assignments.removeAll { ids.contains($0.id) }
    }

    var completionRate: Double {
        guard !assignments.isEmpty else { return 0 }
        return Double(assignments.filter(\.isDone).count) / Double(assignments.count)
    }

    static var preview: PlannerStore { PlannerStore() }
}
