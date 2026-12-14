package dev.awc.nativeui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.SubcomposeLayout
import androidx.compose.ui.layout.layoutId
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.semantics.clearAndSetSemantics

internal val awcPieSlicePropertyNames = setOf("label", "value", "color", "selected", "radius", "sliceId", "sliceHidden", "childSlices")
internal data class AWCPieSliceNode(val properties: Props, val children: List<AWCPieSliceNode> = emptyList())
private fun defaultChartDataSlot(properties: Props) = properties["slot"] == null || properties["slot"] == ""

/** Node/host id, hidden and unknown properties never become slice data. */
internal fun awcPieSliceProperties(node: AWCPieSliceNode): Props {
    val result = linkedMapOf<String, AWCValue>()
    for ((name, value) in node.properties) if (name in awcPieSlicePropertyNames) {
        result[when (name) { "sliceId" -> "id"; "sliceHidden" -> "hidden"; "childSlices" -> "children"; else -> name }] = value
    }
    if (!result.containsKey("label")) result["label"] = ""
    if (!result.containsKey("value")) result["value"] = 0.0
    val nested = node.children.filter { defaultChartDataSlot(it.properties) }
    if (nested.isNotEmpty()) result["children"] = nested.map(::awcPieSliceProperties)
    return result
}

internal fun awcPiePropertiesWithSliceChildren(properties: Props, nodes: List<AWCPieSliceNode>): Props {
    val children = nodes.filter { defaultChartDataSlot(it.properties) }
    return if (children.isEmpty()) properties else properties + ("data" to children.map(::awcPieSliceProperties))
}

internal fun awcSparklinePropertiesWithPointChildren(properties: Props, nodes: List<Props>): Props {
    val points = nodes.filter(::defaultChartDataSlot)
    if (points.isEmpty()) return properties
    val result = properties + ("data" to points.map { point -> (point["value"] as? Number)?.takeIf { it.toDouble().isFinite() } })
    if (points.none { it.containsKey("label") }) return result
    val parentLabels = properties["labels"] as? List<*>
    return result + ("labels" to points.mapIndexed { index, point ->
        if (point.containsKey("label")) point["label"] else if (parentLabels != null && index < parentLabels.size) parentLabels[index] else index
    })
}

private class ChartDataChild(val kind: String) {
    var properties by mutableStateOf<Props>(emptyMap())
    var children by mutableStateOf<List<ChartDataChild>>(emptyList())
    fun pieNode(): AWCPieSliceNode = AWCPieSliceNode(properties, children.map { it.pieNode() })
}

/** A zero-size descriptor. Nested slices are collected at their own immediate default slot. */
@Composable internal fun NativeChartDataNode(tag: String, properties: Props, slot: Slot?) {
    val child = remember(tag) { ChartDataChild(tag) }
    SideEffect { child.properties = properties }
    if (tag != "awc-pie-slice" || slot == null) {
        SideEffect { child.children = emptyList() }
        Layout(content = {}, modifier = Modifier.layoutId(child).clearAndSetSemantics {}) { _, _ -> layout(0, 0) {} }
        return
    }
    SubcomposeLayout(modifier = Modifier.layoutId(child).clearAndSetSemantics {}) {
        val markers = subcompose("children") { slot("") }.filter { (it.layoutId as? ChartDataChild)?.kind == "awc-pie-slice" }
        val measured = markers.map { it.measure(Constraints.fixed(0, 0)) }
        // Structural changes are observable too, even though every descriptor measures zero pixels.
        val nested = markers.map { it.layoutId as ChartDataChild }
        if (child.children != nested) child.children = nested
        layout(0, 0) { measured.forEach { it.place(0, 0) } }
    }
}

@Composable internal fun NativeChartWithDataChildren(tag: String, properties: Props, emit: EventSink, slot: Slot?) {
    if (slot == null) { NativeChartView(tag, properties, emit); return }
    val kind = if (tag == "awc-pie-chart") "awc-pie-slice" else "awc-sparkline-point"
    SubcomposeLayout { constraints ->
        val markers = subcompose("data") { slot("") }.filter { (it.layoutId as? ChartDataChild)?.kind == kind }
        // Resolve recursive descendants after measuring their data-only layouts; reads below track retained edits.
        val dataNodes = markers.map { it.measure(Constraints.fixed(0, 0)) }
        val children = markers.map { it.layoutId as ChartDataChild }
        val resolved = if (tag == "awc-pie-chart") awcPiePropertiesWithSliceChildren(properties, children.map { it.pieNode() })
            else awcSparklinePropertiesWithPointChildren(properties, children.map { it.properties })
        val charts = subcompose("chart") { NativeChartView(tag, resolved, emit, slot) }.map { it.measure(constraints) }
        layout(charts.maxOfOrNull { it.width } ?: 0, charts.maxOfOrNull { it.height } ?: 0) {
            dataNodes.forEach { it.place(0, 0) }
            charts.forEach { it.place(0, 0) }
        }
    }
}
