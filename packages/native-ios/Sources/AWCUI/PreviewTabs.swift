import SwiftUI

/// The Laboratory's normal Tabs recipe, with linked panels. Keep the authored
/// tablist identity so methods, events and inspection target the selected root.
public struct AWCPreviewTabs: View {
    public let node: AWCNode
    public var onEvent: (AWCEvent) -> Void
    public init(node: AWCNode, onEvent: @escaping (AWCEvent) -> Void = { _ in }) { self.node = node; self.onEvent = onEvent }
    public var body: some View {
        let panels = AWCNode(id: node.id + "-panels", tag: "awc-tab-panels", properties: ["for": .string(node.id)], children:
            ["Your workspace, across every platform.", "Recent activity will appear here.", "Make this workspace your own."].enumerated().map { index, text in
                AWCNode(id: node.id + "-panel-\(index)", tag: "awc-tab-panel", children: [AWCNode(tag: "p", properties: ["style": "padding:14px 0;font-size:13px;line-height:20.8px;color:var(--md-sys-color-on-surface-variant)"], children: [.text(text)])])
            })
        return AWCNativeScope {
            VStack(alignment: .leading, spacing: 0) {
                AWCNativeView(node: node, onEvent: onEvent)
                AWCNativeView(node: panels, onEvent: onEvent)
                    .environment(\.awcInspectionAlias, AWCInspectionAlias(childID: panels.id, parentID: node.id, part: "panels"))
            }
        }
    }
}
