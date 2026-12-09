import SwiftUI

struct AddAssignmentSheet: View {
    @Environment(PlannerStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var model = AddAssignmentModel()

    var body: some View {
        NavigationStack {
            Form {
                TextField("Title", text: $model.title)
                Picker("Course", selection: $model.courseCode) {
                    ForEach(store.courses) { course in
                        Text(course.code).tag(course.code)
                    }
                }
                Stepper("Due in \(model.daysLeft) days", value: $model.daysLeft, in: 0...30)
                Picker("Priority", selection: $model.priority) {
                    ForEach(Priority.allCases) { p in
                        Text(p.label).tag(p)
                    }
                }
                .pickerStyle(.segmented)
            }
            .navigationTitle("New Assignment")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add") {
                        store.add(model.makeAssignment())
                        dismiss()
                    }
                    .disabled(!model.isValid)
                }
            }
        }
    }
}
