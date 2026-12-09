import Foundation
import Observation

@Observable
final class AddAssignmentModel {
    var title = ""
    var courseCode = "CS201"
    var daysLeft = 3
    var priority: Priority = .medium

    var isValid: Bool { !title.trimmingCharacters(in: .whitespaces).isEmpty }

    func makeAssignment() -> Assignment {
        Assignment(title: title, courseCode: courseCode, daysLeft: daysLeft, priority: priority)
    }
}
