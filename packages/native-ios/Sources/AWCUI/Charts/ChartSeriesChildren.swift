import Foundation

/// Direct default-slot descriptors override their chart's legacy data arrays only
/// while matching children exist. Normalization never mutates authored fallbacks.
enum AWCChartSeriesChildren {
    static let parents: Set<String> = ["awc-line-chart", "awc-area-chart", "awc-bar-chart"]
    // id and hidden belong to the element itself; the series API uses aliases.
    static let fields: [(property: String, seriesKey: String)] = [
        ("label", "label"), ("data", "data"), ("stroke", "stroke"), ("fill", "fill"),
        ("range", "range"), ("color", "color"), ("stack", "stack"), ("curve", "curve"),
        ("dash", "dash"), ("seriesHidden", "hidden"), ("connectNulls", "connectNulls"),
        ("showMarks", "showMarks"), ("symbol", "symbol"), ("pointSymbols", "pointSymbols"),
        ("pointColors", "pointColors"), ("pointWidths", "pointWidths"), ("overlay", "overlay"),
        ("widthRatio", "widthRatio"), ("seriesId", "id"), ("yAxisIndex", "yAxisIndex"),
        ("dashAfter", "dashAfter"), ("hollow", "hollow"), ("lineWidth", "lineWidth"),
        ("markSize", "markSize"),
    ]
    static func properties(tag: String, properties: [String: AWCValue], children: [AWCNode]) -> [String: AWCValue] {
        if tag == "awc-pie-chart" { return pieProperties(properties, children) }
        if tag == "awc-sparkline" { return sparkProperties(properties, children) }
        guard parents.contains(tag) else { return properties }
        let direct = children.filter { $0.tag == "awc-chart-series" && ($0.slot ?? "").isEmpty }
        guard !direct.isEmpty else { return properties }
        var effective = properties
        effective["series"] = .array(direct.map { child in
            var series: [String: AWCValue] = ["data": .array([])]
            for field in fields {
                if let value = child.properties[field.property] { series[field.seriesKey] = value }
            }
            return .object(series)
        })
        return effective
    }

    private static func direct(_ children: [AWCNode], tag: String) -> [AWCNode] {
        children.filter { $0.tag == tag && ($0.slot ?? "").isEmpty }
    }
    private static func pieProperties(_ properties: [String: AWCValue], _ children: [AWCNode]) -> [String: AWCValue] {
        let slices = direct(children, tag: "awc-pie-slice")
        guard !slices.isEmpty else { return properties }
        var effective = properties
        effective["data"] = .array(slices.map(pieDatum))
        return effective
    }
    private static func pieDatum(_ node: AWCNode) -> AWCValue {
        var datum: [String: AWCValue] = ["label": "", "value": 0]
        for (property, key) in [("label", "label"), ("value", "value"), ("color", "color"),
                                ("selected", "selected"), ("radius", "radius"), ("sliceId", "id"),
                                ("sliceHidden", "hidden"), ("childSlices", "children")] {
            if let value = node.properties[property] { datum[key] = value }
        }
        let nested = direct(node.children, tag: "awc-pie-slice")
        if !nested.isEmpty { datum["children"] = .array(nested.map(pieDatum)) }
        return .object(datum)
    }
    private static func sparkProperties(_ properties: [String: AWCValue], _ children: [AWCNode]) -> [String: AWCValue] {
        let points = direct(children, tag: "awc-sparkline-point")
        guard !points.isEmpty else { return properties }
        var effective = properties
        // A missing value is a gap, never a removed point. Event indices stay aligned.
        effective["data"] = .array(points.map { $0.properties["value"] ?? .null })
        if points.contains(where: { $0.properties["label"] != nil }) {
            let legacyLabels = properties["labels"]?.array ?? []
            effective["labels"] = .array(points.enumerated().map { index, point in
                if let label = point.properties["label"] { return label }
                return index < legacyLabels.count ? legacyLabels[index] : .number(Double(index))
            })
        }
        return effective
    }
}
