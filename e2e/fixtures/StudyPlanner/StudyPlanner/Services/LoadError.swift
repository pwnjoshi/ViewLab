import Foundation

enum LoadError: Error, LocalizedError {
    case offline
    case server(code: Int)

    var errorDescription: String? {
        switch self {
        case .offline: return "You appear to be offline."
        case .server(let code): return "Server error \(code)."
        }
    }
}
