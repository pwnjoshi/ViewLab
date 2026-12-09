import SwiftUI

struct TodayView: View {
    @Environment(PlannerStore.self) private var store
    @State private var showingAdd = false
    @State private var announcements: [Announcement] = []
    @State private var loadError: String?
    @State private var isLoading = true

    var body: some View {
        @Bindable var store = store
        NavigationStack {
            List {
                Section {
                    if isLoading {
                        ProgressView("Loading news…")
                    } else if let loadError {
                        Label(loadError, systemImage: "wifi.slash")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(announcements) { item in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(item.title).font(.headline)
                                Text(item.body).font(.subheadline).foregroundStyle(.secondary)
                            }
                        }
                    }
                } header: {
                    SectionHeader(title: "News", icon: "megaphone")
                }

                Section("Assignments") {
                    if store.visibleToday.isEmpty {
                        EmptyStateView(message: "All caught up!", icon: "checkmark.seal")
                    } else {
                        ForEach(store.visibleToday) { assignment in
                            NavigationLink(value: Route.assignment(assignment)) {
                                AssignmentRow(assignment: assignment)
                            }
                            .swipeActions {
                                Button(assignment.isDone ? "Undo" : "Done") {
                                    store.toggle(assignment)
                                }
                                .tint(.green)
                            }
                        }
                        .onDelete { offsets in
                            store.delete(at: offsets, in: store.visibleToday)
                        }
                    }
                }

                Toggle("Show completed", isOn: $store.showCompleted)
            }
            .navigationTitle("Today")
            .navigationDestination(for: Route.self) { route in
                switch route {
                case .course(let course):
                    CourseDetailView(course: course)
                case .assignment(let assignment):
                    AssignmentDetailView(assignment: assignment)
                }
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showingAdd = true
                    } label: {
                        Image(systemName: "plus")
                    }
                    .accessibilityLabel("Add assignment")
                }
            }
            .sheet(isPresented: $showingAdd) {
                AddAssignmentSheet()
            }
            .task {
                await loadAnnouncements()
            }
        }
    }

    private func loadAnnouncements() async {
        isLoading = true
        defer { isLoading = false }
        do {
            announcements = try await AnnouncementService().fetch()
        } catch {
            loadError = error.localizedDescription
        }
    }
}
