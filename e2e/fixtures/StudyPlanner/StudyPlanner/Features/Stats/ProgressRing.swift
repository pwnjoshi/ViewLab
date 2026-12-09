import SwiftUI

struct ProgressRing: View {
    var progress: Double
    var lineWidth: CGFloat = 14

    var body: some View {
        ZStack {
            Circle()
                .stroke(Color.secondary.opacity(0.2), lineWidth: lineWidth)
            Circle()
                .trim(from: 0, to: progress)
                .stroke(Color.accentColor, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
            VStack {
                Text(progress, format: .percent.precision(.fractionLength(0)))
                    .font(.title.bold())
                Text("done").font(.caption).foregroundStyle(.secondary)
            }
        }
        .animation(.easeInOut, value: progress)
    }
}
