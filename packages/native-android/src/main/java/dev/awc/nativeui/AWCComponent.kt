@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class, androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
package dev.awc.nativeui

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.*
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.layoutId
import androidx.compose.ui.zIndex
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Native Compose adapter for an AWC source tag. Props use source camelCase names.
 * Events retain source names and JSON payloads; DOM event objects are intentionally absent.
 * Content receives each supported source slot name (empty string means default slot).
 * Unknown tags fail explicitly. See support.json for the supported property subset.
 */
@Composable
fun AWCComponent(
    tag: String,
    properties: Map<String, AWCValue> = emptyMap(),
    modifier: Modifier = Modifier,
    onEvent: (String, AWCValue) -> Unit = { _, _ -> },
    content: (@Composable (String) -> Unit)? = null,
) {
    if (tag == "awc-chart-series") { NativeChartSeriesDataNode(properties); return }
    if (tag == "awc-pie-slice" || tag == "awc-sparkline-point") { NativeChartDataNode(tag, properties, content); return }
    val tableCheckbox = if(tag=="awc-checkbox") LocalNativeTableCheckbox.current else null
    val source = awcProperties(tag, properties).let { if(tableCheckbox != null) it + tableCheckbox.props else it }
    val formControl = rememberAutomaticFormControl(tag, source, onEvent)
    val p = formControl?.properties ?: source
    // `:host([hidden]) { display: none !important }` is in every source stylesheet: a hidden host emits nothing.
    // Renderers that coordinate hidden members themselves stay composed (the source keeps display:none members in its
    // item lists): accordion/list items, ripple (tracks its surface while hidden), crumbs, tabs, panels, navigation
    // tabs, toolbars and toolbar members. They render nothing for a hidden member.
    if(p.bool("hidden") && tag !in AWCSelfHiddenTags && LocalToolbarRow.current==null) return
    LocalAWCRailSubmenuProbe.current?.let { probe->
        if(tag=="awc-menu") { content?.invoke("");return }
        if(tag=="awc-menu-item") { val k=remember { probe.slot() }
            SideEffect { probe.items[k]=RailSubmenuItem(p.str("headline"),!p.bool("disabled"),p.bool("selected") || p.str("aria-checked")=="true") };return }
    }
    var loadingFocused by remember(tag) { mutableStateOf(false) }
    val suppliedModifier=if(tag=="awc-loading-indicator") Modifier.onFocusChanged { loadingFocused=it.isFocused }.then(modifier) else modifier
    val inheritedDensity = resolveAWCDensity(p["density"], LocalAWCNativeDensity.current)
    val tableCell = if(tag=="awc-table-cell") remember { NativeTableCellData() }.also { it.update(p) } else null
    val controlEvent: EventSink = (formControl?.emit ?: onEvent).let { base -> if(tableCheckbox != null) { n, d -> base(n, d); if(n == "mdChange") tableCheckbox.onChange(awcMap(d)["checked"] == true) } else base }
    val spacing = (12 + p.int("density") * 2).coerceAtLeast(4).dp
    val menu=LocalNativeFabMenu.current
    val menuInspection=LocalFabMenuInspection.current
    val menuChild=if(tag=="awc-fab-menu-item" && menu!=null) remember(menu) { menu.nextChildID() } else null
    val inspection = if(menuChild!=null && menuInspection!=null)
        menuInspection.copy(id="${menuInspection.id}.item-$menuChild",entered=true,parentId=menuInspection.id)
        else LocalAWCInspection.current?.takeUnless { it.entered }?.copy(entered = true)
    val nativeAnchor=rememberNativeAnchor(tag,p)
    // Button supplies its actual visual root and parts; other adapters still expose
    // their measured component root without inventing uninstrumented style values.
    val groupChild=if(tag in setOf("awc-button","awc-icon-button") && LocalSelection.current?.tag=="awc-button-group") remember(tag) { ButtonGroupChild(Any(),tag) } else null
    val segmentChild=if(tag=="awc-segmented-button") remember { SegmentedChild(Any()) } else null
    // A floating awc-accordion stacks among its siblings with the source z-index (fixed panels default to 1000).
    val accordionFloating=if(tag=="awc-accordion") remember { NativeAccordionFloatingHolder() } else null
    // CSS document stacking (r3-19): this host is placed with the largest lifted z-index of its subtree.
    val stacking=rememberAWCStackingNode()
    if(accordionFloating!=null) { val z=accordionFloating.zIndex ?: 0f;androidx.compose.runtime.SideEffect { stacking.own=z } }
    val accordionChild=if(tag=="awc-accordion-item") remember { NativeAccordionChild(NativeAccordionItemState(java.util.UUID.randomUUID().toString(),
        p.bool("expanded"),p.bool("disabled"),p.int("headingLevel",3),p.str("regionRole","region"),p.bool("collapsible",true))) } else null
    // A trail's crumb reports its holder as layout id: the trail computes the source model from the authored order.
    val breadcrumbChild=if(tag=="awc-breadcrumb-item" && LocalBreadcrumbsTrail.current!=null) remember { BreadcrumbChild() } else null
    // A tablist's tab / a panel region's panel reports its holder as layout id (the parent computes selection and layout).
    val tabChild=if(tag=="awc-tab" && LocalTabsStrip.current!=null) remember { TabChild() } else null
    val navigationChild=if(tag=="awc-navigation-tab" && LocalNavigationBarRow.current!=null) remember { NavigationChild() } else null
    // A rail's destination reports its holder as layout id (the rail lays out, roves and animates its destinations).
    val railChild=if(tag=="awc-navigation-rail-tab" && LocalRailRow.current!=null) remember { RailChild() } else null
    // The first component composed in a rail's header slot reports whether it is an awc-icon-button (centred on the rail's axis).
    LocalAWCRailHeader.current?.let { h -> SideEffect { if(h.fresh) { h.fresh=false; if(h.iconButton!=(tag=="awc-icon-button")) h.iconButton=tag=="awc-icon-button" } } }
    val panelChild=if(tag=="awc-tab-panel" && LocalTabPanels.current) remember { PanelChild() } else null
    // Inside an awc-search results slot: counted as a root / result row (the source's announcement count).
    val searchResults=awcSearchResultMembership(tag,p)
    // A toolbar's direct child reports its holder as layout id (the toolbar lays out its sections, roves its activators and tints its icon buttons).
    val toolbarChild=if(LocalToolbarRow.current!=null) remember { ToolbarChild() } else null
    val toolbarSlot=LocalToolbarSlot.current
    if(toolbarChild!=null) SideEffect { toolbarChild.tag=tag; toolbarChild.props=p; toolbarChild.slot=toolbarSlot }
    // An awc-step of a stepper emits its header control and panel as the stepper's own layout children (authored order = keyboard order).
    val stepChild=if(tag=="awc-step" && LocalStepperContext.current!=null) remember { StepChild() } else null
    if(stepChild!=null) { NativeStepParts(p, onEvent, content, stepChild); return }
    val menuSlot=rememberNativeMenuSlot(tag,p)
    // A button-group child is measured as the group's part child.segment-N (registration = authored order).
    // The index is read after composition (the child registers with the group while composing).
    val groupScope=LocalSelection.current
    var groupChildIndex by remember { mutableIntStateOf(-1) }
    SideEffect { groupChildIndex=groupChild?.let { child -> groupScope?.indices?.indexOf(child.id) } ?: -1 }
    val groupChildInspection=if(groupChild!=null && groupChildIndex>=0) Modifier.inspectAWCNode(LocalAWCInspection.current,"child.segment-$groupChildIndex",tag,flat=true) else Modifier
    val measuredModifier = (if (tag in setOf("awc-button","awc-icon-button","awc-button-group","awc-fab","awc-divider","awc-fab-menu","awc-fab-menu-item","awc-badge","awc-status-dot","awc-segmented-button","awc-segmented-button-set","awc-split-button","awc-loading-indicator","awc-meter","awc-progress-indicator","awc-skeleton","awc-snackbar","awc-tooltip","awc-menu","awc-menu-item","awc-sub-menu-item","awc-menu-item-group") || accordionChild!=null) suppliedModifier else suppliedModifier.inspectAWCNode(inspection, "", tag, allowZeroSize = accordionFloating?.zIndex != null))
        .nativeAnchorBounds(nativeAnchor)
        .nativeMenuAnchorAuto(p.str("id"),p.str("aria-label").ifEmpty { p.str("label") })
        .then(if(tag == "awc-badge" && (LocalAWCIconButtonSlot.current || LocalAWCBadgeHost.current))
            Modifier.layoutId(NativeBadgePlacement.from(p, LocalAWCBadgeAppearance.current.normalized()))
            else if(tag == "awc-status-dot" && LocalAWCStatusDotHost.current)
                Modifier.layoutId(NativeStatusDotMetrics.from(p, LocalAWCStatusDotAppearance.current,
                    inheritedDensity, androidx.compose.ui.platform.LocalDensity.current.density.toDouble()))
            else if(tag == "awc-avatar" && LocalAWCIconButtonSlot.current) Modifier.layoutId("awc-icon-avatar") else if(tableCell != null) Modifier.layoutId(tableCell) else Modifier)
    Box(measuredModifier.then(groupChildInspection).awcCardContentMarker(tag,p.bool("hidden")).nativeMenuSlot(menuSlot).awcCursor(awcHostCursor(tag,p)).then(if(toolbarChild!=null) Modifier.layoutId(toolbarChild) else if(railChild!=null) Modifier.layoutId(railChild) else if(navigationChild!=null) Modifier.layoutId(navigationChild) else if(tabChild!=null) Modifier.layoutId(tabChild) else if(panelChild!=null) Modifier.layoutId(panelChild) else if(breadcrumbChild!=null) Modifier.layoutId(breadcrumbChild) else if(groupChild!=null) Modifier.layoutId(groupChild) else if(segmentChild!=null) Modifier.layoutId(segmentChild) else if(accordionChild!=null) Modifier.layoutId(accordionChild).then(AccordionChildMarkerElement(accordionChild)) else Modifier)
        .then(if(tag=="awc-table-head") Modifier.zIndex(2f) else if(tag=="awc-table-foot") Modifier.zIndex(1f) else if(tag=="awc-search") Modifier.zIndex(1f) else Modifier).awcSearchResultFocus(searchResults).awcStackingLift(stacking).awcAppBarChild(tag,p),propagateMinConstraints=groupChild!=null || segmentChild!=null || accordionChild!=null || tag=="awc-segmented-button-set") {
      CompositionLocalProvider(LocalToolbarRow provides null,LocalAWCSearchResults provides searchResults,LocalAWCStackingNode provides stacking,LocalAWCInspection provides inspection,LocalButtonGroupChild provides groupChild,
          LocalNativeAnchor provides nativeAnchor,LocalSegmentedChild provides segmentChild,
          LocalAWCNativeDensity provides inheritedDensity,LocalNativeMenuSlot provides menuSlot,LocalAWCDensityRungs provides awcDensityRungs(p["density"])) {
        when (tag) {
            "awc-button" -> AWCToolbarMember(toolbarChild) { NativeButton(toolbarChild?.roved(p) ?: p, onEvent, content) }
            "awc-icon-button" -> AWCToolbarMember(toolbarChild) { NativeIconButton(toolbarChild?.roved(p) ?: p, onEvent, content) }
            "awc-fab" -> AWCToolbarMember(toolbarChild) { NativeFab(p, onEvent, content) }
            "awc-fab-menu" -> NativeFabMenu(p,onEvent,content)
            "awc-fab-menu-item" -> NativeFabMenuItem(p,onEvent,content)
            "awc-snackbar" -> NativeSnackbar(p,onEvent,content)
            "awc-tooltip" -> NativeTooltip(p,onEvent,content)
            "awc-segmented-button" -> NativeSegmentedButton(p,onEvent,content)
            "awc-segmented-button-set" -> NativeSegmentedSet(p,onEvent,content)
            "awc-split-button" -> NativeSplitButton(p, onEvent, content)
            "awc-switch" -> NativeSwitch(p, onEvent, controlEvent, content)
            "awc-checkbox" -> NativeCheckbox(p, onEvent, controlEvent, content)
            "awc-radio" -> NativeRadio(p, onEvent, controlEvent, content)
            "awc-text-field" -> NativeTextField(p, onEvent, controlEvent, content, formControl?.field, formControl?.form)
            "awc-number-field" -> NativeNumberField(p, onEvent, controlEvent, content, formControl?.field, formControl?.form)
            "awc-otp-field" -> NativeOTPField(p, onEvent, controlEvent, content, formControl?.field, formControl?.form)
            // Dedicated renderers (NativeSliderView.kt / NativeRatingView.kt): Web geometry, motion, events, per-thumb inputs.
            // Host-authored properties outside a form (the component's own writes live in its model until the host changes them).
            "awc-slider" -> NativeSliderView(if (formControl?.form != null) p else source, controlEvent, content)   // + the inset-icon slot (R6-04)
            "awc-rating" -> NativeRatingView(if (formControl?.form != null) p else source, controlEvent)
            "awc-select" -> NativeSelect(p, onEvent, controlEvent, content, formControl?.field, formControl?.form)
            "awc-select-option" -> if(LocalAWCSelectOptions.current!=null) NativeSelectOption(p, content) else InputComponent(tag, p, controlEvent, content, formControl?.form)
            "awc-multi-select" -> NativeMultiSelect(p, onEvent, controlEvent, content, formControl?.field, formControl?.form)
            "awc-autocomplete" -> NativeAutocomplete(p, onEvent, controlEvent, content, formControl?.field, formControl?.form)
            "awc-search" -> NativeSearch(p, onEvent, content)
            "awc-text-field", "awc-number-field", "awc-otp-field", "awc-search" -> InputComponent(tag, p, controlEvent, content, formControl?.form)
            "awc-color-picker" -> NativeColorPicker(p, controlEvent, content)
            "awc-time-picker" -> NativeTimePicker(p, controlEvent)
            "awc-date-picker" -> NativeDatePicker(p, controlEvent, content)
            "awc-dialog" -> NativeDialog(p, rememberContainmentEventSink(tag, p, onEvent), content)
            "awc-bottom-sheet" -> NativeBottomSheet(p, rememberContainmentEventSink(tag, p, onEvent), content)
            "awc-side-sheet" -> NativeSideSheet(p, rememberContainmentEventSink(tag, p, onEvent), content)
            "awc-menu" -> NativeMenu(p, onEvent, content)
            // Dedicated renderer (NativeChartView.kt): the ported engine's scene, hover layer, tooltips, legend, zoom, keyboard, motion.
            "awc-bar-chart", "awc-line-chart", "awc-area-chart" -> NativeCartesianChart(tag, p, onEvent, content)
            "awc-pie-chart", "awc-sparkline" -> NativeChartWithDataChildren(tag, p, onEvent, content)
            "awc-transfer-list" -> NativeTransferList(p, onEvent)
            "awc-organization-chart" -> NativeOrgChart(p, onEvent, content)
            "awc-table", "awc-table-container", "awc-table-head", "awc-table-body", "awc-table-foot", "awc-table-row", "awc-table-cell", "awc-table-sort-label", "awc-table-expand-toggle", "awc-table-pagination", "awc-table-toolbar" -> NativeTableFamily(tag, p, onEvent, content, tableCell)
            "awc-accordion" -> AWCForcedColorScope(awcForcedColors()) { NativeAccordionGroup(p, onEvent, content, accordionFloating!!) }
            "awc-accordion-item" -> AWCForcedColorScope(awcForcedColors()) { NativeAccordionItem(p, onEvent, content, accordionChild!!, inspection) }
            "awc-breadcrumbs" -> NativeBreadcrumbs(p, onEvent, content)
            "awc-navigation-rail" -> NativeNavigationRail(p, onEvent, content)
            "awc-navigation-rail-tab" -> NativeNavigationRailTab(p, onEvent, content, railChild)
            "awc-navigation-bar" -> NativeNavigationBar(p, onEvent, content)
            "awc-navigation-tab" -> NativeNavigationTab(p, onEvent, content, navigationChild, properties.keys)
            "awc-tabs" -> NativeTabs(p, onEvent, content)
            "awc-tab" -> NativeTab(p, onEvent, content, tabChild)
            "awc-tab-panels" -> NativeTabPanels(p, onEvent, content)
            "awc-tab-panel" -> NativeTabPanel(p, onEvent, content, panelChild)
            "awc-breadcrumb-item" -> NativeBreadcrumbItem(p, onEvent, content, breadcrumbChild)
            // Dedicated renderers (NativeStepper.kt): Web geometry, motion, navigation rules and announcements.
            "awc-stepper" -> NativeStepper(p, onEvent, content)
            "awc-step" -> NativeStepStandalone(p, onEvent, content)
            "awc-navigation-bar", "awc-tabs", "awc-navigation-tab", "awc-tab", "awc-tab-panels", "awc-tab-panel", "awc-breadcrumbs", "awc-breadcrumb-item" -> NavigationComponent(tag, p, onEvent, content)
            "awc-list" -> NativeList(p, rememberContainmentEventSink(tag, p, onEvent), content)
            "awc-menu-item-group" -> NativeMenuGroup(p, content)
            "awc-list-item" -> NativeListItem(p, rememberContainmentEventSink(tag, p, onEvent), content)
            "awc-menu-item", "awc-sub-menu-item" -> NativeMenuRowHost(tag, p, onEvent, content)
            "awc-button-group" -> SelectionContainer(tag, p, onEvent, content)
            "awc-card" -> NativeCard(p, rememberContainmentEventSink(tag, p, onEvent)) { content?.invoke("") }
            "awc-chip" -> NativeChip(p, onEvent, content)
            "awc-avatar" -> NativeAvatar(p, onEvent, content)
            "awc-badge" -> NativeBadge(p, content)
            "awc-divider" -> NativeDivider(p)
            "awc-loading-indicator" -> NativeLoadingIndicator(p,loadingFocused)
            "awc-meter" -> NativeMeter(p)
            "awc-progress-indicator" -> NativeProgressIndicator(p,onEvent)
            "awc-skeleton" -> NativeSkeleton(p)
            "awc-status-dot" -> NativeStatusDot(p)
            "awc-toolbar" -> NativeToolbar(p, onEvent, content)
            "awc-app-bar" -> NativeAppBar(p, onEvent, content)
            "awc-ripple" -> NativeRippleNode(p)
            else -> error("No native Android adapter for $tag")
        }
      }
    }
}

@Composable internal fun Glyph(name: String, description: String? = null) {
    val icon: ImageVector = when(name) {
        "add", "plus" -> Icons.Default.Add; "remove", "minus" -> Icons.Default.Remove
        "close", "clear" -> Icons.Default.Close; "check", "done" -> Icons.Default.Check
        "search" -> Icons.Default.Search; "favorite", "favorite_border" -> Icons.Default.Favorite
        "star", "star_border" -> Icons.Default.Star; "home" -> Icons.Default.Home
        "settings" -> Icons.Default.Settings; "person", "account_circle" -> Icons.Default.Person
        "menu" -> Icons.Default.Menu; "more_vert" -> Icons.Default.MoreVert
        "arrow_back", "chevron_left" -> Icons.AutoMirrored.Filled.ArrowBack
        "arrow_forward", "chevron_right" -> Icons.AutoMirrored.Filled.ArrowForward
        "expand_less" -> Icons.Default.KeyboardArrowUp; "expand_more", "arrow_drop_down" -> Icons.Default.KeyboardArrowDown
        "calendar_month", "calendar_today", "event" -> Icons.Default.DateRange
        "schedule", "access_time" -> Icons.Default.Schedule; "visibility" -> Icons.Default.Visibility
        "visibility_off" -> Icons.Default.VisibilityOff; "info" -> Icons.Default.Info
        "delete" -> Icons.Default.Delete; "edit" -> Icons.Default.Edit; "mail" -> Icons.Default.Email
        "notifications" -> Icons.Default.Notifications; "download" -> Icons.Default.Download
        "upload" -> Icons.Default.Upload; "palette" -> Icons.Default.Palette
        else -> Icons.Default.Circle
    }
    Icon(icon, description, Modifier.size(22.dp))
}

@Composable private fun Action(tag: String, p: Props, emit: EventSink, slot: Slot?) {
    var localSelected by awcState(p["selected"]) { p.bool("selected") }
    val group = LocalSelection.current?.takeIf { it.tag == "awc-button-group" || it.tag == "awc-segmented-button-set" }
    val identity = remember { Any() }
    group?.register(identity, p.str("value"), localSelected)
    val selected = group?.states?.get(identity) ?: localSelected
    DisposableEffect(group, identity) { onDispose { group?.remove(identity) } }
    LaunchedEffect(p["selected"]) { if(group != null) group.states[identity] = p.bool("selected") }
    var trailingChecked by awcState(p["trailingChecked"]) { p.bool("trailingChecked") }
    val uri = LocalUriHandler.current
    val enabled = p.enabled() && !p.bool("loading")
    val click = {
        if (group != null || p.bool("toggle") || tag == "awc-segmented-button") localSelected = group?.toggle(identity) ?: !localSelected
        val detail = eventDetail("value" to p["value"], "toggle" to p.bool("toggle"), "selected" to localSelected, "href" to p["href"], "target" to p["target"])
        emit(if (tag == "awc-segmented-button") "mdSegmentClick" else if (tag == "awc-split-button") "mdLeadingClick" else "mdClick", when(tag) { "awc-button" -> detail; "awc-icon-button" -> mapOf("selected" to localSelected); "awc-segmented-button" -> mapOf("value" to p.str("value"), "selected" to localSelected); else -> null })
        if (p.bool("toggle") && tag == "awc-button") emit("mdChange", eventDetail("selected" to localSelected, "value" to p["value"]))
        if (p.str("href").startsWith("https://") || p.str("href").startsWith("http://")) uri.openUri(p.str("href"))
    }
    val label: @Composable RowScope.() -> Unit = {
        if (p.bool("loading")) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
        else if (p.str("icon").isNotBlank()) Glyph(if(selected) p.str("selectedIcon", p.str("icon")) else p.str("icon"))
        slot?.invoke(if(tag == "awc-button") "leading-icon" else "icon")
        if (p.label().isNotBlank()) Text(p.label(), Modifier.padding(horizontal = 6.dp)) else slot?.invoke("")
        if (p.str("trailingIcon").isNotBlank()) Glyph(p.str("trailingIcon"))
        slot?.invoke("trailing-icon")
    }
    val iconFocus = if (tag == "awc-icon-button") nativeButtonFocusModifier(p, identity, group?.takeIf { it.tag == "awc-button-group" }?.focus, selected).modifier else Modifier
    val modifier = (if (p.bool("fullWidth")) Modifier.fillMaxWidth() else Modifier).then(iconFocus).semantics { if(p.bool("toggle") || group != null) this.selected = selected; if(!enabled) disabled() }
    when(tag) {
        "awc-icon-button" -> IconToggleButton(checked = selected, onCheckedChange = { if(enabled) click() }, enabled = !p.bool("disabled"), modifier = modifier) { Glyph(p.str("icon", "favorite"), p.label(p.str("icon"))) }
        "awc-fab" -> FloatingActionButton(onClick = { if(enabled) click() }, modifier = modifier.semantics { if(!enabled) disabled() }) { Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically, content = label) }
        "awc-split-button" -> Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) { Button(onClick = click, enabled = enabled, content = label); FilledIconButton(onClick = { trailingChecked = !trailingChecked; emit("mdTrailingClick", mapOf("checked" to trailingChecked)) }, enabled = enabled) { Glyph(p.str("trailingIcon", "expand_more"), p.str("menuLabel", "Open menu")) } }
        "awc-segmented-button" -> FilterChip(selected, click, enabled = enabled, label = { Row(content = label) })
        else -> when(p.str("variant")) {
            "outlined" -> OutlinedButton(click, enabled = enabled, modifier = modifier, content = label)
            "text" -> TextButton(click, enabled = enabled, modifier = modifier, content = label)
            "tonal", "filled-tonal" -> FilledTonalButton(click, enabled = enabled, modifier = modifier, content = label)
            "elevated" -> ElevatedButton(click, enabled = enabled, modifier = modifier, content = label)
            else -> Button(click, enabled = enabled, modifier = modifier, content = label)
        }
    }
}

@Composable private fun Avatar(p: Props, emit: EventSink, slot: Slot?) {
    val src = p.str("src")
    val bitmap by produceState<android.graphics.Bitmap?>(null, src) {
        if(src.startsWith("https://") || src.startsWith("http://")) {
            val result = withContext(Dispatchers.IO) { runCatching { val connection = java.net.URL(src).openConnection(); connection.connectTimeout = 8000; connection.readTimeout = 8000; connection.getInputStream().use { android.graphics.BitmapFactory.decodeStream(it) } } }
            value = result.getOrNull()
            emit(if(value != null) "mdLoad" else "mdError", null)
        }
    }
    val initials = p.str("initials").ifBlank { p.str("name").split(" ").filter { it.isNotEmpty() }.take(2).joinToString("") { it.first().uppercase() } }
    val size = when(p.str("size")) { "small" -> 32.dp; "large" -> 64.dp; else -> p.num("size", 40f).coerceIn(24f, 120f).dp }
    Surface(modifier = Modifier.size(size).semantics { contentDescription = p.str("alt", p.str("label", p.str("name"))) }, shape = if(p.str("shape") == "square") RoundedCornerShape(8.dp) else CircleShape, color = MaterialTheme.colorScheme.secondaryContainer) {
        Box(contentAlignment = Alignment.Center) { if(bitmap != null) Image(bitmap!!.asImageBitmap(), contentDescription = p.str("alt"), contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) else if (initials.isEmpty()) { slot?.invoke(""); Glyph("person") } else Text(initials.take(3), fontWeight = FontWeight.Medium) }
    }
}
