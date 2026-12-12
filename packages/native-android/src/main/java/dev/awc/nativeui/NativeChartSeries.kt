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

/** Only the declarative series API is copied; DOM/node id and hidden are not series metadata. */
internal val awcChartSeriesPropertyNames = setOf("label", "data", "stroke", "fill", "range", "color", "stack", "curve", "dash",
    "connectNulls", "showMarks", "symbol", "pointSymbols", "pointColors", "pointWidths", "overlay", "widthRatio", "yAxisIndex",
    "dashAfter", "hollow", "lineWidth", "markSize", "seriesId", "seriesHidden")

internal fun awcChartSeriesProperties(properties: Props): Props {
    val result = linkedMapOf<String, AWCValue>()
    for ((name, value) in properties) if (name in awcChartSeriesPropertyNames) {
        result[when (name) { "seriesId" -> "id"; "seriesHidden" -> "hidden"; else -> name }] = value
    }
    if (!result.containsKey("data")) result["data"] = emptyList<AWCValue>()
    return result
}

internal fun awcChartPropertiesWithSeriesChildren(properties: Props, children: List<Props>): Props =
    if (children.isEmpty()) properties else properties + ("series" to children.map(::awcChartSeriesProperties))

private class ChartSeriesChild {
    var properties by mutableStateOf<Props>(emptyMap())
}

/** Data-only node. Bypass generic host hidden/id/focus semantics, which mean something different here. */
@Composable internal fun NativeChartSeriesDataNode(properties: Props) {
    val child = remember { ChartSeriesChild() }
    SideEffect { child.properties = properties }
    Layout(content = {}, modifier = Modifier.layoutId(child)) { _, _ -> layout(0, 0) {} }
}

/** Collect direct default-slot markers before composing the chart, so first render and updates use one coherent model. */
@Composable internal fun NativeCartesianChart(tag: String, properties: Props, emit: EventSink, slot: Slot?) {
    if (slot == null) { NativeChartView(tag, properties, emit); return }
    SubcomposeLayout { constraints ->
        val markers = subcompose("series") { slot("") }.filter { it.layoutId is ChartSeriesChild }
        val children = markers.map { (it.layoutId as ChartSeriesChild).properties }.filter { it["slot"] == null || it["slot"] == "" }
        // Reading observable child properties above invalidates measurement after retained edits.
        // Zero-size placement keeps structural add/remove/reorder changes in the normal layout lifecycle.
        val dataNodes = markers.map { it.measure(Constraints.fixed(0, 0)) }
        val resolved = awcChartPropertiesWithSeriesChildren(properties, children)
        val charts = subcompose("chart") { NativeChartView(tag, resolved, emit, slot) }.map { it.measure(constraints) }
        layout(charts.maxOfOrNull { it.width } ?: 0, charts.maxOfOrNull { it.height } ?: 0) {
            dataNodes.forEach { it.place(0, 0) }
            charts.forEach { it.place(0, 0) }
        }
    }
}
