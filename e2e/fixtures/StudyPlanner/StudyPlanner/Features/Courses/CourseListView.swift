import SwiftUI

struct CourseListView: View {
    @Environment(PlannerStore.self) private var store
    @State private var path: [Route] = []
    @State private var search = ""

    private var filtered: [Course] {
        guard !search.isEmpty else { return store.courses }
        return store.courses.filter { $0.name.localizedCaseInsensitiveContains(search) || $0.code.localizedCaseInsensitiveContains(search) }
    }

    var totalCredits: Int { store.courses.reduce(0) { $0 + $1.credits } }

    var body: some View {
        NavigationStack(path: $path) {
            List {
                ForEach(filtered) { course in
                    NavigationLink(value: Route.course(course)) {
                        CourseRow(course: course, pendingCount: store.assignments(in: course).filter { !$0.isDone }.count)
                    }
                }
                Section {
                    LabeledContent("Total credits", value: "\(totalCredits)")
                }
            }
            .searchable(text: $search, prompt: "Search courses")
            .navigationTitle("Courses")
            .navigationDestination(for: Route.self) { route in
                switch route {
                case .course(let course): CourseDetailView(course: course)
                case .assignment(let a): AssignmentDetailView(assignment: a)
                }
            }
        }
    }
}
