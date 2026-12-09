import SwiftUI

enum AppTab: String, CaseIterable, Identifiable {
    case today, courses, stats, settings
    var id: String { rawValue }

    var title: String {
        switch self {
        case .today: return "Today"
        case .courses: return "Courses"
        case .stats: return "Stats"
        case .settings: return "Settings"
        }
    }

    var icon: String {
        switch self {
        case .today: return "sun.max"
        case .courses: return "books.vertical"
        case .stats: return "chart.bar"
        case .settings: return "gearshape"
        }
    }
}

struct ContentView: View {
    @State private var tab: AppTab = .today

    var body: some View {
        TabView(selection: $tab) {
            TodayView()
                .tabItem { Label(AppTab.today.title, systemImage: AppTab.today.icon) }
                .tag(AppTab.today)
            CourseListView()
                .tabItem { Label(AppTab.courses.title, systemImage: AppTab.courses.icon) }
                .tag(AppTab.courses)
            StatsView()
                .tabItem { Label(AppTab.stats.title, systemImage: AppTab.stats.icon) }
                .tag(AppTab.stats)
            SettingsView()
                .tabItem { Label(AppTab.settings.title, systemImage: AppTab.settings.icon) }
                .tag(AppTab.settings)
        }
    }
}

#Preview {
    ContentView()
        .environment(PlannerStore.preview)
}
