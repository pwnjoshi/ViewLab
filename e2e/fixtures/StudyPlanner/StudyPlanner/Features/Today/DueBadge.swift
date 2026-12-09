import SwiftUI

struct DueBadge: View {
    let assignment: Assignment

    var body: some View {
        Text(assignment.dueText)
            .font(.caption)
            .foregroundStyle(assignment.isUrgent ? .red : .secondary)
    }
}
