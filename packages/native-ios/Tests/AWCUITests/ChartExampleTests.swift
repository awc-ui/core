import XCTest
import AWCUI

final class ChartExampleTests: XCTestCase {
    func testChartLegendsUseLabels() {
        for tag in ["awc-line-chart", "awc-area-chart", "awc-bar-chart"] {
            let series = AWCExamples.node(for: tag).properties["series"]?.array
            XCTAssertEqual(series?.map { $0["label"].string }, ["Design", "Engineering"], tag)
        }
        let slices = AWCExamples.node(for: "awc-pie-chart").properties["data"]?.array
        XCTAssertEqual(slices?.map { $0["label"].string }, ["Design", "Engineering", "Research"])
    }
}
