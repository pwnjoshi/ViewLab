import SwiftUI

struct SettingsView: View {
    @AppStorage("userName") private var userName = "Student"
    @AppStorage("dailyGoal") private var dailyGoal = 2
    @AppStorage("remindersOn") private var remindersOn = true
    @State private var showingReset = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Profile") {
                    HStack {
                        Image("Logo")
                            .resizable()
                            .scaledToFill()
                            .frame(width: 48, height: 48)
                            .clipShape(Circle())
                        TextField("Name", text: $userName)
                    }
                }
                Section("Study") {
                    Stepper("Daily goal: \(dailyGoal)", value: $dailyGoal, in: 1...10)
                    Toggle("Reminders", isOn: $remindersOn)
                }
                Section {
                    NavigationLink("About") { AboutView() }
                    Button("Reset settings", role: .destructive) { showingReset = true }
                }
            }
            .navigationTitle("Settings")
            .alert("Reset settings?", isPresented: $showingReset) {
                Button("Reset", role: .destructive) {
                    userName = "Student"
                    dailyGoal = 2
                    remindersOn = true
                }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("Your name and goals go back to their defaults.")
            }
        }
    }
}
