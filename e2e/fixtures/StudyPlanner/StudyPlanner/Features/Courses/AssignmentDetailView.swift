import SwiftUI

struct AssignmentDetailView: View {
    @Environment(PlannerStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var confirmDelete = false
    let assignment: Assignment

    private var current: Assignment {
        store.assignments.first { $0.id == assignment.id } ?? assignment
    }

    var body: some View {
        Form {
            Section("Details") {
                LabeledContent("Course", value: current.courseCode)
                LabeledContent("Due", value: current.dueText)
                LabeledContent("Priority") {
                    Text(current.priority.label).foregroundStyle(current.priority.color)
                }
            }
            if !current.notes.isEmpty {
                Section("Notes") {
                    Text(current.notes)
                }
            }
            Section {
                Button(current.isDone ? "Mark as not done" : "Mark as done") {
                    store.toggle(current)
                }
                Button("Delete", role: .destructive) {
                    confirmDelete = true
                }
            }
        }
        .navigationTitle(current.title)
        .confirmationDialog("Delete this assignment?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete", role: .destructive) {
                store.assignments.removeAll { $0.id == assignment.id }
                dismiss()
            }
        }
    }
}
