import Foundation

struct Announcement: Identifiable {
    let id = UUID()
    let title: String
    let body: String
}

struct AnnouncementService {
    var failNext = false

    func fetch() async throws -> [Announcement] {
        try await Task.sleep(nanoseconds: 300_000_000)
        if failNext { throw LoadError.offline }
        return [
            Announcement(title: "Mid-sem exams", body: "Exams begin on Monday."),
            Announcement(title: "Library hours", body: "Open until 10 pm this week."),
        ]
    }
}
