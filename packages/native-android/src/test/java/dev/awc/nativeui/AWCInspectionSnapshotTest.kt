package dev.awc.nativeui

import org.junit.Assert.*
import org.junit.Test

class AWCInspectionSnapshotTest {
    private fun node(id:String, x:Double=0.0, parent:String?=null, metrics:AWCInspectionMetrics?=null)=
        AWCInspectionNode(id,id,AWCInspectionBounds(x,2.0,24.0,30.0),parent,metrics)

    @Test fun batchedPlacementKeepsConnectedOrderAndPriorSnapshotsImmutable() {
        val c=AWCInspectionCollector();val owner=Any()
        c.record(owner,node("component.child.leaf",parent="component.child"))
        c.record(owner,node("component.child",parent="component"))
        assertTrue(c.snapshot().nodes.isEmpty())
        c.record(owner,node("component"));c.record(owner,node("component.z",parent="component"))
        val before=c.snapshot();assertEquals(listOf("component","component.child","component.z","component.child.leaf"),before.nodes.map{it.id})
        val metrics=AWCInspectionMetrics(padding=AWCInspectionInsets(left=9.0),direction="rtl")
        c.record(owner,node("component.child",42.0,"component",metrics))
        c.record(owner,node("component.child.leaf",48.0,"component.child"))
        val after=c.snapshot();assertNotSame(before,after)
        assertEquals(0.0,before.nodes.first{it.id=="component.child"}.bounds.x,0.0)
        assertNull(before.nodes.first{it.id=="component.child"}.metrics)
        assertEquals(42.0,after.nodes.first{it.id=="component.child"}.bounds.x,0.0)
        assertEquals(metrics,after.nodes.first{it.id=="component.child"}.metrics)
        assertSame("Unchanged root identity remains usable by capture tickets",before.nodes[0],after.nodes[0])
        assertSame(after,c.snapshot())
    }

    @Test fun replacedOwnersAndTemporaryParentsPreserveDisposalSemantics() {
        val c=AWCInspectionCollector();val old=Any();val next=Any();val child=Any()
        c.record(old,node("component"));c.record(child,node("component.child",parent="component"))
        c.record(next,node("component",10.0));c.remove(old,"component")
        assertEquals(2,c.snapshot().nodes.size)
        c.remove(next,"component");assertTrue(c.snapshot().nodes.isEmpty())
        c.record(next,node("component",20.0));assertEquals(2,c.snapshot().nodes.size)
        val retained=c.snapshot();c.clear();assertTrue(c.snapshot().nodes.isEmpty());assertEquals(2,retained.nodes.size)
    }

    @Test fun equivalentUpdatesAndDisconnectedPartsKeepSnapshotIdentity() {
        val c=AWCInspectionCollector();val owner=Any();val root=node("component")
        c.record(owner,root);val first=c.snapshot()
        c.record(owner,root.copy());assertSame(first,c.snapshot())
        c.record(owner,node("unmounted.child",parent="unmounted"));assertSame(first,c.snapshot())
        c.remove(owner,"unmounted.child");assertSame(first,c.snapshot())
        repeat(300){c.record(owner,node("component.item-$it",it.toDouble(),"component"))}
        val placed=c.snapshot();assertEquals(301,placed.nodes.size)
        repeat(300){c.record(owner,node("component.item-$it",it+1000.0,"component"))}
        val moved=c.snapshot();assertEquals(301,moved.nodes.size)
        assertEquals(0.0,placed.nodes.first{it.id=="component.item-0"}.bounds.x,0.0)
        assertEquals(1000.0,moved.nodes.first{it.id=="component.item-0"}.bounds.x,0.0)
        assertSame(moved,c.snapshot())
    }
}
