import SwiftUI

struct StatsView: View {
    @Environment(PlannerStore.self) private var store
    @State private var viewModel = StatsViewModel()

    private let columns = [GridItem(.flexible()), GridItem(.flexible())]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    ProgressRing(progress: store.completionRate)
                        .frame(width: 140, height: 140)
                        .padding(.top)

                    LazyVGrid(columns: columns, spacing: 12) {
                        StatCard(title: "Pending", value: "\(store.pending.count)", icon: "hourglass")
                        StatCard(title: "Courses", value: "\(store.courses.count)", icon: "books.vertical")
                        StatCard(title: "Average", value: viewModel.average.formatted(.percent.precision(.fractionLength(0))), icon: "graduationcap")
                        StatCard(title: "Best", value: viewModel.best.map { "\($0.courseCode) \($0.letter)" } ?? "–", icon: "star")
                    }
                    .padding(.horizontal)

                    VStack(alignment: .leading, spacing: 8) {
                        SectionHeader(title: "Grades", icon: "list.number")
                        ForEach(viewModel.grades) { grade in
                            HStack {
                                Text(grade.courseCode)
                                Spacer()
                                Text(String(format: "%.0f/%.0f", grade.score, grade.outOf))
                                    .monospacedDigit()
                                Text(grade.letter).bold().frame(width: 24)
                            }
                        }
                    }
                    .cardStyle()
                    .padding(.horizontal)
                }
            }
            .navigationTitle("Stats")
            .onAppear { viewModel.load(from: store) }
        }
    }
}
