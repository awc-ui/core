import Foundation

/// Bounded preview overrides. Button named slots can contain text, a Material
/// symbol, or a real progress component; other structural/action slots retain
/// their fixture children. Production callers still supply arbitrary AWCNode trees.
public enum AWCPreviewSlots {
    // NativeSupport.json slots intersected with Studio's editableTextSlot policy.
    private static let textSlots: [String: Set<String>] = [
        "awc-button": ["", "leading-icon", "trailing-icon", "loader"], "awc-icon-button": ["", "selected"], "awc-fab": ["icon"], "awc-fab-menu-item": ["","icon"], "awc-badge": ["icon"], "awc-segmented-button": ["","icon"],
        "awc-split-button": [""], "awc-chip": [""], "awc-select-option": [""], "awc-card": [""],
        "awc-accordion-item": ["", "headline"],
        "awc-list-item": ["", "overline", "headline", "supporting-text", "trailing-supporting-text", "expanded-content"],
        "awc-app-bar": ["headline", "subtitle"], "awc-tab-panel": [""],
        "awc-breadcrumb-item": [""], "awc-step": [""],
        "awc-dialog": ["", "headline"], "awc-bottom-sheet": ["", "headline"], "awc-side-sheet": ["", "headline"],
        "awc-snackbar": ["", "action", "close"], "awc-tooltip": ["subhead", "content"],
        "awc-table": ["empty"], "awc-table-row": ["expanded"], "awc-table-cell": [""], "awc-table-sort-label": [""],
        "awc-organization-chart": ["empty"],
        "awc-line-chart": ["header", "empty", "footer"], "awc-area-chart": ["header", "empty", "footer"],
        "awc-bar-chart": ["header", "empty", "footer"], "awc-pie-chart": ["header", "empty", "footer"]
    ]
    private struct InvalidSlots: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }
    public static func validate(_ slots: [String: String]) throws {
        try validateValues(slots.mapValues(AWCValue.string))
    }
    public static func validateValues(_ slots: [String: AWCValue]) throws {
        guard slots.count <= 32 else { throw InvalidSlots(message: "Preview slots must contain at most 32 entries.") }
        var total = 0
        for (name, value) in slots {
            guard name.utf16.count <= 80 else { throw InvalidSlots(message: "Preview slot names must contain at most 80 characters.") }
            let text: String
            switch value {
            case .string(let content): text = content
            case .object(let content):
                guard ["", "selected", "icon", "leading-icon", "trailing-icon", "loader"].contains(name) else { throw InvalidSlots(message: "Typed slot values require a supported button icon or loader slot.") }
                if content["kind"] == "symbol", Set(content.keys) == ["kind", "value"],
                   case .string(let symbol) = content["value"],
                   symbol.range(of: "^[a-z][a-z0-9_]{0,127}$", options: .regularExpression) != nil { text = symbol }
                else if content["kind"] == "progress", name == "loader", Set(content.keys) == ["kind"] { text = "" }
                else { throw InvalidSlots(message: "Invalid typed button slot.") }
            default: throw InvalidSlots(message: "Preview slot values must be text or a supported typed button slot.")
            }
            let bytes = text.utf8.count
            guard bytes <= 4096 else { throw InvalidSlots(message: "Preview slot text exceeds 4096 UTF-8 bytes.") }
            total += bytes
            guard total <= 32768 else { throw InvalidSlots(message: "Preview slots exceed 32768 UTF-8 bytes.") }
        }
    }
    public static func applying(_ slots: [String: String], to original: AWCNode) throws -> AWCNode {
        try applyingValues(slots.mapValues(AWCValue.string), to: original)
    }
    public static func applyingValues(_ slots: [String: AWCValue], to original: AWCNode) throws -> AWCNode {
        try validateValues(slots)
        var node = original
        for (name, value) in slots.sorted(by: { $0.key < $1.key }) where textSlots[node.tag]?.contains(name) == true {
            if case .object = value {
                guard ["awc-button", "awc-icon-button", "awc-fab","awc-fab-menu-item","awc-badge","awc-segmented-button"].contains(node.tag), !(["awc-button","awc-fab-menu-item","awc-segmented-button"].contains(node.tag) && name.isEmpty) else { continue }
            }
            node.children.removeAll { ($0.slot ?? "") == name }
            var child: AWCNode
            if case .string(let text) = value { child = ["awc-icon-button","awc-fab","awc-badge"].contains(node.tag) || (["awc-fab-menu-item","awc-segmented-button"].contains(node.tag) && name=="icon") ? .slotText(text, slot: name.isEmpty ? nil : name) : .text(text, slot: name.isEmpty ? nil : name) }
            else if value["kind"] == "symbol" { child = .symbol(value["value"].string, slot: name) }
            else { child = AWCNode(tag: "awc-progress-indicator", properties: ["variant": "circular", "indeterminate": true, "size": 24], slot: name) }
            child.id = "\(node.id)-preview-slot-\(name)"
            node.children.append(child)
            // Only the property for this prose region yields to edited default text.
            // Region titles (dialog, sheet, accordion, step) remain unchanged.
            let maskingProperty = ["awc-chip": "label", "awc-fab-menu-item": "label", "awc-segmented-button": "label", "awc-select-option": "label", "awc-list-item": "headline", "awc-snackbar": "message"]
            if name.isEmpty, let property = maskingProperty[node.tag] { node.properties[property] = "" }
        }
        return node
    }
}
