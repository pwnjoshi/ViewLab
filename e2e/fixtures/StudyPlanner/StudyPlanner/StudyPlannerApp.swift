import SwiftUI

@main
struct StudyPlannerApp: App {
    @State private var store = PlannerStore()
    @AppStorage("userName") private var userName = "Student"

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(store)
        }
    }
}
