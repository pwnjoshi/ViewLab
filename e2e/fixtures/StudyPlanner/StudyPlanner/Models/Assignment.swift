import Foundation

struct Assignment: Identifiable, Hashable {
    let id: UUID
    var title: String
    var courseCode: String
    var daysLeft: Int
    var priority: Priority
    var isDone: Bool = false
    var notes: String = ""

    init(id: UUID = UUID(), title: String, courseCode: String, daysLeft: Int, priority: Priority, isDone: Bool = false, notes: String = "") {
        self.id = id
        self.title = title
        self.courseCode = courseCode
        self.daysLeft = daysLeft
        self.priority = priority
        self.isDone = isDone
        self.notes = notes
    }

    var dueText: String {
        switch daysLeft {
        case ..<0: return "Overdue"
        case 0: return "Due today"
        case 1: return "Due tomorrow"
        default: return "Due in \(daysLeft) days"
        }
    }

    var isUrgent: Bool { !isDone && daysLeft <= 1 }
}
