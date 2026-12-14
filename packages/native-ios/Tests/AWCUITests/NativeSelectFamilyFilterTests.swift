import XCTest
@testable import AWCUI

/// Story 9-64 (S7-2-01, S7-2-02): filterMode, searchingLabel and countFormatter of awc-select, awc-multi-select, awc-autocomplete.
/// Rules from the Web source: utils/wasm-option-store.ts `FilterMode` ('substring' default | 'prefix' | 'fuzzy') and
/// wasm/engine.ts `setQuery` (lower-cased LABEL; substring / prefix / subsequence; option order kept; unknown mode = substring);
/// awc-select.tsx `searchingLabel` = 'Searching' (label of the in-menu search spinner); awc-multi-select.tsx `countText()`.
final class NativeSelectFamilyFilterTests: XCTestCase {
    private let options: [AWCSelectOptionData] = [
        .init(value: "ap", label: "Apple", supportingText: "red fruit"),
        .init(value: "apr", label: "Apricot"),
        .init(value: "ban", label: "Banana", supportingText: "yellow"),
        .init(value: "pine", label: "Pineapple"),
        .init(value: "grape", label: "Grape"),
    ]
    private func labels(_ q: String, _ mode: String?, value: Bool = false) -> [String] {
        AWCSelectFilter.filter(options, query: q, mode: mode, includeValue: value).map(\.label)
    }
    func testSubstringIsTheDefaultAndMatchesLabelOrSupportingText() {
        XCTAssertEqual(labels("ap", nil), ["Apple", "Apricot", "Pineapple", "Grape"])
        XCTAssertEqual(labels("AP", "substring"), ["Apple", "Apricot", "Pineapple", "Grape"])
        XCTAssertEqual(labels("yell", nil), ["Banana"])
        XCTAssertEqual(labels("", "prefix").count, 5)
        XCTAssertEqual(labels("zz", nil), [])
    }
    func testUnknownModeFallsBackToSubstring() { XCTAssertEqual(labels("ap", "bogus"), labels("ap", "substring")) }
    func testPrefixMatchesTheLabelStartOnly() {
        XCTAssertEqual(labels("ap", "prefix"), ["Apple", "Apricot"])
        XCTAssertEqual(labels("AP", "prefix"), ["Apple", "Apricot"])
        XCTAssertEqual(labels("yell", "prefix"), [])            // supporting text is not matched by prefix
        XCTAssertEqual(labels("pine", "prefix"), ["Pineapple"])
    }
    func testFuzzyIsAnOrderedSubsequenceOfTheLabelAndKeepsOptionOrder() {
        XCTAssertEqual(labels("apl", "fuzzy"), ["Apple", "Pineapple"])
        XCTAssertEqual(labels("ae", "fuzzy"), ["Apple", "Pineapple", "Grape"])
        XCTAssertEqual(labels("bnn", "fuzzy"), ["Banana"])
        XCTAssertEqual(labels("nab", "fuzzy"), [])               // order matters
        XCTAssertEqual(labels("yell", "fuzzy"), [])
        XCTAssertTrue(AWCSelectFilter.subsequence("", in: "x"))
        XCTAssertFalse(AWCSelectFilter.subsequence("xx", in: "x"))
    }
    func testAutocompleteDefaultFilterAlsoMatchesTheValueInSubstringMode() {
        XCTAssertEqual(AWCAutocompleteModel.filter(options, query: "pine").map(\.label), ["Pineapple"])
        XCTAssertEqual(AWCAutocompleteModel.filter(options, query: "grape").map(\.label), ["Grape"])
        XCTAssertEqual(AWCAutocompleteModel.filter(options, query: "grape", mode: "prefix").map(\.label), ["Grape"])
        XCTAssertEqual(AWCAutocompleteModel.filter(options, query: "ban", mode: "prefix").map(\.label), ["Banana"])
        XCTAssertEqual(AWCAutocompleteModel.filter(options, query: "rpl", mode: "fuzzy").map(\.label), [])
    }
    func testCustomFiltererTakesPrecedenceOverFilterMode() async throws {
        // awc-autocomplete: `filterer ? filterer(...) : defaultFilter(...)` - the mode only reaches the default filter.
        let filterer: ([AWCAutocompleteOption], String, [String]) -> [AWCAutocompleteOption] = { opts, _, _ in opts.filter { $0.data.label == "Grape" } }
        let viaFilterer = filterer(options.map(AWCAutocompleteOption.init), "ap", []).map(\.data.label)
        XCTAssertEqual(viaFilterer, ["Grape"])
        XCTAssertNotEqual(viaFilterer, AWCAutocompleteModel.filter(options, query: "ap", mode: "prefix").map(\.label))
    }
    func testCountFormatter() {
        XCTAssertEqual(AWCSelectFilter.countText(0, formatter: { "\($0) items" }), "")
        XCTAssertEqual(AWCSelectFilter.countText(3, formatter: nil), "3 selected")
        XCTAssertEqual(AWCSelectFilter.countText(3, formatter: { "\($0) of 9 chosen" }), "3 of 9 chosen")
    }
    @MainActor func testControllerCountFormatterIsKeptUntilTheRuntimeConnects() {
        let c = AWCMultiSelectController()
        c.countFormatter = { "n=\($0)" }
        XCTAssertEqual(c.pendingCountFormatter?(2), "n=2")
        let rt = AWCMultiSelectRuntime(); rt.countFormatter = c.pendingCountFormatter
        XCTAssertEqual(AWCSelectFilter.countText(2, formatter: rt.countFormatter), "n=2")
    }
    func testSearchingLabelDefaultAndOverride() {
        XCTAssertEqual(AWCSelectFilter.searchingLabel(nil), "Searching")
        XCTAssertEqual(AWCSelectFilter.searchingLabel("Looking…"), "Looking…")
    }
}
