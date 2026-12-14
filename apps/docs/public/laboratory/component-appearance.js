import { ACCORDION_APPEARANCE_FIELDS, ACCORDION_ITEM_APPEARANCE_FIELDS, normalizeAccordionAppearance, accordionAppearanceCSS, parseAccordionAppearanceInput, formatAccordionAppearanceInput, accordionAppearanceNativeValue, normalizeAccordionItemAppearance, accordionItemAppearanceCSS, parseAccordionItemAppearanceInput, formatAccordionItemAppearanceInput, accordionItemAppearanceNativeValue } from './accordion-appearance.js';
import { LIST_APPEARANCE_FIELDS, LIST_ITEM_APPEARANCE_FIELDS, normalizeListAppearance, listAppearanceCSS, parseListAppearanceInput, formatListAppearanceInput, listAppearanceNativeValue, normalizeListItemAppearance, listItemAppearanceCSS, parseListItemAppearanceInput, formatListItemAppearanceInput, listItemAppearanceNativeValue } from './list-appearance.js';
import { DIALOG_APPEARANCE_FIELDS, BOTTOM_SHEET_APPEARANCE_FIELDS, SIDE_SHEET_APPEARANCE_FIELDS, normalizeDialogAppearance, dialogAppearanceCSS, parseDialogAppearanceInput, formatDialogAppearanceInput, dialogAppearanceNativeValue, normalizeBottomSheetAppearance, bottomSheetAppearanceCSS, parseBottomSheetAppearanceInput, formatBottomSheetAppearanceInput, bottomSheetAppearanceNativeValue, normalizeSideSheetAppearance, sideSheetAppearanceCSS, parseSideSheetAppearanceInput, formatSideSheetAppearanceInput, sideSheetAppearanceNativeValue } from './modal-appearance.js';
import { AVATAR_APPEARANCE_FIELDS, normalizeAvatarAppearance, avatarAppearanceCSS, parseAvatarAppearanceInput, formatAvatarAppearanceInput, avatarAppearanceNativeValue } from './avatar-appearance.js';
import { SWITCH_APPEARANCE_FIELDS, CHECKBOX_APPEARANCE_FIELDS, RADIO_APPEARANCE_FIELDS, CHIP_APPEARANCE_FIELDS, switchAppearance, checkboxAppearance, radioAppearance, chipAppearance } from './selection-appearance.js';
import { RIPPLE_APPEARANCE_FIELDS, rippleAppearance } from './ripple-appearance.js';
import { TRANSFER_LIST_APPEARANCE_FIELDS, transferListAppearance } from './transferlist-appearance.js';
import { ORG_CHART_APPEARANCE_FIELDS, orgChartAppearance } from './orgchart-appearance.js';
import { STEPPER_APPEARANCE_FIELDS, STEPPER_APPEARANCE_GROUPS, stepperAppearance, STEP_APPEARANCE_FIELDS, STEP_APPEARANCE_GROUPS, stepAppearance } from './stepper-appearance.js';
import { SLIDER_APPEARANCE_FIELDS, SLIDER_APPEARANCE_GROUPS, sliderAppearance, RATING_APPEARANCE_FIELDS, RATING_APPEARANCE_GROUPS, ratingAppearance } from './sr-appearance.js';
import { TABLE_APPEARANCE_REGISTRY } from './table-appearance.js';
import { MENU_APPEARANCE_FIELDS, menuAppearance } from './menu-appearance.js';
import { CHART_APPEARANCES, CHART_APPEARANCE_GROUPS } from './chart-appearance.js';
import { TOOLBAR_APPEARANCE_FIELDS, TOOLBAR_APPEARANCE_GROUPS, toolbarAppearance } from './toolbar-appearance.js';
import { APP_BAR_APPEARANCE_FIELDS, APP_BAR_APPEARANCE_GROUPS, appBarAppearance } from './appbar-appearance.js';
import { NAVIGATION_RAIL_APPEARANCE_FIELDS, NAVIGATION_RAIL_APPEARANCE_GROUPS, NAVIGATION_RAIL_TAB_APPEARANCE_FIELDS, NAVIGATION_RAIL_TAB_APPEARANCE_GROUPS, navigationRailAppearance, navigationRailTabAppearance } from './rail-appearance.js';
import { NAVIGATION_BAR_APPEARANCE_FIELDS, NAVIGATION_TAB_APPEARANCE_FIELDS, navigationBarAppearance, navigationTabAppearance } from './navbar-appearance.js';
import { TABS_APPEARANCE_FIELDS, TAB_APPEARANCE_FIELDS, tabsAppearance, tabAppearance } from './tabs-appearance.js';
import { BREADCRUMBS_APPEARANCE_FIELDS, BREADCRUMB_ITEM_APPEARANCE_FIELDS, breadcrumbsAppearance, breadcrumbItemAppearance } from './breadcrumbs-appearance.js';
import { TEXT_FIELD_APPEARANCE_FIELDS, textFieldAppearance } from './text-field-appearance.js';
import { SELECT_APPEARANCE_FIELDS, selectAppearance, MULTI_SELECT_APPEARANCE_FIELDS, multiSelectAppearance } from './select-appearance.js';
import { COLOR_PICKER_APPEARANCE_FIELDS, colorPickerAppearance, TIME_PICKER_APPEARANCE_FIELDS, timePickerAppearance } from './picker-appearance.js';
import { DATE_PICKER_APPEARANCE_FIELDS, datePickerAppearance } from './date-picker-appearance.js';
import { NUMBER_FIELD_APPEARANCE_FIELDS, numberFieldAppearance } from './number-field-appearance.js';
import { AUTOCOMPLETE_APPEARANCE_FIELDS, autocompleteAppearance } from './autocomplete-appearance.js';
import { OTP_FIELD_APPEARANCE_FIELDS, otpFieldAppearance } from './otp-field-appearance.js';
import { SEARCH_APPEARANCE_FIELDS, searchAppearance } from './search-appearance.js';
import { CARD_APPEARANCE_FIELDS, normalizeCardAppearance, cardAppearanceCSS, parseCardAppearanceInput, formatCardAppearanceInput, cardAppearanceNativeValue } from './card-appearance.js';
import { TOOLTIP_APPEARANCE_FIELDS, normalizeTooltipAppearance, tooltipAppearanceCSS, parseTooltipAppearanceInput, formatTooltipAppearanceInput, tooltipAppearanceNativeValue } from './tooltip-appearance.js';
import { SNACKBAR_APPEARANCE_FIELDS, normalizeSnackbarAppearance, snackbarAppearanceCSS, parseSnackbarAppearanceInput, formatSnackbarAppearanceInput, snackbarAppearanceNativeValue } from './snackbar-appearance.js';
import { SKELETON_APPEARANCE_FIELDS, normalizeSkeletonAppearance, skeletonAppearanceCSS, parseSkeletonAppearanceInput, formatSkeletonAppearanceInput, skeletonAppearanceNativeValue } from './skeleton-appearance.js';
import { PROGRESS_INDICATOR_APPEARANCE_FIELDS, normalizeProgressIndicatorAppearance, progressIndicatorAppearanceCSS, parseProgressIndicatorAppearanceInput, formatProgressIndicatorAppearanceInput, progressIndicatorAppearanceNativeValue } from './progress-indicator-appearance.js';
import { METER_APPEARANCE_FIELDS, normalizeMeterAppearance, meterAppearanceCSS, parseMeterAppearanceInput, formatMeterAppearanceInput, meterAppearanceNativeValue } from './meter-appearance.js';
import { SPLIT_BUTTON_APPEARANCE_FIELDS, normalizeSplitButtonAppearance, splitButtonAppearanceCSS } from './split-button-appearance.js';
import { STATUS_DOT_APPEARANCE_FIELDS, normalizeStatusDotAppearance, statusDotAppearanceCSS, parseStatusDotAppearanceInput, formatStatusDotAppearanceInput, statusDotAppearanceNativeValue } from './status-dot-appearance.js';
import { BADGE_APPEARANCE_FIELDS, normalizeBadgeAppearance, badgeAppearanceCSS, parseBadgeAppearanceInput, formatBadgeAppearanceInput, badgeAppearanceNativeValue } from './badge-appearance.js';
import { FAB_MENU_APPEARANCE_FIELDS, FAB_MENU_ITEM_APPEARANCE_FIELDS, normalizeFabMenuAppearance, normalizeFabMenuItemAppearance, fabMenuAppearanceCSS, fabMenuItemAppearanceCSS } from './fab-menu-appearance.js';
import { SEGMENTED_BUTTON_APPEARANCE_FIELDS, normalizeSegmentedButtonAppearance, segmentedButtonAppearanceCSS } from './segmented-button-appearance.js';
import { DIVIDER_APPEARANCE_FIELDS, normalizeDividerAppearance, dividerAppearanceCSS } from './divider-appearance.js';
import { FAB_APPEARANCE_FIELDS, normalizeFabAppearance, fabAppearanceCSS } from './fab-appearance.js';
import { BUTTON_GROUP_APPEARANCE_FIELDS, normalizeButtonGroupAppearance, buttonGroupAppearanceCSS } from './button-group-appearance.js';
import { BUTTON_APPEARANCE_FIELDS, normalizeButtonAppearance, buttonAppearanceCSS, buttonAppearancePartCSS, buttonAppearanceHasWebFallback, buttonAppearanceFallbackRules } from './button-appearance.js';
import { ICON_BUTTON_APPEARANCE_FIELDS, normalizeIconButtonAppearance, iconButtonAppearanceCSS } from './icon-button-appearance.js';

/** Typed source hooks; adapter metadata separately declares implemented native capabilities. */
export const COMPONENT_APPEARANCES = Object.freeze({
  'awc-accordion': Object.freeze({
    key: 'accordionAppearance', fields: ACCORDION_APPEARANCE_FIELDS,
    normalize: normalizeAccordionAppearance, css: accordionAppearanceCSS,
    parseInput: parseAccordionAppearanceInput, formatInput: formatAccordionAppearanceInput,
    nativeValue: accordionAppearanceNativeValue, nativeImports: ['AWCBoxShadow', 'AWCCornerLength', 'AWCCornerRadius', 'AWCCornerShape'],
    swiftModifier: 'awcAccordionAppearance', nativeType: 'AWCAccordionAppearance',
    groups: [['Surface', ['gap', 'outlineColor', 'containerShape', 'elevation']], ['Drop placeholder', ['dropPlaceholderColor', 'dropPlaceholderOutlineColor', 'dropPlaceholderOutlineWidth', 'dropPlaceholderShape', 'dropPlaceholderOpacity']], ['Floating panel', ['floatingWidth', 'floatingBackground', 'floatingElevation', 'floatingElevationActive', 'floatingRadius']]],
    note: 'Styles apply to this accordion; item styles are edited on Accordion Item. Gap separates filled items; outlined items are flush inside one chassis. Drop placeholder styles show while an item is dragged. A floating panel is placed in the native viewport and its width is limited to the viewport minus 16.',
  }),
  'awc-accordion-item': Object.freeze({
    key: 'accordionItemAppearance', fields: ACCORDION_ITEM_APPEARANCE_FIELDS,
    normalize: normalizeAccordionItemAppearance, css: accordionItemAppearanceCSS,
    parseInput: parseAccordionItemAppearanceInput, formatInput: formatAccordionItemAppearanceInput,
    nativeValue: accordionItemAppearanceNativeValue, nativeImports: ['AWCAccordionInsets', 'AWCBoxShadow', 'AWCCornerLength', 'AWCCornerRadius', 'AWCCornerShape'],
    swiftModifier: 'awcAccordionItemAppearance', nativeType: 'AWCAccordionItemAppearance',
    groups: [['Container', ['containerColor', 'containerColorExpanded', 'containerShape', 'containerShapeExpanded', 'elevation', 'elevationExpanded']], ['Header', ['headerColor', 'headerColorExpanded', 'headlineColor', 'headlineColorExpanded', 'supportingColor', 'iconColor', 'iconColorExpanded', 'headerPadding', 'headerMinHeight']], ['Interaction', ['stateLayerColor', 'stateLayerColorExpanded']], ['Content and motion', ['contentPadding', 'expandDuration', 'collapseDuration']], ['Dragging', ['containerColorDragging', 'containerShapeDragging']], ['Floating grip', ['chassisHandleColor', 'chassisHandleBackgroundHover']]],
    note: 'Styles apply to this item and its descendants. Expanded values apply while the item is open. Outlined accordions keep items flush and without elevation. Dragging styles apply while the item is reordered; floating grip styles apply to the first item of a floating accordion.',
  }),
  'awc-card': Object.freeze({
    key: 'cardAppearance', fields: CARD_APPEARANCE_FIELDS,
    normalize: normalizeCardAppearance, css: cardAppearanceCSS,
    parseInput: parseCardAppearanceInput, formatInput: formatCardAppearanceInput,
    nativeValue: cardAppearanceNativeValue, nativeImports: ['AWCBoxShadow', 'AWCCardInsets', 'AWCCardLength', 'AWCCornerLength', 'AWCCornerRadius', 'AWCCornerShape'],
    swiftModifier: 'awcCardAppearance', nativeType: 'AWCCardAppearance',
    groups: [['Surface', ['containerColor', 'containerShape', 'containerElevation', 'outlineColor', 'outlineWidth', 'stateLayerColor']], ['Size', ['width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight']], ['Content', ['padding', 'gap']]],
    note: 'Hover, focus, press and drag elevations replace the elevation style, and disabled colors win over color styles, as in the source. Outline styles apply to the outlined variant. Minimum sizes win over maximum sizes; percentages and full width/height follow the parent. Native lengths support px, %, em, rem, ch and additive calc().',
  }),
  'awc-list': Object.freeze({
    key: 'listAppearance', fields: LIST_APPEARANCE_FIELDS,
    normalize: normalizeListAppearance, css: listAppearanceCSS,
    parseInput: parseListAppearanceInput, formatInput: formatListAppearanceInput,
    nativeValue: listAppearanceNativeValue, nativeImports: ['AWCCornerLength', 'AWCCornerRadius', 'AWCCornerShape'],
    swiftModifier: 'awcListAppearance', nativeType: 'AWCListAppearance',
    groups: [['Container', ['containerColor', 'containerShape', 'paddingBlock', 'paddingInline', 'segmentedGap']], ['Drop placeholder', ['dropPlaceholderColor', 'dropPlaceholderOutlineColor', 'dropPlaceholderOutlineWidth', 'dropPlaceholderShape', 'dropPlaceholderOpacity']]],
    note: 'Styles apply to this list; row styles are edited on List Item and are inherited by every row (the list’s first/last and segmented corner rules still win, as in the source). The drop placeholder shows while a row is dragged in a reorderable list.',
  }),
  'awc-list-item': Object.freeze({
    key: 'listItemAppearance', fields: LIST_ITEM_APPEARANCE_FIELDS,
    normalize: normalizeListItemAppearance, css: listItemAppearanceCSS,
    parseInput: parseListItemAppearanceInput, formatInput: formatListItemAppearanceInput,
    nativeValue: listItemAppearanceNativeValue, nativeImports: ['AWCBoxShadow', 'AWCCornerLength', 'AWCCornerRadius', 'AWCCornerShape'],
    swiftModifier: 'awcListItemAppearance', nativeType: 'AWCListItemAppearance',
    groups: [
      ['Container', ['containerColor', 'containerShape', 'containerShapeStartStart', 'containerShapeStartEnd', 'containerShapeEndStart', 'containerShapeEndEnd', 'selectedContainerColor', 'selectedDisabledContainerColor']],
      ['State shapes', ['activeContainerShape', 'hoverContainerShape', 'focusContainerShape', 'pressedContainerShape', 'selectedContainerShape', 'draggedContainerShape']],
      ['State layer', ['hoverStateLayerOpacity', 'focusStateLayerOpacity', 'pressedStateLayerOpacity', 'draggedStateLayerOpacity', 'disabledStateLayerOpacity', 'draggedContainerElevation']],
      ['Text', ['labelTextColor', 'labelTextFont', 'selectedLabelTextColor', 'supportingTextColor', 'supportingTextFont', 'overlineColor', 'trailingSupportingTextColor', 'trailingSupportingTextFont']],
      ['Icons', ['leadingIconColor', 'leadingIconSize', 'leadingIconExpressiveSize', 'trailingIconColor', 'unselectedTrailingIconColor', 'selectedActiveIconColor', 'trailingIconSize', 'trailingIconExpressiveSize']],
      ['Spacing', ['leadingSpace', 'trailingSpace', 'topSpace', 'bottomSpace', 'betweenSpace', 'threeLineTopSpace', 'threeLineBottomSpace']],
      ['Avatar and video', ['leadingAvatarColor', 'leadingAvatarLabelColor', 'leadingAvatarSize', 'leadingAvatarShape', 'leadingVideoWidth', 'leadingVideoHeight', 'leadingVideoShape', 'leadingVideoTopSpace']],
      ['Image', ['leadingImageWidth', 'leadingImageHeight', 'leadingImageShape', 'leadingImageExpressiveShape', 'leadingImageSelectionScrimColor', 'leadingImageSelectionCircleColor', 'leadingImageSelectionIconColor', 'leadingImageSelectionIconSize']],
      ['Expansion', ['expandChevronColor', 'expandDuration', 'collapseDuration', 'expandedPanelPaddingBlock', 'expandedPanelPaddingInline', 'expandedPanelPaddingInlineStart', 'expandedPanelBackground', 'expandButtonSize', 'expandChevronSize']],
    ],
    note: 'Styles apply to this row and are inherited by the rows of its expanded panel. Per-corner styles win over the list’s first/last and segmented corner rules; state shapes round a corner only further (max of rest and state). Disabled colors win over selected ones. Expressive sizes apply inside a list.',
  }),
  'awc-dialog': Object.freeze({
    key: 'dialogAppearance', fields: DIALOG_APPEARANCE_FIELDS,
    normalize: normalizeDialogAppearance, css: dialogAppearanceCSS,
    parseInput: parseDialogAppearanceInput, formatInput: formatDialogAppearanceInput,
    nativeValue: dialogAppearanceNativeValue, nativeImports: ['AWCCornerLength', 'AWCCornerRadius', 'AWCCornerShape'],
    swiftModifier: 'awcDialogAppearance', nativeType: 'AWCDialogAppearance',
    groups: [['Surface', ['containerColor', 'containerShape', 'scrimColor', 'dividerColor']], ['Content', ['headlineColor', 'contentColor', 'iconColor', 'iconSize']], ['Stacking', ['zIndex', 'scrimZIndex']]],
    note: 'Styles apply to this dialog, basic and fullscreen. The stacking hooks order the dialog surface and its scrim in the shared modal layer (AWCModalScope), as the source z-index does: by default a dialog paints above a sheet opened after it.',
  }),
  'awc-bottom-sheet': Object.freeze({
    key: 'bottomSheetAppearance', fields: BOTTOM_SHEET_APPEARANCE_FIELDS,
    normalize: normalizeBottomSheetAppearance, css: bottomSheetAppearanceCSS,
    parseInput: parseBottomSheetAppearanceInput, formatInput: formatBottomSheetAppearanceInput,
    nativeValue: bottomSheetAppearanceNativeValue, nativeImports: ['AWCBottomSheetShape', 'AWCSkeletonLength'],
    swiftModifier: 'awcBottomSheetAppearance', nativeType: 'AWCBottomSheetAppearance',
    groups: [['Surface', ['containerColor', 'containerShape', 'scrimColor', 'dividerColor', 'dragHandleColor']], ['Content', ['headlineColor', 'contentColor', 'iconColor', 'contentPaddingInline']], ['Size', ['width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight', 'detachedMargin']]],
    note: 'On a standard sheet the corner value rounds both top corners (one length, or horizontal and vertical radii); a detached sheet uses it as the full radius shorthand and keeps the detached margin from the viewport edges. Sizes resolve against the viewport with px, %, em, rem, ch and additive calc().',
  }),
  'awc-side-sheet': Object.freeze({
    key: 'sideSheetAppearance', fields: SIDE_SHEET_APPEARANCE_FIELDS,
    normalize: normalizeSideSheetAppearance, css: sideSheetAppearanceCSS,
    parseInput: parseSideSheetAppearanceInput, formatInput: formatSideSheetAppearanceInput,
    nativeValue: sideSheetAppearanceNativeValue, nativeImports: ['AWCSideSheetShape', 'AWCSkeletonLength'],
    swiftModifier: 'awcSideSheetAppearance', nativeType: 'AWCSideSheetAppearance',
    groups: [['Surface', ['containerColor', 'containerShape', 'scrimColor', 'dividerColor']], ['Content', ['headlineColor', 'contentColor', 'iconColor']], ['Size', ['width', 'maxWidth']]],
    note: 'The corner shape applies to detached sheets only, as in the source. Widths resolve against the containing block (the viewport for a modal sheet) with px, %, em, rem, ch and additive calc().',
  }),
  'awc-avatar': Object.freeze({
    key: 'avatarAppearance', fields: AVATAR_APPEARANCE_FIELDS,
    normalize: normalizeAvatarAppearance, css: avatarAppearanceCSS,
    parseInput: parseAvatarAppearanceInput, formatInput: formatAvatarAppearanceInput,
    nativeValue: avatarAppearanceNativeValue, nativeImports: ['AWCCornerLength', 'AWCCornerRadius', 'AWCCornerShape', 'AWCSkeletonLength'],
    swiftModifier: 'awcAvatarAppearance', nativeType: 'AWCAvatarAppearance',
    groups: [['Size and shape', ['size', 'containerShape', 'iconSize', 'outlineColor', 'outlineWidth']], ['Neutral colors', ['containerColor', 'labelColor']],
      ['Initials', ['labelFontFamily', 'labelFontSize', 'labelFontWeight', 'labelLetterSpacing']],
      ['Name palette', ['palette1Container', 'palette1Label', 'palette2Container', 'palette2Label', 'palette3Container', 'palette3Label', 'palette4Container', 'palette4Label', 'palette5Container', 'palette5Label', 'palette6Container', 'palette6Label', 'palette7Container', 'palette7Label']]],
    note: 'A custom size property wins over the size style, which replaces the preset. As in the source, a name palette (the default for a named avatar) wins over the container and label colors, which color neutral avatars; each palette style recolors its own bucket. Lengths take px, em and rem (em follows the avatar font size, 16 by default).',
  }),
  'awc-organization-chart': Object.freeze({
    key: 'orgChartAppearance', fields: ORG_CHART_APPEARANCE_FIELDS,
    normalize: orgChartAppearance.normalize, css: orgChartAppearance.css,
    parseInput: orgChartAppearance.parseInput, formatInput: orgChartAppearance.formatInput,
    nativeValue: orgChartAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcOrgChartAppearance', nativeType: 'AWCOrgChartAppearance',
    groups: [['Connectors', ['connectorColor', 'connectorWidth']], ['Nodes', ['nodeColor', 'nodeOutlineColor', 'nodeOutlineWidth', 'nodeShape', 'nodeMinWidth', 'nodeMaxWidth']],
      ['Interaction', ['selectedColor', 'focusRingColor', 'stateLayerColor', 'toggleSize']], ['Layout and motion', ['levelGap', 'siblingGap', 'duration']]],
    note: 'As in the source, a node’s own accent replaces the selected color for that node (ring, tint, ripple) and rings its avatar. The default gaps and toggler size follow density; these styles replace them. Lengths are px (points on SwiftUI, dp on Android); the duration also times the unfold motion and is removed with reduced motion.',
  }),
  'awc-transfer-list': Object.freeze({
    key: 'transferListAppearance', fields: TRANSFER_LIST_APPEARANCE_FIELDS,
    normalize: transferListAppearance.normalize, css: transferListAppearance.css,
    parseInput: transferListAppearance.parseInput, formatInput: transferListAppearance.formatInput,
    nativeValue: transferListAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcTransferListAppearance', nativeType: 'AWCTransferListAppearance',
    groups: [['Size', ['width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight']], ['Columns', ['columnMinWidth', 'columnMaxBlock', 'containerShape', 'containerColor', 'headerColor', 'headerTextColor', 'dividerColor']],
      ['Rows', ['itemInset', 'itemPadding', 'itemGap']], ['Controls and empty state', ['controlsGap', 'controlSize', 'controlIconSize', 'emptyIconSize']]],
    note: 'As in the source, the column height cap follows the height hook unless the column cap is set; the item padding is the CSS padding shorthand (its physical sides). The default spacing, mover size and icon sizes follow density; these styles replace them. Lengths are px (points on SwiftUI, dp on Android).',
  }),
  'awc-switch': Object.freeze({
    key: 'switchAppearance', fields: SWITCH_APPEARANCE_FIELDS,
    normalize: switchAppearance.normalize, css: switchAppearance.css,
    parseInput: switchAppearance.parseInput, formatInput: switchAppearance.formatInput,
    nativeValue: switchAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcSwitchAppearance', nativeType: 'AWCSwitchAppearance',
    groups: [["Size", ["trackWidth", "trackHeight", "handleSize"]], ["Track", ["trackColor", "trackOutlineColor", "selectedTrackColor"]], ["Handle and icon", ["handleColor", "selectedHandleColor", "iconColor", "selectedIconColor"]], ["Interaction", ["stateLayerColor", "focusRingColor"]]],
    note: "Track width replaces the density-scaled width; track height is the density base (each density step trims 4, floored at 16); handle size is the selected handle (unselected is 2/3 of it, pressed 7/6). As in the source, the hover, focus, pressed and disabled rules still override the colour hooks.",
  }),
  'awc-checkbox': Object.freeze({
    key: 'checkboxAppearance', fields: CHECKBOX_APPEARANCE_FIELDS,
    normalize: checkboxAppearance.normalize, css: checkboxAppearance.css,
    parseInput: checkboxAppearance.parseInput, formatInput: checkboxAppearance.formatInput,
    nativeValue: checkboxAppearance.nativeValue, nativeImports: ["AWCCornerLength", "AWCCornerRadius", "AWCCornerShape"],
    swiftModifier: 'awcCheckboxAppearance', nativeType: 'AWCCheckboxAppearance',
    groups: [["Container", ["containerColor", "selectedContainerColor", "containerShape", "containerSize", "outlineColor", "outlineWidth"]], ["Icon", ["iconColor", "iconSize"]], ["State layer and target", ["stateLayerColor", "selectedStateLayerColor", "stateLayerSize", "touchTargetSize"]], ["Supporting text", ["supportingTextColor", "errorTextColor"]]],
    note: "The state layer size is the density base (each density step trims 4); the touch target never shrinks below the state layer. As in the source, the error and disabled rules still override the colour hooks.",
  }),
  'awc-radio': Object.freeze({
    key: 'radioAppearance', fields: RADIO_APPEARANCE_FIELDS,
    normalize: radioAppearance.normalize, css: radioAppearance.css,
    parseInput: radioAppearance.parseInput, formatInput: radioAppearance.formatInput,
    nativeValue: radioAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcRadioAppearance', nativeType: 'AWCRadioAppearance',
    groups: [["Circle", ["iconColor", "selectedIconColor", "iconSize", "innerCircleSize"]], ["State layer", ["stateLayerSize", "stateLayerColor", "selectedStateLayerColor"]]],
    note: "The state layer size is the density base (each density step trims 4). As in the source, the disabled rules still override the colour hooks.",
  }),
  'awc-chip': Object.freeze({
    key: 'chipAppearance', fields: CHIP_APPEARANCE_FIELDS,
    normalize: chipAppearance.normalize, css: chipAppearance.css,
    parseInput: chipAppearance.parseInput, formatInput: chipAppearance.formatInput,
    nativeValue: chipAppearance.nativeValue, nativeImports: ["AWCBoxShadow", "AWCCornerLength", "AWCCornerRadius", "AWCCornerShape"],
    swiftModifier: 'awcChipAppearance', nativeType: 'AWCChipHookAppearance',
    groups: [["Container", ["containerColor", "containerColorSelected", "containerShape", "containerHeight", "elevation"]], ["Label and icon", ["labelColor", "labelColorSelected", "iconColor", "iconSize"]], ["Outline and state layer", ["outlineColor", "outlineWidth", "stateLayerColor"]]],
    note: "Unset styles keep the variant, appearance, colour-role and density defaults; as in the source, the disabled rules still override the content colours and the elevation. Lengths are px here; SwiftUI also takes em, rem and ch through AWCChipLength.",
  }),
  'awc-breadcrumbs': Object.freeze({
    key: 'breadcrumbsAppearance', fields: BREADCRUMBS_APPEARANCE_FIELDS,
    normalize: breadcrumbsAppearance.normalize, css: breadcrumbsAppearance.css,
    parseInput: breadcrumbsAppearance.parseInput, formatInput: breadcrumbsAppearance.formatInput,
    nativeValue: breadcrumbsAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcBreadcrumbsAppearance', nativeType: 'AWCBreadcrumbsAppearance',
    groups: [["Trail", ["gap", "separatorColor", "textColor", "stagger"]], ["Crumb colors", ["linkColor", "currentColor", "currentBackground", "disabledColor", "hoverColor", "stateLayerColor"]], ["Crumb geometry", ["itemGap", "itemPadding"]]],
    note: "The trail hooks style the list, separators and entrance; the crumb hooks pass down to every crumb (a crumb's own values win). Text color is the link fallback; the gap also spaces each separator from its crumb.",
  }),
  'awc-breadcrumb-item': Object.freeze({
    key: 'breadcrumbItemAppearance', fields: BREADCRUMB_ITEM_APPEARANCE_FIELDS,
    normalize: breadcrumbItemAppearance.normalize, css: breadcrumbItemAppearance.css,
    parseInput: breadcrumbItemAppearance.parseInput, formatInput: breadcrumbItemAppearance.formatInput,
    nativeValue: breadcrumbItemAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcBreadcrumbsAppearance', nativeType: 'AWCBreadcrumbsAppearance',
    groups: [["Colors", ["linkColor", "currentColor", "currentBackground", "disabledColor", "hoverColor", "stateLayerColor"]], ["Geometry", ["itemGap", "itemPadding"]]],
    note: "Link, current page, disabled, hover and state-layer colors; the icon gap and the pill padding (CSS shorthand).",
  }),
  'awc-tabs': Object.freeze({
    key: 'tabsAppearance', fields: TABS_APPEARANCE_FIELDS,
    normalize: tabsAppearance.normalize, css: tabsAppearance.css,
    parseInput: tabsAppearance.parseInput, formatInput: tabsAppearance.formatInput,
    nativeValue: tabsAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcTabsAppearance', nativeType: 'AWCTabsAppearance',
    groups: [["Tab bar", ["containerColor", "dividerColor"]], ["Tab colors", ["tabContainerColor", ...["activeLabelColor", "inactiveLabelColor", "activeIconColor", "inactiveIconColor"]]], ["Indicator", ["activeIndicatorColor", "activeIndicatorHeight", "glideDuration"]], ["Tab dividers", ["tabDividerColor"]]],
    note: "The tab bar hooks style the bar and its full-width divider; the tab hooks pass down to every tab (a tab's own values win). Tab dividers are the per-tab segments shown with divider auto. The glide duration times the indicator's slide between tabs.",
  }),
  'awc-tab': Object.freeze({
    key: 'tabAppearance', fields: TAB_APPEARANCE_FIELDS,
    normalize: tabAppearance.normalize, css: tabAppearance.css,
    parseInput: tabAppearance.parseInput, formatInput: tabAppearance.formatInput,
    nativeValue: tabAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcTabAppearance', nativeType: 'AWCTabAppearance',
    groups: [["Colors", ["containerColor", ...["activeLabelColor", "inactiveLabelColor", "activeIconColor", "inactiveIconColor"]]], ["Indicator", ["activeIndicatorColor", "activeIndicatorHeight", "glideDuration"]], ["Divider", ["dividerColor"]]],
    note: "Container, label and icon colors for the active and inactive states, the active indicator (color, height, glide duration) and the tab's divider segment.",
  }),
  'awc-navigation-bar': Object.freeze({
    key: 'navigationBarAppearance', fields: NAVIGATION_BAR_APPEARANCE_FIELDS,
    normalize: navigationBarAppearance.normalize, css: navigationBarAppearance.css,
    parseInput: navigationBarAppearance.parseInput, formatInput: navigationBarAppearance.formatInput,
    nativeValue: navigationBarAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcNavigationBarAppearance', nativeType: 'AWCNavigationBarAppearance',
    groups: [["Bar", ["containerColor", "containerHeight", "containerShape", "containerElevation", "dividerColor", "dividerWidth", "zIndex"]], ...[["Active indicator", ["activeIndicatorColor", "activeIndicatorWidth", "activeIndicatorHeight", "activeIndicatorShape"]], ["Icon and label colors", ["activeIconColor", "inactiveIconColor", "activeLabelColor", "inactiveLabelColor"]], ["Type and size", ["labelFont", "labelFontSize", "labelFontWeight", "iconSize", "paddingBlockStart", "paddingBlockEnd", "slottedIconFont"]], ["State layers", ["hoverStateLayerColor", "focusStateLayerColor", "pressedStateLayerColor", "focusStateLayerOpacity"]], ["Badge and disabled", ["badgeColor", "badgeOnColor", "disabledOpacity"]]]],
    note: "The bar hooks style the container, its top divider and elevation; the destination hooks pass down to every destination (a destination's own values win).",
  }),
  'awc-navigation-tab': Object.freeze({
    key: 'navigationTabAppearance', fields: NAVIGATION_TAB_APPEARANCE_FIELDS,
    normalize: navigationTabAppearance.normalize, css: navigationTabAppearance.css,
    parseInput: navigationTabAppearance.parseInput, formatInput: navigationTabAppearance.formatInput,
    nativeValue: navigationTabAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcNavigationTabAppearance', nativeType: 'AWCNavigationTabAppearance',
    groups: [["Active indicator", ["activeIndicatorColor", "activeIndicatorWidth", "activeIndicatorHeight", "activeIndicatorShape"]], ["Icon and label colors", ["activeIconColor", "inactiveIconColor", "activeLabelColor", "inactiveLabelColor"]], ["Type and size", ["labelFont", "labelFontSize", "labelFontWeight", "iconSize", "paddingBlockStart", "paddingBlockEnd", "slottedIconFont"]], ["State layers", ["hoverStateLayerColor", "focusStateLayerColor", "pressedStateLayerColor", "focusStateLayerOpacity"]], ["Badge and disabled", ["badgeColor", "badgeOnColor", "disabledOpacity"]]],
    note: "The active indicator pill, icon and label colors, type and sizes, state layers, the badge colors and the disabled opacity.",
  }),
  'awc-menu': Object.freeze({
    key: 'menuAppearance', fields: MENU_APPEARANCE_FIELDS,
    normalize: menuAppearance.normalize, css: menuAppearance.css,
    parseInput: menuAppearance.parseInput, formatInput: menuAppearance.formatInput,
    nativeValue: menuAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcMenuAppearance', nativeType: 'AWCMenuAppearance',
    groups: [["Surface", ["minWidth", "maxWidth", "maxBlockSize", "viewportMargin"]], ["Grouped layout", ["groupGap", "sectionGap", "groupShape", "groupContainerShape"]], ["Rows", ["itemHeight", "itemPaddingInline", "itemGap", "itemIconSize", "itemCheckSize"]]],
    note: "The surface hooks bound the menu's width and capped height and keep it inside the viewport margin; the grouped-layout gaps separate the cards of a gap menu. Group corner radii apply with useGap enabled and a standard or vibrant variant; groupContainerShape overrides groupShape. The row hooks pass down to every row of the menu (awc-menu-item's own hooks; submenu rows keep their metrics, as in the source). Lengths are px here; the native types also take other CSS units as text.",
  }),
  'awc-ripple': Object.freeze({
    key: 'rippleAppearance', fields: RIPPLE_APPEARANCE_FIELDS,
    normalize: rippleAppearance.normalize, css: rippleAppearance.css,
    parseInput: rippleAppearance.parseInput, formatInput: rippleAppearance.formatInput,
    nativeValue: rippleAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcRippleAppearance', nativeType: 'AWCRippleAppearance',
    groups: [["Wave", ["color", "opacity"]], ["Geometry", ["extendInline", "extendBlock"]], ["Motion", ["growDuration", "growEasing"]]],
    note: "Hooks apply to the ripple of the recipe surface. Colour keeps its alpha; opacity is the constant peak while the wave grows; the extents grow the farthest-corner radius only (the origin stays at the press point); an invalid easing falls back to the standard curve, as in the source.",
  }),
  'awc-otp-field': Object.freeze({
    key: 'otpFieldAppearance', fields: OTP_FIELD_APPEARANCE_FIELDS,
    normalize: otpFieldAppearance.normalize, css: otpFieldAppearance.css,
    parseInput: otpFieldAppearance.parseInput, formatInput: otpFieldAppearance.formatInput,
    nativeValue: otpFieldAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcOTPFieldAppearance', nativeType: 'AWCOTPFieldAppearance',
    groups: [["Cells", ["cellWidth", "cellHeight", "cellShape", "cellGap"]], ["Colour and type", ["outlineColor", "focusColor", "fontSize"]]],
    note: "Unset hooks keep the density-tapered defaults (48×56 cells, 8 gap, 24 glyphs; 32×40, 4 and 20 at −4). The error, hover and disabled rules still override the outline and focus colours, as in the source; the outline colour also colours the group separator dots.",
  }),
  'awc-autocomplete': Object.freeze({
    key: 'autocompleteAppearance', fields: AUTOCOMPLETE_APPEARANCE_FIELDS,
    normalize: autocompleteAppearance.normalize, css: autocompleteAppearance.css,
    parseInput: autocompleteAppearance.parseInput, formatInput: autocompleteAppearance.formatInput,
    nativeValue: autocompleteAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcAutocompleteAppearance', nativeType: 'AWCAutocompleteAppearance',
    groups: [["Size", ["width", "minWidth"]], ["Chips", ["chipGap", "chipRadius"]], ["Caret and clear", ["caretColor", "caretSize", "clearColor"]], ["Options", ["optionIconColor", "optionIconSize"]], ["Loading", ["loadingColor", "spinnerSize"]]],
    note: "Unset hooks keep the source defaults (min width 220, chip gap 4 tapering with density, chip corners 8, caret 24 in the on-surface-variant colour, option icons 20, spinner 22). The width never goes below the minimum width. The inner field is an awc-text-field and the suggestions an awc-menu: their own hooks style the composed field and listbox.",
  }),
  'awc-number-field': Object.freeze({
    key: 'numberFieldAppearance', fields: NUMBER_FIELD_APPEARANCE_FIELDS,
    normalize: numberFieldAppearance.normalize, css: numberFieldAppearance.css,
    parseInput: numberFieldAppearance.parseInput, formatInput: numberFieldAppearance.formatInput,
    nativeValue: numberFieldAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcNumberFieldAppearance', nativeType: 'AWCNumberFieldAppearance',
    groups: [["Size", ["width", "minWidth"]], ["Steppers", ["stepperColor", "stepperIconSize", "splitStepperSize"]]],
    note: "Unset hooks keep the density-tapered defaults (min width 200, inline steppers 28 with 20 icons, split steppers 40). The width never goes below the minimum width. The inner field is an awc-text-field: its hooks (the field part) style the composed field.",
  }),
  'awc-color-picker': Object.freeze({
    key: 'colorPickerAppearance', fields: COLOR_PICKER_APPEARANCE_FIELDS,
    normalize: colorPickerAppearance.normalize, css: colorPickerAppearance.css,
    parseInput: colorPickerAppearance.parseInput, formatInput: colorPickerAppearance.formatInput,
    nativeValue: colorPickerAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcColorPickerAppearance', nativeType: 'AWCColorPickerAppearance',
    groups: [["Geometry", ["width", "plateHeight", "radius", "thumbSize", "presetSize"]], ["Colors", ["surfaceColor", "onSurface", "outlineColor", "outlineStrong", "thumbBorder"]], ["Popover", ["popoverElevation"]]],
    note: "The eleven source hooks: lengths in px (points on SwiftUI, dp on Android), colours #RRGGBB or #RRGGBBAA, the popover's elevation as a CSS box-shadow list (or none). Density still scales the paddings and gaps; an unset hook keeps the colour-role default.",
  }),
  'awc-date-picker': Object.freeze({
    key: 'datePickerAppearance', fields: DATE_PICKER_APPEARANCE_FIELDS, hookPrefix: datePickerAppearance.hookPrefix,
    normalize: datePickerAppearance.normalize, css: datePickerAppearance.css,
    parseInput: datePickerAppearance.parseInput, formatInput: datePickerAppearance.formatInput,
    nativeValue: datePickerAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcDatePickerAppearance', nativeType: 'AWCDatePickerAppearance',
    groups: [["Field", DATE_PICKER_APPEARANCE_FIELDS.filter(f => /^--md-date-picker-(field-|label-|icon-|trigger-)/.test(f.cssProperty)).map(f => f.name)],
      ["Panel", DATE_PICKER_APPEARANCE_FIELDS.filter(f => /^--md-date-picker-(container-|header-|headline-|supporting-|scrim-|panel-(width|max)|docked-panel-|menu-|action-)/.test(f.cssProperty)).map(f => f.name)],
      ["Days", DATE_PICKER_APPEARANCE_FIELDS.filter(f => /^--md-date-picker-(day-|today-|weekday-)/.test(f.cssProperty)).map(f => f.name)],
      ["Year grid", DATE_PICKER_APPEARANCE_FIELDS.filter(f => /^--md-date-picker-year-/.test(f.cssProperty)).map(f => f.name)],
      ["Motion", DATE_PICKER_APPEARANCE_FIELDS.filter(f => /-(duration|easing)$/.test(f.cssProperty)).map(f => f.name)]],
    note: "The 40 hooks the source stylesheet reads, kept as CSS text in the native hook map (AWCDatePickerAppearance([\"day-selected-bg\": \"#6750A4\"])): lengths in px, #RRGGBB / #RRGGBBAA colours, durations in ms or s and selection-bloom-easing as cubic-bezier(). The duration hooks set the keyframes' length; an exited list, year view or panel leaves after the source's fixed 200 ms, as in the browser.",
  }),
  'awc-time-picker': Object.freeze({
    key: 'timePickerAppearance', fields: TIME_PICKER_APPEARANCE_FIELDS, hookPrefix: timePickerAppearance.hookPrefix,
    normalize: timePickerAppearance.normalize, css: timePickerAppearance.css,
    parseInput: timePickerAppearance.parseInput, formatInput: timePickerAppearance.formatInput,
    nativeValue: timePickerAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcTimePickerAppearance', nativeType: 'AWCTimePickerAppearance',
    groups: [["Trigger", TIME_PICKER_APPEARANCE_FIELDS.filter(f => /^--md-time-picker-trigger-/.test(f.cssProperty)).map(f => f.name)],
      ["Dialog", TIME_PICKER_APPEARANCE_FIELDS.filter(f => /^--md-time-picker-(dialog|scrim|headline)-/.test(f.cssProperty)).map(f => f.name)],
      ["Dial", TIME_PICKER_APPEARANCE_FIELDS.filter(f => /^--md-time-picker-(dial-|hand-)/.test(f.cssProperty)).map(f => f.name)],
      ["Time inputs", TIME_PICKER_APPEARANCE_FIELDS.filter(f => /^--md-time-picker-(input-|time-display-)/.test(f.cssProperty)).map(f => f.name)],
      ["Period", TIME_PICKER_APPEARANCE_FIELDS.filter(f => /^--md-time-picker-period-/.test(f.cssProperty)).map(f => f.name)],
      ["Footer and actions", TIME_PICKER_APPEARANCE_FIELDS.filter(f => /^--md-time-picker-(toggle-|action|footer-)/.test(f.cssProperty)).map(f => f.name)],
      ["Motion", ["modeSwapDuration", "motionEasing"]]],
    note: "The 81 hooks the source stylesheet reads, kept as CSS text in the native hook map (AWCTimePickerAppearance([\"dial-size\": \"280px\"])): lengths in px, #RRGGBB / #RRGGBBAA colours, weights, opacities, durations, the dialog's box-shadow, motion-easing as cubic-bezier() and hand-length as a percentage of the dial radius. time-display-shape is the source's alias of input-shape. Hooks that the source declares but Chrome does not paint (trigger-icon-size; the action and toggle hooks reach the inner buttons only through their own tokens) behave the same natively.",
  }),
  'awc-select': Object.freeze({
    key: 'selectAppearance', fields: SELECT_APPEARANCE_FIELDS,
    normalize: selectAppearance.normalize, css: selectAppearance.css,
    parseInput: selectAppearance.parseInput, formatInput: selectAppearance.formatInput,
    nativeValue: selectAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcSelectAppearance', nativeType: 'AWCSelectAppearance',
    groups: [["Size", ["width", "minWidth"]], ["Caret and clear", ["caretColor", "caretSize", "clearColor", "trailingGap"]], ["Options and loading", ["optionIconColor", "spinnerSize"]]],
    note: "The eight source hooks: lengths in px (points on SwiftUI, dp on Android), colours #RRGGBB or #RRGGBBAA. Unset hooks keep the density and colour-role defaults; the inner field takes awc-text-field's appearance (its hooks and parts), the menu awc-menu's.",
  }),
  'awc-multi-select': Object.freeze({
    key: 'multiSelectAppearance', fields: MULTI_SELECT_APPEARANCE_FIELDS, hookPrefix: multiSelectAppearance.hookPrefix,
    normalize: multiSelectAppearance.normalize, css: multiSelectAppearance.css,
    parseInput: multiSelectAppearance.parseInput, formatInput: multiSelectAppearance.formatInput,
    nativeValue: multiSelectAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcMultiSelectAppearance', nativeType: 'AWCMultiSelectAppearance',
    groups: [["Size and layout", MULTI_SELECT_APPEARANCE_FIELDS.filter(f => /^--md-multi-select-(width|min-width|trigger-width|frame-gap|inline-chips-block-start)$/.test(f.cssProperty)).map(f => f.name)], ["Chips", MULTI_SELECT_APPEARANCE_FIELDS.filter(f => /^--md-multi-select-chip-/.test(f.cssProperty)).map(f => f.name)], ["Caret and clear", MULTI_SELECT_APPEARANCE_FIELDS.filter(f => /^--md-multi-select-(caret|clear)-/.test(f.cssProperty)).map(f => f.name)], ["Search", MULTI_SELECT_APPEARANCE_FIELDS.filter(f => /^--md-multi-select-search-/.test(f.cssProperty)).map(f => f.name)], ["Options and select all", MULTI_SELECT_APPEARANCE_FIELDS.filter(f => /^--md-multi-select-(option-icon|select-all)-/.test(f.cssProperty)).map(f => f.name)], ["Empty and loading", MULTI_SELECT_APPEARANCE_FIELDS.filter(f => /^--md-multi-select-(empty|loading|loader|spinner)-/.test(f.cssProperty)).map(f => f.name)]],
    note: "The 38 hooks the source stylesheet reads, kept as CSS text in the native hook map (AWCMultiSelectAppearance([\"chip-height\": \"28px\"])): lengths in px, #RRGGBB / #RRGGBBAA colours, the search and empty paddings as CSS padding shorthands, the empty-state font as a CSS font shorthand (style, weight, px size / line height, family). Unset hooks keep the density and colour-role defaults.",
  }),
  'awc-text-field': Object.freeze({
    key: 'textFieldAppearance', fields: TEXT_FIELD_APPEARANCE_FIELDS,
    normalize: textFieldAppearance.normalize, css: textFieldAppearance.css,
    parseInput: textFieldAppearance.parseInput, formatInput: textFieldAppearance.formatInput,
    nativeValue: textFieldAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcTextFieldAppearance', nativeType: 'AWCTextFieldAppearance',
    groups: [["Container", ["containerColor", "containerShape", "filledPill", "paddingInlineStart", "paddingInlineEnd"]], ["Text", ["inputColor", "labelColor", "supportingTextColor", "opticalNudge"]], ["Indicator and outline", ["activeIndicatorColor", "outlineColor", "errorColor", "focusBorderWidth", "focusInset"]], ["Icons and pointer", ["iconColor", "iconSize", "cursor"]]],
    note: "Unset hooks keep the variant, density and colour-role defaults. As in the source, the hover, focus, error and disabled rules still override the colour hooks (typed parts win over them); the focus border width hook applies while focused; the focus inset and the optical nudge are signed; filled pill rounds the filled container's bottom corners and hides its indicator; the cursor applies to macOS pointers only.",
  }),
  'awc-line-chart': Object.freeze({
    key: 'lineChartAppearance', fields: CHART_APPEARANCES['awc-line-chart'].fields,
    normalize: CHART_APPEARANCES['awc-line-chart'].normalize, css: CHART_APPEARANCES['awc-line-chart'].css,
    parseInput: CHART_APPEARANCES['awc-line-chart'].parseInput, formatInput: CHART_APPEARANCES['awc-line-chart'].formatInput,
    nativeValue: CHART_APPEARANCES['awc-line-chart'].nativeValue, nativeImports: [],
    swiftModifier: 'awcChartAppearance', nativeType: 'AWCChartAppearance',
    groups: CHART_APPEARANCE_GROUPS['awc-line-chart'],
    note: "Hooks style the host box, the empty / loading states and the zoom slider (track, window, handles) and drag band. Explicit height wins over the block size; the aspect ratio applies when neither is set. Colors accept #RRGGBB or #RRGGBBAA.",
  }),
  'awc-area-chart': Object.freeze({
    key: 'areaChartAppearance', fields: CHART_APPEARANCES['awc-area-chart'].fields,
    normalize: CHART_APPEARANCES['awc-area-chart'].normalize, css: CHART_APPEARANCES['awc-area-chart'].css,
    parseInput: CHART_APPEARANCES['awc-area-chart'].parseInput, formatInput: CHART_APPEARANCES['awc-area-chart'].formatInput,
    nativeValue: CHART_APPEARANCES['awc-area-chart'].nativeValue, nativeImports: [],
    swiftModifier: 'awcChartAppearance', nativeType: 'AWCChartAppearance',
    groups: CHART_APPEARANCE_GROUPS['awc-area-chart'],
    note: "Hooks style the host box, the empty / loading states and the zoom slider (track, window, handles) and drag band. Explicit height wins over the block size; the aspect ratio applies when neither is set. Colors accept #RRGGBB or #RRGGBBAA.",
  }),
  'awc-bar-chart': Object.freeze({
    key: 'barChartAppearance', fields: CHART_APPEARANCES['awc-bar-chart'].fields,
    normalize: CHART_APPEARANCES['awc-bar-chart'].normalize, css: CHART_APPEARANCES['awc-bar-chart'].css,
    parseInput: CHART_APPEARANCES['awc-bar-chart'].parseInput, formatInput: CHART_APPEARANCES['awc-bar-chart'].formatInput,
    nativeValue: CHART_APPEARANCES['awc-bar-chart'].nativeValue, nativeImports: [],
    swiftModifier: 'awcChartAppearance', nativeType: 'AWCChartAppearance',
    groups: CHART_APPEARANCE_GROUPS['awc-bar-chart'],
    note: "Hooks style the host box, the empty / loading states and the zoom slider (track, window, handles) and drag band. Explicit height wins over the block size; the aspect ratio applies when neither is set. Colors accept #RRGGBB or #RRGGBBAA.",
  }),
  'awc-pie-chart': Object.freeze({
    key: 'pieChartAppearance', fields: CHART_APPEARANCES['awc-pie-chart'].fields,
    normalize: CHART_APPEARANCES['awc-pie-chart'].normalize, css: CHART_APPEARANCES['awc-pie-chart'].css,
    parseInput: CHART_APPEARANCES['awc-pie-chart'].parseInput, formatInput: CHART_APPEARANCES['awc-pie-chart'].formatInput,
    nativeValue: CHART_APPEARANCES['awc-pie-chart'].nativeValue, nativeImports: [],
    swiftModifier: 'awcChartAppearance', nativeType: 'AWCChartAppearance',
    groups: CHART_APPEARANCE_GROUPS['awc-pie-chart'],
    note: "Hooks style the host box and the empty / loading states; the center color applies to the center slot. Explicit height wins over the block size; the aspect ratio applies when neither is set. Colors accept #RRGGBB or #RRGGBBAA.",
  }),
  'awc-sparkline': Object.freeze({
    key: 'sparklineAppearance', fields: CHART_APPEARANCES['awc-sparkline'].fields,
    normalize: CHART_APPEARANCES['awc-sparkline'].normalize, css: CHART_APPEARANCES['awc-sparkline'].css,
    parseInput: CHART_APPEARANCES['awc-sparkline'].parseInput, formatInput: CHART_APPEARANCES['awc-sparkline'].formatInput,
    nativeValue: CHART_APPEARANCES['awc-sparkline'].nativeValue, nativeImports: [],
    swiftModifier: 'awcChartAppearance', nativeType: 'AWCChartAppearance',
    groups: CHART_APPEARANCE_GROUPS['awc-sparkline'],
    note: "Inline sizes apply to the inline sparkline box; an explicit height wins over the block size.",
  }),
  'awc-table': TABLE_APPEARANCE_REGISTRY['awc-table'],
  'awc-table-cell': TABLE_APPEARANCE_REGISTRY['awc-table-cell'],
  'awc-table-container': TABLE_APPEARANCE_REGISTRY['awc-table-container'],
  'awc-table-expand-toggle': TABLE_APPEARANCE_REGISTRY['awc-table-expand-toggle'],
  'awc-table-pagination': TABLE_APPEARANCE_REGISTRY['awc-table-pagination'],
  'awc-table-row': TABLE_APPEARANCE_REGISTRY['awc-table-row'],
  'awc-table-sort-label': TABLE_APPEARANCE_REGISTRY['awc-table-sort-label'],
  'awc-table-toolbar': TABLE_APPEARANCE_REGISTRY['awc-table-toolbar'],
  'awc-slider': Object.freeze({
    key: 'sliderAppearance', fields: SLIDER_APPEARANCE_FIELDS,
    normalize: sliderAppearance.normalize, css: sliderAppearance.css, parseInput: sliderAppearance.parseInput, formatInput: sliderAppearance.formatInput,
    nativeValue: sliderAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcSliderAppearance', nativeType: 'AWCSliderAppearance',
    groups: SLIDER_APPEARANCE_GROUPS,
    note: 'Hooks replace the size-dependent defaults (track height and corners, handle size) and the colour roles; the disabled state keeps the source colours under the 38% host opacity. The track length applies to vertical sliders.',
  }),
  'awc-rating': Object.freeze({
    key: 'ratingAppearance', fields: RATING_APPEARANCE_FIELDS,
    normalize: ratingAppearance.normalize, css: ratingAppearance.css, parseInput: ratingAppearance.parseInput, formatInput: ratingAppearance.formatInput,
    nativeValue: ratingAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcRatingAppearance', nativeType: 'AWCRatingAppearance',
    groups: RATING_APPEARANCE_GROUPS,
    note: 'Hooks replace the size-dependent item size and gap and the colour roles. The value label font is a CSS font shorthand; its family, weight, size and line height are used. Pop scale and duration drive the hover pop.',
  }),
  'awc-stepper': Object.freeze({
    key: 'stepperAppearance', fields: STEPPER_APPEARANCE_FIELDS,
    normalize: stepperAppearance.normalize, css: stepperAppearance.css, parseInput: stepperAppearance.parseInput, formatInput: stepperAppearance.formatInput,
    nativeValue: stepperAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcStepperAppearance', nativeType: 'AWCStepperAppearance',
    groups: STEPPER_APPEARANCE_GROUPS,
    note: 'The --md-step-* hooks set on the stepper reach every step (a step\'s own style wins for that step); the gap spaces vertical steps. Durations drive the connector fill and the panel expand / collapse.',
  }),
  'awc-step': Object.freeze({
    key: 'stepAppearance', fields: STEP_APPEARANCE_FIELDS,
    normalize: stepAppearance.normalize, css: stepAppearance.css, parseInput: stepAppearance.parseInput, formatInput: stepAppearance.formatInput,
    nativeValue: stepAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcStepperAppearance', nativeType: 'AWCStepperAppearance',
    groups: STEP_APPEARANCE_GROUPS,
    note: 'A standalone step takes the hooks directly; inside a stepper, set them on the stepper (all steps) or in one step\'s style.',
  }),
  'awc-navigation-rail': Object.freeze({
    key: 'navigationRailAppearance', fields: NAVIGATION_RAIL_APPEARANCE_FIELDS,
    normalize: navigationRailAppearance.normalize, css: navigationRailAppearance.css,
    parseInput: navigationRailAppearance.parseInput, formatInput: navigationRailAppearance.formatInput,
    nativeValue: navigationRailAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcNavigationRailAppearance', nativeType: 'AWCNavigationRailAppearance',
    groups: NAVIGATION_RAIL_APPEARANCE_GROUPS,
    note: 'The rail container (colour, elevation, corners, collapsed / expanded widths), its spacing, the slot sizes and the horizontal bar. Destination hooks: awc-navigation-rail-tab (descendant destinations inherit them). Colors accept #RRGGBB or #RRGGBBAA.',
  }),
  'awc-navigation-rail-tab': Object.freeze({
    key: 'navigationRailTabAppearance', fields: NAVIGATION_RAIL_TAB_APPEARANCE_FIELDS,
    normalize: navigationRailTabAppearance.normalize, css: navigationRailTabAppearance.css,
    parseInput: navigationRailTabAppearance.parseInput, formatInput: navigationRailTabAppearance.formatInput,
    nativeValue: navigationRailTabAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcNavigationRailTabAppearance', nativeType: 'AWCNavigationRailTabAppearance',
    groups: NAVIGATION_RAIL_TAB_APPEARANCE_GROUPS,
    note: 'The indicator pill, icon and label colours and sizes, the state layers, focus ring and caret, and the badge colours of every descendant destination. Label typography applies a font shorthand to destination labels on Web, SwiftUI and Android.',
  }),
  'awc-app-bar': Object.freeze({
    key: 'appBarAppearance', fields: APP_BAR_APPEARANCE_FIELDS,
    normalize: appBarAppearance.normalize, css: appBarAppearance.css,
    parseInput: appBarAppearance.parseInput, formatInput: appBarAppearance.formatInput,
    nativeValue: appBarAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcAppBarAppearance', nativeType: 'AWCAppBarAppearance',
    groups: APP_BAR_APPEARANCE_GROUPS,
    note: 'The bar container (colours, scrolled colours, corners, elevation), the headline / subtitle / icon colours, the row and expanded block geometry, the flexible heights and the search pill. Every hook is CSS text natively: lengths in px, colours #RRGGBB or #RRGGBBAA, shapes one radius or a border-radius shorthand, elevation a box-shadow list.',
  }),
  'awc-toolbar': Object.freeze({
    key: 'toolbarAppearance', fields: TOOLBAR_APPEARANCE_FIELDS,
    normalize: toolbarAppearance.normalize, css: toolbarAppearance.css,
    parseInput: toolbarAppearance.parseInput, formatInput: toolbarAppearance.formatInput,
    nativeValue: toolbarAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcToolbarAppearance', nativeType: 'AWCToolbarAppearance',
    groups: TOOLBAR_APPEARANCE_GROUPS,
    note: 'The bar (docked) or pill (floating) colour and corners, the item ink the bar passes to its icon buttons, the floating height, padding and gaps, and the opt-in overflow (scroll or wrap). Colors accept #RRGGBB or #RRGGBBAA.',
  }),
  'awc-search': Object.freeze({
    key: 'searchAppearance', fields: SEARCH_APPEARANCE_FIELDS,
    normalize: searchAppearance.normalize, css: searchAppearance.css,
    parseInput: searchAppearance.parseInput, formatInput: searchAppearance.formatInput,
    nativeValue: searchAppearance.nativeValue, nativeImports: [],
    swiftModifier: 'awcSearchAppearance', nativeType: 'AWCSearchAppearance',
    groups: [["Container", ["containerColor", "containerElevation", "containerShape", "containerHeight", "containerMinInlineSize", "containerMaxInlineSize", "containerPaddingInline", "containerPaddingInlineFocused", "containedBackgroundColor"]], ["Icons", ["iconColor", "leadingIconColor", "trailingIconColor", "loadingColor", "iconSize", "iconButtonSize", "leadingPaddingInline", "leadingIconLabelGap", "trailingIconLabelGap", "trailingPaddingInline", "avatarSize"]], ["Input text", ["inputColor", "placeholderColor", "inputFontFamily", "inputFontSize", "inputLineHeight", "inputFontWeight", "inputLetterSpacing"]], ["State and focus", ["stateLayerColor", "hoverStateLayerOpacity", "pressedStateLayerOpacity", "focusIndicatorColor", "focusIndicatorOffset", "focusIndicatorThickness"]], ["Panel and results", ["panelMinBlockSize", "panelMaxBlockSize", "panelOffset", "panelPaddingBlockStart", "dockedPanelShape", "containedDockedPanelOffset", "dividerColor", "dividerThickness", "emptyColor", "emptyPaddingBlock", "emptyPaddingInline"]], ["Full-screen", ["maxBlockSize", "barFullscreenColor", "fullscreenResultsColor", "fullscreenBarPanelGap", "dividedFullscreenBarHeight", "fullscreenBarOffsetBlockStart", "fullscreenBarOffsetInline"]], ["Motion", ["expandInset", "expandFocusedInset", "expandDuration", "expandEasing", "panelMotionDuration", "fullscreenExpandDuration", "fullscreenExpandEasing", "fullscreenCollapseDuration", "fullscreenCollapseEasing"]]],
    note: "Unset hooks keep the variant, layout, density and colour-role defaults. The container elevation replaces the elevation property's token shadow; the icon colour hooks colour the search's own glyphs (slotted content keeps its own); the easings are cubic-bezier control points; reduced motion sets every duration to 0. Typed parts win over the hooks and the internal state rules.",
  }),
  'awc-tooltip': Object.freeze({
    key: 'tooltipAppearance', fields: TOOLTIP_APPEARANCE_FIELDS,
    normalize: normalizeTooltipAppearance, css: tooltipAppearanceCSS,
    parseInput: parseTooltipAppearanceInput, formatInput: formatTooltipAppearanceInput,
    nativeValue: tooltipAppearanceNativeValue, nativeImports: ['AWCTooltipLength', 'AWCCornerLength', 'AWCCornerRadius', 'AWCCornerShape'],
    swiftModifier: 'awcTooltipAppearance', nativeType: 'AWCTooltipAppearance',
    groups: [['Plain', ['plainContainerColor', 'plainTextColor', 'plainShape', 'plainMaxWidth']], ['Rich', ['richContainerColor', 'richSubheadColor', 'richTextColor', 'richActionColor', 'richShape', 'richMinWidth', 'richMaxWidth']]],
    note: 'The tooltip is anchored inside the actual overlay viewport. Widths retain parent and font context; the source viewport margin still applies. Rich content and actions keep their authored layout and callbacks.',
  }),
  'awc-snackbar': Object.freeze({
    key: 'snackbarAppearance', fields: SNACKBAR_APPEARANCE_FIELDS,
    normalize: normalizeSnackbarAppearance, css: snackbarAppearanceCSS,
    parseInput: parseSnackbarAppearanceInput, formatInput: formatSnackbarAppearanceInput,
    nativeValue: snackbarAppearanceNativeValue, nativeImports: ['AWCSnackbarLength', 'AWCCornerLength', 'AWCCornerRadius', 'AWCCornerShape'],
    swiftModifier: 'awcSnackbarAppearance', nativeType: 'AWCSnackbarAppearance',
    groups: [['Container', ['containerColor', 'containerShape', 'minWidth', 'maxWidth']], ['Content', ['messageColor', 'actionColor', 'closeColor']]],
    note: 'Minimum width can exceed maximum width. Below the 600-unit viewport breakpoint the snackbar fills the available width. Width lengths retain their parent and font context. Authored action and close content keeps its own handlers; supplying content does not automatically emit an action or dismiss the snackbar.',
  }),
  'awc-skeleton': Object.freeze({
    key: 'skeletonAppearance', fields: SKELETON_APPEARANCE_FIELDS,
    normalize: normalizeSkeletonAppearance, css: skeletonAppearanceCSS,
    parseInput: parseSkeletonAppearanceInput, formatInput: formatSkeletonAppearanceInput,
    nativeValue: skeletonAppearanceNativeValue, nativeImports: ['AWCSkeletonLength', 'AWCCornerLength', 'AWCCornerRadius', 'AWCCornerShape'],
    swiftModifier: 'awcSkeletonAppearance', nativeType: 'AWCSkeletonAppearance',
    groups: [['Paint', ['color', 'highlight']], ['Corners', ['radius', 'roundedRadius']], ['Dimensions', ['width', 'height', 'size', 'lineGap']], ['Motion', ['pulseDuration', 'waveDuration', 'bloomDuration']]],
    note: 'Width and height properties override these styles. Full width and full height follow the parent. Percent height needs a definite height context; text rows keep their own height. Native lengths support px, %, em, rem, ch and additive calc(). Other CSS expressions remain Web-only. Animation “none” still has the entrance; reduced motion removes it.',
  }),
  'awc-progress-indicator': Object.freeze({
    key: 'progressIndicatorAppearance', fields: PROGRESS_INDICATOR_APPEARANCE_FIELDS,
    normalize: normalizeProgressIndicatorAppearance, css: progressIndicatorAppearanceCSS,
    parseInput: parseProgressIndicatorAppearanceInput, formatInput: formatProgressIndicatorAppearanceInput,
    nativeValue: progressIndicatorAppearanceNativeValue, nativeImports: ['AWCCornerLength', 'AWCCornerRadius', 'AWCCornerShape'],
    swiftModifier: 'awcProgressIndicatorAppearance', nativeType: 'AWCProgressIndicatorAppearance',
    groups: [['Active indicator', ['activeIndicatorColor', 'activeIndicatorShape']], ['Track', ['trackColor', 'trackShape', 'trackActiveIndicatorSpace']], ['Stop', ['stopIndicatorColor', 'stopIndicatorShape', 'stopIndicatorSize', 'stopIndicatorTrailingSpace']], ['Color cycle', ['fourColor1', 'fourColor2', 'fourColor3', 'fourColor4']]],
    note: 'Corner shapes apply to flat linear bars and the stop indicator. Circular paths use rounded stroke caps. Negative gaps overlap the active indicator and track; negative trailing space can move the stop outside the clip. Cycle colors apply to flat circular indeterminate animation when four-color is enabled.',
  }),
  'awc-meter': Object.freeze({
    key: 'meterAppearance', fields: METER_APPEARANCE_FIELDS,
    normalize: normalizeMeterAppearance, css: meterAppearanceCSS,
    parseInput: parseMeterAppearanceInput, formatInput: formatMeterAppearanceInput,
    nativeValue: meterAppearanceNativeValue, nativeImports: ['AWCCornerLength', 'AWCCornerRadius', 'AWCCornerShape'],
    swiftModifier: 'awcMeterAppearance', nativeType: 'AWCMeterAppearance',
    groups: [['Reading', ['indicatorColor', 'trackColor']], ['Linear', ['trackShape', 'height']], ['Text', ['labelColor', 'valueColor']], ['Circular', ['size']]],
    note: 'Linear meters fill their available parent width. Track corners and height apply to linear only; size changes the circular diameter. Explicit colors override the selected theme role. Circular rings fill clockwise in both directions.',
  }),
  'awc-loading-indicator': Object.freeze({
    key: 'loadingIndicatorAppearance', fields: LOADING_INDICATOR_APPEARANCE_FIELDS,
    normalize: normalizeLoadingIndicatorAppearance, css: loadingIndicatorAppearanceCSS,
    parseInput: parseLoadingIndicatorAppearanceInput, formatInput: formatLoadingIndicatorAppearanceInput,
    nativeValue: loadingIndicatorAppearanceNativeValue, nativeImports: ['AWCCornerLength', 'AWCCornerRadius', 'AWCCornerShape'],
    swiftModifier: 'awcLoadingIndicatorAppearance', nativeType: 'AWCLoadingIndicatorAppearance',
    groups: [['Shape', ['color', 'shapeSize']], ['Container', ['size', 'containerColor', 'containerShape']]],
    note: 'Shape size defaults to 79.2% of the container. An oversized shape can shrink horizontally and is clipped by the container. Container color and corners apply to the contained variant. Corner percentages use the corresponding container dimension.',
  }),
  'awc-split-button': Object.freeze({
    key: 'splitButtonAppearance', fields: SPLIT_BUTTON_APPEARANCE_FIELDS,
    normalize: normalizeSplitButtonAppearance, css: splitButtonAppearanceCSS,
    swiftModifier: 'awcSplitButtonAppearance', nativeType: 'AWCSplitButtonAppearance',
    groups: [['Surface', ['containerColor', 'outlineColor', 'cornerRadius']], ['Content', ['labelColor', 'iconColor', 'iconSize']]],
    note: 'The icon hooks affect the leading icon. The trailing glyph retains its source size and label color. Outlined ignores container color. Default slot content is additional to the label; toggling the trailing action does not create a menu.',
  }),
  'awc-status-dot': Object.freeze({
    key: 'statusDotAppearance', fields: STATUS_DOT_APPEARANCE_FIELDS,
    normalize: normalizeStatusDotAppearance, css: statusDotAppearanceCSS,
    parseInput: parseStatusDotAppearanceInput, formatInput: formatStatusDotAppearanceInput,
    nativeValue: statusDotAppearanceNativeValue, nativeImports: ['AWCStatusDotInset'],
    swiftModifier: 'awcStatusDotAppearance', nativeType: 'AWCStatusDotAppearance',
    groups: [['Dot', ['size', 'color', 'outlineColor', 'outlineWidth']], ['Position', ['insetEnd', 'insetBlockEnd']], ['Pulse', ['pulseColor', 'pulseDuration']]],
    note: 'Insets combine a length with a fraction of the parent size. Inline end mirrors in RTL. Inline mode uses normal flow and ignores insets. Pulse color is separate from the fill; live animation respects reduced motion.',
  }),
  'awc-badge': Object.freeze({
    key: 'badgeAppearance', fields: BADGE_APPEARANCE_FIELDS,
    normalize: normalizeBadgeAppearance, css: badgeAppearanceCSS,
    parseInput: parseBadgeAppearanceInput, formatInput: formatBadgeAppearanceInput,
    nativeValue: badgeAppearanceNativeValue, nativeImports: ['AWCBadgeOffset', 'AWCBadgePadding'],
    swiftModifier: 'awcBadgeAppearance', nativeType: 'AWCBadgeAppearance',
    groups: [['Surface', ['containerColor', 'cornerRadius', 'largeHeight', 'largePadding', 'smallSize']], ['Content', ['labelColor', 'iconColor', 'iconSize']], ['Position', ['offsetX', 'offsetY']]],
    note: 'Offsets combine a native length with a fraction of this badge’s own size. Shape describes the parent anchor. Position stays at its physical top-right corner in both text directions.',
  }),
  'awc-fab-menu': Object.freeze({
    key: 'fabMenuAppearance', fields: FAB_MENU_APPEARANCE_FIELDS,
    normalize: normalizeFabMenuAppearance, css: fabMenuAppearanceCSS,
    swiftModifier: 'awcFabMenuAppearance', nativeType: 'AWCFabMenuAppearance',
    groups: [['Items', ['itemContainerColor', 'itemLabelColor', 'itemGap']]],
    note: 'Item colors cascade through this menu. Item gap controls the spacing between its authored actions.',
  }),
  'awc-fab-menu-item': Object.freeze({
    key: 'fabMenuItemAppearance', fields: FAB_MENU_ITEM_APPEARANCE_FIELDS,
    normalize: normalizeFabMenuItemAppearance, css: fabMenuItemAppearanceCSS,
    swiftModifier: 'awcFabMenuItemAppearance', nativeType: 'AWCFabMenuItemAppearance',
    groups: [['Surface', ['containerColor', 'cornerRadius']], ['Content', ['labelColor', 'iconColor', 'iconSize']]],
    note: 'Styles apply to this menu item. A supplied icon replaces its fallback; label text takes precedence over the default slot.',
  }),
  'awc-segmented-button': Object.freeze({
    key: 'segmentedButtonAppearance', fields: SEGMENTED_BUTTON_APPEARANCE_FIELDS,
    normalize: normalizeSegmentedButtonAppearance, css: segmentedButtonAppearanceCSS,
    swiftModifier: 'awcSegmentedButtonAppearance', nativeType: 'AWCSegmentedButtonAppearance',
    groups: [['Surface', ['containerColor', 'selectedContainerColor', 'outlineColor', 'cornerRadius']], ['Content', ['labelColor', 'selectedLabelColor', 'iconSize']]],
    note: 'Styles apply to the selected segment. Only the outer edges of a set use its corner radius. The icon slot adds content alongside the built-in icon or reserved checkmark; it does not replace that graphic.',
  }),
  'awc-divider': Object.freeze({
    key: 'dividerAppearance', fields: DIVIDER_APPEARANCE_FIELDS,
    normalize: normalizeDividerAppearance, css: dividerAppearanceCSS,
    swiftModifier: 'awcDividerAppearance', nativeType: 'AWCDividerAppearance',
    groups: [['Line', ['color', 'thickness']], ['Insets', ['insetStart', 'insetEnd']]],
    note: 'Insets affect the painted line when their corresponding property is enabled. Inset start overrides both-side inset; inset end takes precedence over both. Vertical dividers apply the insets at the top and bottom.',
  }),
  'awc-fab': Object.freeze({
    key: 'fabAppearance', fields: FAB_APPEARANCE_FIELDS,
    normalize: normalizeFabAppearance, css: fabAppearanceCSS,
    swiftModifier: 'awcFabAppearance', nativeType: 'AWCFabAppearance',
    groups: [['Surface', ['containerColor', 'cornerRadius']], ['Icon', ['iconColor', 'iconSize']], ['Label', ['labelColor']]],
    note: 'Styles apply to this FAB. A label uses the standard height and icon size; size controls icon-only FABs.',
  }),
  'awc-button-group': Object.freeze({
    key: 'buttonGroupAppearance', fields: BUTTON_GROUP_APPEARANCE_FIELDS,
    normalize: normalizeButtonGroupAppearance, css: buttonGroupAppearanceCSS,
    swiftModifier: 'awcButtonGroupAppearance', nativeType: 'AWCButtonGroupAppearance',
    groups: [['Spacing', ['gap']], ['Dimensions', ['width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight']]],
    note: 'Styles apply to the group. Child buttons keep their own content and selection. Full width shares available space between the children.',
  }),
  'awc-button': Object.freeze({
    key: 'buttonAppearance', fields: BUTTON_APPEARANCE_FIELDS,
    normalize: normalizeButtonAppearance, css: buttonAppearanceCSS, partCSS: buttonAppearancePartCSS,
    swiftModifier: 'awcButtonAppearance', nativeType: 'AWCButtonAppearance',
    groups: [
      ['Surface', ['containerColor', 'outlineColor', 'outlineWidth', 'cornerRadius', 'paddingInline', 'paddingBlock', 'gap']],
      ['Dimensions', ['width', 'minWidth', 'maxWidth', 'height', 'minHeight']],
      ['Label', ['labelColor', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing']],
      ['Icons', ['iconColor', 'iconSize', 'trailingIconColor', 'trailingIconSize']],
      ['Loading', ['loadingColor', 'loadingSize']],
      ['Interaction states', ['stateLayerColor', 'focusRingColor', 'hoverOpacity', 'focusOpacity', 'pressedOpacity', 'stateLayerOpacity']],
    ],
    note: 'Explicit corner radius stays fixed on press. A fixed state layer opacity is the Web ::part(state-layer) opacity: it replaces the hover, focus and pressed opacities in every state. Authored slot content keeps its own styling. Typography uses CSS pixels on Web, points on SwiftUI and scalable text units on Android.',
  }),
  'awc-icon-button': Object.freeze({
    key: 'iconButtonAppearance', fields: ICON_BUTTON_APPEARANCE_FIELDS,
    normalize: normalizeIconButtonAppearance, css: iconButtonAppearanceCSS,
    swiftModifier: 'awcIconButtonAppearance', nativeType: 'AWCIconButtonAppearance',
    groups: [
      ['Surface', ['containerColor', 'cornerRadius', 'outlineColor', 'outlineWidth']],
      ['Dimensions', ['width', 'height']],
      ['Icon', ['iconColor', 'iconSize']],
      ['Interaction states', ['stateLayerColor']],
    ],
    note: 'Shape morphing and connected corners follow the Web component. Outline styling applies to the outlined variant. Icon slot content follows the button’s icon size and color; badges and avatars retain their own size.',
  }),
});

export const componentAppearance = tag => COMPONENT_APPEARANCES[tag];

// Parent appearance profiles intentionally include hooks inherited by their authored children.
// Read those hooks from the loaded package, so an older npm contract cannot advertise newer styles.
const appearanceChildren = {
  'awc-stepper': ['awc-step'], 'awc-tabs': ['awc-tab'],
  'awc-navigation-bar': ['awc-navigation-tab'], 'awc-breadcrumbs': ['awc-breadcrumb-item'],
  'awc-menu': ['awc-menu-item', 'awc-menu-item-group'],
};
export function withComposedWebAppearance(components) {
  const byTag = new Map(components.map(component => [component.tag ?? component.tagName, component]));
  return components.map(component => {
    const children = appearanceChildren[component.tag ?? component.tagName];
    if (!children) return component;
    return { ...component, inheritedCssProperties: children.flatMap(tag => byTag.get(tag)?.cssProperties || []) };
  });
}

/** The loaded Web manifest determines available hooks and compatibility rules.
 * Standalone snippet callers may omit manifest metadata; an
 * explicitly empty collection still means that no such Web hooks are exposed. */
export function webAppearanceFields(component) {
  const profile = componentAppearance(component?.tag ?? component?.tagName);
  if (!profile) return [];
  const names = members => Array.isArray(members) ? new Set(members.map(member => typeof member === 'string' ? member : member.name)) : null;
  const properties = names(component.cssProperties), parts = names(component.cssParts);
  for (const member of component.inheritedCssProperties || []) properties?.add(typeof member === 'string' ? member : member.name);
  const button = (component.tag ?? component.tagName) === 'awc-button';
  return profile.fields.filter(field => field.cssProperty ? !properties || properties.has(field.cssProperty)
      || button && buttonAppearanceHasWebFallback(component, field.name)
    : field.cssPart ? !parts || parts.has(field.cssPart.part) : false);
}
/** Filtering Web output must not erase values retained for native previews. */
export function webAppearanceValues(component, value = {}) {
  const available = new Set(webAppearanceFields(component).map(field => field.name));
  return Object.fromEntries(Object.entries(value || {}).filter(([name]) => available.has(name)));
}
/** Keep real custom properties in inline styles; fallback fields use rules. */
export function webAppearanceCSS(component, value, inherited) {
  const profile = componentAppearance(component?.tag ?? component?.tagName);
  if (!profile) return {};
  const css = profile.css(webAppearanceValues(component, value), webAppearanceValues(component, inherited));
  if ((component.tag ?? component.tagName) === 'awc-button' && Array.isArray(component.cssProperties)) {
    const names = new Set(component.cssProperties.map(member => typeof member === 'string' ? member : member.name));
    for (const field of profile.fields) if (field.cssProperty && !names.has(field.cssProperty)) delete css[field.cssProperty];
  }
  return css;
}
/** The same scoped CSS is applied in the preview and included in Web exports. */
export function webAppearanceRules(component, value) {
  const tag = component?.tag ?? component?.tagName, profile = componentAppearance(tag);
  if (!profile) return [];
  const available = webAppearanceValues(component, value);
  return [...(tag === 'awc-button' ? buttonAppearanceFallbackRules(component, available) : []),
    ...(profile.partCSS?.(available) || [])];
}
export function componentAppearanceOptions(state) {
  const profile = componentAppearance(state.selected?.tag);
  return profile ? { [`${profile.key}Defaults`]: state[`${profile.key}Defaults`] || {}, [profile.key]: state[profile.key] || {} } : {};
}
import { LOADING_INDICATOR_APPEARANCE_FIELDS, normalizeLoadingIndicatorAppearance, loadingIndicatorAppearanceCSS, parseLoadingIndicatorAppearanceInput, formatLoadingIndicatorAppearanceInput, loadingIndicatorAppearanceNativeValue } from './loading-indicator-appearance.js';
