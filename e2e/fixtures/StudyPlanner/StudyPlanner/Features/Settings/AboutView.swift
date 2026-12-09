import SwiftUI

struct AboutView: View {
    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: "graduationcap.fill")
                .font(.system(size: 56))
                .foregroundStyle(.tint)
            Text("Study Planner").font(.title.bold())
            Text("Version \(AppInfo.version)")
                .foregroundStyle(.secondary)
            Text(AppInfo.tagline)
                .multilineTextAlignment(.center)
                .padding(.horizontal)
        }
        .navigationTitle("About")
    }
}
