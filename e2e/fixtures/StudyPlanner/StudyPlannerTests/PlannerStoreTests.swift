import XCTest
@testable import StudyPlanner

final class PlannerStoreTests: XCTestCase {
    func testPendingCount() {
        let store = PlannerStore()
        XCTAssertEqual(store.pending.count, 4)
    }
}
