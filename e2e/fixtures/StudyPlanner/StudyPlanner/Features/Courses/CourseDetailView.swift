import SwiftUI

struct CourseDetailView: View {
    @Environment(PlannerStore.self) private var store
    let course: Course

    var body: some View {
        List {
            Section {
                HStack {
                    Spacer()
                    VStack(spacing: 8) {
                        Text(course.code)
                            .font(.largeTitle.bold())
                            .foregroundStyle(course.tint)
                        Text(course.name).font(.title3)
                    }
                    Spacer()
                }
                .cardStyle()
            }
            Section("Assignments") {
                let items = store.assignments(in: course)
                if items.isEmpty {
                    EmptyStateView(message: "No assignments", icon: "tray")
                }
                ForEach(items) { item in
                    NavigationLink(value: Route.assignment(item)) {
                        AssignmentRow(assignment: item)
                    }
                }
            }
        }
        .navigationTitle(course.name)
        .navigationBarTitleDisplayMode(.inline)
    }
}
