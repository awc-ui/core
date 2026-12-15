package dev.awc.nativeui

import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.dp

/**
 * awc-multi-select's re-exported parts (`exportparts` of the source): menu-header (its own box around the menu-header slot),
 * button-desc (the description under the button trigger), menu-surface (awc-menu's surface), chip-remove (awc-chip's remove)
 * and field-input (awc-text-field's input). See `AWCMultiSelectPart` in MultiSelectParts.swift.
 */
enum class AWCMultiSelectPart(val source:String) {
    MenuHeader("menu-header"),MenuSurface("menu-surface"),ChipRemove("chip-remove"),ButtonDesc("button-desc"),FieldInput("field-input");
    companion object { fun fromSource(name:String)=entries.firstOrNull { it.source==name } }
}

/** Typed `::part()` declarations: boxes for menu-header and button-desc, awc-menu's surface, the chips' remove ink, the input's text and caret colour. */
@Immutable data class AWCMultiSelectPartAppearance(
    val menuHeader:AWCAccordionPartAppearance?=null,val buttonDesc:AWCAccordionPartAppearance?=null,val menuSurface:AWCMenuPartAppearance?=null,
    val chipRemoveColor:String?=null,val fieldInputColor:String?=null,val fieldCaretColor:String?=null,
) {
    internal fun merge(o:AWCMultiSelectPartAppearance)=AWCMultiSelectPartAppearance(o.menuHeader ?: menuHeader,o.buttonDesc ?: buttonDesc,o.menuSurface ?: menuSurface,
        o.chipRemoveColor ?: chipRemoveColor,o.fieldInputColor ?: fieldInputColor,o.fieldCaretColor ?: fieldCaretColor)
    internal val chipPart get()=chipRemoveColor?.let { AWCChipPartAppearance(removeColor=it) }
    internal val fieldPart get()=if(fieldInputColor!=null || fieldCaretColor!=null) AWCTextFieldPartAppearance(inputColor=fieldInputColor,caretColor=fieldCaretColor) else null
}
internal val LocalAWCMultiSelectParts=staticCompositionLocalOf { AWCMultiSelectPartAppearance() }
/** `awc-multi-select::part(...)` styling for descendant multi-selects (nearer values win). */
@Composable fun AWCMultiSelectPartAppearanceScope(appearance:AWCMultiSelectPartAppearance,content:@Composable ()->Unit)=
    CompositionLocalProvider(LocalAWCMultiSelectParts provides LocalAWCMultiSelectParts.current.merge(appearance),content=content)

/** The part rules that apply to primitives the multi-select composes (chip remove, field input, menu surface), around [content]. */
@Composable internal fun MultiPartScopes(parts:AWCMultiSelectPartAppearance,content:@Composable ()->Unit) {
    var c=content
    parts.chipPart?.let { x-> val inner=c;c={ AWCChipPartAppearanceScope(x,inner) } }
    parts.fieldPart?.let { x-> val inner=c;c={ AWCTextFieldPartAppearanceScope(x,inner) } }
    parts.menuSurface?.let { x-> val inner=c;c={ AWCMenuPartAppearanceScope(AWCMenuPart.Surface,x,null,inner) } }
    c()
}

/** `.md-multi-select__menu-header`: the menu-header slot above the search field; a box only with content or a part rule. */
@Composable internal fun MultiMenuHeaderSlot(slot:Slot?,rule:AWCAccordionPartAppearance?,inspection:AWCInspectionContext?) {
    var present by remember { mutableStateOf(false) }
    val box=if(rule!=null) Modifier.accordionDecor(awcColor(rule.backgroundColor ?: "",androidx.compose.ui.graphics.Color.Transparent),rule.borderWidth ?: 0.0,
        awcColor(rule.borderColor ?: "",androidx.compose.ui.graphics.Color.Black),rule.cornerShape ?: awcUniformCorners(0.0)).accordionPadding(rule.padding,rule.borderWidth ?: 0.0) else Modifier
    val shown=present || rule!=null
    Box(Modifier.fillMaxWidth().onSizeChanged { present=it.height>0 }.then(if(shown) Modifier.inspectAWCNode(inspection,"menu-header","menu-header").then(box) else Modifier)) { slot?.invoke("menu-header") }
}
