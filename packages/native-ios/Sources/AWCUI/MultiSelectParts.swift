import SwiftUI

/// awc-multi-select's re-exported parts (`exportparts` of the source): `menu-header` (its own box around the menu-header slot),
/// `button-desc` (the description under the button trigger), `menu-surface` (awc-menu's `surface`), `chip-remove` (awc-chip's
/// `remove`) and `field-input` (awc-text-field's `input`).
public enum AWCMultiSelectPart: String, CaseIterable, Sendable, Hashable {
    case menuHeader = "menu-header", menuSurface = "menu-surface", chipRemove = "chip-remove", buttonDesc = "button-desc", fieldInput = "field-input"
}

/// Typed `::part()` declarations of awc-multi-select. A declared field wins over the hooks and the internal state rules.
/// - `menuHeader`, `buttonDesc`: a CSS box (colour, background, border, corner shape, padding, opacity, min height; the description also takes font size, line height, weight and letter spacing).
/// - `menuSurface`: the menu surface (background, outline, corner radius, opacity).
/// - `chipRemove`: the ink of the chips' remove glyph (#RRGGBB or #RRGGBBAA).
/// - `fieldInput`: the input's text colour and caret colour.
public struct AWCMultiSelectPartAppearance: Equatable, Sendable {
    public let menuHeader: AWCAccordionPartAppearance?, buttonDesc: AWCAccordionPartAppearance?
    public let menuSurface: AWCMenuPartAppearance?
    public let chipRemoveColor: String?, fieldInputColor: String?, fieldCaretColor: String?
    public init(menuHeader: AWCAccordionPartAppearance? = nil, buttonDesc: AWCAccordionPartAppearance? = nil, menuSurface: AWCMenuPartAppearance? = nil,
                chipRemoveColor: String? = nil, fieldInputColor: String? = nil, fieldCaretColor: String? = nil) {
        self.menuHeader = menuHeader; self.buttonDesc = buttonDesc; self.menuSurface = menuSurface
        self.chipRemoveColor = awcFieldColor(chipRemoveColor); self.fieldInputColor = awcFieldColor(fieldInputColor); self.fieldCaretColor = awcFieldColor(fieldCaretColor)
    }
    public var isEmpty: Bool { self == AWCMultiSelectPartAppearance() }
    func merging(_ o: Self) -> Self {
        .init(menuHeader: o.menuHeader ?? menuHeader, buttonDesc: o.buttonDesc ?? buttonDesc, menuSurface: o.menuSurface ?? menuSurface,
              chipRemoveColor: o.chipRemoveColor ?? chipRemoveColor, fieldInputColor: o.fieldInputColor ?? fieldInputColor, fieldCaretColor: o.fieldCaretColor ?? fieldCaretColor)
    }
    var chipPart: AWCChipPartAppearance? { chipRemoveColor.map { AWCChipPartAppearance(removeColor: $0) } }
    var fieldPart: AWCTextFieldPartAppearance? {
        guard fieldInputColor != nil || fieldCaretColor != nil else { return nil }
        return AWCTextFieldPartAppearance(inputColor: fieldInputColor, caretColor: fieldCaretColor)
    }
}
private struct AWCMultiSelectPartsKey: EnvironmentKey { static let defaultValue = AWCMultiSelectPartAppearance() }
private struct AWCMultiSelectPartTargetsKey: EnvironmentKey { static let defaultValue: [String: AWCMultiSelectPartAppearance] = [:] }
extension EnvironmentValues {
    var awcMultiSelectParts: AWCMultiSelectPartAppearance { get { self[AWCMultiSelectPartsKey.self] } set { self[AWCMultiSelectPartsKey.self] = newValue } }
    var awcMultiSelectPartTargets: [String: AWCMultiSelectPartAppearance] { get { self[AWCMultiSelectPartTargetsKey.self] } set { self[AWCMultiSelectPartTargetsKey.self] = newValue } }
}
private struct AWCMultiSelectPartsModifier: ViewModifier {
    let value: AWCMultiSelectPartAppearance, id: String?
    @Environment(\.awcMultiSelectParts) private var inherited
    @Environment(\.awcMultiSelectPartTargets) private var targets
    func body(content: Content) -> some View {
        if let id { var t = targets; t[id] = (t[id] ?? .init()).merging(value); return AnyView(content.environment(\.awcMultiSelectPartTargets, t)) }
        return AnyView(content.environment(\.awcMultiSelectParts, inherited.merging(value)))
    }
}
public extension View {
    /// `awc-multi-select::part(menu-header | menu-surface | chip-remove | button-desc | field-input)` for descendant multi-selects, or the one with node id `id`.
    func awcMultiSelectPartAppearance(_ value: AWCMultiSelectPartAppearance, for id: String? = nil) -> some View { modifier(AWCMultiSelectPartsModifier(value: value, id: id)) }
    @ViewBuilder func awcApplyIf<T, V: View>(_ value: T?, _ transform: (Self, T) -> V) -> some View { if let value { transform(self, value) } else { self } }
}
