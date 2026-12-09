import SwiftUI

struct AssignmentRow: View {
    @Environment(PlannerStore.self) private var store
    let assignment: Assignment

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: assignment.isDone ? "checkmark.circle.fill" : "circle")
                .foregroundStyle(assignment.isDone ? Color.green : Color.secondary)
                .onTapGesture { store.toggle(assignment) }
            VStack(alignment: .leading, spacing: 4) {
                Text(assignment.title)
                    .strikethrough(assignment.isDone)
                HStack(spacing: 6) {
                    TagChip(text: assignment.courseCode, color: store.course(for: assignment.courseCode)?.tint ?? .gray)
                    DueBadge(assignment: assignment)
                }
            }
            Spacer()
            Circle()
                .fill(assignment.priority.color)
                .frame(width: 8, height: 8)
        }
        .padding(.vertical, 2)
    }
}
