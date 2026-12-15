package dev.awc.nativeui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.layout.layout
import androidx.compose.ui.unit.dp

// awc-table family appearance: the source's 52 public custom properties (awc-table 18, awc-table-cell 10, awc-table-container 5,
// awc-table-expand-toggle 1, awc-table-pagination 5, awc-table-row 1, awc-table-sort-label 5, awc-table-toolbar 7).
//
// Like CSS custom properties they inherit down the family: authored `style` declarations on any family node,
// AWCTableHooksScope("--md-table-…: …") and the typed appearance scopes all feed one variable map, and each part reads the
// variables it uses (a cell reads its own declarations over its row's over the table's).

/** The family's custom properties as CSS values, inherited down the family. */
@Immutable internal data class AWCTableVars(val values: Map<String, String> = emptyMap()) {
    fun merging(o: AWCTableVars): AWCTableVars = if (o.values.isEmpty()) this else AWCTableVars(values + o.values)
    fun merging(style: String?): AWCTableVars = merging(style(style))
    operator fun get(name: String): String? = values[name]
    fun length(name: String): Double? = values[name]?.let { AWCTableTemplate.length(it) }
    /** A colour the table's parser accepts (hex, rgb()/rgba(), transparent, color-mix()). */
    fun color(name: String): String? = values[name]?.trim()?.takeIf { v ->
        v.matches(Regex("#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{4}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})")) || v == "transparent" ||
            v.startsWith("rgb(") || v.startsWith("rgba(") || v.startsWith("color-mix(") }
    fun number(name: String): Double? = values[name]?.trim()?.toDoubleOrNull()?.takeIf { it.isFinite() }
    /** `<angle>` in deg, grad, rad or turn (0 without a unit). */
    fun angle(name: String): Double? {
        val v = values[name]?.trim()?.lowercase() ?: return null
        for ((unit, scale) in listOf("deg" to 1.0, "grad" to 0.9, "rad" to 180 / Math.PI, "turn" to 360.0)) if (v.endsWith(unit)) return v.dropLast(unit.length).toDoubleOrNull()?.let { it * scale }
        return if (v.toDoubleOrNull() == 0.0) 0.0 else null
    }
    /** A `transition` value's first time in ms; `none` / `0s` → 0. */
    fun duration(name: String): Double? {
        val v = values[name]?.trim()?.lowercase() ?: return null
        if (v == "none") return 0.0
        for (t in v.split(' ')) { if (t.endsWith("ms")) t.dropLast(2).toDoubleOrNull()?.let { return it }; if (t.endsWith("s")) t.dropLast(1).toDoubleOrNull()?.let { return it * 1000 } }
        return null
    }
    companion object {
        /** `style="--md-table-…: value; …"` (other declarations are ignored). */
        fun style(style: String?): AWCTableVars {
            if (style.isNullOrBlank()) return AWCTableVars()
            val out = LinkedHashMap<String, String>(); var depth = 0; val cur = StringBuilder(); val decls = mutableListOf<String>()
            for (c in style) { if (c == '(') depth++ else if (c == ')') depth = maxOf(0, depth - 1); if (c == ';' && depth == 0) { decls += cur.toString(); cur.clear() } else cur.append(c) }
            decls += cur.toString()
            for (d in decls) { val i = d.indexOf(':'); if (i < 0) continue; val k = d.substring(0, i).trim(); val v = d.substring(i + 1).trim()
                if (k.startsWith("--md-table") && v.isNotEmpty()) out[k] = v }
            return AWCTableVars(out)
        }
    }
}
internal val LocalAWCTableVars = staticCompositionLocalOf { AWCTableVars() }
@Composable internal fun AWCTableVarsScope(vars: AWCTableVars, content: @Composable () -> Unit) {
    val inherited = LocalAWCTableVars.current
    CompositionLocalProvider(LocalAWCTableVars provides inherited.merging(vars), content = content)
}
/** Applies the family's public CSS hooks as a `--md-table-*` declaration list (e.g. `"--md-table-head-bg: #fde7f3"`). */
@Composable fun AWCTableHooksScope(declarations: String, content: @Composable () -> Unit) = AWCTableVarsScope(AWCTableVars.style(declarations), content)
@Composable fun AWCTableAppearanceScope(appearance: AWCTableAppearance, content: @Composable () -> Unit) = AWCTableVarsScope(AWCTableVars(appearance.declarations), content)
@Composable fun AWCTableCellAppearanceScope(appearance: AWCTableCellAppearance, content: @Composable () -> Unit) = AWCTableVarsScope(AWCTableVars(appearance.declarations), content)
@Composable fun AWCTableContainerAppearanceScope(appearance: AWCTableContainerAppearance, content: @Composable () -> Unit) = AWCTableVarsScope(AWCTableVars(appearance.declarations), content)
@Composable fun AWCTableExpandToggleAppearanceScope(appearance: AWCTableExpandToggleAppearance, content: @Composable () -> Unit) = AWCTableVarsScope(AWCTableVars(appearance.declarations), content)
@Composable fun AWCTablePaginationAppearanceScope(appearance: AWCTablePaginationAppearance, content: @Composable () -> Unit) = AWCTableVarsScope(AWCTableVars(appearance.declarations), content)
@Composable fun AWCTableRowAppearanceScope(appearance: AWCTableRowAppearance, content: @Composable () -> Unit) = AWCTableVarsScope(AWCTableVars(appearance.declarations), content)
@Composable fun AWCTableSortLabelAppearanceScope(appearance: AWCTableSortLabelAppearance, content: @Composable () -> Unit) = AWCTableVarsScope(AWCTableVars(appearance.declarations), content)
@Composable fun AWCTableToolbarAppearanceScope(appearance: AWCTableToolbarAppearance, content: @Composable () -> Unit) = AWCTableVarsScope(AWCTableVars(appearance.declarations), content)

// MARK: Typed values → CSS declarations (invalid values are dropped, like an invalid CSS declaration)

internal object AWCTableHookCSS {
    private fun n(v: Double): String = if (v == Math.rint(v) && kotlin.math.abs(v) < 1e15) v.toLong().toString() else v.toString()
    fun color(v: String?): String? = v?.takeIf { it.matches(Regex("#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{4}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})")) }?.uppercase(java.util.Locale.ROOT)
    fun length(v: Double?): String? = v?.takeIf { it.isFinite() && it >= 0 }?.let { n(it) + "px" }
    fun opacity(v: Double?): String? = v?.takeIf { it.isFinite() && it in 0.0..1.0 }?.let { n(it) }
    fun duration(v: Double?): String? = v?.takeIf { it.isFinite() && it >= 0 }?.let { n(it) + "ms" }
    fun angle(v: Double?): String? = v?.takeIf { it.isFinite() }?.let { n(it) + "deg" }
    fun text(v: String?): String? = v?.trim()?.takeIf { it.isNotEmpty() && it.length <= 512 && it.none { c -> c in ";{}<>\\" } }
    fun display(v: String?): String? = v?.takeIf { it == "inline-flex" || it == "none" }
    fun shadow(v: List<AWCBoxShadow>?): String? {
        if (v == null || !v.all { it.valid }) return null
        if (v.isEmpty()) return "none"
        return v.joinToString(", ") { (if (it.inset) "inset " else "") + "${n(it.x)}px ${n(it.y)}px ${n(it.blur)}px ${n(it.spread)}px ${it.color}" }
    }
    fun corners(v: AWCCornerShape?): String? {
        if (v == null) return null
        val all = listOf(v.topLeft, v.topRight, v.bottomRight, v.bottomLeft)
        if (all.flatMap { listOf(it.x, it.y) }.any { !it.points.isFinite() || !it.fraction.isFinite() || it.points < 0 || it.fraction < 0 }) return null
        fun l(c: AWCCornerLength) = if (c.fraction == 0.0) n(c.points) + "px" else if (c.points == 0.0) n(c.fraction * 100) + "%" else "calc(${n(c.fraction * 100)}% + ${n(c.points)}px)"
        val h = all.joinToString(" ") { l(it.x) }; val w = all.joinToString(" ") { l(it.y) }
        return if (h == w) h else "$h / $w"
    }
    fun declarations(prefix: String, fields: List<Pair<String, String?>>): Map<String, String> =
        fields.mapNotNull { (k, v) -> v?.let { "--md-$prefix-$k" to it } }.toMap()
}
private fun Map<*, *>.txt(k: String): String? = (this[k] as? String)?.takeIf { it.isNotEmpty() }
private fun Map<*, *>.num(k: String): Double? = (this[k] as? Number)?.toDouble()

/** awc-table's eighteen hooks. */
@Immutable data class AWCTableAppearance(
    val rowHeightCompact: Double? = null, val rowHeightStandard: Double? = null, val rowHeightComfortable: Double? = null, val headerHeight: Double? = null,
    val cellPaddingInline: Double? = null, val cellPaddingBlock: Double? = null, val dividerColor: String? = null, val stripeColor: String? = null,
    val headBackground: String? = null, val headColor: String? = null, val footBackground: String? = null, val rowHoverColor: String? = null,
    val rowSelectedBackground: String? = null, val rowSelectedColor: String? = null, val columnsTemplate: String? = null, val minWidth: Double? = null,
    val bodyMaxHeight: Double? = null, val emptyMinHeight: Double? = null,
) {
    internal val declarations: Map<String, String> get() = with(AWCTableHookCSS) { declarations("table", listOf(
        "row-height-compact" to length(rowHeightCompact), "row-height-standard" to length(rowHeightStandard), "row-height-comfortable" to length(rowHeightComfortable),
        "header-height" to length(headerHeight), "cell-padding-inline" to length(cellPaddingInline), "cell-padding-block" to length(cellPaddingBlock),
        "divider-color" to color(dividerColor), "stripe-color" to color(stripeColor), "head-bg" to color(headBackground), "head-color" to color(headColor),
        "foot-bg" to color(footBackground), "row-hover-color" to color(rowHoverColor), "row-selected-bg" to color(rowSelectedBackground),
        "row-selected-color" to color(rowSelectedColor), "columns-template" to text(columnsTemplate), "min-width" to length(minWidth),
        "body-max-h" to length(bodyMaxHeight), "empty-min-height" to length(emptyMinHeight))) }
    fun merging(o: AWCTableAppearance) = AWCTableAppearance(o.rowHeightCompact ?: rowHeightCompact, o.rowHeightStandard ?: rowHeightStandard,
        o.rowHeightComfortable ?: rowHeightComfortable, o.headerHeight ?: headerHeight, o.cellPaddingInline ?: cellPaddingInline, o.cellPaddingBlock ?: cellPaddingBlock,
        o.dividerColor ?: dividerColor, o.stripeColor ?: stripeColor, o.headBackground ?: headBackground, o.headColor ?: headColor, o.footBackground ?: footBackground,
        o.rowHoverColor ?: rowHoverColor, o.rowSelectedBackground ?: rowSelectedBackground, o.rowSelectedColor ?: rowSelectedColor, o.columnsTemplate ?: columnsTemplate,
        o.minWidth ?: minWidth, o.bodyMaxHeight ?: bodyMaxHeight, o.emptyMinHeight ?: emptyMinHeight)
    companion object {
        fun fromValues(v: Map<*, *>) = AWCTableAppearance(v.num("rowHeightCompact"), v.num("rowHeightStandard"), v.num("rowHeightComfortable"), v.num("headerHeight"),
            v.num("cellPaddingInline"), v.num("cellPaddingBlock"), v.txt("dividerColor"), v.txt("stripeColor"), v.txt("headBackground"), v.txt("headColor"),
            v.txt("footBackground"), v.txt("rowHoverColor"), v.txt("rowSelectedBackground"), v.txt("rowSelectedColor"), v.txt("columnsTemplate"), v.num("minWidth"),
            v.num("bodyMaxHeight"), v.num("emptyMinHeight"))
    }
}
/** awc-table-cell's ten hooks. */
@Immutable data class AWCTableCellAppearance(
    val color: String? = null, val background: String? = null, val paddingInline: Double? = null, val paddingBlock: Double? = null, val minHeight: Double? = null,
    val stickyBackground: String? = null, val stickyTransition: Double? = null, val pinDisplay: String? = null, val pinColor: String? = null, val pinSize: Double? = null,
) {
    internal val declarations: Map<String, String> get() = with(AWCTableHookCSS) { declarations("table-cell", listOf(
        "color" to color(color), "background" to color(background), "padding-inline" to length(paddingInline), "padding-block" to length(paddingBlock),
        "min-height" to length(minHeight), "sticky-bg" to color(stickyBackground), "sticky-transition" to duration(stickyTransition),
        "pin-display" to display(pinDisplay), "pin-color" to color(pinColor), "pin-size" to length(pinSize))) }
    fun merging(o: AWCTableCellAppearance) = AWCTableCellAppearance(o.color ?: color, o.background ?: background, o.paddingInline ?: paddingInline,
        o.paddingBlock ?: paddingBlock, o.minHeight ?: minHeight, o.stickyBackground ?: stickyBackground, o.stickyTransition ?: stickyTransition,
        o.pinDisplay ?: pinDisplay, o.pinColor ?: pinColor, o.pinSize ?: pinSize)
    companion object {
        fun fromValues(v: Map<*, *>) = AWCTableCellAppearance(v.txt("color"), v.txt("background"), v.num("paddingInline"), v.num("paddingBlock"), v.num("minHeight"),
            v.txt("stickyBackground"), v.num("stickyTransition"), v.txt("pinDisplay"), v.txt("pinColor"), v.num("pinSize"))
    }
}
/** awc-table-container's five hooks. */
@Immutable data class AWCTableContainerAppearance(
    val color: String? = null, val shape: AWCCornerShape? = null, val elevation: List<AWCBoxShadow>? = null, val outlineColor: String? = null, val outlineWidth: Double? = null,
) {
    internal val declarations: Map<String, String> get() = with(AWCTableHookCSS) { declarations("table-container", listOf(
        "color" to color(color), "shape" to corners(shape), "elevation" to shadow(elevation), "outline-color" to color(outlineColor), "outline-width" to length(outlineWidth))) }
    fun merging(o: AWCTableContainerAppearance) = AWCTableContainerAppearance(o.color ?: color, o.shape ?: shape, o.elevation ?: elevation, o.outlineColor ?: outlineColor, o.outlineWidth ?: outlineWidth)
    companion object {
        fun fromValues(v: Map<*, *>) = AWCTableContainerAppearance(v.txt("color"), AWCCornerShape.fromValues(v["shape"]), AWCBoxShadow.list(v["elevation"]), v.txt("outlineColor"), v.num("outlineWidth"))
    }
}
/** awc-table-expand-toggle's hook: the caret's rotation while its row is expanded, in degrees. */
@Immutable data class AWCTableExpandToggleAppearance(val rotation: Double? = null) {
    internal val declarations: Map<String, String> get() = AWCTableHookCSS.declarations("table-expand-toggle", listOf("rotation" to AWCTableHookCSS.angle(rotation)))
    fun merging(o: AWCTableExpandToggleAppearance) = AWCTableExpandToggleAppearance(o.rotation ?: rotation)
    companion object { fun fromValues(v: Map<*, *>) = AWCTableExpandToggleAppearance(v.num("rotation")) }
}
/** awc-table-pagination's five hooks. */
@Immutable data class AWCTablePaginationAppearance(
    val color: String? = null, val background: String? = null, val paddingBlock: Double? = null, val paddingInline: Double? = null, val selectWidth: Double? = null,
) {
    internal val declarations: Map<String, String> get() = with(AWCTableHookCSS) { declarations("table-pagination", listOf(
        "color" to color(color), "bg" to color(background), "padding-block" to length(paddingBlock), "padding-inline" to length(paddingInline), "select-width" to length(selectWidth))) }
    fun merging(o: AWCTablePaginationAppearance) = AWCTablePaginationAppearance(o.color ?: color, o.background ?: background, o.paddingBlock ?: paddingBlock, o.paddingInline ?: paddingInline, o.selectWidth ?: selectWidth)
    companion object { fun fromValues(v: Map<*, *>) = AWCTablePaginationAppearance(v.txt("color"), v.txt("background"), v.num("paddingBlock"), v.num("paddingInline"), v.num("selectWidth")) }
}
/** awc-table-row's hook. */
@Immutable data class AWCTableRowAppearance(val hoverColor: String? = null) {
    internal val declarations: Map<String, String> get() = AWCTableHookCSS.declarations("table-row", listOf("hover-color" to AWCTableHookCSS.color(hoverColor)))
    fun merging(o: AWCTableRowAppearance) = AWCTableRowAppearance(o.hoverColor ?: hoverColor)
    companion object { fun fromValues(v: Map<*, *>) = AWCTableRowAppearance(v.txt("hoverColor")) }
}
/** awc-table-sort-label's five hooks. */
@Immutable data class AWCTableSortLabelAppearance(
    val color: String? = null, val activeColor: String? = null, val iconSize: Double? = null, val gap: Double? = null, val restOpacity: Double? = null,
) {
    internal val declarations: Map<String, String> get() = with(AWCTableHookCSS) { declarations("table-sort-label", listOf(
        "color" to color(color), "active-color" to color(activeColor), "icon-size" to length(iconSize), "gap" to length(gap), "rest-opacity" to opacity(restOpacity))) }
    fun merging(o: AWCTableSortLabelAppearance) = AWCTableSortLabelAppearance(o.color ?: color, o.activeColor ?: activeColor, o.iconSize ?: iconSize, o.gap ?: gap, o.restOpacity ?: restOpacity)
    companion object { fun fromValues(v: Map<*, *>) = AWCTableSortLabelAppearance(v.txt("color"), v.txt("activeColor"), v.num("iconSize"), v.num("gap"), v.num("restOpacity")) }
}
/** awc-table-toolbar's seven hooks. */
@Immutable data class AWCTableToolbarAppearance(
    val color: String? = null, val background: String? = null, val selectionBackground: String? = null, val selectionColor: String? = null,
    val paddingBlock: Double? = null, val paddingInline: Double? = null, val minHeight: Double? = null,
) {
    internal val declarations: Map<String, String> get() = with(AWCTableHookCSS) { declarations("table-toolbar", listOf(
        "color" to color(color), "bg" to color(background), "selection-bg" to color(selectionBackground), "selection-color" to color(selectionColor),
        "padding-block" to length(paddingBlock), "padding-inline" to length(paddingInline), "min-height" to length(minHeight))) }
    fun merging(o: AWCTableToolbarAppearance) = AWCTableToolbarAppearance(o.color ?: color, o.background ?: background, o.selectionBackground ?: selectionBackground,
        o.selectionColor ?: selectionColor, o.paddingBlock ?: paddingBlock, o.paddingInline ?: paddingInline, o.minHeight ?: minHeight)
    companion object {
        fun fromValues(v: Map<*, *>) = AWCTableToolbarAppearance(v.txt("color"), v.txt("background"), v.txt("selectionBackground"), v.txt("selectionColor"),
            v.num("paddingBlock"), v.num("paddingInline"), v.num("minHeight"))
    }
}


// ---- ::part() styling (r5 R5-07) ------------------------------------------------------------------------------------------
/** The awc-table family's exported `::part()` targets (33 on 7 tags). */
enum class AWCTablePart(val tag: String, val part: String) {
    Caption("awc-table", "caption"), Grid("awc-table", "grid"), HeaderGrid("awc-table", "header-grid"),
    Hscrollbar("awc-table", "hscrollbar"), HscrollbarThumb("awc-table", "hscrollbar-thumb"), Vscrollbar("awc-table", "vscrollbar"), VscrollbarThumb("awc-table", "vscrollbar-thumb"),
    SkeletonRow("awc-table", "skeleton-row"), Loading("awc-table", "loading"), Progress("awc-table", "progress"), Empty("awc-table", "empty"),
    CellContent("awc-table-cell", "content"), CellPin("awc-table-cell", "pin"),
    ContainerTop("awc-table-container", "top"), ContainerScroll("awc-table-container", "scroll"), ContainerBottom("awc-table-container", "bottom"),
    RowExpanded("awc-table-row", "expanded"), SortLabelIcon("awc-table-sort-label", "icon"), SortLabelLabel("awc-table-sort-label", "label"),
    ToolbarMain("awc-table-toolbar", "main"), ToolbarLeading("awc-table-toolbar", "leading"), ToolbarHeadline("awc-table-toolbar", "headline"),
    ToolbarSupportingText("awc-table-toolbar", "supporting-text"), ToolbarSelectionCaption("awc-table-toolbar", "selection-caption"), ToolbarActions("awc-table-toolbar", "actions"),
    PaginationDisplay("awc-table-pagination", "display"), PaginationRpp("awc-table-pagination", "rpp"), PaginationRppSelect("awc-table-pagination", "rpp-select"),
    PaginationNav("awc-table-pagination", "nav"), PaginationFirstButton("awc-table-pagination", "first-button"), PaginationPrevButton("awc-table-pagination", "prev-button"),
    PaginationNextButton("awc-table-pagination", "next-button"), PaginationLastButton("awc-table-pagination", "last-button");
    companion object { fun of(tag: String, part: String): AWCTablePart? = entries.firstOrNull { it.tag == tag && it.part == part } }
}

/** Physical box edges (CSS padding: top, right, bottom, left — not mirrored in right-to-left). */
@Immutable data class AWCTableEdges(val top: Double = 0.0, val right: Double = 0.0, val bottom: Double = 0.0, val left: Double = 0.0)

/**
 * Sparse `::part()` declarations of a table-family part. Part rules come from the outer tree, so they win over the hooks
 * and the internal state rules of the part's own box: color, background-color (clipped to border-radius), opacity,
 * border-radius, padding (physical), font-size / font-weight / letter-spacing.
 */
@Immutable data class AWCTablePartStyle(
    val color: String? = null, val backgroundColor: String? = null, val opacity: Double? = null, val cornerRadius: Double? = null,
    val padding: AWCTableEdges? = null, val fontSize: Double? = null, val fontWeight: Double? = null, val letterSpacing: Double? = null,
) {
    fun merging(o: AWCTablePartStyle) = AWCTablePartStyle(o.color ?: color, o.backgroundColor ?: backgroundColor, o.opacity ?: opacity, o.cornerRadius ?: cornerRadius,
        o.padding ?: padding, o.fontSize ?: fontSize, o.fontWeight ?: fontWeight, o.letterSpacing ?: letterSpacing)
    val isEmpty: Boolean get() = this == AWCTablePartStyle()
    companion object {
        /** From CSS declarations (property → value) as a `::part()` rule authors them; unknown properties are ignored. */
        fun declarations(d: Map<String, String>): AWCTablePartStyle {
            fun px(v: String) = v.trim().removeSuffix("px").toDoubleOrNull()?.takeIf { it.isFinite() }
            fun hex(v: String?) = v?.trim()?.lowercase()?.takeIf { it.matches(Regex("#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})")) }?.let {
                if (it.length <= 5) "#" + it.drop(1).map { c -> "$c$c" }.joinToString("") else it }?.uppercase(java.util.Locale.ROOT)
            var pad: AWCTableEdges? = null
            for ((k, v) in d.toSortedMap()) if (k.startsWith("padding")) {
                val n = v.trim().split(Regex("\\s+")).mapNotNull(::px).takeIf { it.isNotEmpty() } ?: continue
                val e = pad ?: AWCTableEdges()
                pad = when (k) {
                    "padding" -> { val t = n[0]; val r = n.getOrElse(1) { t }; val b = n.getOrElse(2) { t }; AWCTableEdges(t, r, b, n.getOrElse(3) { r }) }
                    "padding-block" -> e.copy(top = n[0], bottom = n.getOrElse(1) { n[0] })
                    "padding-inline" -> e.copy(left = n[0], right = n.getOrElse(1) { n[0] })
                    "padding-top", "padding-block-start" -> e.copy(top = n[0]); "padding-bottom", "padding-block-end" -> e.copy(bottom = n[0])
                    "padding-left" -> e.copy(left = n[0]); "padding-right" -> e.copy(right = n[0]); else -> e
                }
            }
            val weight = d["font-weight"]?.trim()?.let { mapOf("normal" to 400.0, "bold" to 700.0)[it] ?: it.toDoubleOrNull() }?.takeIf { it in 1.0..1000.0 }
            return AWCTablePartStyle(hex(d["color"]), hex(d["background-color"] ?: d["background"]), d["opacity"]?.trim()?.toDoubleOrNull()?.takeIf { it.isFinite() }?.coerceIn(0.0, 1.0),
                d["border-radius"]?.let(::px)?.takeIf { it >= 0 }, pad, d["font-size"]?.let(::px)?.takeIf { it >= 0 }, weight, d["letter-spacing"]?.let(::px))
        }
    }
}
internal val LocalAWCTableParts = staticCompositionLocalOf { emptyMap<AWCTablePart, AWCTablePartStyle>() }
internal val LocalAWCTablePartTargets = staticCompositionLocalOf { emptyMap<String, Map<AWCTablePart, AWCTablePartStyle>>() }
/** `::part()` styling for the awc-table family parts inside [content] (`id`: only the component with that node id). */
@Composable fun AWCTablePartAppearanceScope(styles: Map<AWCTablePart, AWCTablePartStyle>, id: String? = null, content: @Composable () -> Unit) {
    if (id != null) {
        val t = LocalAWCTablePartTargets.current; val own = (t[id] ?: emptyMap()).toMutableMap()
        for ((p, st) in styles) own[p] = (own[p] ?: AWCTablePartStyle()).merging(st)
        CompositionLocalProvider(LocalAWCTablePartTargets provides t + (id to own), content = content)
    } else {
        val all = LocalAWCTableParts.current.toMutableMap(); for ((p, st) in styles) all[p] = (all[p] ?: AWCTablePartStyle()).merging(st)
        CompositionLocalProvider(LocalAWCTableParts provides all, content = content)
    }
}
@Composable fun AWCTablePartAppearanceScope(part: AWCTablePart, style: AWCTablePartStyle, id: String? = null, content: @Composable () -> Unit) =
    AWCTablePartAppearanceScope(mapOf(part to style), id, content)
/** A part's effective style for the component with node id [id]. */
@Composable @ReadOnlyComposable internal fun tablePart(part: AWCTablePart, id: String): AWCTablePartStyle {
    val base = LocalAWCTableParts.current[part] ?: AWCTablePartStyle()
    val style = LocalAWCTablePartTargets.current[id]?.get(part)?.let { base.merging(it) } ?: base
    return if (LocalAWCTableForcedColors.current) style.withoutColors else style
}
/** Forced colours: Chrome replaces author colours with the system palette (the part's box declarations stay). */
internal val AWCTablePartStyle.withoutColors: AWCTablePartStyle get() = copy(color = null, backgroundColor = null)
/** The part's text colour over the hook / state colour. */
internal fun AWCTablePartStyle.colorOver(base: androidx.compose.ui.graphics.Color): androidx.compose.ui.graphics.Color = color?.let { tableColor(it) } ?: base
/** A fill the part's background-color replaces (a scrollbar thumb's colour, a skeleton row's tint). */
internal fun AWCTablePartStyle.fillOver(base: androidx.compose.ui.graphics.Color): androidx.compose.ui.graphics.Color = backgroundColor?.let { tableColor(it) } ?: base
internal fun AWCTablePartStyle.sizeOver(base: Double): Double = fontSize ?: base
internal fun AWCTablePartStyle.weightOver(base: Int): Int = fontWeight?.let { kotlin.math.round(it).toInt() } ?: base
internal fun AWCTablePartStyle.trackingOver(base: Double): Double = letterSpacing ?: base
/** The part's padding (physical edges) in place of the renderer's own. */
internal fun AWCTablePartStyle.paddingOr(fallback: PaddingValues, rtl: Boolean): PaddingValues =
    padding?.let { e -> PaddingValues((if (rtl) e.right else e.left).dp, e.top.dp, (if (rtl) e.left else e.right).dp, e.bottom.dp) } ?: fallback
/** A text run in CSS line boxes of [line] dp: a ::part() font larger than the line height overflows its line box (centred)
 *  instead of growing it, as the source's fixed line-height does. */
internal fun Modifier.tableLineBox(line: Double): Modifier = this.then(Modifier.layout { m, c ->
    val p = m.measure(c.copy(minHeight = 0, maxHeight = androidx.compose.ui.unit.Constraints.Infinity))
    val lh = line.dp.roundToPx().coerceAtLeast(1)
    val h = kotlin.math.max(1, (p.height + lh / 2) / lh) * lh
    layout(p.width, h) { p.placeRelative(0, (h - p.height) / 2) }
})
/** The part's background (clipped to border-radius) and opacity, without its padding (the renderer pads with [paddingOr]). */
internal fun Modifier.tablePartSurface(style: AWCTablePartStyle): Modifier {
    var m = this
    style.opacity?.let { m = m.alpha(it.toFloat()) }
    style.backgroundColor?.let { m = m.background(tableColor(it), RoundedCornerShape((style.cornerRadius ?: 0.0).dp)) }
    return m
}
/** The part's box declarations: background (clipped to border-radius), padding (physical), opacity. */
internal fun Modifier.tablePartBox(style: AWCTablePartStyle, rtl: Boolean): Modifier {
    if (style.isEmpty) return this
    var m = this
    style.opacity?.let { m = m.alpha(it.toFloat()) }
    style.backgroundColor?.let { m = m.background(tableColor(it), RoundedCornerShape((style.cornerRadius ?: 0.0).dp)) }
    style.padding?.let { e -> m = m.padding(PaddingValues((if (rtl) e.right else e.left).dp, e.top.dp, (if (rtl) e.left else e.right).dp, e.bottom.dp)) }
    return m
}
