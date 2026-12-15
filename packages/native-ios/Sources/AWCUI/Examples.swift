import Foundation

/// Interactive fixtures are separate from the renderer: production controls never substitute demo data.
public enum AWCExamples {
    /// The Laboratory edits the first row in a three-row single-select list.
    public static func listContext(for item: AWCNode) -> AWCNode {
        var list = node(for: "awc-list"); list.id = "demo-list-context"
        list.children[0] = item
        return list
    }
    /// The Laboratory edits the first item while retaining its two-item Accordion.
    public static func accordionContext(for item: AWCNode) -> AWCNode {
        var accordion = node(for: "awc-accordion"); accordion.id = "demo-accordion-context"
        accordion.children[0] = item
        return accordion
    }
    public static func node(for tag: String) -> AWCNode {
        var properties = AWCComponentCatalog.defaults[tag] ?? [:]
        var children: [AWCNode] = []
        func set(_ values: [String: AWCValue]) { properties.merge(values) { _, new in new } }
        func text(_ value: String, slot: String? = nil) -> AWCNode { .text(value, slot: slot) }
        let choices: AWCValue = [["value": "design", "label": "Design", "icon": "edit"], ["value": "engineering", "label": "Engineering", "icon": "settings"], ["value": "research", "label": "Research", "icon": "search"], ["value": "archived", "label": "Archived", "disabled": true]]
        switch tag {
        case "awc-button": set(["variant": "filled", "size": "md"]); children = [text("Continue")]
        case "awc-icon-button": set(["icon": "favorite", "toggle": true, "selectedIcon": "favorite"])
        case "awc-fab": set(["icon": "add", "label": "New project", "extended": true])
        case "awc-fab-menu-item": set(["icon": "edit", "label": "New document"])
        case "awc-split-button": set(["icon": "check", "label": "Publish", "menuLabel": "More actions"])
        case "awc-checkbox", "awc-radio", "awc-switch": set(["value": "updates"]); children = [text("Receive project updates")]
        case "awc-chip": set(["label": "Design system", "variant": "filter", "removable": true, "icon": "star"])
        case "awc-button-group", "awc-segmented-button-set":
            children = ["Day", "Week", "Month"].enumerated().map { index, label in AWCNode(id: "segment-\(index)", tag: tag == "awc-button-group" ? "awc-button" : "awc-segmented-button", properties: ["label": .string(label), "value": .string(label.lowercased()), "selected": .bool(index == 0)], children: tag == "awc-button-group" ? [text(label)] : []) }
        case "awc-segmented-button": set(["label": "Day", "value": "day", "selected":true])
        case "awc-text-field": set(["label": "Project name", "placeholder": "e.g. AWC Native", "supportingText": "A name your team will recognize", "clearable": "internal"])
        case "awc-number-field": set(["label": "Team members", "value": 5, "min": 1, "max": 30, "step": 1])
        case "awc-otp-field": set(["label": "Verification code", "length": 6, "supportingText": "Enter the six-digit code", "value": "12"])
        case "awc-select", "awc-multi-select", "awc-autocomplete": set(["label": "Team", "placeholder": "Choose your team", "options": choices, "filterable": true, "clearable": true, "showSelectAll": true, "value": tag == "awc-multi-select" ? ["design"] : "design"])
        case "awc-select-option": set(["label": "Design", "value": "design", "icon": "edit", "supportingText": "Visual design and research"])
        case "awc-slider": set(["value": 40, "min": 0, "max": 100, "sliderAriaLabel": "Volume", "labeled": true])
        case "awc-rating": set(["value": 3.5, "precision": 0.5, "showValueLabel": true])
        case "awc-date-picker": set(["label": "Start date", "value": "2026-10-07"])
        case "awc-time-picker": set(["label": "Meeting time", "value": "14:30"])
        case "awc-color-picker": set(["value": "#6750A4", "showHex": true, "presets": ["#6750A4", "#386A20", "#006A6A", "#BA1A1A"]])
        case "awc-avatar": set(["name": "Alex Morgan", "size": "large"])
        case "awc-badge": set(["variant": "large", "value": "12"])
        case "awc-status-dot": set(["state": "online", "label": "All systems operational"])
        case "awc-skeleton": set(["lines": 3, "variant": "text", "animation": "wave", "fullWidth": true])
        case "awc-progress-indicator": set(["value":64,"wave":true,"label":"Building native components"])
        case "awc-meter": set(["value": 72, "max": 100, "showLabel": true, "showValue": true, "label": "Storage used"])
        case "awc-loading-indicator": set(["label": "Loading your workspace"])
        case "awc-ripple": children = [text("Tap to see native feedback")]
        // Laboratory recipe content: the card itself keeps its source defaults.
        case "awc-card": children = [
            AWCNode(tag:"div",properties:["style":"font-size:30px;line-height:36px;color:var(--md-sys-color-primary)"],children:[text("✧")]),
            AWCNode(tag:"div",properties:["style":"font-size:21px;line-height:28px;font-weight:500"],children:[text("Ideas take shape.")]),
            AWCNode(tag:"p",properties:["style":"font-size:12px;line-height:20px;color:var(--md-sys-color-on-surface-variant)"],children:[text("A shared design language, built for every surface.")]),
            AWCNode(tag: "awc-button", properties: ["variant": "text", "fullWidth": true], children: [text("Explore workspace")])]
        case "awc-accordion": children = [("A shared design language", "Built for every surface", "Colors, spacing, shapes, and component contracts come from the same AWC source.", true), ("Native by design", "Platform-specific implementations", "Native views retain each platform's own controls and behavior.", false)].enumerated().map { index, item in AWCNode(id: "accordion-item-\(index)", tag: "awc-accordion-item", properties: ["headline": .string(item.0), "supportingText": .string(item.1), "expanded": .bool(item.3)], children: [AWCNode(tag: "p", properties: ["style": "padding:14px 0;font-size:13px;line-height:20.8px;color:var(--md-sys-color-on-surface-variant)"], children: [text(item.2)])]) }
        case "awc-accordion-item": set(["headline": "A shared design language", "supportingText": "Built for every surface", "expanded": true]); children = [AWCNode(tag: "p", properties: ["style": "padding:14px 0;font-size:13px;line-height:20.8px;color:var(--md-sys-color-on-surface-variant)"], children: [text("Colors, spacing, shapes, and component contracts come from the same AWC source.")])]
        case "awc-list": set(["selectionMode": "single-select"]); children = [
            ("Design systems","Tokens and shared primitives","palette"),
            ("Mobile apps","SwiftUI and Jetpack Compose","devices"),
            ("Platform engineering","Build once, inspect everywhere","terminal")
        ].enumerated().map { index, row in AWCNode(id:"demo-list-item-\(index)",tag:"awc-list-item",properties:["headline":.string(row.0),"supportingText":.string(row.1),"leadingIcon":.string(row.2),"lines":2]) }
        case "awc-list-item": set(["headline": "Design systems", "supportingText": "Tokens and shared primitives", "leadingIcon": "palette", "lines": 2])
        case "awc-app-bar": set(["headline": "Your workspace", "leadingIcon": "menu", "leadingIconLabel": "Open navigation"])
            children = [AWCNode(tag: "awc-icon-button", properties: ["icon": "search", "aria-label": "Search"], slot: "trailing")]
        case "awc-toolbar": set(["variant": "floating", "ariaLabelProp": "Formatting"])
            children = [("undo", "Undo", false), ("redo", "Redo", false), ("", "", false), ("format_bold", "Bold", true), ("format_italic", "Italic", true)].map { icon, label, toggle in
                icon.isEmpty ? AWCNode(tag: "awc-divider", properties: ["vertical": true])
                    : AWCNode(tag: "awc-icon-button", properties: ["icon": .string(icon), "aria-label": .string(label)].merging(toggle ? ["toggle": true] : [:]) { a, _ in a }) }
        case "awc-tabs": set(["ariaLabelProp": "Workspace sections"]); children = ["Overview", "Activity", "Settings"].map { AWCNode(tag: "awc-tab", properties: ["label": .string($0)]) }
        case "awc-navigation-bar": children = [("Home", "home"), ("Explore", "explore"), ("Saved", "bookmark")].map { AWCNode(tag: "awc-navigation-tab", properties: ["label": .string($0.0), "icon": .string($0.1)]) }
        case "awc-navigation-rail":
            children = ["Home", "Saved", "Settings"].enumerated().map { index, title in AWCNode(tag: tag == "awc-navigation-rail" ? "awc-navigation-rail-tab" : "awc-navigation-tab", properties: ["label": .string(title), "icon": .string(["home", "favorite", "settings"][index])].merging(index == 0 ? ["active": true] : [:]) { a, _ in a }) }
        case "awc-navigation-tab": set(["label": "Home", "icon": "home", "active": true])
        case "awc-navigation-rail-tab": set(["label": "Home", "icon": "home", "active": true])
        case "awc-tab": set(["label": "Overview", "active": true])
        case "awc-tab-panels": children = ["Your workspace, across every platform.", "Recent activity will appear here.", "Make this workspace your own."].enumerated().map { index, copy in AWCNode(tag: "awc-tab-panel", properties: ["active": .bool(index == 0)], children: [text(copy)]) }
        case "awc-tab-panel": set(["active": true]); children = [text("Your workspace, across every platform.")]
        case "awc-breadcrumbs": children = [("Home", "#home", "home"), ("Projects", "#projects", ""), ("AWC Native", "", "")].map { title, href, icon in
            AWCNode(tag: "awc-breadcrumb-item", properties: (href.isEmpty ? [:] : ["href": .string(href)]).merging(icon.isEmpty ? [:] : ["icon": .string(icon)]) { a, _ in a }, children: [text(title)]) }
        case "awc-breadcrumb-item": set(["href": "#projects"]); children = [text("Projects")]
        case "awc-stepper": set(["active": 0, "nav": true]); children = [("Details", "Your workspace", "Create a shared design system."), ("Platforms", "Choose targets", "Generate SwiftUI and Compose."), ("Review", "Ready to build", "Run each native playground.")].map { label, description, copy in
            AWCNode(tag: "awc-step", properties: ["label": .string(label), "description": .string(description)], children: [AWCNode(tag: "p", properties: ["style": "padding:14px 0;font-size:13px;line-height:20.8px;color:var(--md-sys-color-on-surface-variant)"], children: [text(copy)])]) }
        case "awc-step": set(["label": "Workspace", "description": "Choose a project name", "active": true]); children = [node(for: "awc-text-field")]
        case "awc-dialog", "awc-bottom-sheet", "awc-side-sheet":
            set(["headline": "Make room for your next idea", "open": false])
            if tag != "awc-dialog" { set(["closeable": true]) }
            children = [AWCNode(tag: "p", properties: ["style": "padding:22px 20px;font-size:13px;line-height:20.8px;color:var(--md-sys-color-on-surface-variant)"], children: [text("Every great project starts with a shared workspace.")]),
                        AWCNode(id: "demo-modal-close", tag: "awc-button", children: [text("Got it")], slot: "actions")]
        case "awc-menu": return AWCPreviewMenu.menu(for: AWCNode(id: "demo-menu", tag: "awc-menu", properties: properties))
        case "awc-fab-menu":
            set(["open":false,"anchor":"demo-fab-anchor","placement":"up"])
            children=zip(["edit","folder","photo"],["New document","New folder","Upload image"]).enumerated().map {index,pair in
                AWCNode(id:"demo-fab-item-\(index)",tag:"awc-fab-menu-item",properties:["icon":.string(pair.0),"label":.string(pair.1)])
            }
        case "awc-menu-item": set(["headline": "New project", "supportingText": "Start something new"])
        case "awc-sub-menu-item": set(["headline": "Export"]); children = [AWCNode(tag: "awc-menu", children: [AWCNode(tag: "awc-menu-item", properties: ["headline": "SwiftUI"]), AWCNode(tag: "awc-menu-item", properties: ["headline": "Compose"])], slot: "submenu")]
        case "awc-menu-item-group": set(["label": "Workspace"]); children = [AWCNode(tag: "awc-menu-item", properties: ["headline": "New project", "supportingText": "Start something new"]), AWCNode(tag: "awc-menu-item", properties: ["headline": "Duplicate", "trailingText": "⌘D"])]
        case "awc-snackbar": set(["message": "Project saved", "action": "Undo", "open": true, "closeable": true, "autoHide": false])
        case "awc-tooltip": set(["text": "One source. Every surface."]); children=[AWCNode(id:"demo-tooltip-anchor",tag:"awc-button",properties:["variant":"tonal"],children:[text("Hover or focus me")])]
        case "awc-search":
            set(["layout": "docked", "placeholder": "Search your workspace", "open": false])
            children = [AWCNode(id: "demo-search-results", tag: "awc-list", children: [
                AWCNode(id: "demo-search-result-design", tag: "awc-list-item", properties: ["headline": "Design tokens", "supportingText": "Shared foundations"]),
                AWCNode(id: "demo-search-result-native", tag: "awc-list-item", properties: ["headline": "Native components", "supportingText": "SwiftUI and Compose"])
            ], slot: "results")]
        case "awc-table", "awc-table-container", "awc-table-head", "awc-table-body", "awc-table-foot", "awc-table-row", "awc-table-cell", "awc-table-toolbar", "awc-table-sort-label", "awc-table-pagination", "awc-table-expand-toggle": return tableExample(tag)
        case "awc-transfer-list": set(["items": choices, "value": ["design"], "searchable": true])
        case "awc-organization-chart": set(["selectionMode": "multiple", "nodes": [["id": "lead", "name": "Alex Morgan", "title": "Product lead", "children": [["id": "design", "name": "Sam Lee", "title": "Design"], ["id": "engineering", "name": "Robin Chen", "title": "Engineering"]]]]])
        case "awc-line-chart", "awc-area-chart", "awc-bar-chart": set(["label": "Weekly activity", "subtitle": "Native Canvas • tap to inspect", "showMarks": true, "series": [["id": "design", "label": "Design", "data": [12, 19, 15, 26, 22, 31, 28]], ["id": "engineering", "label": "Engineering", "data": [8, 12, 18, 14, 24, 21, 30]]]])
        case "awc-pie-chart": set(["label": "Team distribution", "innerRadius": "45%", "showLabels": true, "data": [["label": "Design", "value": 35], ["label": "Engineering", "value": 45], ["label": "Research", "value": 20]]])
        case "awc-sparkline": set(["data": [4, 7, 5, 12, 9, 15, 13, 20], "variant": "area"])
        default: break
        }
        return AWCNode(id: "example-" + tag, tag: tag, properties: properties, children: children)
    }
    public static func tableExample(_ tag: String) -> AWCNode {
        func cell(_ text: String, head: Bool = false) -> AWCNode { AWCNode(tag: "awc-table-cell", properties: ["head": .bool(head)], children: [.text(text)]) }
        let header = AWCNode(tag: "awc-table-head", children: [AWCNode(tag: "awc-table-row", children: [AWCNode(tag: "awc-table-cell", properties: ["head": true], children: [AWCNode(tag: "awc-table-sort-label", properties: ["column": "name"], children: [.text("Project")])]), cell("Status", head: true), cell("Members", head: true)])])
        let rows = [["AWC Native", "In progress", "8"], ["Design tokens", "Complete", "4"], ["Playground", "Review", "6"]].enumerated().map { index, values in AWCNode(tag: "awc-table-row", properties: ["value": .string("project-\(index)"), "selectable": true, "clickable": true, "expandable": index == 0 ? true : false], children: values.map { cell($0) } + [AWCNode.text("Last updated today", slot: "expanded")]) }
        let body = AWCNode(tag: "awc-table-body", children: rows)
        switch tag {
        case "awc-table-container": return AWCNode(id: "example-" + tag, tag: tag, children: [tableExample("awc-table")])
        case "awc-table-head": return header
        case "awc-table-body": return body
        case "awc-table-foot": return AWCNode(tag: tag, children: [AWCNode(tag: "awc-table-row", children: [cell("Total"), cell("3 projects"), cell("18")])])
        case "awc-table-row": return rows[0]
        case "awc-table-cell": return cell("AWC Native")
        case "awc-table-toolbar": return AWCNode(tag: tag, properties: ["headline": "Projects", "supportingText": "All your team's work"], children: [AWCNode(tag: "awc-icon-button", properties: ["icon": "filter_list"])])
        case "awc-table-pagination": return AWCNode(tag: tag, properties: ["count": 87, "page": 0, "rowsPerPage": 10, "showFirstLast": true])
        case "awc-table-sort-label": return AWCNode(tag: tag, properties: ["column": "name"], children: [.text("Project")])
        case "awc-table-expand-toggle": return AWCNode(tag: tag, properties: ["buttonLabel": "Expand project"])
        default: return AWCNode(id: "example-" + tag, tag: "awc-table", properties: ["caption": "Workspace projects", "selection": "multiple", "label": "Project table"], children: [header, body])
        }
    }
}
