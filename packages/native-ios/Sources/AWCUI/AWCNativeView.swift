import SwiftUI

/// Native SwiftUI renderer for the portable AWC component tree.
/// Property changes supplied by the host replace local interaction state.
public struct AWCNativeView: View {
    public let node: AWCNode
    public var onEvent: (AWCEvent) -> Void
    @State var local: [String: AWCValue]
    @State var selectedIDs: Set<String> = []
    @State var buttonFocusGroup = AWCButtonFocusGroup()
    @State var iconFocusHandle = AWCButtonFocusHandle()
    @State var initialSegmentedLabel = false
    @Environment(\.awcButtonFocusGroup) var inheritedButtonFocusGroup
    @Environment(\.awcGridCellContext) var gridCellContext
    @Environment(\.awcNativeFocusChanged) var nativeFocusChanged
    @Environment(\.layoutDirection) var layoutDirection
    @Environment(\.awcPreviewEnabled) var previewEnabled
    @State var query = ""
    @State var auxiliaryQuery = ""
    @State var passwordVisible = false
    @State private var ownedInteractionStore = AWCInteractionStore()
    @Environment(\.awcInteractionStore) private var inheritedInteractionStore
    var interactionStore: AWCInteractionStore { inheritedInteractionStore ?? ownedInteractionStore }
    @Environment(\.awcButtonAppearance) var buttonAppearance
    @Environment(\.awcIconButtonAppearance) var iconButtonAppearance
    @Environment(\.awcFabRailSize) var fabRailSize
    @Environment(\.awcIconButtonScheme) var iconButtonScheme
    @Environment(\.awcSplitButtonAppearance) var splitButtonAppearance
    @Environment(\.awcPopupRegistry) var popupRegistry
    @Environment(\.awcFabAppearance) var fabAppearance
    @Environment(\.awcFabController) var fabController
    @State var ownedFabController=AWCFabController()
    @Environment(\.awcFabMenuRegistry) var fabMenuRegistry
    @Environment(\.awcFabMenuSession) var fabMenuSession
    @Environment(\.awcFabMenuItemAppearance) var fabMenuItemAppearance
    @Environment(\.awcFabMenuItemOverrides) var fabMenuItemOverrides
    @Environment(\.awcNativeGroupGeometry) var nativeGroupGeometry
    @Environment(\.awcNativeGroupContext) var nativeGroupContext
    @Environment(\.awcThemeTokens) var inheritedThemeTokens
    @Environment(\.awcNativeDensity) var inheritedDensity
    @Environment(\.awcNativeDenseInset) var inheritedDenseInset
    @Environment(\.awcNativeCompactSmallGap) var inheritedCompactSmallGap
    @Environment(\.awcNativeSpacingRung) var inheritedSpacingRung
    @Environment(\.awcNativeSegmentedContext) var segmentedContext
    @Environment(\.awcSegmentedButtonAppearance) var segmentedAppearance
    @Environment(\.awcSegmentedButtonOverrides) var segmentedOverrides
    @Environment(\.awcTheme) var customTheme
    @Environment(\.openURL) var openURL
    @Environment(\.colorScheme) var colorScheme
    @Environment(\.awcForcedColors) var forcedColors
    @Environment(\.awcTextInk) var inheritedTextInk
    @Environment(\.awcTextLineBox) var inheritedTextLineBox
    @Environment(\.awcFormState) var formState
    @Environment(\.awcFormRegistry) var formRegistry
    @Environment(\.awcFormOwnerID) var formOwnerID
    @Environment(\.awcEventDispatcher) var eventDispatcher
    @Environment(\.awcEventTargetListeners) var eventTargetListeners
    @Environment(\.awcURLRouter) var urlRouter
    @State var registeredForm: AWCFormState?
    @State var initialFormProperties: [String: AWCValue]?
    @State var formRegistrationID = UUID().uuidString
    @State var fieldValidityBox = AWCFieldValidityBox()

    public init(node: AWCNode, onEvent: @escaping (AWCEvent) -> Void = { _ in }) {
        self.node = node; self.onEvent = onEvent
        _local = State(initialValue: (AWCComponentCatalog.defaults[node.tag] ?? [:]).merging(node.properties) { _, new in new })
        _initialSegmentedLabel = State(initialValue: !node.authoredTextContent.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty)
    }
    public init(tag: String, properties: [String: AWCValue] = [:], children: [AWCNode] = [], onEvent: @escaping (AWCEvent) -> Void = { _ in }) {
        self.init(node: AWCNode(id: tag, tag: tag, properties: properties, children: children), onEvent: onEvent)
    }
    public var body: some View {
        hostRendered
            // A text node inherits its component's ink (CSS `color` inheritance); components that set none keep on-surface.
            .modifier(AWCNativeForeground(style: node.tag == "#text" ? inheritedTextInk ?? theme.onSurface : theme.onSurface, inherit: AWCAuthoredElement.tags.contains(node.tag)))
            .environment(\.awcTextInk, nil).environment(\.awcTextLineBox, nil)
            .tint(theme.primary)
            // awc-button owns its hard/soft input policy in AWCNativeActionControl. A duplicate
            // disabled environment here can retain the initial state inside a nested hosting view.
            .disabled(disabled && node.tag != "awc-tooltip" && node.tag != "awc-chip" && node.tag != "awc-switch" && node.tag != "awc-checkbox" && node.tag != "awc-radio" && node.tag != "awc-list-item" && node.tag != "awc-transfer-list" && !b("_retainFocus") && node.tag != "awc-menu-item" && node.tag != "awc-sub-menu-item" && !(nativeGroupContext?.selection(node.id) != nil && !b("disabled")) && !(node.tag=="awc-split-button" || node.tag=="awc-segmented-button" || node.tag=="awc-fab-menu-item" || ((node.tag=="awc-fab" || node.tag=="awc-icon-button") && !b("disabled")) || node.tag=="awc-button"))
            .accessibilityIdentifier(node.id)
            .modifier(AWCMenuAnchorAuto(id: node.id, label: { awcMenuAnchorName(node, local) }))
            .awcKeyViewEntry()
            .environment(\.awcInteractionStore, interactionStore)
            .environment(\.awcNativeDensity, AWCNativeDensity.resolve(local["density"]?.number, inherited: inheritedDensity))
            .environment(\.awcNativeDenseInset, [-2.0,-3,-4].contains(local["density"]?.number ?? 0) || inheritedDenseInset)
            .environment(\.awcNativeCompactSmallGap, [-3.0,-4].contains(local["density"]?.number ?? 0) || inheritedCompactSmallGap)
            .environment(\.awcNativeSpacingRung, [-2.0,-3,-4].contains(local["density"]?.number ?? 0) ? local["density"]!.number! : inheritedSpacingRung)
            .onAppear { synchronizeLinkedState(); synchronizeFormRegistration(); interactionStore.labelTexts.register(node.id, node.authoredTextContent) }
            .onDisappear { registeredForm?.unregister(id: formRegistrationID) }
            .onChange(of: resolvedForm?.id) { _, _ in synchronizeFormRegistration() }
            .onChange(of: node.properties) { previous, value in
                let menuOpen=local["open"],splitChecked=local["trailingChecked"],pickerValue=local["value"]
                let selectionTextState = local
                let retainedKeys: [String]
                switch node.tag {
                case "awc-checkbox": retainedKeys = ["checked", "indeterminate"]
                case "awc-radio": retainedKeys = ["checked"]
                case "awc-switch", "awc-chip": retainedKeys = ["selected"]
                case "awc-autocomplete": retainedKeys = ["value", "inputValue", "open"]
                case "awc-select", "awc-multi-select", "awc-date-picker", "awc-time-picker", "awc-search": retainedKeys = ["value", "open"]
                case "awc-text-field", "awc-number-field", "awc-otp-field", "awc-rating", "awc-transfer-list": retainedKeys = ["value"]
                default: retainedKeys = []
                }
                local = (AWCComponentCatalog.defaults[node.tag] ?? [:]).merging(value) { _, new in new }
                if ["awc-fab-menu","awc-snackbar","awc-tooltip","awc-dialog","awc-bottom-sheet","awc-side-sheet"].contains(node.tag),previous["open"]==value["open"] {local["open"]=menuOpen}
                if node.tag=="awc-split-button",previous["trailingChecked"]==value["trailingChecked"] {local["trailingChecked"]=splitChecked}
                // awc-color-picker owns value and open once interaction wrote them; an unrelated property edit keeps them.
                if node.tag=="awc-color-picker" { if previous["value"]==value["value"] {local["value"]=pickerValue}; if previous["open"]==value["open"] {local["open"]=menuOpen} }
                // Unrelated authored-property edits preserve interaction state; an actual authored
                // value change (including removing the property) still replaces it.
                for key in retainedKeys where previous[key] == value[key] { local[key] = selectionTextState[key] }
                synchronizeLinkedState();synchronizeFormRegistration()
                interactionStore.labelTexts.register(node.id, node.authoredTextContent)
            }
            // CSS document stacking (r3-19): a nested host rises with a lifted component of its subtree.
            .modifier(AWCStackingHost(tag: node.tag))
    }
    func synchronizeLinkedState() {
        // awc-tabs publishes its selection itself (AWCNativeTabs).
        if node.tag == "awc-radio" && b("checked") && !s("name").isEmpty { interactionStore.radioValues[s("name")] = s("value") }
    }
    var disabled: Bool { b("disabled") || b("softDisabled") }
    var readOnly: Bool { b("readOnly") || b("readonly") }
    func p(_ key: String) -> AWCValue { local[key] ?? .null }
    func s(_ key: String, _ fallback: String = "") -> String { local[key]?.string ?? fallback }
    func n(_ key: String, _ fallback: Double = 0) -> Double { local[key]?.number ?? fallback }
    func b(_ key: String, _ fallback: Bool = false) -> Bool { (key == "selected" ? nativeGroupContext?.selection(node.id) : nil) ?? local[key]?.bool ?? fallback }
    var nativeActionProperties: [String: AWCValue] { var value = local; value["selected"] = .bool(b("selected")); return value }
    func a(_ key: String) -> [AWCValue] { p(key).array }
    func set(_ key: String, _ value: AWCValue) { local[key] = value; if key == "selected", let selected = value.bool { nativeGroupContext?.commit(node.id, selected) }; if nativeFormValueKey != nil { registeredForm?.setValue(nativeFormControl.value, for: formRegistrationID) } }
    func emit(_ name: String, _ detail: AWCValue = .null) {
        let event = AWCEvent(name: name, tag: node.tag, nodeID: node.id, detail: detail)
        onEvent(AWCEventDispatcher.dispatch(event, through: eventDispatcher, targetListeners: eventTargetListeners).observedEvent)
    }
    var label: String { [s("label"), s("headline"), s("text"), node.children.filter { $0.tag == "#text" && $0.slot == nil }.compactMap { $0.properties["text"]?.string }.joined(separator: " ")].first { !$0.isEmpty } ?? "" }
    /// The accessible name: the host aria-label (or its ariaLabel property alias) wins over the visible label, as on Web.
    var accessibleName: String { [s("aria-label"), s("ariaLabel")].first { !$0.isEmpty } ?? label }
    var spacing: CGFloat { max(4, 12 + CGFloat(n("density")) * 2) }
    var radius: CGFloat { s("shape") == "square" ? 12 : 24 }
    var theme: AWCTheme { customTheme ?? .generated(dark: colorScheme == .dark) }
    var surface: Color { theme.surface }
    var foreground: Color { b("error") ? theme.error : theme.primary }
    var size: CGFloat { ["xs": 28, "sm": 36, "md": 44, "lg": 56, "xl": 72][s("size", "md")] ?? 44 }

    func child(_ node: AWCNode, properties: [String: AWCValue] = [:], handler: ((AWCEvent) -> Void)? = nil) -> AnyView {
        var result = node; result.properties.merge(properties) { _, new in new }
        // awc-tab-panels without `for` follows the nearest preceding awc-tabs sibling.
        let precedingTabs = result.tag == "awc-tab-panels" ? self.node.children.prefix { $0.id != result.id }.last { $0.tag == "awc-tabs" }?.id : nil
        return AnyView(AWCNativeView(node: result, onEvent: handler ?? onEvent).environment(\.awcPrecedingTabsID, precedingTabs))
    }
    func content(_ slot: String? = nil) -> AnyView {
        AnyView(VStack(alignment: .leading, spacing: spacing) {
            ForEach(node.children(inSlot: slot)) { child($0) }
        })
    }
    @ViewBuilder func symbol(_ name: String, fallback: String = "") -> some View {
        if !name.isEmpty || !fallback.isEmpty { Image(systemName: awcSymbol(name.isEmpty ? fallback : name)).accessibilityHidden(true) }
    }
    @ViewBuilder var support: some View {
        let text = b("error") ? s("errorText", s("supportingText")) : s("supportingText")
        if !text.isEmpty { Text(text).font(.caption).foregroundStyle(b("error") ? theme.error : .secondary) }
    }
    func textBinding(_ key: String, event: String = "mdInput", object: Bool = false, fallback: String = "") -> Binding<String> {
        Binding(get: { s(key, fallback) }, set: { value in
            set(key, .string(value)); emit(event, object ? ["value": .string(value)] : .string(value))
        })
    }
    func boolBinding(_ key: String, event: String = "mdChange") -> Binding<Bool> {
        Binding(get: { b(key) }, set: { value in set(key, .bool(value)); emit(event, [key: .bool(value)]) })
    }
    func showOverlay(_ value: Bool) { set("open", .bool(value)); emit(value ? "mdOpen" : "mdClose") }
    func activateLink() { if let url = URL(string: s("href")), !s("href").isEmpty { openURL(url) } }
    func validate(_ isValid: Bool) {
        emit("mdValidityChange", ["valid": .bool(isValid), "validationMessage": .string(isValid ? "" : s("valueMissingLabel", "This field is required")), "flags": ["valueMissing": .bool(!isValid)]])
    }

    /// `:host([hidden]) { display: none !important }` is in every source stylesheet: a hidden host renders nothing
    /// (no layout, focus or accessibility node); its properties and form state stay in `local`. The host-level
    /// source `cursor` applies over the rendered component.
    @ViewBuilder var hostRendered: some View {
        // awc-ripple keeps tracking its surface while hidden (the source attaches to the parent): it handles `hidden` itself.
        if b("hidden") && node.tag != "awc-ripple" { AWCHiddenHost(nodeID: node.id) /* R2-D11 */ } else { rendered.awcCursor(awcHostCursor(tag: node.tag, properties: local)) }
    }
    @ViewBuilder var rendered: some View {
        switch node.tag {
        case "#text": Text(awcBidiParagraph(s("text"), layoutDirection)).accessibilityLabel(s("text")).modifier(AWCInheritedLineBox(box: inheritedTextLineBox))
        case "#symbol": AWCMaterialSymbol(s("name"))
        case "awc-button": nativeButton
        case "awc-icon-button": nativeIconButton
        case "awc-fab": nativeFab
        case "awc-fab-menu-item": nativeFabMenuItem
        case "awc-fab-menu": AWCNativeFabMenu(node:node,properties:local,theme:theme,onEvent:onEvent,onOpenChanged:{set("open",.bool($0))})
        case "awc-split-button": nativeSplitButton
        case "awc-button-group": nativeButtonGroup
        case "awc-segmented-button-set": AWCNativeSegmentedSet(node:node,onEvent:onEvent)
        case "awc-segmented-button": nativeSegmentedButton
        case "awc-switch": nativeSwitch
        case "awc-checkbox": nativeCheckbox
        case "awc-radio": nativeRadio
        case "awc-chip": nativeChip
        case "awc-text-field": nativeTextField
        case "awc-number-field": nativeNumberField
        case "awc-otp-field": nativeOTPField
        case "awc-select": nativeSelect
        case "awc-multi-select": nativeMultiSelect
        case "awc-autocomplete": nativeAutocomplete
        case "awc-select-option": selectOption
        case "awc-slider": slider
        case "awc-rating": rating
        case "awc-date-picker": nativeDatePicker
        case "awc-time-picker": nativeTimePicker
        case "awc-color-picker": nativeColorPicker
        case "awc-divider": divider
        case "awc-avatar": nativeAvatar
        case "awc-badge", "awc-status-dot": badge
        case "awc-skeleton": skeleton
        case "awc-loading-indicator": AWCNativeLoadingIndicator(nodeID:node.id,properties:local,theme:theme)
        case "awc-meter": AWCNativeMeter(nodeID:node.id,properties:local,theme:theme)
        case "awc-progress-indicator": AWCNativeProgressIndicator(nodeID:node.id,properties:local,theme:theme,onComplete:{emit("mdComplete")})
        case "awc-ripple": AWCNativeRippleNode(node: node)
        case "awc-card": nativeCard
        case "awc-accordion": AWCNativeAccordionGroup(node: node, theme: theme.awcForced(forcedColors), onEvent: onEvent)
        case "awc-accordion-item": AWCNativeAccordionStandaloneItem(node: node, theme: theme.awcForced(forcedColors), onEvent: onEvent)
        case "awc-list": nativeList
        case "awc-list-item": nativeListItem
        case "awc-app-bar": nativeAppBar
        case "awc-toolbar": nativeToolbar
        case "awc-navigation-bar": nativeNavigationBar
        case "awc-navigation-rail": nativeNavigationRail
        case "awc-tabs": nativeTabs
        case "awc-navigation-tab": nativeNavigationTab
        case "awc-navigation-rail-tab": nativeNavigationRailTab
        case "awc-tab": nativeTab
        case "awc-tab-panels": nativeTabPanels
        case "awc-tab-panel": nativeTabPanel
        case "awc-breadcrumbs": nativeBreadcrumbs
        case "awc-breadcrumb-item": nativeBreadcrumbItem
        // Dedicated renderers (Stepper/NativeStepper.swift): Web geometry, motion, navigation rules and announcements.
        case "awc-stepper": nativeStepper
        case "awc-step": nativeStep
        case "awc-dialog": nativeDialog
        case "awc-bottom-sheet": nativeBottomSheet
        case "awc-side-sheet": nativeSideSheet
        case "awc-menu": nativeMenu
        case "awc-menu-item", "awc-sub-menu-item", "awc-menu-item-group": nativeMenuItem
        case "awc-snackbar": snackbar
        case "awc-tooltip": tooltip
        case "awc-search": nativeSearch
        case "awc-table", "awc-table-container", "awc-table-head", "awc-table-body", "awc-table-foot", "awc-table-row", "awc-table-cell", "awc-table-toolbar", "awc-table-pagination", "awc-table-sort-label", "awc-table-expand-toggle": nativeTableFamily
        case "awc-transfer-list": nativeTransferList
        case "awc-organization-chart": nativeOrgChart
        case "awc-line-chart", "awc-area-chart", "awc-bar-chart", "awc-pie-chart", "awc-sparkline":
            // Dedicated renderer (Charts/NativeChartView.swift): the ported engine's scene, hover layer, tooltips, legend, zoom, keyboard.
            AWCNativeChartView(nodeID: node.id, tag: node.tag,
                               properties: AWCChartSeriesChildren.properties(tag: node.tag, properties: local, children: node.children),
                               slots: Dictionary(grouping: node.children.filter { $0.slot != nil }, by: { $0.slot ?? "" }), onEvent: onEvent)
        case "awc-chart-series", "awc-pie-slice", "awc-sparkline-point": EmptyView() // Data-only children, consumed by their chart parent.
        // Plain authored HTML in a slot (div, span, p …): the inline style subset (AuthoredContent.swift).
        case "div", "span", "p", "strong", "em", "b", "i", "small", "br": AWCAuthoredElement(node: node, onEvent: onEvent)
        default: Text("Unsupported native tag: \(node.tag)").foregroundStyle(.red)
        }
    }
}

private struct AWCTextInkKey: EnvironmentKey { static let defaultValue: Color? = nil }
private struct AWCTextLineBoxKey: EnvironmentKey { static let defaultValue: CGSize? = nil }
extension EnvironmentValues {
    /// The `color` a component gives its plain text content (text nodes inherit it).
    var awcTextInk: Color? { get { self[AWCTextInkKey.self] } set { self[AWCTextInkKey.self] = newValue } }
    /// The CSS line box (font size, line height) a component gives its plain text content.
    var awcTextLineBox: CGSize? { get { self[AWCTextLineBoxKey.self] } set { self[AWCTextLineBoxKey.self] = newValue } }
}
struct AWCInheritedLineBox: ViewModifier {
    let box: CGSize?
    @ViewBuilder func body(content: Content) -> some View {
        if let box { content.modifier(AWCCSSLineBox(size: Double(box.width), line: Double(box.height))) } else { content }
    }
}

/// A slotted text node's paragraph direction is its element's `dir` (Chrome: the inherited base direction), not the direction of its first
/// strong character: "text." under dir=rtl shows ".text" (the full stop is resolved at the base direction's side). SwiftUI's Text takes the
/// paragraph direction from the content, so the text starts with the base direction's invisible mark (story 5-3).
func awcBidiParagraph(_ text: String, _ direction: LayoutDirection) -> String {
    guard !text.isEmpty else { return text }
    return (direction == .rightToLeft ? "\u{200F}" : "\u{200E}") + text
}
