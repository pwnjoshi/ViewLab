import Foundation

extension String {
    var initials: String {
        String(self.prefix(2)).uppercased()
    }
}
