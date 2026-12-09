import SwiftUI

struct CourseRow: View {
    let course: Course
    let pendingCount: Int

    var body: some View {
        HStack {
            RoundedRectangle(cornerRadius: 8)
                .fill(course.tint.gradient)
                .frame(width: 40, height: 40)
                .overlay(Text(course.code.initials).font(.caption.bold()).foregroundStyle(.white))
            VStack(alignment: .leading) {
                Text(course.name).font(.body)
                Text("\(course.code) · \(course.credits) credits")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            if pendingCount > 0 {
                Text("\(pendingCount)")
                    .font(.caption.bold())
                    .padding(.horizontal, 8)
                    .padding(.vertical, 2)
                    .background(Capsule().fill(course.tint.opacity(0.2)))
            }
        }
    }
}
