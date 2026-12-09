import SwiftUI

struct CardModifier: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding()
            .background(.background.secondary, in: RoundedRectangle(cornerRadius: Constants.cornerRadius))
    }
}

extension View {
    func cardStyle() -> some View {
        modifier(CardModifier())
    }
}
