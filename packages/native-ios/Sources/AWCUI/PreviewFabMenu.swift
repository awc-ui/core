import SwiftUI

/// Laboratory's real authored-anchor fixture, shared by live and snapshot hosts.
/// The production renderer never substitutes demo anchors or child actions.
public struct AWCPreviewFabMenu:View {
    public let node:AWCNode
    public let controller:AWCFabMenuController
    public let viewport:CGSize?
    public let onEvent:(AWCEvent)->Void
    public init(node:AWCNode,controller:AWCFabMenuController,viewport:CGSize?=nil,onEvent:@escaping (AWCEvent)->Void={_ in}) {
        self.node=node;self.controller=controller;self.viewport=viewport;self.onEvent=onEvent
    }
    private var menu:AWCNode {
        if node.tag=="awc-fab-menu" {return node}
        var parent=AWCExamples.node(for:"awc-fab-menu")
        parent.id="demo-fab-menu"
        // The item editor must expose its selected child immediately. The menu
        // editor above retains its authored open state and closed default.
        parent.properties["open"]=true
        if !parent.children.isEmpty {parent.children[0]=node}
        return parent
    }
    public var body:some View {
        AWCFabMenuScope {
            AWCNativeView(node:.init(id:"demo-fab-anchor",tag:"awc-fab",properties:["icon":"add","aria-label":"Create actions"]),onEvent:onEvent)
                .padding(viewport == nil ? 0 : 32)
                .frame(maxWidth:.infinity,maxHeight:.infinity,alignment:.bottom)
            AWCNativeView(node:menu,onEvent:onEvent).awcFabMenuController(controller)
        }.frame(width:viewport?.width ?? 360,height:viewport?.height ?? 246)
    }
}
