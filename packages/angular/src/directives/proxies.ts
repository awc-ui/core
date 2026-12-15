/* tslint:disable */
/* auto-generated angular directive proxies */
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, NgZone } from '@angular/core';

import { initializeSsrInputs, ProxyCmp, proxyOutputs } from './ssr-inputs';

import type { Components } from '@awc-ui/core/dist/components';

import { defineCustomElement as defineAwcAccordion } from '@awc-ui/core/dist/components/awc-accordion.js';
import { defineCustomElement as defineAwcAccordionItem } from '@awc-ui/core/dist/components/awc-accordion-item.js';
import { defineCustomElement as defineAwcAppBar } from '@awc-ui/core/dist/components/awc-app-bar.js';
import { defineCustomElement as defineAwcAreaChart } from '@awc-ui/core/dist/components/awc-area-chart.js';
import { defineCustomElement as defineAwcAutocomplete } from '@awc-ui/core/dist/components/awc-autocomplete.js';
import { defineCustomElement as defineAwcAvatar } from '@awc-ui/core/dist/components/awc-avatar.js';
import { defineCustomElement as defineAwcBadge } from '@awc-ui/core/dist/components/awc-badge.js';
import { defineCustomElement as defineAwcBarChart } from '@awc-ui/core/dist/components/awc-bar-chart.js';
import { defineCustomElement as defineAwcBottomSheet } from '@awc-ui/core/dist/components/awc-bottom-sheet.js';
import { defineCustomElement as defineAwcBreadcrumbItem } from '@awc-ui/core/dist/components/awc-breadcrumb-item.js';
import { defineCustomElement as defineAwcBreadcrumbs } from '@awc-ui/core/dist/components/awc-breadcrumbs.js';
import { defineCustomElement as defineAwcButton } from '@awc-ui/core/dist/components/awc-button.js';
import { defineCustomElement as defineAwcButtonGroup } from '@awc-ui/core/dist/components/awc-button-group.js';
import { defineCustomElement as defineAwcCard } from '@awc-ui/core/dist/components/awc-card.js';
import { defineCustomElement as defineAwcChartSeries } from '@awc-ui/core/dist/components/awc-chart-series.js';
import { defineCustomElement as defineAwcCheckbox } from '@awc-ui/core/dist/components/awc-checkbox.js';
import { defineCustomElement as defineAwcChip } from '@awc-ui/core/dist/components/awc-chip.js';
import { defineCustomElement as defineAwcColorPicker } from '@awc-ui/core/dist/components/awc-color-picker.js';
import { defineCustomElement as defineAwcDatePicker } from '@awc-ui/core/dist/components/awc-date-picker.js';
import { defineCustomElement as defineAwcDialog } from '@awc-ui/core/dist/components/awc-dialog.js';
import { defineCustomElement as defineAwcDivider } from '@awc-ui/core/dist/components/awc-divider.js';
import { defineCustomElement as defineAwcFab } from '@awc-ui/core/dist/components/awc-fab.js';
import { defineCustomElement as defineAwcFabMenu } from '@awc-ui/core/dist/components/awc-fab-menu.js';
import { defineCustomElement as defineAwcFabMenuItem } from '@awc-ui/core/dist/components/awc-fab-menu-item.js';
import { defineCustomElement as defineAwcIconButton } from '@awc-ui/core/dist/components/awc-icon-button.js';
import { defineCustomElement as defineAwcLineChart } from '@awc-ui/core/dist/components/awc-line-chart.js';
import { defineCustomElement as defineAwcList } from '@awc-ui/core/dist/components/awc-list.js';
import { defineCustomElement as defineAwcListItem } from '@awc-ui/core/dist/components/awc-list-item.js';
import { defineCustomElement as defineAwcLoadingIndicator } from '@awc-ui/core/dist/components/awc-loading-indicator.js';
import { defineCustomElement as defineAwcMenu } from '@awc-ui/core/dist/components/awc-menu.js';
import { defineCustomElement as defineAwcMenuItem } from '@awc-ui/core/dist/components/awc-menu-item.js';
import { defineCustomElement as defineAwcMenuItemGroup } from '@awc-ui/core/dist/components/awc-menu-item-group.js';
import { defineCustomElement as defineAwcMeter } from '@awc-ui/core/dist/components/awc-meter.js';
import { defineCustomElement as defineAwcMultiSelect } from '@awc-ui/core/dist/components/awc-multi-select.js';
import { defineCustomElement as defineAwcNavigationBar } from '@awc-ui/core/dist/components/awc-navigation-bar.js';
import { defineCustomElement as defineAwcNavigationRail } from '@awc-ui/core/dist/components/awc-navigation-rail.js';
import { defineCustomElement as defineAwcNavigationRailTab } from '@awc-ui/core/dist/components/awc-navigation-rail-tab.js';
import { defineCustomElement as defineAwcNavigationTab } from '@awc-ui/core/dist/components/awc-navigation-tab.js';
import { defineCustomElement as defineAwcNumberField } from '@awc-ui/core/dist/components/awc-number-field.js';
import { defineCustomElement as defineAwcOrganizationChart } from '@awc-ui/core/dist/components/awc-organization-chart.js';
import { defineCustomElement as defineAwcOtpField } from '@awc-ui/core/dist/components/awc-otp-field.js';
import { defineCustomElement as defineAwcPieChart } from '@awc-ui/core/dist/components/awc-pie-chart.js';
import { defineCustomElement as defineAwcPieSlice } from '@awc-ui/core/dist/components/awc-pie-slice.js';
import { defineCustomElement as defineAwcProgressIndicator } from '@awc-ui/core/dist/components/awc-progress-indicator.js';
import { defineCustomElement as defineAwcRadio } from '@awc-ui/core/dist/components/awc-radio.js';
import { defineCustomElement as defineAwcRating } from '@awc-ui/core/dist/components/awc-rating.js';
import { defineCustomElement as defineAwcRipple } from '@awc-ui/core/dist/components/awc-ripple.js';
import { defineCustomElement as defineAwcSearch } from '@awc-ui/core/dist/components/awc-search.js';
import { defineCustomElement as defineAwcSegmentedButton } from '@awc-ui/core/dist/components/awc-segmented-button.js';
import { defineCustomElement as defineAwcSegmentedButtonSet } from '@awc-ui/core/dist/components/awc-segmented-button-set.js';
import { defineCustomElement as defineAwcSelect } from '@awc-ui/core/dist/components/awc-select.js';
import { defineCustomElement as defineAwcSelectOption } from '@awc-ui/core/dist/components/awc-select-option.js';
import { defineCustomElement as defineAwcSideSheet } from '@awc-ui/core/dist/components/awc-side-sheet.js';
import { defineCustomElement as defineAwcSkeleton } from '@awc-ui/core/dist/components/awc-skeleton.js';
import { defineCustomElement as defineAwcSlider } from '@awc-ui/core/dist/components/awc-slider.js';
import { defineCustomElement as defineAwcSnackbar } from '@awc-ui/core/dist/components/awc-snackbar.js';
import { defineCustomElement as defineAwcSparkline } from '@awc-ui/core/dist/components/awc-sparkline.js';
import { defineCustomElement as defineAwcSparklinePoint } from '@awc-ui/core/dist/components/awc-sparkline-point.js';
import { defineCustomElement as defineAwcSplitButton } from '@awc-ui/core/dist/components/awc-split-button.js';
import { defineCustomElement as defineAwcStatusDot } from '@awc-ui/core/dist/components/awc-status-dot.js';
import { defineCustomElement as defineAwcStep } from '@awc-ui/core/dist/components/awc-step.js';
import { defineCustomElement as defineAwcStepper } from '@awc-ui/core/dist/components/awc-stepper.js';
import { defineCustomElement as defineAwcSubMenuItem } from '@awc-ui/core/dist/components/awc-sub-menu-item.js';
import { defineCustomElement as defineAwcSwitch } from '@awc-ui/core/dist/components/awc-switch.js';
import { defineCustomElement as defineAwcTab } from '@awc-ui/core/dist/components/awc-tab.js';
import { defineCustomElement as defineAwcTabPanel } from '@awc-ui/core/dist/components/awc-tab-panel.js';
import { defineCustomElement as defineAwcTabPanels } from '@awc-ui/core/dist/components/awc-tab-panels.js';
import { defineCustomElement as defineAwcTable } from '@awc-ui/core/dist/components/awc-table.js';
import { defineCustomElement as defineAwcTableBody } from '@awc-ui/core/dist/components/awc-table-body.js';
import { defineCustomElement as defineAwcTableCell } from '@awc-ui/core/dist/components/awc-table-cell.js';
import { defineCustomElement as defineAwcTableContainer } from '@awc-ui/core/dist/components/awc-table-container.js';
import { defineCustomElement as defineAwcTableExpandToggle } from '@awc-ui/core/dist/components/awc-table-expand-toggle.js';
import { defineCustomElement as defineAwcTableFoot } from '@awc-ui/core/dist/components/awc-table-foot.js';
import { defineCustomElement as defineAwcTableHead } from '@awc-ui/core/dist/components/awc-table-head.js';
import { defineCustomElement as defineAwcTablePagination } from '@awc-ui/core/dist/components/awc-table-pagination.js';
import { defineCustomElement as defineAwcTableRow } from '@awc-ui/core/dist/components/awc-table-row.js';
import { defineCustomElement as defineAwcTableSortLabel } from '@awc-ui/core/dist/components/awc-table-sort-label.js';
import { defineCustomElement as defineAwcTableToolbar } from '@awc-ui/core/dist/components/awc-table-toolbar.js';
import { defineCustomElement as defineAwcTabs } from '@awc-ui/core/dist/components/awc-tabs.js';
import { defineCustomElement as defineAwcTextField } from '@awc-ui/core/dist/components/awc-text-field.js';
import { defineCustomElement as defineAwcTimePicker } from '@awc-ui/core/dist/components/awc-time-picker.js';
import { defineCustomElement as defineAwcToolbar } from '@awc-ui/core/dist/components/awc-toolbar.js';
import { defineCustomElement as defineAwcTooltip } from '@awc-ui/core/dist/components/awc-tooltip.js';
import { defineCustomElement as defineAwcTransferList } from '@awc-ui/core/dist/components/awc-transfer-list.js';
@ProxyCmp({
  ssrAttributes: {"value":false},
  defineCustomElementFn: defineAwcAccordion,
  inputs: ['bringToFront', 'defaultExpanded', 'density', 'elevation', 'exclusive', 'floating', 'headingLevel', 'initialX', 'initialY', 'keepOneExpanded', 'region', 'regionThreshold', 'reorderable', 'transition', 'value', 'variant']
})
@Component({
  selector: 'awc-accordion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['bringToFront', 'defaultExpanded', 'density', 'elevation', 'exclusive', 'floating', 'headingLevel', 'initialX', 'initialY', 'keepOneExpanded', 'region', 'regionThreshold', 'reorderable', 'transition', 'value', 'variant'],
  standalone: true
})
export class AwcAccordion {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdToggle', 'mdReorder', 'mdDragStart', 'mdDragMove', 'mdDragEnd']);
  }
}


import type { MdAccordionDragDetail as IAwcAccordionMdAccordionDragDetail } from '@awc-ui/core/dist/components';

export declare interface AwcAccordion extends Components.AwcAccordion {
  /**
   * Emitted when an item expands or collapses. Detail carries the
full set of expanded indices.
   */
  mdToggle: EventEmitter<CustomEvent<{ index: number; expanded: boolean; expandedIndices: number[]; }>>;
  /**
   * Emitted when items are reordered via drag-and-drop or keyboard
(Alt+ArrowUp / Alt+ArrowDown). `order` is the new index sequence
relative to the original order, e.g. moving the item that was at
index 0 to index 2 yields `order: [1, 2, 0]`.
   */
  mdReorder: EventEmitter<CustomEvent<{ from: number; to: number; order: number[]; }>>;
  /**
   * Emitted once a floating panel starts being dragged.
   */
  mdDragStart: EventEmitter<CustomEvent<IAwcAccordionMdAccordionDragDetail>>;
  /**
   * Emitted continuously while a floating panel is being dragged.
   */
  mdDragMove: EventEmitter<CustomEvent<IAwcAccordionMdAccordionDragDetail>>;
  /**
   * Emitted when a floating panel is released.
   */
  mdDragEnd: EventEmitter<CustomEvent<IAwcAccordionMdAccordionDragDetail>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcAccordionItem,
  inputs: ['collapsible', 'contentMaxHeight', 'density', 'disabled', 'expanded', 'headingLevel', 'headline', 'icon', 'regionRole', 'supportingText', 'value'],
  methods: ['toggle', 'focusHeader']
})
@Component({
  selector: 'awc-accordion-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['collapsible', 'contentMaxHeight', 'density', 'disabled', 'expanded', 'headingLevel', 'headline', 'icon', 'regionRole', 'supportingText', 'value'],
  standalone: true
})
export class AwcAccordionItem {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdItemToggle', 'mdItemRequestFocus', 'mdItemRequestReorder']);
  }
}


export declare interface AwcAccordionItem extends Components.AwcAccordionItem {
  /**
   * Emitted whenever the item toggles. The parent `awc-accordion` uses
this to coordinate exclusive mode.
   */
  mdItemToggle: EventEmitter<CustomEvent<{ expanded: boolean; index: number }>>;
  /**
   * Internal event the parent listens to for arrow-key roving focus.
Bubbles + composed so the parent receives it through the shadow.
   */
  mdItemRequestFocus: EventEmitter<CustomEvent<{ direction: 'next' | 'prev' | 'first' | 'last'; from: number; }>>;
  /**
   * Internal event the parent listens to for Alt+Arrow keyboard
reordering. Bubbles + composed so the parent receives it
through the shadow.
   */
  mdItemRequestReorder: EventEmitter<CustomEvent<{ direction: 'up' | 'down'; from: number; }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcAppBar,
  inputs: ['density', 'headline', 'leadingIcon', 'leadingIconLabel', 'scrolled', 'searchAriaLabel', 'searchDisabled', 'searchPlaceholder', 'searchValue', 'subtitle', 'titleAlignment', 'variant']
})
@Component({
  selector: 'awc-app-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'headline', 'leadingIcon', 'leadingIconLabel', 'scrolled', 'searchAriaLabel', 'searchDisabled', 'searchPlaceholder', 'searchValue', 'subtitle', 'titleAlignment', 'variant'],
  standalone: true
})
export class AwcAppBar {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdLeadingClick', 'mdSearchActivate', 'mdSearchInput']);
  }
}


export declare interface AwcAppBar extends Components.AwcAppBar {
  /**
   * Emitted when the prop-based leading icon button is activated.
   */
  mdLeadingClick: EventEmitter<CustomEvent<MouseEvent>>;
  /**
   * Search variant only: emitted when the inline search field is selected
(click, focus, Enter, or Space). Wire this to `awc-search.show()` to open
the full-screen search view per the MD3 spec.
   */
  mdSearchActivate: EventEmitter<CustomEvent<{ value: string }>>;
  /**
   * Search variant only: emitted on every inline search field input change.
   */
  mdSearchInput: EventEmitter<CustomEvent<{ value: string }>>;
}


@ProxyCmp({
  ssrAttributes: {"series":false,"xAxis":false,"yAxis":false,"valueFormatter":false,"tooltipRenderer":false,"heightProp":"height","tableLabels":false},
  defineCustomElementFn: defineAwcAreaChart,
  inputs: ['animation', 'animationDuration', 'axisTicks', 'connectNulls', 'curve', 'density', 'fillOpacity', 'grid', 'heightProp', 'inverted', 'label', 'labelEmpty', 'labelPlot', 'labelPoint', 'labelZoomEnd', 'labelZoomStart', 'legend', 'lineWidth', 'loading', 'loadingLabel', 'locale', 'markSize', 'noAnimation', 'series', 'seriesLabels', 'showLabels', 'showLine', 'showMarks', 'stack', 'subtitle', 'summary', 'tableLabels', 'titleAlign', 'tooltip', 'tooltipRenderer', 'valueFormatter', 'xAxis', 'yAxis', 'zoom'],
  methods: ['refreshTheme', 'resize', 'replay', 'toDataURL', 'getInstance', 'setZoom', 'resetZoom']
})
@Component({
  selector: 'awc-area-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['animation', 'animationDuration', 'axisTicks', 'connectNulls', 'curve', 'density', 'fillOpacity', 'grid', 'heightProp', 'inverted', 'label', 'labelEmpty', 'labelPlot', 'labelPoint', 'labelZoomEnd', 'labelZoomStart', 'legend', 'lineWidth', 'loading', 'loadingLabel', 'locale', 'markSize', 'noAnimation', 'series', 'seriesLabels', 'showLabels', 'showLine', 'showMarks', 'stack', 'subtitle', 'summary', 'tableLabels', 'titleAlign', 'tooltip', 'tooltipRenderer', 'valueFormatter', 'xAxis', 'yAxis', 'zoom'],
  standalone: true
})
export class AwcAreaChart {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdMarkerClick', 'mdLineClick', 'mdAreaClick', 'mdAxisClick', 'mdLegendClick', 'mdHover', 'mdReady', 'mdZoom']);
  }
}


import type { MdChartClickDetail as IAwcAreaChartMdChartClickDetail } from '@awc-ui/core/dist/components';
import type { MdChartSeriesData as IAwcAreaChartMdChartSeriesData } from '@awc-ui/core/dist/components';
import type { MdChartAxisClickDetail as IAwcAreaChartMdChartAxisClickDetail } from '@awc-ui/core/dist/components';
import type { MdChartHoverDetail as IAwcAreaChartMdChartHoverDetail } from '@awc-ui/core/dist/components';

export declare interface AwcAreaChart extends Components.AwcAreaChart {

  mdMarkerClick: EventEmitter<CustomEvent<IAwcAreaChartMdChartClickDetail<IAwcAreaChartMdChartSeriesData>>>;
  /**
   * Fires when a series' drawn line is clicked *between* its data points (a
click on a point emits `mdMarkerClick` instead).
   */
  mdLineClick: EventEmitter<CustomEvent<IAwcAreaChartMdChartClickDetail<IAwcAreaChartMdChartSeriesData>>>;
  /**
   * Fires when a series' filled area is clicked — the band between its line
and its base (its own band when stacked), excluding its line and points.
   */
  mdAreaClick: EventEmitter<CustomEvent<IAwcAreaChartMdChartClickDetail<IAwcAreaChartMdChartSeriesData>>>;
  /**
   * Fires when the plot background is clicked (inside the plot, but not on a
mark, line or area): the nearest x plus every visible series' value there.
   */
  mdAxisClick: EventEmitter<CustomEvent<IAwcAreaChartMdChartAxisClickDetail>>;

  mdLegendClick: EventEmitter<CustomEvent<{ seriesIndex: number; seriesId?: string; selected: boolean }>>;

  mdHover: EventEmitter<CustomEvent<IAwcAreaChartMdChartHoverDetail>>;

  mdReady: EventEmitter<CustomEvent<void>>;
  /**
   * Fires when the zoom window changes (drag, slider or `setZoom`/`resetZoom`).
   */
  mdZoom: EventEmitter<CustomEvent<{ startIndex: number; endIndex: number; reset: boolean }>>;
}


@ProxyCmp({
  ssrAttributes: {"options":["options","json"],"value":["value","values"],"filterer":false},
  defineCustomElementFn: defineAwcAutocomplete,
  inputs: ['chipPosition', 'clearIcon', 'clearOnBlur', 'clearable', 'density', 'disableCloseOnSelect', 'disabled', 'dropdownIcon', 'error', 'errorText', 'filterMode', 'filterer', 'freeSolo', 'inputValue', 'label', 'limitResults', 'loading', 'loadingText', 'matchTriggerWidth', 'maxHeight', 'maxSelected', 'multiple', 'name', 'noOptionsText', 'noResultsText', 'open', 'options', 'placeholder', 'placement', 'required', 'reserveSupportingSpace', 'rowHeight', 'softDisabled', 'statusTemplate', 'supportingText', 'value', 'valueMissingLabel', 'variant', 'virtualize'],
  methods: ['focusInput', 'showMenu', 'closeMenu', 'loadOptions', 'getLabels', 'getValidity', 'checkValidity', 'reportValidity', 'setCustomValidity']
})
@Component({
  selector: 'awc-autocomplete',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['chipPosition', 'clearIcon', 'clearOnBlur', 'clearable', 'density', 'disableCloseOnSelect', 'disabled', 'dropdownIcon', 'error', 'errorText', 'filterMode', 'filterer', 'freeSolo', 'inputValue', 'label', 'limitResults', 'loading', 'loadingText', 'matchTriggerWidth', 'maxHeight', 'maxSelected', 'multiple', 'name', 'noOptionsText', 'noResultsText', 'open', 'options', 'placeholder', 'placement', 'required', 'reserveSupportingSpace', 'rowHeight', 'softDisabled', 'statusTemplate', 'supportingText', 'value', 'valueMissingLabel', 'variant', 'virtualize'],
  standalone: true
})
export class AwcAutocomplete {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdChange', 'mdInput', 'mdOpen', 'mdClose', 'mdClear', 'mdValidityChange']);
  }
}


export declare interface AwcAutocomplete extends Components.AwcAutocomplete {
  /**
   * Fires whenever the committed selection changes.
   */
  mdChange: EventEmitter<CustomEvent<string | string[]>>;
  /**
   * Fires whenever the live input string changes.
   */
  mdInput: EventEmitter<CustomEvent<string>>;
  /**
   * Fires when the menu opens.
   */
  mdOpen: EventEmitter<CustomEvent<void>>;
  /**
   * Fires when the menu closes.
   */
  mdClose: EventEmitter<CustomEvent<void>>;
  /**
   * Fires when the user clears the value.
   */
  mdClear: EventEmitter<CustomEvent<void>>;
  /**
   * Fires when this control's validity CHANGES — never on every keystroke, and
never for a re-publish that lands on the same state.

`composed: false` is deliberate. Composites like awc-select embed an
awc-text-field, and a composed event escapes that inner shadow root, so a
listener on awc-select would receive the inner field's event as well as the
host's — two events, different payloads, for one logical control. Keeping
it uncomposed means each component reports only for itself, while
`bubbles: true` still lets a <form> or app root hear every control.
   */
  mdValidityChange: EventEmitter<CustomEvent<{ valid: boolean; validationMessage: string; flags: Record<string, boolean>; }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcAvatar,
  inputs: ['alt', 'colorFromName', 'crossorigin', 'density', 'initials', 'label', 'loading', 'name', 'shape', 'size', 'src']
})
@Component({
  selector: 'awc-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['alt', 'colorFromName', 'crossorigin', 'density', 'initials', 'label', 'loading', 'name', 'shape', 'size', 'src'],
  standalone: true
})
export class AwcAvatar {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdLoad', 'mdError']);
  }
}


export declare interface AwcAvatar extends Components.AwcAvatar {
  /**
   * Image successfully loaded.
   */
  mdLoad: EventEmitter<CustomEvent<{ src: string }>>;
  /**
   * Image failed to load — component fell back to initials/icon.
   */
  mdError: EventEmitter<CustomEvent<{ src: string }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcBadge,
  inputs: ['density', 'icon', 'max', 'shape', 'value', 'variant']
})
@Component({
  selector: 'awc-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'icon', 'max', 'shape', 'value', 'variant'],
  standalone: true
})
export class AwcBadge {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcBadge extends Components.AwcBadge {}


@ProxyCmp({
  ssrAttributes: {"series":false,"xAxis":false,"yAxis":false,"yAxis2":false,"valueFormatter":false,"tooltipRenderer":false,"heightProp":"height"},
  defineCustomElementFn: defineAwcBarChart,
  inputs: ['animation', 'animationDuration', 'axisTicks', 'barGap', 'barWidth', 'categoryGap', 'chevron', 'clickable', 'cornerRadius', 'density', 'heightProp', 'label', 'labelPlot', 'labelPoint', 'labelZoomEnd', 'labelZoomStart', 'layout', 'legend', 'loading', 'loadingLabel', 'locale', 'noAnimation', 'polar', 'polarHole', 'polarSweep', 'series', 'showLabels', 'showTotals', 'stack', 'subtitle', 'titleAlign', 'tooltip', 'tooltipRenderer', 'valueFormatter', 'xAxis', 'yAxis', 'yAxis2', 'zoom'],
  methods: ['refreshTheme', 'resize', 'replay', 'drill', 'toDataURL', 'getInstance', 'setZoom', 'resetZoom']
})
@Component({
  selector: 'awc-bar-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['animation', 'animationDuration', 'axisTicks', 'barGap', 'barWidth', 'categoryGap', 'chevron', 'clickable', 'cornerRadius', 'density', 'heightProp', 'label', 'labelPlot', 'labelPoint', 'labelZoomEnd', 'labelZoomStart', 'layout', 'legend', 'loading', 'loadingLabel', 'locale', 'noAnimation', 'polar', 'polarHole', 'polarSweep', 'series', 'showLabels', 'showTotals', 'stack', 'subtitle', 'titleAlign', 'tooltip', 'tooltipRenderer', 'valueFormatter', 'xAxis', 'yAxis', 'yAxis2', 'zoom'],
  standalone: true
})
export class AwcBarChart {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdBarClick', 'mdLegendClick', 'mdHover', 'mdReady', 'mdZoom']);
  }
}


import type { MdChartClickDetail as IAwcBarChartMdChartClickDetail } from '@awc-ui/core/dist/components';
import type { MdChartSeriesData as IAwcBarChartMdChartSeriesData } from '@awc-ui/core/dist/components';
import type { MdChartHoverDetail as IAwcBarChartMdChartHoverDetail } from '@awc-ui/core/dist/components';

export declare interface AwcBarChart extends Components.AwcBarChart {

  mdBarClick: EventEmitter<CustomEvent<IAwcBarChartMdChartClickDetail<IAwcBarChartMdChartSeriesData>>>;

  mdLegendClick: EventEmitter<CustomEvent<{ seriesIndex: number; seriesId?: string; selected: boolean }>>;

  mdHover: EventEmitter<CustomEvent<IAwcBarChartMdChartHoverDetail>>;

  mdReady: EventEmitter<CustomEvent<void>>;
  /**
   * Fires when the zoom window changes (drag, slider, or `setZoom`/`resetZoom`).
   */
  mdZoom: EventEmitter<CustomEvent<{ startIndex: number; endIndex: number; reset: boolean }>>;
}


@ProxyCmp({
  ssrAttributes: {"sheetAriaLabel":"aria-label"},
  defineCustomElementFn: defineAwcBottomSheet,
  inputs: ['bottomDivider', 'closeable', 'contentAlign', 'density', 'headline', 'headlineAlign', 'open', 'scrimDismissible', 'scrollShadow', 'sheetAriaLabel', 'showDragHandle', 'topDivider', 'variant'],
  methods: ['show', 'whenClosed', 'close']
})
@Component({
  selector: 'awc-bottom-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['bottomDivider', 'closeable', 'contentAlign', 'density', 'headline', 'headlineAlign', 'open', 'scrimDismissible', 'scrollShadow', 'sheetAriaLabel', 'showDragHandle', 'topDivider', 'variant'],
  standalone: true
})
export class AwcBottomSheet {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdOpen', 'mdClose', 'mdCancel']);
  }
}


export declare interface AwcBottomSheet extends Components.AwcBottomSheet {
  /**
   * Emits when the sheet opens
   */
  mdOpen: EventEmitter<CustomEvent<void>>;
  /**
   * Emits when the sheet closes
   */
  mdClose: EventEmitter<CustomEvent<void>>;
  /**
   * Emits when dismissed via scrim click, Escape, drag, or close button
   */
  mdCancel: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcBreadcrumbItem,
  inputs: ['collapsed', 'current', 'density', 'disabled', 'href', 'icon', 'itemIndex', 'itemTotal', 'rel', 'target']
})
@Component({
  selector: 'awc-breadcrumb-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['collapsed', 'current', 'density', 'disabled', 'href', 'icon', 'itemIndex', 'itemTotal', 'rel', 'target'],
  standalone: true
})
export class AwcBreadcrumbItem {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdSelect']);
  }
}


import type { MdBreadcrumbSelectDetail as IAwcBreadcrumbItemMdBreadcrumbSelectDetail } from '@awc-ui/core/dist/components';

export declare interface AwcBreadcrumbItem extends Components.AwcBreadcrumbItem {
  /**
   * Fires when the user activates a navigable crumb — i.e. when an item with
a non-empty `href` (and not marked `current` / `disabled`) is clicked or
activated with `Enter` while focused. The event is **cancelable**:
call `event.preventDefault()` from the listener to stop the browser's
default navigation. This is the recommended hook for SPA routing — let
the breadcrumb render a real `<a>` (so right-click / middle-click /
"Open in new tab" still work), then intercept `mdSelect` to push the
route through your client-side router instead of a full page reload.

The event bubbles, so consumers can attach a single listener on the
parent `<awc-breadcrumbs>` for delegation. The event is composed, so
listeners outside the shadow tree (the typical case) receive it.

```ts
document.querySelector('awc-breadcrumbs')!
  .addEventListener('mdSelect', (e) => {
    const { href, label, itemIndex } = (e as CustomEvent).detail;
    e.preventDefault();              // stop the <a> from navigating
    myRouter.push(href);             // SPA navigation
  });
```
   */
  mdSelect: EventEmitter<CustomEvent<IAwcBreadcrumbItemMdBreadcrumbSelectDetail>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcBreadcrumbs,
  inputs: ['density', 'expandLabel', 'itemsAfterCollapse', 'itemsBeforeCollapse', 'label', 'maxItems', 'separator'],
  methods: ['expand', 'collapse']
})
@Component({
  selector: 'awc-breadcrumbs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'expandLabel', 'itemsAfterCollapse', 'itemsBeforeCollapse', 'label', 'maxItems', 'separator'],
  standalone: true
})
export class AwcBreadcrumbs {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdExpand']);
  }
}


import type { MdBreadcrumbsExpandDetail as IAwcBreadcrumbsMdBreadcrumbsExpandDetail } from '@awc-ui/core/dist/components';

export declare interface AwcBreadcrumbs extends Components.AwcBreadcrumbs {
  /**
   * Fires when the user reveals the full breadcrumb trail by activating
the overflow ("…") toggle, or when consumers programmatically call
`expand()` / `collapse()`. Not cancelable — the visibility change
has already happened. Use it for analytics or to react to a user
who wants to see the full path.

Bubbles + composed, so consumers outside the shadow tree (the typical
case) receive it.
   */
  mdExpand: EventEmitter<CustomEvent<IAwcBreadcrumbsMdBreadcrumbsExpandDetail>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcButton,
  inputs: ['density', 'disabled', 'fullWidth', 'href', 'icon', 'loading', 'mirrorIcon', 'ripple', 'roleOverride', 'selected', 'shape', 'shapeMorph', 'size', 'softDisabled', 'suppressExpandIconFlip', 'target', 'toggle', 'trailingIcon', 'type', 'variant']
})
@Component({
  selector: 'awc-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'disabled', 'fullWidth', 'href', 'icon', 'loading', 'mirrorIcon', 'ripple', 'roleOverride', 'selected', 'shape', 'shapeMorph', 'size', 'softDisabled', 'suppressExpandIconFlip', 'target', 'toggle', 'trailingIcon', 'type', 'variant'],
  standalone: true
})
export class AwcButton {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdClick', 'mdChange']);
  }
}


import type { MdButtonClickDetail as IAwcButtonMdButtonClickDetail } from '@awc-ui/core/dist/components';
import type { MdButtonChangeDetail as IAwcButtonMdButtonChangeDetail } from '@awc-ui/core/dist/components';

export declare interface AwcButton extends Components.AwcButton {
  /**
   * Fires every time the user activates the button (mouse click, touch,
or `Enter`/`Space` while focused). The event is **cancelable** and
the detail payload describes what *would* happen: the post-click
toggle state, the navigation `href`, and so on.

Calling `event.preventDefault()` from a listener suppresses the
default side effects (toggle flip + `href` navigation) but lets
the underlying DOM click bubble. This is the hook to use for SPA
routing, "are you sure?" prompts, async confirmation, etc.

The event bubbles and is composed, so listeners outside the
shadow tree (the typical case) receive it.

```ts
document.querySelector('awc-button')!.addEventListener('mdClick', (e) => {
  const { href, selected } = (e as CustomEvent).detail;
  if (!confirm('Continue?')) e.preventDefault();
});
```
   */
  mdClick: EventEmitter<CustomEvent<IAwcButtonMdButtonClickDetail>>;
  /**
   * Fires when toggle mode flips the `selected` state in response to a
user activation. Not cancelable — the state change has already
happened. Pair with `mdClick` (cancelable) when you need a veto.

Bubbles and is composed.
   */
  mdChange: EventEmitter<CustomEvent<IAwcButtonMdButtonChangeDetail>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcButtonGroup,
  inputs: ['density', 'fullWidth', 'required', 'selectionMode', 'shape', 'size', 'variant']
})
@Component({
  selector: 'awc-button-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'fullWidth', 'required', 'selectionMode', 'shape', 'size', 'variant'],
  standalone: true
})
export class AwcButtonGroup {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdSelectionChange']);
  }
}


import type { MdButtonGroupChangeDetail as IAwcButtonGroupMdButtonGroupChangeDetail } from '@awc-ui/core/dist/components';

export declare interface AwcButtonGroup extends Components.AwcButtonGroup {
  /**
   * Fires for each admitted child activation, including when a required
selection is kept. The detail object describes both the new selection
snapshot (`values`) and the diff from the previous selection
(`added`, `removed`), plus the underlying `originalEvent`.

Distinct from each child button's own `mdChange` (which fires per
individual button toggle); the group's `mdSelectionChange` fires
once per user activation and reports the *group-level* state.

Bubbles and is composed so listeners outside the shadow tree
receive it. @example ```ts
group.addEventListener('mdSelectionChange', (e: CustomEvent<MdButtonGroupChangeDetail>) => {
  console.log('now selected:', e.detail.values);
  console.log('just added:', e.detail.added);
  console.log('just removed:', e.detail.removed);
});
```
   */
  mdSelectionChange: EventEmitter<CustomEvent<IAwcButtonGroupMdButtonGroupChangeDetail>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcCard,
  inputs: ['density', 'disabled', 'dragEnabled', 'fullHeight', 'fullWidth', 'interactive', 'ripple', 'softDisabled', 'variant']
})
@Component({
  selector: 'awc-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'disabled', 'dragEnabled', 'fullHeight', 'fullWidth', 'interactive', 'ripple', 'softDisabled', 'variant'],
  standalone: true
})
export class AwcCard {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdClick', 'mdDragStart', 'mdDragMove', 'mdDragEnd']);
  }
}


import type { MdCardDragDetail as IAwcCardMdCardDragDetail } from '@awc-ui/core/dist/components';

export declare interface AwcCard extends Components.AwcCard {
  /**
   * Emits when an interactive card is clicked or activated via keyboard
   */
  mdClick: EventEmitter<CustomEvent<MouseEvent>>;
  /**
   * Emits once when a draggable card starts being dragged (after crossing the movement threshold)
   */
  mdDragStart: EventEmitter<CustomEvent<IAwcCardMdCardDragDetail>>;
  /**
   * Emits continuously as a dragged card moves — use for drop-zone detection or position tracking
   */
  mdDragMove: EventEmitter<CustomEvent<IAwcCardMdCardDragDetail>>;
  /**
   * Emits when a draggable card is released after dragging
   */
  mdDragEnd: EventEmitter<CustomEvent<IAwcCardMdCardDragDetail>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcChartSeries,
  inputs: ['color', 'connectNulls', 'curve', 'dash', 'dashAfter', 'data', 'fill', 'hollow', 'label', 'lineWidth', 'markSize', 'overlay', 'pointColors', 'pointSymbols', 'pointWidths', 'range', 'seriesHidden', 'seriesId', 'showMarks', 'stack', 'stroke', 'symbol', 'widthRatio', 'yAxisIndex']
})
@Component({
  selector: 'awc-chart-series',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['color', 'connectNulls', 'curve', 'dash', 'dashAfter', 'data', 'fill', 'hollow', 'label', 'lineWidth', 'markSize', 'overlay', 'pointColors', 'pointSymbols', 'pointWidths', 'range', 'seriesHidden', 'seriesId', 'showMarks', 'stack', 'stroke', 'symbol', 'widthRatio', 'yAxisIndex'],
  standalone: true
})
export class AwcChartSeries {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcChartSeries extends Components.AwcChartSeries {}


@ProxyCmp({
  defineCustomElementFn: defineAwcCheckbox,
  inputs: ['checked', 'density', 'disabled', 'error', 'errorText', 'indeterminate', 'name', 'required', 'softDisabled', 'supportingText', 'value', 'valueMissingLabel'],
  methods: ['getValidity', 'checkValidity', 'reportValidity', 'setCustomValidity']
})
@Component({
  selector: 'awc-checkbox',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['checked', 'density', 'disabled', 'error', 'errorText', 'indeterminate', 'name', 'required', 'softDisabled', 'supportingText', 'value', 'valueMissingLabel'],
  standalone: true
})
export class AwcCheckbox {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdChange', 'mdValidityChange']);
  }
}


export declare interface AwcCheckbox extends Components.AwcCheckbox {
  /**
   * Emits when checked or indeterminate state changes
   */
  mdChange: EventEmitter<CustomEvent<{ checked: boolean; indeterminate: boolean }>>;
  /**
   * Fires when this control's validity CHANGES — never on every keystroke, and
never for a re-publish that lands on the same state.

`composed: false` is deliberate. Composites like awc-select embed an
awc-text-field, and a composed event escapes that inner shadow root, so a
listener on awc-select would receive the inner field's event as well as the
host's — two events, different payloads, for one logical control. Keeping
it uncomposed means each component reports only for itself, while
`bubbles: true` still lets a <form> or app root hear every control.
   */
  mdValidityChange: EventEmitter<CustomEvent<{ valid: boolean; validationMessage: string; flags: Record<string, boolean>; }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcChip,
  inputs: ['appearance', 'color', 'contentAlign', 'density', 'disabled', 'elevated', 'icon', 'label', 'removable', 'selectable', 'selected', 'softDisabled', 'trailingIcon', 'variant']
})
@Component({
  selector: 'awc-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['appearance', 'color', 'contentAlign', 'density', 'disabled', 'elevated', 'icon', 'label', 'removable', 'selectable', 'selected', 'softDisabled', 'trailingIcon', 'variant'],
  standalone: true
})
export class AwcChip {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdClick', 'mdSelect', 'mdRemove']);
  }
}


export declare interface AwcChip extends Components.AwcChip {
  /**
   * Emits when the chip is clicked or activated via keyboard
   */
  mdClick: EventEmitter<CustomEvent<void>>;
  /**
   * Emits when the selected state changes (filter/input)
   */
  mdSelect: EventEmitter<CustomEvent<{ selected: boolean }>>;
  /**
   * Fires when the trailing remove ("✕") button is activated on a removable
chip (by click, Enter, Space, Delete, or Backspace).

The event is **cancelable**: by default, after `mdRemove` is dispatched
the chip removes itself from the DOM. Call `event.preventDefault()` in a
handler to keep the chip mounted (e.g. when your state layer owns the
list and will re-render with the chip gone).
   */
  mdRemove: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  ssrAttributes: {"awcManagedValue":false,"ariaLabelProp":"aria-label"},
  defineCustomElementFn: defineAwcColorPicker,
  inputs: ['alpha', 'ariaLabelProp', 'density', 'disabled', 'dismissOnOutsideClick', 'format', 'locale', 'open', 'presets', 'showHex', 'showInputs', 'value', 'variant'],
  methods: ['show', 'close']
})
@Component({
  selector: 'awc-color-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['alpha', 'ariaLabelProp', 'density', 'disabled', 'dismissOnOutsideClick', 'format', 'locale', 'open', 'presets', 'showHex', 'showInputs', 'value', 'variant'],
  standalone: true
})
export class AwcColorPicker {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdInput', 'mdChange', 'mdOpenChange']);
  }
}


export declare interface AwcColorPicker extends Components.AwcColorPicker {
  /**
   * Emitted on every change while the user drags / types.
   */
  mdInput: EventEmitter<CustomEvent<{ value: string }>>;
  /**
   * Emitted when the user commits a value (release pointer, blur input,
Enter, or click a preset).
   */
  mdChange: EventEmitter<CustomEvent<{ value: string }>>;
  /**
   * Emitted when the popover opens or closes.
   */
  mdOpenChange: EventEmitter<CustomEvent<{ open: boolean }>>;
}


@ProxyCmp({
  ssrAttributes: {"isDateDisabled":false},
  defineCustomElementFn: defineAwcDatePicker,
  inputs: ['calendarIcon', 'cancelLabel', 'chooseMonthAndYearLabel', 'chooseMonthLabel', 'chooseMonthYearLabel', 'chooseYearLabel', 'clearLabel', 'clearable', 'closeCalendarLabel', 'commitOnSelect', 'dateSeparator', 'density', 'disabled', 'enterDatesLabel', 'error', 'errorText', 'fieldVariant', 'firstDayOfWeek', 'headline', 'invalidDateLabel', 'isDateDisabled', 'label', 'locale', 'max', 'min', 'name', 'nextMonthLabel', 'nextYearLabel', 'okLabel', 'open', 'openCalendarLabel', 'outsideClickDismissible', 'placeholder', 'previousMonthLabel', 'previousYearLabel', 'required', 'reserveSupportingSpace', 'scrimDismissible', 'selectDateLabel', 'supportingText', 'toggleCalendarLabel', 'toggleTextLabel', 'value', 'valueMissingLabel', 'variant', 'yearGridLabel'],
  methods: ['show', 'close', 'clear', 'commitDraft', 'setCommittedValue', 'focusInput', 'getValidity', 'checkValidity', 'reportValidity', 'setCustomValidity']
})
@Component({
  selector: 'awc-date-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['calendarIcon', 'cancelLabel', 'chooseMonthAndYearLabel', 'chooseMonthLabel', 'chooseMonthYearLabel', 'chooseYearLabel', 'clearLabel', 'clearable', 'closeCalendarLabel', 'commitOnSelect', 'dateSeparator', 'density', 'disabled', 'enterDatesLabel', 'error', 'errorText', 'fieldVariant', 'firstDayOfWeek', 'headline', 'invalidDateLabel', 'isDateDisabled', 'label', 'locale', 'max', 'min', 'name', 'nextMonthLabel', 'nextYearLabel', 'okLabel', 'open', 'openCalendarLabel', 'outsideClickDismissible', 'placeholder', 'previousMonthLabel', 'previousYearLabel', 'required', 'reserveSupportingSpace', 'scrimDismissible', 'selectDateLabel', 'supportingText', 'toggleCalendarLabel', 'toggleTextLabel', 'value', 'valueMissingLabel', 'variant', 'yearGridLabel'],
  standalone: true
})
export class AwcDatePicker {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdChange', 'mdSelected', 'mdInput', 'mdOpen', 'mdClose', 'mdCancel', 'mdViewChange', 'mdMenuOpen', 'mdMenuSelect', 'mdModeChange', 'mdValidityChange']);
  }
}


import type { MdDatePickerChangeDetail as IAwcDatePickerMdDatePickerChangeDetail } from '@awc-ui/core/dist/components';
import type { MdDatePickerSelectedDetail as IAwcDatePickerMdDatePickerSelectedDetail } from '@awc-ui/core/dist/components';
import type { MdDatePickerViewChangeDetail as IAwcDatePickerMdDatePickerViewChangeDetail } from '@awc-ui/core/dist/components';
import type { MdDatePickerMenuOpenDetail as IAwcDatePickerMdDatePickerMenuOpenDetail } from '@awc-ui/core/dist/components';
import type { MdDatePickerMenuSelectDetail as IAwcDatePickerMdDatePickerMenuSelectDetail } from '@awc-ui/core/dist/components';
import type { MdDatePickerModeChangeDetail as IAwcDatePickerMdDatePickerModeChangeDetail } from '@awc-ui/core/dist/components';

export declare interface AwcDatePicker extends Components.AwcDatePicker {
  /**
   * Emitted when the user commits a selection.
   */
  mdChange: EventEmitter<CustomEvent<IAwcDatePickerMdDatePickerChangeDetail>>;
  /**
   * Emitted when the user selects a day in the calendar (click or keyboard).
   */
  mdSelected: EventEmitter<CustomEvent<IAwcDatePickerMdDatePickerSelectedDetail>>;
  /**
   * Emitted on every keystroke in a text-entry field.
   */
  mdInput: EventEmitter<CustomEvent<{ value: string }>>;
  /**
   * Emitted when the picker opens.
   */
  mdOpen: EventEmitter<CustomEvent<void>>;
  /**
   * Emitted when the picker closes for any reason.
   */
  mdClose: EventEmitter<CustomEvent<void>>;
  /**
   * Emitted when the user dismisses without committing (scrim, Cancel, Esc).
   */
  mdCancel: EventEmitter<CustomEvent<void>>;
  /**
   * Emitted when the displayed calendar month/year changes from user navigation.
   */
  mdViewChange: EventEmitter<CustomEvent<IAwcDatePickerMdDatePickerViewChangeDetail>>;
  /**
   * Emitted when the user opens the month or year selection menu / grid.
   */
  mdMenuOpen: EventEmitter<CustomEvent<IAwcDatePickerMdDatePickerMenuOpenDetail>>;
  /**
   * Emitted when the user picks a month or year from a selection menu / grid.
   */
  mdMenuSelect: EventEmitter<CustomEvent<IAwcDatePickerMdDatePickerMenuSelectDetail>>;
  /**
   * Emitted when the user toggles between calendar and typed-entry views.
   */
  mdModeChange: EventEmitter<CustomEvent<IAwcDatePickerMdDatePickerModeChangeDetail>>;
  /**
   * Fires when this control's validity CHANGES — never on every keystroke, and
never for a re-publish that lands on the same state.

`composed: false` is deliberate. Composites like awc-select embed an
awc-text-field, and a composed event escapes that inner shadow root, so a
listener on awc-select would receive the inner field's event as well as the
host's — two events, different payloads, for one logical control. Keeping
it uncomposed means each component reports only for itself, while
`bubbles: true` still lets a <form> or app root hear every control.
   */
  mdValidityChange: EventEmitter<CustomEvent<{ valid: boolean; validationMessage: string; flags: Record<string, boolean>; }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcDialog,
  inputs: ['cancelLabel', 'closeLabel', 'density', 'divider', 'fullscreen', 'headerDivider', 'headline', 'icon', 'locale', 'okLabel', 'open', 'scrimDismissible'],
  methods: ['show', 'whenClosed', 'close']
})
@Component({
  selector: 'awc-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['cancelLabel', 'closeLabel', 'density', 'divider', 'fullscreen', 'headerDivider', 'headline', 'icon', 'locale', 'okLabel', 'open', 'scrimDismissible'],
  standalone: true
})
export class AwcDialog {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdOpen', 'mdClose', 'mdCancel']);
  }
}


export declare interface AwcDialog extends Components.AwcDialog {
  /**
   * Emits when the dialog opens
   */
  mdOpen: EventEmitter<CustomEvent<void>>;
  /**
   * Emits when the dialog closes
   */
  mdClose: EventEmitter<CustomEvent<void>>;
  /**
   * Cancelable request to dismiss via Escape, the scrim, or a built-in Cancel or Close button.
   */
  mdCancel: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcDivider,
  inputs: ['inset', 'insetEnd', 'insetStart', 'vertical']
})
@Component({
  selector: 'awc-divider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['inset', 'insetEnd', 'insetStart', 'vertical'],
  standalone: true
})
export class AwcDivider {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcDivider extends Components.AwcDivider {}


@ProxyCmp({
  defineCustomElementFn: defineAwcFab,
  inputs: ['density', 'disabled', 'extended', 'icon', 'label', 'lowered', 'ripple', 'size', 'softDisabled', 'variant'],
  methods: ['setMenuIcon']
})
@Component({
  selector: 'awc-fab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'disabled', 'extended', 'icon', 'label', 'lowered', 'ripple', 'size', 'softDisabled', 'variant'],
  standalone: true
})
export class AwcFab {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdClick']);
  }
}


export declare interface AwcFab extends Components.AwcFab {
  /**
   * Fires when the user activates the FAB (mouse click, touch, or
`Enter`/`Space` while focused). Not emitted when `disabled` or
`soft-disabled`. Bubbles and is composed so a delegated listener
on a parent element works.

```ts
document.querySelector('awc-fab')!.addEventListener('mdClick', (e) => {
  const mouseEvent = (e as CustomEvent<MouseEvent>).detail;
  console.log('FAB clicked at', mouseEvent.clientX, mouseEvent.clientY);
});
```
   */
  mdClick: EventEmitter<CustomEvent<MouseEvent>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcFabMenu,
  inputs: ['anchor', 'density', 'menuLabel', 'open', 'placement', 'quick', 'variant'],
  methods: ['show', 'whenClosed', 'close']
})
@Component({
  selector: 'awc-fab-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['anchor', 'density', 'menuLabel', 'open', 'placement', 'quick', 'variant'],
  standalone: true
})
export class AwcFabMenu {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdOpen', 'mdClose']);
  }
}


export declare interface AwcFabMenu extends Components.AwcFabMenu {
  /**
   * Fires when the menu opens.
   */
  mdOpen: EventEmitter<CustomEvent<void>>;
  /**
   * Fires when the menu closes.
   */
  mdClose: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcFabMenuItem,
  inputs: ['density', 'disabled', 'icon', 'label', 'rovingFocusVisible', 'softDisabled']
})
@Component({
  selector: 'awc-fab-menu-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'disabled', 'icon', 'label', 'rovingFocusVisible', 'softDisabled'],
  standalone: true
})
export class AwcFabMenuItem {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdClick']);
  }
}


export declare interface AwcFabMenuItem extends Components.AwcFabMenuItem {
  /**
   * Fires when the item is activated.
   */
  mdClick: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcIconButton,
  inputs: ['buttonWidth', 'density', 'disabled', 'href', 'icon', 'ripple', 'selected', 'selectedIcon', 'shape', 'shapeMorph', 'size', 'softDisabled', 'target', 'toggle', 'variant']
})
@Component({
  selector: 'awc-icon-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['buttonWidth', 'density', 'disabled', 'href', 'icon', 'ripple', 'selected', 'selectedIcon', 'shape', 'shapeMorph', 'size', 'softDisabled', 'target', 'toggle', 'variant'],
  standalone: true
})
export class AwcIconButton {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdClick']);
  }
}


export declare interface AwcIconButton extends Components.AwcIconButton {
  /**
   * Fires on pointer or keyboard activation. Detail includes toggle `selected` state.
   */
  mdClick: EventEmitter<CustomEvent<{ selected: boolean }>>;
}


@ProxyCmp({
  ssrAttributes: {"markLines":false,"series":false,"xAxis":false,"yAxis":false,"yAxes":false,"tableLabels":false,"valueFormatter":false,"tooltipRenderer":false,"heightProp":"height"},
  defineCustomElementFn: defineAwcLineChart,
  inputs: ['animation', 'animationDuration', 'area', 'axisTicks', 'connectNulls', 'curve', 'density', 'grid', 'heightProp', 'inverted', 'label', 'labelEmpty', 'labelPlot', 'labelPoint', 'labelZoomEnd', 'labelZoomStart', 'legend', 'lineWidth', 'loading', 'loadingLabel', 'locale', 'markLines', 'markSize', 'noAnimation', 'series', 'seriesLabels', 'showLabels', 'showLine', 'showMarks', 'stack', 'subtitle', 'summary', 'tableLabels', 'titleAlign', 'tooltip', 'tooltipRenderer', 'valueFormatter', 'xAxis', 'yAxes', 'yAxis', 'zoom'],
  methods: ['refreshTheme', 'resize', 'replay', 'toDataURL', 'getInstance', 'setZoom', 'resetZoom']
})
@Component({
  selector: 'awc-line-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['animation', 'animationDuration', 'area', 'axisTicks', 'connectNulls', 'curve', 'density', 'grid', 'heightProp', 'inverted', 'label', 'labelEmpty', 'labelPlot', 'labelPoint', 'labelZoomEnd', 'labelZoomStart', 'legend', 'lineWidth', 'loading', 'loadingLabel', 'locale', 'markLines', 'markSize', 'noAnimation', 'series', 'seriesLabels', 'showLabels', 'showLine', 'showMarks', 'stack', 'subtitle', 'summary', 'tableLabels', 'titleAlign', 'tooltip', 'tooltipRenderer', 'valueFormatter', 'xAxis', 'yAxes', 'yAxis', 'zoom'],
  standalone: true
})
export class AwcLineChart {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdMarkerClick', 'mdLineClick', 'mdAreaClick', 'mdAxisClick', 'mdLegendClick', 'mdHover', 'mdReady', 'mdZoom']);
  }
}


import type { MdChartClickDetail as IAwcLineChartMdChartClickDetail } from '@awc-ui/core/dist/components';
import type { MdChartXYSeries as IAwcLineChartMdChartXYSeries } from '@awc-ui/core/dist/components';
import type { MdChartAxisClickDetail as IAwcLineChartMdChartAxisClickDetail } from '@awc-ui/core/dist/components';
import type { MdChartHoverDetail as IAwcLineChartMdChartHoverDetail } from '@awc-ui/core/dist/components';

export declare interface AwcLineChart extends Components.AwcLineChart {
  /**
   * Fires on marker click. `dataIndex` addresses the clicked series' own
`data` array (its point index, for series that carry their own x).
   */
  mdMarkerClick: EventEmitter<CustomEvent<IAwcLineChartMdChartClickDetail<IAwcLineChartMdChartXYSeries>>>;
  /**
   * Fires when a series' drawn line is clicked *between* its data points (a
click on a point emits `mdMarkerClick` instead). `dataIndex` is the point
the click is nearest along x.
   */
  mdLineClick: EventEmitter<CustomEvent<IAwcLineChartMdChartClickDetail<IAwcLineChartMdChartXYSeries>>>;
  /**
   * Fires when a series' filled area is clicked (`area` charts only) — the
region between that series' line and its baseline, excluding its line and
points. `dataIndex` is the point the click is nearest along x.
   */
  mdAreaClick: EventEmitter<CustomEvent<IAwcLineChartMdChartClickDetail<IAwcLineChartMdChartXYSeries>>>;
  /**
   * Fires when the plot background is clicked (inside the plot, but not on a
mark, line or area): the nearest x position plus every visible series'
value there.
   */
  mdAxisClick: EventEmitter<CustomEvent<IAwcLineChartMdChartAxisClickDetail>>;
  /**
   * Fires when a legend entry is clicked.
   */
  mdLegendClick: EventEmitter<CustomEvent<{ seriesIndex: number; seriesId?: string; selected: boolean }>>;
  /**
   * Fires (throttled to rAF) as the pointer crosses the plot.
   */
  mdHover: EventEmitter<CustomEvent<IAwcLineChartMdChartHoverDetail>>;
  /**
   * Fires after the chart finishes its initial render.
   */
  mdReady: EventEmitter<CustomEvent<void>>;
  /**
   * Fires when the zoom window changes (drag, slider or `setZoom`/`resetZoom`).
   */
  mdZoom: EventEmitter<CustomEvent<{ startIndex: number; endIndex: number; reset: boolean }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcList,
  inputs: ['density', 'interactionMode', 'label', 'labelledby', 'listStyle', 'reorderable', 'roleOverride', 'selectionMode'],
  methods: ['activateNext', 'activatePrevious', 'selectItem', 'getSelectedIndices']
})
@Component({
  selector: 'awc-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'interactionMode', 'label', 'labelledby', 'listStyle', 'reorderable', 'roleOverride', 'selectionMode'],
  standalone: true
})
export class AwcList {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdSelect', 'mdActivate', 'mdReorder']);
  }
}


import type { MdListSelectDetail as IAwcListMdListSelectDetail } from '@awc-ui/core/dist/components';

export declare interface AwcList extends Components.AwcList {
  /**
   * Emitted when selection changes via user input (click / Enter / Space).
   */
  mdSelect: EventEmitter<CustomEvent<IAwcListMdListSelectDetail>>;
  /**
   * Emitted whenever roving focus lands on a different row.
   */
  mdActivate: EventEmitter<CustomEvent<{ index: number; item: HTMLAwcListItemElement }>>;
  /**
   * Emitted after a drag (or keyboard) reorder completes.

- `from` / `to`: the moved row's old and new positions (item indices,
  ignoring non-item children like dividers).
- `order`: the new order expressed as the original (as-authored) indices,
  so `order[newPosition] === originalPosition`. Use it to reorder a
  backing data array in one pass.
   */
  mdReorder: EventEmitter<CustomEvent<{ from: number; to: number; order: number[] }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcListItem,
  inputs: ['containerRole', 'density', 'disabled', 'expandable', 'expanded', 'headline', 'href', 'interactionMode', 'leadingAvatar', 'leadingAvatarAlt', 'leadingAvatarLabel', 'leadingAvatarName', 'leadingIcon', 'leadingImage', 'leadingImageAlt', 'lines', 'overline', 'reorderable', 'rovingFocusVisible', 'selected', 'selectionMode', 'softDisabled', 'supportingText', 'tabbable', 'target', 'trailingIcon', 'trailingSupportingText', 'type'],
  methods: ['setFocus', 'focusItem', 'toggle', 'expand', 'collapse']
})
@Component({
  selector: 'awc-list-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['containerRole', 'density', 'disabled', 'expandable', 'expanded', 'headline', 'href', 'interactionMode', 'leadingAvatar', 'leadingAvatarAlt', 'leadingAvatarLabel', 'leadingAvatarName', 'leadingIcon', 'leadingImage', 'leadingImageAlt', 'lines', 'overline', 'reorderable', 'rovingFocusVisible', 'selected', 'selectionMode', 'softDisabled', 'supportingText', 'tabbable', 'target', 'trailingIcon', 'trailingSupportingText', 'type'],
  standalone: true
})
export class AwcListItem {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdClick', 'mdItemClick', 'mdItemSelect', 'mdRequestActivation', 'mdItemRequestReorder', 'mdExpand']);
  }
}


import type { MdListItemExpandDetail as IAwcListItemMdListItemExpandDetail } from '@awc-ui/core/dist/components';

export declare interface AwcListItem extends Components.AwcListItem {
  /**
   * Fired when an interactive row is activated (click, Enter, or Space).
   */
  mdClick: EventEmitter<CustomEvent<{ item: HTMLElement }>>;
  /**
   * Bubbles to parent `awc-list` so it can manage selection state.
   */
  mdItemClick: EventEmitter<CustomEvent<{ index: number; selected: boolean }>>;
  /**
   * Bubbles to parent `awc-list` when an `expanded-content` child row is
selected. The list re-emits `mdSelect` with the parent's list index,
`childIndex`, `expanded`, and the child in `item`.
   */
  mdItemSelect: EventEmitter<CustomEvent<{ index: number; value: string; selected: boolean; item: HTMLAwcListItemElement; }>>;
  /**
   * Asks the parent `awc-list` to give this row roving focus.
   */
  mdRequestActivation: EventEmitter<CustomEvent<void>>;
  /**
   * Internal event the parent `awc-list` listens to for keyboard reordering
(`Alt + ArrowUp / ArrowDown`). Bubbles + composed so it crosses the
shadow boundary up to the list.
   */
  mdItemRequestReorder: EventEmitter<CustomEvent<{ direction: 'up' | 'down'; from: number; }>>;
  /**
   * Fires whenever the expanded state of an expandable row changes.
   */
  mdExpand: EventEmitter<CustomEvent<IAwcListItemMdListItemExpandDetail>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcLoadingIndicator,
  inputs: ['density', 'label', 'variant']
})
@Component({
  selector: 'awc-loading-indicator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'label', 'variant'],
  standalone: true
})
export class AwcLoadingIndicator {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcLoadingIndicator extends Components.AwcLoadingIndicator {}


@ProxyCmp({
  defineCustomElementFn: defineAwcMenu,
  inputs: ['anchor', 'autoFocus', 'density', 'emptyText', 'layout', 'listLabel', 'listbox', 'matchAnchorWidth', 'maxHeight', 'open', 'persistent', 'placement', 'quick', 'responsive', 'useGap', 'variant'],
  methods: ['setComboboxElement', 'setVirtualProvider', 'getScrollViewport', 'show', 'reposition', 'whenClosed', 'close']
})
@Component({
  selector: 'awc-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['anchor', 'autoFocus', 'density', 'emptyText', 'layout', 'listLabel', 'listbox', 'matchAnchorWidth', 'maxHeight', 'open', 'persistent', 'placement', 'quick', 'responsive', 'useGap', 'variant'],
  standalone: true
})
export class AwcMenu {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdOpen', 'mdClose']);
  }
}


export declare interface AwcMenu extends Components.AwcMenu {
  /**
   * Fires when the menu opens. Scoped to the menu element: `bubbles: false`
stops it climbing the light-DOM tree, and `composed: false` stops it
escaping the shadow root of a host that embeds this menu (awc-select,
awc-multi-select, awc-date-picker …). Without `composed: false` a
`composed` event still surfaces at the embedding host as an
`AT_TARGET` event — so a consumer's `mdOpen` listener on the wrapper
would fire for both the wrapper's own event and this inner one
(duplicate open/close). Wrappers listen via `onMdOpen` on the menu
element itself, which still fires regardless.
   */
  mdOpen: EventEmitter<CustomEvent<void>>;
  /**
   * Fires when the menu closes. Scoped like `mdOpen` — see its note.
   */
  mdClose: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcMenuItem,
  inputs: ['badge', 'checkPosition', 'density', 'disabled', 'divider', 'gap', 'headline', 'indeterminate', 'keepOpen', 'presentation', 'roleOverride', 'selected', 'supportingText', 'trailingText', 'type']
})
@Component({
  selector: 'awc-menu-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['badge', 'checkPosition', 'density', 'disabled', 'divider', 'gap', 'headline', 'indeterminate', 'keepOpen', 'presentation', 'roleOverride', 'selected', 'supportingText', 'trailingText', 'type'],
  standalone: true
})
export class AwcMenuItem {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdClick']);
  }
}


export declare interface AwcMenuItem extends Components.AwcMenuItem {
  /**
   * Fires when the item is activated.
   */
  mdClick: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcMenuItemGroup,
  inputs: ['density', 'label']
})
@Component({
  selector: 'awc-menu-item-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'label'],
  standalone: true
})
export class AwcMenuItemGroup {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcMenuItemGroup extends Components.AwcMenuItemGroup {}


@ProxyCmp({
  ssrAttributes: {"formatOptions":false},
  defineCustomElementFn: defineAwcMeter,
  inputs: ['color', 'density', 'formatOptions', 'label', 'locale', 'max', 'min', 'showLabel', 'showValue', 'size', 'thickness', 'value', 'valueText', 'variant']
})
@Component({
  selector: 'awc-meter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['color', 'density', 'formatOptions', 'label', 'locale', 'max', 'min', 'showLabel', 'showValue', 'size', 'thickness', 'value', 'valueText', 'variant'],
  standalone: true
})
export class AwcMeter {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcMeter extends Components.AwcMeter {}


@ProxyCmp({
  ssrAttributes: {"options":["options","json"],"value":[null,"values"],"countFormatter":false},
  defineCustomElementFn: defineAwcMultiSelect,
  inputs: ['chipOverflow', 'chipPosition', 'clearIcon', 'clearLabel', 'clearable', 'countFormatter', 'density', 'disabled', 'displayMode', 'dropdownIcon', 'error', 'errorText', 'filterLabel', 'filterMode', 'filterable', 'label', 'loading', 'loadingText', 'matchTriggerWidth', 'maxHeight', 'maxSelected', 'name', 'noOptionsText', 'noResultsText', 'open', 'options', 'placeholder', 'placement', 'required', 'reserveSupportingSpace', 'rowHeight', 'searchPlaceholder', 'searchingLabel', 'selectAllLabel', 'showSelectAll', 'softDisabled', 'supportingText', 'trigger', 'triggerIcon', 'triggerLabel', 'value', 'valueMissingLabel', 'variant', 'virtualize'],
  methods: ['show', 'close', 'focusTrigger', 'reset', 'loadOptions', 'setQuery', 'getLabels', 'getValidity', 'checkValidity', 'reportValidity', 'setCustomValidity']
})
@Component({
  selector: 'awc-multi-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['chipOverflow', 'chipPosition', 'clearIcon', 'clearLabel', 'clearable', 'countFormatter', 'density', 'disabled', 'displayMode', 'dropdownIcon', 'error', 'errorText', 'filterLabel', 'filterMode', 'filterable', 'label', 'loading', 'loadingText', 'matchTriggerWidth', 'maxHeight', 'maxSelected', 'name', 'noOptionsText', 'noResultsText', 'open', 'options', 'placeholder', 'placement', 'required', 'reserveSupportingSpace', 'rowHeight', 'searchPlaceholder', 'searchingLabel', 'selectAllLabel', 'showSelectAll', 'softDisabled', 'supportingText', 'trigger', 'triggerIcon', 'triggerLabel', 'value', 'valueMissingLabel', 'variant', 'virtualize'],
  standalone: true
})
export class AwcMultiSelect {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdChange', 'mdOpen', 'mdClose', 'mdRemove', 'mdClear', 'mdValidityChange']);
  }
}


export declare interface AwcMultiSelect extends Components.AwcMultiSelect {
  /**
   * Emits the full selected-value array whenever the selection changes.
   */
  mdChange: EventEmitter<CustomEvent<string[]>>;
  /**
   * Emits when the menu opens.
   */
  mdOpen: EventEmitter<CustomEvent<void>>;
  /**
   * Emits when the menu closes.
   */
  mdClose: EventEmitter<CustomEvent<void>>;
  /**
   * Emits the removed value when a chip is dismissed.
   */
  mdRemove: EventEmitter<CustomEvent<string>>;
  /**
   * Emits when the clear button empties the selection.
   */
  mdClear: EventEmitter<CustomEvent<void>>;
  /**
   * Fires when this control's validity CHANGES — never on every keystroke, and
never for a re-publish that lands on the same state.

`composed: false` is deliberate. Composites like awc-select embed an
awc-text-field, and a composed event escapes that inner shadow root, so a
listener on awc-select would receive the inner field's event as well as the
host's — two events, different payloads, for one logical control. Keeping
it uncomposed means each component reports only for itself, while
`bubbles: true` still lets a <form> or app root hear every control.
   */
  mdValidityChange: EventEmitter<CustomEvent<{ valid: boolean; validationMessage: string; flags: Record<string, boolean>; }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcNavigationBar,
  inputs: ['activeIndex', 'density', 'labelBehavior', 'manualActivation'],
  methods: ['select', 'focusTab']
})
@Component({
  selector: 'awc-navigation-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['activeIndex', 'density', 'labelBehavior', 'manualActivation'],
  standalone: true
})
export class AwcNavigationBar {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdChange']);
  }
}


export declare interface AwcNavigationBar extends Components.AwcNavigationBar {
  /**
   * Emitted when the selected destination changes (user click,
keyboard activation, or programmatic `activeIndex` / `select()` update).
Detail includes both the new and previous indices so listeners
can short-circuit no-op reselects.
   */
  mdChange: EventEmitter<CustomEvent<{ index: number; previousIndex: number }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcNavigationRail,
  inputs: ['activeIndex', 'alignment', 'density', 'disableFocusManagement', 'expandable', 'fullHeight', 'label', 'labelVisibility', 'maxVisible', 'modal', 'orientation', 'overflowIcon', 'overflowLabel', 'toggleLabel', 'variant'],
  methods: ['expand', 'collapse', 'toggle', 'focusTab']
})
@Component({
  selector: 'awc-navigation-rail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['activeIndex', 'alignment', 'density', 'disableFocusManagement', 'expandable', 'fullHeight', 'label', 'labelVisibility', 'maxVisible', 'modal', 'orientation', 'overflowIcon', 'overflowLabel', 'toggleLabel', 'variant'],
  standalone: true
})
export class AwcNavigationRail {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdTabChange', 'mdExpand', 'mdCollapse']);
  }
}


export declare interface AwcNavigationRail extends Components.AwcNavigationRail {
  /**
   * Emitted when the user selects a destination.
   */
  mdTabChange: EventEmitter<CustomEvent<{ index: number; value: string }>>;
  /**
   * Emitted when the rail transitions from collapsed → expanded.
   */
  mdExpand: EventEmitter<CustomEvent<void>>;
  /**
   * Emitted when the rail transitions from expanded → collapsed.
   */
  mdCollapse: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcNavigationRailTab,
  inputs: ['active', 'badge', 'badgeValue', 'density', 'disabled', 'expanded', 'href', 'icon', 'label', 'labelVisibility', 'target', 'value'],
  methods: ['clearSubmenuSelection']
})
@Component({
  selector: 'awc-navigation-rail-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['active', 'badge', 'badgeValue', 'density', 'disabled', 'expanded', 'href', 'icon', 'label', 'labelVisibility', 'target', 'value'],
  standalone: true
})
export class AwcNavigationRailTab {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdTabClick', 'mdSubmenuToggle']);
  }
}


export declare interface AwcNavigationRailTab extends Components.AwcNavigationRailTab {
  /**
   * Fired when the user activates the destination (click / Enter / Space).
   */
  mdTabClick: EventEmitter<CustomEvent<{ value: string }>>;
  /**
   * Fired when this destination's slotted dropdown opens or closes. `awc-menu`'s
own `mdOpen` / `mdClose` are deliberately non-bubbling and non-composed, so
the rail has no way to hear them — this is the signal it listens for (it
lifts its stacking context so the fixed-position menu is not trapped).
   */
  mdSubmenuToggle: EventEmitter<CustomEvent<{ open: boolean }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcNavigationTab,
  inputs: ['active', 'activeIcon', 'badge', 'badgeMax', 'badgeValue', 'density', 'disabled', 'href', 'icon', 'label', 'labelBehavior', 'softDisabled', 'target'],
  methods: ['focusEl']
})
@Component({
  selector: 'awc-navigation-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['active', 'activeIcon', 'badge', 'badgeMax', 'badgeValue', 'density', 'disabled', 'href', 'icon', 'label', 'labelBehavior', 'softDisabled', 'target'],
  standalone: true
})
export class AwcNavigationTab {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdTabClick']);
  }
}


export declare interface AwcNavigationTab extends Components.AwcNavigationTab {
  /**
   * Fired when the tab is activated by an ordinary click, Enter or Space
while enabled. Modified link clicks keep native browser behavior. The parent `awc-navigation-bar` listens for this to drive
selection; external code may also listen to detect per-tab activation
(including a re-click of the already-active tab, which does not emit
`mdChange` on the bar).
   */
  mdTabClick: EventEmitter<CustomEvent<{ index: number }>>;
}


@ProxyCmp({
  ssrAttributes: {"readOnly":"readonly"},
  defineCustomElementFn: defineAwcNumberField,
  inputs: ['allowOutOfRange', 'allowWheelScrub', 'decrementLabel', 'density', 'disabled', 'error', 'errorText', 'formatOptions', 'incrementLabel', 'label', 'largeStep', 'locale', 'max', 'min', 'name', 'placeholder', 'readOnly', 'required', 'reserveSupportingSpace', 'smallStep', 'snapOnStep', 'step', 'steppers', 'supportingText', 'value', 'valueMissingLabel', 'variant'],
  methods: ['setFocus', 'select', 'commitDraft', 'setCommittedValue', 'stepUp', 'stepDown', 'getValidity', 'checkValidity', 'reportValidity', 'setCustomValidity']
})
@Component({
  selector: 'awc-number-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['allowOutOfRange', 'allowWheelScrub', 'decrementLabel', 'density', 'disabled', 'error', 'errorText', 'formatOptions', 'incrementLabel', 'label', 'largeStep', 'locale', 'max', 'min', 'name', 'placeholder', 'readOnly', 'required', 'reserveSupportingSpace', 'smallStep', 'snapOnStep', 'step', 'steppers', 'supportingText', 'value', 'valueMissingLabel', 'variant'],
  standalone: true
})
export class AwcNumberField {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdInput', 'mdChange', 'mdValidityChange']);
  }
}


import type { MdNumberFieldChangeDetail as IAwcNumberFieldMdNumberFieldChangeDetail } from '@awc-ui/core/dist/components';

export declare interface AwcNumberField extends Components.AwcNumberField {
  /**
   * Fires on every value change (typing included).
   */
  mdInput: EventEmitter<CustomEvent<IAwcNumberFieldMdNumberFieldChangeDetail>>;
  /**
   * Fires at commit points: blur/Enter reformat, stepping, wheel.
   */
  mdChange: EventEmitter<CustomEvent<IAwcNumberFieldMdNumberFieldChangeDetail>>;
  /**
   * Fires when this control's validity CHANGES — never on every keystroke, and
never for a re-publish that lands on the same state.

`composed: false` is deliberate. Composites embedding a field would
otherwise hear two events for one logical control; `bubbles: true` still
lets a `<form>` or app root hear every control.
   */
  mdValidityChange: EventEmitter<CustomEvent<{ valid: boolean; validationMessage: string; flags: Record<string, boolean>; }>>;
}


@ProxyCmp({
  ssrAttributes: {"nodes":["nodes","json"],"selectedIds":false},
  defineCustomElementFn: defineAwcOrganizationChart,
  inputs: ['collapseLabel', 'collapsible', 'density', 'expandLabel', 'label', 'nodes', 'orientation', 'selectedIds', 'selectionMode']
})
@Component({
  selector: 'awc-organization-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['collapseLabel', 'collapsible', 'density', 'expandLabel', 'label', 'nodes', 'orientation', 'selectedIds', 'selectionMode'],
  standalone: true
})
export class AwcOrganizationChart {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdSelectionChange', 'mdNodeToggle']);
  }
}


import type { OrgChartSelectionChangeDetail as IAwcOrganizationChartOrgChartSelectionChangeDetail } from '@awc-ui/core/dist/components';
import type { OrgChartToggleDetail as IAwcOrganizationChartOrgChartToggleDetail } from '@awc-ui/core/dist/components';

export declare interface AwcOrganizationChart extends Components.AwcOrganizationChart {
  /**
   * Fired when the selection changes.
   */
  mdSelectionChange: EventEmitter<CustomEvent<IAwcOrganizationChartOrgChartSelectionChangeDetail>>;
  /**
   * Fired when a node is expanded or collapsed.
   */
  mdNodeToggle: EventEmitter<CustomEvent<IAwcOrganizationChartOrgChartToggleDetail>>;
}


@ProxyCmp({
  ssrAttributes: {"inputMode":"inputmode","readOnly":"readonly"},
  defineCustomElementFn: defineAwcOtpField,
  inputs: ['autoSubmit', 'cellLabelTemplate', 'density', 'disabled', 'error', 'errorText', 'groupSize', 'incompleteLabel', 'inputMode', 'label', 'length', 'mask', 'name', 'readOnly', 'required', 'reserveSupportingSpace', 'supportingText', 'transform', 'validationType', 'value', 'valueMissingLabel'],
  methods: ['setFocus', 'clear', 'getValidity', 'setCustomValidity', 'checkValidity', 'reportValidity']
})
@Component({
  selector: 'awc-otp-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['autoSubmit', 'cellLabelTemplate', 'density', 'disabled', 'error', 'errorText', 'groupSize', 'incompleteLabel', 'inputMode', 'label', 'length', 'mask', 'name', 'readOnly', 'required', 'reserveSupportingSpace', 'supportingText', 'transform', 'validationType', 'value', 'valueMissingLabel'],
  standalone: true
})
export class AwcOtpField {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdInput', 'mdChange', 'mdComplete', 'mdInvalidInput', 'mdValidityChange']);
  }
}


import type { MdOtpFieldCompleteDetail as IAwcOtpFieldMdOtpFieldCompleteDetail } from '@awc-ui/core/dist/components';
import type { MdOtpFieldInvalidDetail as IAwcOtpFieldMdOtpFieldInvalidDetail } from '@awc-ui/core/dist/components';
import type { MdOtpFieldValidityDetail as IAwcOtpFieldMdOtpFieldValidityDetail } from '@awc-ui/core/dist/components';

export declare interface AwcOtpField extends Components.AwcOtpField {
  /**
   * Fires on every value change from user input (typing, clearing, paste, autofill).
   */
  mdInput: EventEmitter<CustomEvent<string>>;
  /**
   * Commit event: fires when the code becomes complete and when focus leaves the whole group.
   */
  mdChange: EventEmitter<CustomEvent<string>>;
  /**
   * Fires when every cell is filled. A complete paste re-fires it even if the value is unchanged.
   */
  mdComplete: EventEmitter<CustomEvent<IAwcOtpFieldMdOtpFieldCompleteDetail>>;
  /**
   * Fires when typed/pasted characters are rejected by the `validationType` charset.
   */
  mdInvalidInput: EventEmitter<CustomEvent<IAwcOtpFieldMdOtpFieldInvalidDetail>>;
  /**
   * Fires when this control's validity CHANGES — never on mount, never for a
re-publish landing on the same state. `composed: false` by the library
convention: each control reports only for itself; `bubbles: true` still
reaches `<form>`-level listeners in the same DOM tree.
   */
  mdValidityChange: EventEmitter<CustomEvent<IAwcOtpFieldMdOtpFieldValidityDetail>>;
}


@ProxyCmp({
  ssrAttributes: {"data":false,"tableLabels":false,"tooltipRenderer":false,"valueFormatter":false,"ringWidths":false,"heightProp":"height"},
  defineCustomElementFn: defineAwcPieChart,
  inputs: ['animation', 'animationDuration', 'cornerRadius', 'data', 'density', 'endAngle', 'gradient', 'heightProp', 'highlight', 'innerRadius', 'label', 'labelEmpty', 'labelMode', 'labelPlot', 'labelPoint', 'legend', 'loading', 'loadingLabel', 'locale', 'monochrome', 'noAnimation', 'outerRadius', 'paddingAngle', 'ringWidths', 'showLabels', 'startAngle', 'subtitle', 'summary', 'tableLabels', 'titleAlign', 'tooltip', 'tooltipRenderer', 'valueFormatter'],
  methods: ['refreshTheme', 'resize', 'replay', 'drill', 'toDataURL', 'getInstance']
})
@Component({
  selector: 'awc-pie-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['animation', 'animationDuration', 'cornerRadius', 'data', 'density', 'endAngle', 'gradient', 'heightProp', 'highlight', 'innerRadius', 'label', 'labelEmpty', 'labelMode', 'labelPlot', 'labelPoint', 'legend', 'loading', 'loadingLabel', 'locale', 'monochrome', 'noAnimation', 'outerRadius', 'paddingAngle', 'ringWidths', 'showLabels', 'startAngle', 'subtitle', 'summary', 'tableLabels', 'titleAlign', 'tooltip', 'tooltipRenderer', 'valueFormatter'],
  standalone: true
})
export class AwcPieChart {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdSliceClick', 'mdLegendClick', 'mdReady']);
  }
}


import type { MdChartClickDetail as IAwcPieChartMdChartClickDetail } from '@awc-ui/core/dist/components';
import type { MdPieDatum as IAwcPieChartMdPieDatum } from '@awc-ui/core/dist/components';

export declare interface AwcPieChart extends Components.AwcPieChart {

  mdSliceClick: EventEmitter<CustomEvent<IAwcPieChartMdChartClickDetail<IAwcPieChartMdPieDatum>>>;

  mdLegendClick: EventEmitter<CustomEvent<{ dataIndex: number; selected: boolean }>>;

  mdReady: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcPieSlice,
  inputs: ['childSlices', 'color', 'label', 'radius', 'selected', 'sliceHidden', 'sliceId', 'value']
})
@Component({
  selector: 'awc-pie-slice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['childSlices', 'color', 'label', 'radius', 'selected', 'sliceHidden', 'sliceId', 'value'],
  standalone: true
})
export class AwcPieSlice {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcPieSlice extends Components.AwcPieSlice {}


@ProxyCmp({
  defineCustomElementFn: defineAwcProgressIndicator,
  inputs: ['complete', 'density', 'fourColor', 'indeterminate', 'label', 'max', 'size', 'thickness', 'value', 'variant', 'wave', 'waveAmplitude', 'waveLength', 'waveSpeed']
})
@Component({
  selector: 'awc-progress-indicator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['complete', 'density', 'fourColor', 'indeterminate', 'label', 'max', 'size', 'thickness', 'value', 'variant', 'wave', 'waveAmplitude', 'waveLength', 'waveSpeed'],
  standalone: true
})
export class AwcProgressIndicator {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdComplete']);
  }
}


export declare interface AwcProgressIndicator extends Components.AwcProgressIndicator {
  /**
   * Fired when the completion animation finishes (and the indicator has hidden
itself, or — for flat circular — settled on its empty track ring).
   */
  mdComplete: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcRadio,
  inputs: ['checked', 'density', 'disabled', 'name', 'required', 'softDisabled', 'value', 'valueMissingLabel'],
  methods: ['syncValidityFromGroup', 'getValidity', 'checkValidity', 'reportValidity', 'setCustomValidity', 'setFocus', 'setBlur', 'select']
})
@Component({
  selector: 'awc-radio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['checked', 'density', 'disabled', 'name', 'required', 'softDisabled', 'value', 'valueMissingLabel'],
  standalone: true
})
export class AwcRadio {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdChange', 'mdFocus', 'mdBlur', 'mdValidityChange']);
  }
}


export declare interface AwcRadio extends Components.AwcRadio {
  /**
   * Emits when the checked state changes via user interaction
   */
  mdChange: EventEmitter<CustomEvent<{ checked: boolean; value: string }>>;
  /**
   * Emits when the radio receives focus
   */
  mdFocus: EventEmitter<CustomEvent<void>>;
  /**
   * Emits when the radio loses focus
   */
  mdBlur: EventEmitter<CustomEvent<void>>;
  /**
   * Fires when this control's validity CHANGES — never on every keystroke, and
never for a re-publish that lands on the same state.

`composed: false` is deliberate. Composites like awc-select embed an
awc-text-field, and a composed event escapes that inner shadow root, so a
listener on awc-select would receive the inner field's event as well as the
host's — two events, different payloads, for one logical control. Keeping
it uncomposed means each component reports only for itself, while
`bubbles: true` still lets a <form> or app root hear every control.
   */
  mdValidityChange: EventEmitter<CustomEvent<{ valid: boolean; validationMessage: string; flags: Record<string, boolean>; }>>;
}


@ProxyCmp({
  ssrAttributes: {"getLabel":false},
  defineCustomElementFn: defineAwcRating,
  inputs: ['defaultValue', 'density', 'disabled', 'emptyIcon', 'getLabel', 'hover', 'icon', 'max', 'name', 'outlineEmpty', 'precision', 'ratingLabel', 'readonly', 'showValueLabel', 'size', 'softDisabled', 'value'],
  methods: ['focusRating']
})
@Component({
  selector: 'awc-rating',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['defaultValue', 'density', 'disabled', 'emptyIcon', 'getLabel', 'hover', 'icon', 'max', 'name', 'outlineEmpty', 'precision', 'ratingLabel', 'readonly', 'showValueLabel', 'size', 'softDisabled', 'value'],
  standalone: true
})
export class AwcRating {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdHover', 'mdChange']);
  }
}


export declare interface AwcRating extends Components.AwcRating {
  /**
   * Fires while the user is hovering (or `null` when the cursor leaves).
   */
  mdHover: EventEmitter<CustomEvent<number | null>>;
  /**
   * Fires whenever the value changes via interaction.
   */
  mdChange: EventEmitter<CustomEvent<number>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcRipple,
  inputs: ['disabled'],
  methods: ['whenSettled', 'trigger']
})
@Component({
  selector: 'awc-ripple',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['disabled'],
  standalone: true
})
export class AwcRipple {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcRipple extends Components.AwcRipple {}


@ProxyCmp({
  ssrAttributes: {"triggerElement":false},
  defineCustomElementFn: defineAwcSearch,
  inputs: ['announceResults', 'debounce', 'density', 'disabled', 'dismissOnOutsideClick', 'elevation', 'escapeCloses', 'fullWidth', 'initialFocus', 'inputAriaLabel', 'layout', 'leadingIcon', 'loading', 'loadingLabel', 'maxBlockSize', 'noResultsLabel', 'open', 'openLeadingIcon', 'placeholder', 'resultsLabel', 'scrollShadow', 'showClearButton', 'throttle', 'trigger', 'triggerElement', 'triggerFor', 'triggerIcon', 'value', 'variant', 'voiceSearch'],
  methods: ['show', 'close', 'whenClosed', 'toggle', 'focusInput', 'startVoice', 'stopVoice']
})
@Component({
  selector: 'awc-search',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['announceResults', 'debounce', 'density', 'disabled', 'dismissOnOutsideClick', 'elevation', 'escapeCloses', 'fullWidth', 'initialFocus', 'inputAriaLabel', 'layout', 'leadingIcon', 'loading', 'loadingLabel', 'maxBlockSize', 'noResultsLabel', 'open', 'openLeadingIcon', 'placeholder', 'resultsLabel', 'scrollShadow', 'showClearButton', 'throttle', 'trigger', 'triggerElement', 'triggerFor', 'triggerIcon', 'value', 'variant', 'voiceSearch'],
  standalone: true
})
export class AwcSearch {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdInput', 'mdSearch', 'mdSubmit', 'mdChange', 'mdOpen', 'mdClose', 'mdClear', 'mdVoice', 'mdLeadingIconClick', 'mdTrailingIconClick']);
  }
}


import type { MdSearchLeadingIconClickDetail as IAwcSearchMdSearchLeadingIconClickDetail } from '@awc-ui/core/dist/components';
import type { MdSearchTrailingIconClickDetail as IAwcSearchMdSearchTrailingIconClickDetail } from '@awc-ui/core/dist/components';

export declare interface AwcSearch extends Components.AwcSearch {
  /**
   * Fires on every input change (immediate, every keystroke).
   */
  mdInput: EventEmitter<CustomEvent<{ value: string }>>;
  /**
   * Debounced, de-duplicated query event — the one to wire an async results
fetch to. Honours `debounce` / `throttle` and applies a
distinct-until-changed guard on the trimmed query (so re-typing the same
term, or only adding surrounding whitespace, won't re-trigger a fetch).
Pressing Enter or clearing the field flushes it immediately.
   */
  mdSearch: EventEmitter<CustomEvent<{ value: string }>>;
  /**
   * Fires when the user presses Enter to submit a query.
   */
  mdSubmit: EventEmitter<CustomEvent<{ value: string }>>;
  /**
   * Fires when the input loses focus with a different value than on focus.
   */
  mdChange: EventEmitter<CustomEvent<{ value: string }>>;
  /**
   * Fires when the panel opens.
   */
  mdOpen: EventEmitter<CustomEvent<void>>;
  /**
   * Fires when the panel closes.
   */
  mdClose: EventEmitter<CustomEvent<void>>;
  /**
   * Fires when the user clicks the clear (×) button.
   */
  mdClear: EventEmitter<CustomEvent<void>>;
  /**
   * Fires while voice search is active as the transcript streams in. `value`
is the current (interim or final) transcript; `final` is `true` on the
recognised final result. The component already mirrors the transcript into
the input and fires `mdInput` / `mdSearch`, so listen to this only if you
need voice-specific UI (e.g. a transcript preview).
   */
  mdVoice: EventEmitter<CustomEvent<{ value: string; final: boolean }>>;
  /**
   * Fires when the interactive leading affordance is clicked — the morphing
back / dismiss button while the bar is open, or a custom slotted `leading`
icon. The default back button still dismisses the panel as before; this
event is additive. The closed resting search glyph is intentionally NOT a
click target (a click there focuses the input), so it does not emit.
   */
  mdLeadingIconClick: EventEmitter<CustomEvent<IAwcSearchMdSearchLeadingIconClickDetail>>;
  /**
   * Fires when a slotted `trailing` affordance is clicked. The built-in clear
(×) and voice (mic) buttons own their dedicated `mdClear` / `mdVoice`
events and do NOT trigger this. Only emitted when slotted trailing content
is actually present and was the click target.
   */
  mdTrailingIconClick: EventEmitter<CustomEvent<IAwcSearchMdSearchTrailingIconClickDetail>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcSegmentedButton,
  inputs: ['density', 'disabled', 'icon', 'label', 'noCheckmark', 'ripple', 'segmentDensity', 'segmentIndex', 'segmentMultiselect', 'segmentTotal', 'selected', 'softDisabled', 'value']
})
@Component({
  selector: 'awc-segmented-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'disabled', 'icon', 'label', 'noCheckmark', 'ripple', 'segmentDensity', 'segmentIndex', 'segmentMultiselect', 'segmentTotal', 'selected', 'softDisabled', 'value'],
  standalone: true
})
export class AwcSegmentedButton {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdSegmentClick']);
  }
}


export declare interface AwcSegmentedButton extends Components.AwcSegmentedButton {
  /**
   * Internal event — caught by the set
   */
  mdSegmentClick: EventEmitter<CustomEvent<{ value: string; selected: boolean }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcSegmentedButtonSet,
  inputs: ['density', 'multiselect', 'value']
})
@Component({
  selector: 'awc-segmented-button-set',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'multiselect', 'value'],
  standalone: true
})
export class AwcSegmentedButtonSet {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdChange']);
  }
}


export declare interface AwcSegmentedButtonSet extends Components.AwcSegmentedButtonSet {
  /**
   * Reports the selection after each segment activation.
   */
  mdChange: EventEmitter<CustomEvent<string[]>>;
}


@ProxyCmp({
  ssrAttributes: {"options":["options","json"]},
  defineCustomElementFn: defineAwcSelect,
  inputs: ['clearIcon', 'clearLabel', 'clearable', 'density', 'disabled', 'dropdownIcon', 'error', 'errorText', 'filterLabel', 'filterMode', 'filterable', 'fullWidth', 'label', 'loading', 'loadingText', 'matchTriggerWidth', 'maxHeight', 'name', 'noOptionsText', 'noResultsText', 'open', 'options', 'placeholder', 'placement', 'required', 'reserveSupportingSpace', 'rowHeight', 'searchPlaceholder', 'searchingLabel', 'supportingText', 'value', 'valueMissingLabel', 'variant', 'virtualize'],
  methods: ['show', 'close', 'focusTrigger', 'reset', 'loadOptions', 'setQuery', 'getLabels', 'getValidity', 'checkValidity', 'reportValidity', 'setCustomValidity']
})
@Component({
  selector: 'awc-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['clearIcon', 'clearLabel', 'clearable', 'density', 'disabled', 'dropdownIcon', 'error', 'errorText', 'filterLabel', 'filterMode', 'filterable', 'fullWidth', 'label', 'loading', 'loadingText', 'matchTriggerWidth', 'maxHeight', 'name', 'noOptionsText', 'noResultsText', 'open', 'options', 'placeholder', 'placement', 'required', 'reserveSupportingSpace', 'rowHeight', 'searchPlaceholder', 'searchingLabel', 'supportingText', 'value', 'valueMissingLabel', 'variant', 'virtualize'],
  standalone: true
})
export class AwcSelect {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdChange', 'mdOpen', 'mdClose', 'mdValidityChange']);
  }
}


export declare interface AwcSelect extends Components.AwcSelect {
  /**
   * Emits the newly selected value whenever the selection changes.
   */
  mdChange: EventEmitter<CustomEvent<string>>;
  /**
   * Emits when the dropdown opens.
   */
  mdOpen: EventEmitter<CustomEvent<void>>;
  /**
   * Emits when the dropdown closes.
   */
  mdClose: EventEmitter<CustomEvent<void>>;
  /**
   * Fires when this control's validity CHANGES — never on every keystroke, and
never for a re-publish that lands on the same state.

`composed: false` is deliberate. Composites like awc-select embed an
awc-text-field, and a composed event escapes that inner shadow root, so a
listener on awc-select would receive the inner field's event as well as the
host's — two events, different payloads, for one logical control. Keeping
it uncomposed means each component reports only for itself, while
`bubbles: true` still lets a <form> or app root hear every control.
   */
  mdValidityChange: EventEmitter<CustomEvent<{ valid: boolean; validationMessage: string; flags: Record<string, boolean>; }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcSelectOption,
  inputs: ['disabled', 'icon', 'iconColor', 'label', 'selected', 'supportingText', 'value']
})
@Component({
  selector: 'awc-select-option',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['disabled', 'icon', 'iconColor', 'label', 'selected', 'supportingText', 'value'],
  standalone: true
})
export class AwcSelectOption {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdSelectOptionChange']);
  }
}


export declare interface AwcSelectOption extends Components.AwcSelectOption {
  /**
   * Fired when the option mounts, unmounts, or its data changes so the
parent picker can re-read its option set.
   */
  mdSelectOptionChange: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  ssrAttributes: {"sheetAriaLabel":"aria-label"},
  defineCustomElementFn: defineAwcSideSheet,
  inputs: ['bottomDivider', 'closeable', 'density', 'detached', 'headline', 'open', 'scrimDismissible', 'sheetAriaLabel', 'showBack', 'side', 'topDivider', 'variant'],
  methods: ['show', 'whenClosed', 'close']
})
@Component({
  selector: 'awc-side-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['bottomDivider', 'closeable', 'density', 'detached', 'headline', 'open', 'scrimDismissible', 'sheetAriaLabel', 'showBack', 'side', 'topDivider', 'variant'],
  standalone: true
})
export class AwcSideSheet {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdOpen', 'mdClose', 'mdCancel', 'mdBack']);
  }
}


export declare interface AwcSideSheet extends Components.AwcSideSheet {
  /**
   * Emits when the sheet opens
   */
  mdOpen: EventEmitter<CustomEvent<void>>;
  /**
   * Emits when the sheet closes
   */
  mdClose: EventEmitter<CustomEvent<void>>;
  /**
   * Emits when dismissed via scrim click or Escape
   */
  mdCancel: EventEmitter<CustomEvent<void>>;
  /**
   * Emits when the back button is pressed (modal only)
   */
  mdBack: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  ssrAttributes: {"ariaLabelProp":"aria-label"},
  defineCustomElementFn: defineAwcSkeleton,
  inputs: ['animation', 'announce', 'ariaLabelProp', 'density', 'fullHeight', 'fullWidth', 'height', 'lines', 'variant', 'width']
})
@Component({
  selector: 'awc-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['animation', 'announce', 'ariaLabelProp', 'density', 'fullHeight', 'fullWidth', 'height', 'lines', 'variant', 'width'],
  standalone: true
})
export class AwcSkeleton {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcSkeleton extends Components.AwcSkeleton {}


@ProxyCmp({
  ssrAttributes: {"awcManagedValue":false,"sliderAriaLabel":"aria-label","ariaLabelStart":"label-start","ariaLabelEnd":"label-end"},
  defineCustomElementFn: defineAwcSlider,
  inputs: ['ariaLabelEnd', 'ariaLabelStart', 'awcManagedValue', 'controlled', 'density', 'disabled', 'fullHeight', 'icon', 'insetIcon', 'labeled', 'max', 'min', 'name', 'nameEnd', 'nameStart', 'orientation', 'range', 'size', 'sliderAriaLabel', 'step', 'stops', 'value', 'valueEnd', 'valueEndText', 'valueIndicator', 'valueStart', 'valueStartText', 'valueText', 'variant']
})
@Component({
  selector: 'awc-slider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['ariaLabelEnd', 'ariaLabelStart', 'awcManagedValue', 'controlled', 'density', 'disabled', 'fullHeight', 'icon', 'insetIcon', 'labeled', 'max', 'min', 'name', 'nameEnd', 'nameStart', 'orientation', 'range', 'size', 'sliderAriaLabel', 'step', 'stops', 'value', 'valueEnd', 'valueEndText', 'valueIndicator', 'valueStart', 'valueStartText', 'valueText', 'variant'],
  standalone: true
})
export class AwcSlider {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdInput', 'mdChange', 'mdFocus', 'mdBlur', 'mdDragStart', 'mdDragEnd']);
  }
}


import type { MdSliderValueDetail as IAwcSliderMdSliderValueDetail } from '@awc-ui/core/dist/components';
import type { MdSliderThumbDetail as IAwcSliderMdSliderThumbDetail } from '@awc-ui/core/dist/components';
import type { MdSliderDragDetail as IAwcSliderMdSliderDragDetail } from '@awc-ui/core/dist/components';

export declare interface AwcSlider extends Components.AwcSlider {
  /**
   * Fires continuously while the user drags or presses arrow keys.
   */
  mdInput: EventEmitter<CustomEvent<IAwcSliderMdSliderValueDetail>>;
  /**
   * Fires once when the user commits a value (pointer up, keyboard release, change event).
   */
  mdChange: EventEmitter<CustomEvent<IAwcSliderMdSliderValueDetail>>;
  /**
   * Fires when a slider thumb receives focus.
   */
  mdFocus: EventEmitter<CustomEvent<IAwcSliderMdSliderThumbDetail>>;
  /**
   * Fires when a slider thumb loses focus.
   */
  mdBlur: EventEmitter<CustomEvent<IAwcSliderMdSliderThumbDetail>>;
  /**
   * Fires when a drag/keyboard interaction begins.
   */
  mdDragStart: EventEmitter<CustomEvent<IAwcSliderMdSliderDragDetail>>;
  /**
   * Fires when a drag/keyboard interaction ends.
   */
  mdDragEnd: EventEmitter<CustomEvent<IAwcSliderMdSliderDragDetail>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcSnackbar,
  inputs: ['action', 'autoHide', 'autoHideDuration', 'closeable', 'density', 'dismissLabel', 'message', 'open', 'politeness', 'position', 'stacked'],
  methods: ['show', 'whenClosed', 'hide']
})
@Component({
  selector: 'awc-snackbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['action', 'autoHide', 'autoHideDuration', 'closeable', 'density', 'dismissLabel', 'message', 'open', 'politeness', 'position', 'stacked'],
  standalone: true
})
export class AwcSnackbar {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdOpen', 'mdClose', 'mdAction']);
  }
}


export declare interface AwcSnackbar extends Components.AwcSnackbar {
  /**
   * Emits when the snackbar becomes visible
   */
  mdOpen: EventEmitter<CustomEvent<void>>;
  /**
   * Emits when the snackbar is dismissed, with reason
   */
  mdClose: EventEmitter<CustomEvent<{ reason: 'auto' | 'action' | 'close' }>>;
  /**
   * Emits when the action button is clicked
   */
  mdAction: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  ssrAttributes: {"data":false,"labels":false,"referenceAreas":false,"valueFormatter":false,"heightProp":"height"},
  defineCustomElementFn: defineAwcSparkline,
  inputs: ['barWidth', 'color', 'cornerRadius', 'curve', 'data', 'heightProp', 'labels', 'lineWidth', 'markSize', 'max', 'min', 'noAnimation', 'referenceAreas', 'showMarks', 'showTooltip', 'valueFormatter', 'variant'],
  methods: ['refreshTheme', 'resize', 'getInstance']
})
@Component({
  selector: 'awc-sparkline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['barWidth', 'color', 'cornerRadius', 'curve', 'data', 'heightProp', 'labels', 'lineWidth', 'markSize', 'max', 'min', 'noAnimation', 'referenceAreas', 'showMarks', 'showTooltip', 'valueFormatter', 'variant'],
  standalone: true
})
export class AwcSparkline {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdSparkClick', 'mdReady']);
  }
}


export declare interface AwcSparkline extends Components.AwcSparkline {

  mdSparkClick: EventEmitter<CustomEvent<{ dataIndex: number; value: number | null }>>;

  mdReady: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcSparklinePoint,
  inputs: ['label', 'value']
})
@Component({
  selector: 'awc-sparkline-point',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['label', 'value'],
  standalone: true
})
export class AwcSparklinePoint {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcSparklinePoint extends Components.AwcSparklinePoint {}


@ProxyCmp({
  defineCustomElementFn: defineAwcSplitButton,
  inputs: ['controls', 'density', 'disabled', 'fullWidth', 'haspopup', 'icon', 'label', 'menuLabel', 'ripple', 'size', 'softDisabled', 'trailingChecked', 'trailingIcon', 'variant']
})
@Component({
  selector: 'awc-split-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['controls', 'density', 'disabled', 'fullWidth', 'haspopup', 'icon', 'label', 'menuLabel', 'ripple', 'size', 'softDisabled', 'trailingChecked', 'trailingIcon', 'variant'],
  standalone: true
})
export class AwcSplitButton {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdLeadingClick', 'mdTrailingClick']);
  }
}


export declare interface AwcSplitButton extends Components.AwcSplitButton {
  /**
   * Fired when the leading button is activated
   */
  mdLeadingClick: EventEmitter<CustomEvent<void>>;
  /**
   * Fired when the trailing button is toggled
   */
  mdTrailingClick: EventEmitter<CustomEvent<{ checked: boolean }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcStatusDot,
  inputs: ['density', 'inline', 'label', 'live', 'shape', 'size', 'state']
})
@Component({
  selector: 'awc-status-dot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'inline', 'label', 'live', 'shape', 'size', 'state'],
  standalone: true
})
export class AwcStatusDot {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcStatusDot extends Components.AwcStatusDot {}


@ProxyCmp({
  defineCustomElementFn: defineAwcStep,
  inputs: ['accessibleName', 'active', 'completed', 'completedIcon', 'density', 'description', 'disabled', 'editable', 'error', 'errorIcon', 'errorText', 'hideActions', 'icon', 'label', 'optional', 'value']
})
@Component({
  selector: 'awc-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['accessibleName', 'active', 'completed', 'completedIcon', 'density', 'description', 'disabled', 'editable', 'error', 'errorIcon', 'errorText', 'hideActions', 'icon', 'label', 'optional', 'value'],
  standalone: true
})
export class AwcStep {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdStepClick', 'mdStepNext', 'mdStepBack']);
  }
}


export declare interface AwcStep extends Components.AwcStep {
  /**
   * Bubbled to the parent stepper, which decides whether the move is allowed.
Internal coordination event — consumed (and stopped) by `awc-stepper`.
   */
  mdStepClick: EventEmitter<CustomEvent<{ index: number }>>;
  /**
   * Continue pressed in this step's content panel. Consumed by `awc-stepper`.
   */
  mdStepNext: EventEmitter<CustomEvent<{ index: number }>>;
  /**
   * Back pressed in this step's content panel. Consumed by `awc-stepper`.
   */
  mdStepBack: EventEmitter<CustomEvent<{ index: number }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcStepper,
  inputs: ['active', 'activeKey', 'autoComplete', 'backLabel', 'completedWord', 'currentWord', 'density', 'errorWord', 'finishLabel', 'indicator', 'label', 'lazy', 'loading', 'mode', 'nav', 'nextDisabled', 'nextLabel', 'ofWord', 'optionalWord', 'orientation', 'readonly', 'stepWord', 'variant'],
  methods: ['next', 'prev', 'goTo', 'reset']
})
@Component({
  selector: 'awc-stepper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['active', 'activeKey', 'autoComplete', 'backLabel', 'completedWord', 'currentWord', 'density', 'errorWord', 'finishLabel', 'indicator', 'label', 'lazy', 'loading', 'mode', 'nav', 'nextDisabled', 'nextLabel', 'ofWord', 'optionalWord', 'orientation', 'readonly', 'stepWord', 'variant'],
  standalone: true
})
export class AwcStepper {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdBeforeChange', 'mdStepChange', 'mdComplete']);
  }
}


export declare interface AwcStepper extends Components.AwcStepper {
  /**
   * Fires BEFORE a user-driven step change commits (step click, built-in nav, or
`next()`/`prev()`/`goTo()`). Cancelable: call `event.preventDefault()` to
veto the transition (e.g. block Continue until the current step validates).
`detail.index` is the requested step, `detail.previous` the current one.
Does not fire for a direct `active` property assignment — set `active`
yourself to commit authoritatively (e.g. after async validation).
   */
  mdBeforeChange: EventEmitter<CustomEvent<{ index: number; previous: number }>>;
  /**
   * Active step changed (after it commits).
   */
  mdStepChange: EventEmitter<CustomEvent<{ index: number; previous: number }>>;
  /**
   * Continue pressed on the last step (the flow is finished).
   */
  mdComplete: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcSubMenuItem,
  inputs: ['badge', 'closeDelay', 'density', 'disabled', 'divider', 'gap', 'headline', 'openDelay', 'supportingText'],
  methods: ['collapse']
})
@Component({
  selector: 'awc-sub-menu-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['badge', 'closeDelay', 'density', 'disabled', 'divider', 'gap', 'headline', 'openDelay', 'supportingText'],
  standalone: true
})
export class AwcSubMenuItem {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdClick']);
  }
}


export declare interface AwcSubMenuItem extends Components.AwcSubMenuItem {
  /**
   * Fires when the item row itself is clicked (not the submenu).
   */
  mdClick: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcSwitch,
  inputs: ['density', 'disabled', 'icons', 'name', 'required', 'selected', 'selectedIcon', 'showOnlySelectedIcon', 'softDisabled', 'unselectedIcon', 'value', 'valueMissingLabel'],
  methods: ['setFocus', 'getValidity', 'checkValidity', 'reportValidity', 'setCustomValidity']
})
@Component({
  selector: 'awc-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['density', 'disabled', 'icons', 'name', 'required', 'selected', 'selectedIcon', 'showOnlySelectedIcon', 'softDisabled', 'unselectedIcon', 'value', 'valueMissingLabel'],
  standalone: true
})
export class AwcSwitch {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdInput', 'mdChange', 'mdValidityChange']);
  }
}


export declare interface AwcSwitch extends Components.AwcSwitch {
  /**
   * Fires **before** the state changes. Call `event.preventDefault()` to
block the internal toggle and manage state externally (controlled mode).

```ts
switch.addEventListener('mdInput', (e) => {
  e.preventDefault();          // prevent internal toggle
  myState.value = e.detail.selected; // update your own state
});
```
   */
  mdInput: EventEmitter<CustomEvent<{ selected: boolean }>>;
  /**
   * Fires **after** the internal state has committed. Use for side effects
like saving preferences, analytics, or syncing with other components.
Not cancelable — the toggle has already happened.

```ts
switch.addEventListener('mdChange', (e) => {
  console.log('Switch is now', e.detail.selected ? 'ON' : 'OFF');
});
```
   */
  mdChange: EventEmitter<CustomEvent<{ selected: boolean }>>;
  /**
   * Fires when this control's validity CHANGES — never on every keystroke, and
never for a re-publish that lands on the same state.

`composed: false` is deliberate. Composites like awc-select embed an
awc-text-field, and a composed event escapes that inner shadow root, so a
listener on awc-select would receive the inner field's event as well as the
host's — two events, different payloads, for one logical control. Keeping
it uncomposed means each component reports only for itself, while
`bubbles: true` still lets a <form> or app root hear every control.
   */
  mdValidityChange: EventEmitter<CustomEvent<{ valid: boolean; validationMessage: string; flags: Record<string, boolean>; }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcTab,
  inputs: ['active', 'badge', 'controls', 'density', 'disabled', 'icon', 'inlineIcon', 'label', 'variant']
})
@Component({
  selector: 'awc-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['active', 'badge', 'controls', 'density', 'disabled', 'icon', 'inlineIcon', 'label', 'variant'],
  standalone: true
})
export class AwcTab {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdTabClick']);
  }
}


export declare interface AwcTab extends Components.AwcTab {
  /**
   * Emits when the tab is activated by click or keyboard
   */
  mdTabClick: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcTabPanel,
  inputs: ['active']
})
@Component({
  selector: 'awc-tab-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['active'],
  standalone: true
})
export class AwcTabPanel {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcTabPanel extends Components.AwcTabPanel {}


@ProxyCmp({
  defineCustomElementFn: defineAwcTabPanels,
  inputs: ['for', 'sizing']
})
@Component({
  selector: 'awc-tab-panels',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['for', 'sizing'],
  standalone: true
})
export class AwcTabPanels {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcTabPanels extends Components.AwcTabPanels {}


@ProxyCmp({
  defineCustomElementFn: defineAwcTable,
  inputs: ['caption', 'columnTemplate', 'columns', 'density', 'empty', 'frozenHeader', 'hoverable', 'keepHeight', 'label', 'loading', 'loadingMode', 'loadingRows', 'minWidth', 'motion', 'noDividers', 'pinIcon', 'pinMode', 'rowCount', 'rowOffset', 'scrollbar', 'selection', 'sortBy', 'sortOrder', 'stickyFooter', 'stickyHeader', 'striped', 'summary'],
  methods: ['getSelection', 'selectAll', 'deselectAll', 'toggleSelectAll', 'setSort', 'pinColumn', 'setColumnVisibility', 'animateNextChange']
})
@Component({
  selector: 'awc-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['caption', 'columnTemplate', 'columns', 'density', 'empty', 'frozenHeader', 'hoverable', 'keepHeight', 'label', 'loading', 'loadingMode', 'loadingRows', 'minWidth', 'motion', 'noDividers', 'pinIcon', 'pinMode', 'rowCount', 'rowOffset', 'scrollbar', 'selection', 'sortBy', 'sortOrder', 'stickyFooter', 'stickyHeader', 'striped', 'summary'],
  standalone: true
})
export class AwcTable {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdSortChange', 'mdSelectionChange', 'mdPinChange', 'mdColumnVisibilityChange', 'mdScroll']);
  }
}


import type { MdTableSortState as IAwcTableMdTableSortState } from '@awc-ui/core/dist/components';
import type { MdTableSelectionState as IAwcTableMdTableSelectionState } from '@awc-ui/core/dist/components';

export declare interface AwcTable extends Components.AwcTable {
  /**
   * Emitted when sort changes (after a `awc-table-sort-label` is clicked).
   */
  mdSortChange: EventEmitter<CustomEvent<IAwcTableMdTableSortState>>;
  /**
   * Emitted whenever the row selection state changes.
   */
  mdSelectionChange: EventEmitter<CustomEvent<IAwcTableMdTableSelectionState>>;
  /**
   * Emits when a column is pinned/unpinned via `pinColumn`.
   */
  mdPinChange: EventEmitter<CustomEvent<{ column: number; side: 'start' | 'end' | null }>>;
  /**
   * Emits when a column is hidden/shown via `setColumnVisibility`.
   */
  mdColumnVisibilityChange: EventEmitter<CustomEvent<{ column: number; visible: boolean; hidden: number[] }>>;
  /**
   * rAF-throttled scroll position of the frozen body scroller.
   */
  mdScroll: EventEmitter<CustomEvent<{ scrollLeft: number; scrollTop: number }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcTableBody
})
@Component({
  selector: 'awc-table-body',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: [],
  standalone: true
})
export class AwcTableBody {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcTableBody extends Components.AwcTableBody {}


@ProxyCmp({
  ssrAttributes: {"colSpan":"colspan","rowSpan":"rowspan"},
  defineCustomElementFn: defineAwcTableCell,
  inputs: ['align', 'colSpan', 'density', 'ellipsis', 'head', 'noPinIndicator', 'numeric', 'padding', 'pinIcon', 'rowSpan', 'scope', 'sticky', 'variant']
})
@Component({
  selector: 'awc-table-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['align', 'colSpan', 'density', 'ellipsis', 'head', 'noPinIndicator', 'numeric', 'padding', 'pinIcon', 'rowSpan', 'scope', 'sticky', 'variant'],
  standalone: true
})
export class AwcTableCell {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcTableCell extends Components.AwcTableCell {}


@ProxyCmp({
  defineCustomElementFn: defineAwcTableContainer,
  inputs: ['elevation', 'maxHeight', 'minHeight', 'shape', 'variant', 'vibrant']
})
@Component({
  selector: 'awc-table-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['elevation', 'maxHeight', 'minHeight', 'shape', 'variant', 'vibrant'],
  standalone: true
})
export class AwcTableContainer {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcTableContainer extends Components.AwcTableContainer {}


@ProxyCmp({
  defineCustomElementFn: defineAwcTableExpandToggle,
  inputs: ['buttonLabel', 'icon']
})
@Component({
  selector: 'awc-table-expand-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['buttonLabel', 'icon'],
  standalone: true
})
export class AwcTableExpandToggle {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcTableExpandToggle extends Components.AwcTableExpandToggle {}


@ProxyCmp({
  defineCustomElementFn: defineAwcTableFoot
})
@Component({
  selector: 'awc-table-foot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: [],
  standalone: true
})
export class AwcTableFoot {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcTableFoot extends Components.AwcTableFoot {}


@ProxyCmp({
  defineCustomElementFn: defineAwcTableHead
})
@Component({
  selector: 'awc-table-head',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: [],
  standalone: true
})
export class AwcTableHead {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcTableHead extends Components.AwcTableHead {}


@ProxyCmp({
  defineCustomElementFn: defineAwcTablePagination,
  inputs: ['compact', 'count', 'density', 'disabled', 'labelAll', 'labelDisplayedRows', 'labelFirstPage', 'labelLastPage', 'labelNextPage', 'labelPreviousPage', 'labelRowsPerPage', 'page', 'rowsPerPage', 'rowsPerPageOptions', 'showFirstLast'],
  methods: ['goToPage', 'setRowsPerPage']
})
@Component({
  selector: 'awc-table-pagination',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['compact', 'count', 'density', 'disabled', 'labelAll', 'labelDisplayedRows', 'labelFirstPage', 'labelLastPage', 'labelNextPage', 'labelPreviousPage', 'labelRowsPerPage', 'page', 'rowsPerPage', 'rowsPerPageOptions', 'showFirstLast'],
  standalone: true
})
export class AwcTablePagination {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdPageChange', 'mdRowsPerPageChange']);
  }
}


export declare interface AwcTablePagination extends Components.AwcTablePagination {
  /**
   * Fired when the user changes the page.
   */
  mdPageChange: EventEmitter<CustomEvent<{ page: number }>>;
  /**
   * Fired when the user changes rows-per-page.
   */
  mdRowsPerPageChange: EventEmitter<CustomEvent<{ rowsPerPage: number }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcTableRow,
  inputs: ['clickable', 'disabled', 'expandable', 'expanded', 'highlight', 'rowgroup', 'selectable', 'selected', 'value'],
  methods: ['toggle']
})
@Component({
  selector: 'awc-table-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['clickable', 'disabled', 'expandable', 'expanded', 'highlight', 'rowgroup', 'selectable', 'selected', 'value'],
  standalone: true
})
export class AwcTableRow {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdRowClick', 'mdRowSelectionChange', 'mdRowExpandedChange']);
  }
}


export declare interface AwcTableRow extends Components.AwcTableRow {
  /**
   * Fired when the user clicks (or Enter/Space-activates) the row.
   */
  mdRowClick: EventEmitter<CustomEvent<{ value: string; row: HTMLElement }>>;
  /**
   * Fired when the `selected` state changes (used by `<awc-table>` for
selection coordination).
   */
  mdRowSelectionChange: EventEmitter<CustomEvent<{ selected: boolean; value: string }>>;
  /**
   * Fired when the row's expanded state changes.
   */
  mdRowExpandedChange: EventEmitter<CustomEvent<{ expanded: boolean }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcTableSortLabel,
  inputs: ['active', 'column', 'defaultOrder', 'density', 'disabled', 'icon', 'iconPosition', 'inactiveIcon', 'order', 'sortedAscendingLabel', 'sortedDescendingLabel']
})
@Component({
  selector: 'awc-table-sort-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['active', 'column', 'defaultOrder', 'density', 'disabled', 'icon', 'iconPosition', 'inactiveIcon', 'order', 'sortedAscendingLabel', 'sortedDescendingLabel'],
  standalone: true
})
export class AwcTableSortLabel {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdSortRequest']);
  }
}


export declare interface AwcTableSortLabel extends Components.AwcTableSortLabel {
  /**
   * Fired when the user requests to sort by this column.
   */
  mdSortRequest: EventEmitter<CustomEvent<{ column: string; defaultOrder: 'asc' | 'desc' }>>;
}


@ProxyCmp({
  defineCustomElementFn: defineAwcTableToolbar,
  inputs: ['autoBind', 'compact', 'density', 'headline', 'labelSelected', 'numSelected', 'supportingText']
})
@Component({
  selector: 'awc-table-toolbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['autoBind', 'compact', 'density', 'headline', 'labelSelected', 'numSelected', 'supportingText'],
  standalone: true
})
export class AwcTableToolbar {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcTableToolbar extends Components.AwcTableToolbar {}


@ProxyCmp({
  ssrAttributes: {"ariaLabelProp":"aria-label"},
  defineCustomElementFn: defineAwcTabs,
  inputs: ['activeTabIndex', 'ariaLabelProp', 'divider', 'tabWidth', 'variant', 'width'],
  methods: ['selectTab']
})
@Component({
  selector: 'awc-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['activeTabIndex', 'ariaLabelProp', 'divider', 'tabWidth', 'variant', 'width'],
  standalone: true
})
export class AwcTabs {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdTabChange']);
  }
}


export declare interface AwcTabs extends Components.AwcTabs {
  /**
   * Emits when the active tab changes
   */
  mdTabChange: EventEmitter<CustomEvent<{ index: number; previousIndex: number }>>;
}


@ProxyCmp({
  ssrAttributes: {"inputMode":"inputmode","enterKeyHint":"enterkeyhint","autoCapitalize":"autocapitalize","readOnly":"readonly","formatter":false,"parser":false},
  defineCustomElementFn: defineAwcTextField,
  inputs: ['appearFocused', 'autoCapitalize', 'autocomplete', 'chipsWrap', 'clearable', 'debounce', 'density', 'disabled', 'enterKeyHint', 'error', 'errorText', 'focusBorderWidth', 'formatOn', 'formatter', 'hidePasswordLabel', 'inputAriaAutocomplete', 'inputExpanded', 'inputMode', 'inputRole', 'label', 'max', 'maxLength', 'min', 'minLength', 'multiline', 'name', 'parser', 'passwordToggle', 'pattern', 'placeholder', 'prefixText', 'readOnly', 'required', 'reserveSupportingSpace', 'restrict', 'rows', 'showPasswordLabel', 'speechLang', 'speechToText', 'spellcheck', 'step', 'suffixText', 'supportingText', 'throttle', 'type', 'value', 'variant'],
  methods: ['setFocus', 'select', 'getInputElement', 'getValidity', 'setCustomValidity', 'checkValidity', 'reportValidity']
})
@Component({
  selector: 'awc-text-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['appearFocused', 'autoCapitalize', 'autocomplete', 'chipsWrap', 'clearable', 'debounce', 'density', 'disabled', 'enterKeyHint', 'error', 'errorText', 'focusBorderWidth', 'formatOn', 'formatter', 'hidePasswordLabel', 'inputAriaAutocomplete', 'inputExpanded', 'inputMode', 'inputRole', 'label', 'max', 'maxLength', 'min', 'minLength', 'multiline', 'name', 'parser', 'passwordToggle', 'pattern', 'placeholder', 'prefixText', 'readOnly', 'required', 'reserveSupportingSpace', 'restrict', 'rows', 'showPasswordLabel', 'speechLang', 'speechToText', 'spellcheck', 'step', 'suffixText', 'supportingText', 'throttle', 'type', 'value', 'variant'],
  standalone: true
})
export class AwcTextField {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdInput', 'mdChange', 'mdSearch', 'mdClear', 'mdPasswordToggle', 'mdSpeechResult', 'mdValidityChange']);
  }
}


export declare interface AwcTextField extends Components.AwcTextField {

  mdInput: EventEmitter<CustomEvent<string>>;

  mdChange: EventEmitter<CustomEvent<string>>;
  /**
   * Emitted with debounce/throttle control. Useful for search-as-you-type, API calls, or filtering.
   */
  mdSearch: EventEmitter<CustomEvent<string>>;

  mdClear: EventEmitter<CustomEvent<void>>;

  mdPasswordToggle: EventEmitter<CustomEvent<{ visible: boolean }>>;

  mdSpeechResult: EventEmitter<CustomEvent<{ transcript: string; listening: boolean }>>;
  /**
   * Fires when this control's validity CHANGES — never on every keystroke, and
never for a re-publish that lands on the same state.

`composed: false` is deliberate. Composites like awc-select embed an
awc-text-field, and a composed event escapes that inner shadow root, so a
listener on awc-select would receive the inner field's event as well as the
host's — two events, different payloads, for one logical control. Keeping
it uncomposed means each component reports only for itself, while
`bubbles: true` still lets a <form> or app root hear every control.
   */
  mdValidityChange: EventEmitter<CustomEvent<{ valid: boolean; validationMessage: string; flags: Record<string, boolean>; }>>;
}


@ProxyCmp({
  ssrAttributes: {"awcManagedValue":false},
  defineCustomElementFn: defineAwcTimePicker,
  inputs: ['amLabel', 'awcManagedValue', 'cancelLabel', 'density', 'disabled', 'error', 'errorText', 'format', 'headline', 'headlineDialLabel', 'headlineInputLabel', 'hideTrigger', 'hourLabel', 'label', 'max', 'min', 'minuteLabel', 'minuteStep', 'name', 'okLabel', 'open', 'orientation', 'periodLabel', 'periodLayout', 'pmLabel', 'rangeOutsideLabel', 'rangeOverflowLabel', 'rangeUnderflowLabel', 'required', 'reserveSupportingSpace', 'responsive', 'supportingText', 'toggleDialLabel', 'toggleInputLabel', 'value', 'valueMissingLabel', 'variant'],
  methods: ['show', 'hide', 'checkValidity', 'reportValidity', 'getValidity']
})
@Component({
  selector: 'awc-time-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['amLabel', 'awcManagedValue', 'cancelLabel', 'density', 'disabled', 'error', 'errorText', 'format', 'headline', 'headlineDialLabel', 'headlineInputLabel', 'hideTrigger', 'hourLabel', 'label', 'max', 'min', 'minuteLabel', 'minuteStep', 'name', 'okLabel', 'open', 'orientation', 'periodLabel', 'periodLayout', 'pmLabel', 'rangeOutsideLabel', 'rangeOverflowLabel', 'rangeUnderflowLabel', 'required', 'reserveSupportingSpace', 'responsive', 'supportingText', 'toggleDialLabel', 'toggleInputLabel', 'value', 'valueMissingLabel', 'variant'],
  standalone: true
})
export class AwcTimePicker {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdChange', 'mdInput', 'mdOpen', 'mdClose', 'mdCancel', 'mdModeChange', 'mdValidityChange']);
  }
}


import type { MdTimePickerChangeDetail as IAwcTimePickerMdTimePickerChangeDetail } from '@awc-ui/core/dist/components';
import type { MdTimePickerModeChangeDetail as IAwcTimePickerMdTimePickerModeChangeDetail } from '@awc-ui/core/dist/components';

export declare interface AwcTimePicker extends Components.AwcTimePicker {
  /**
   * Emitted when the user confirms the chosen time (OK button, or
Enter inside the HH/MM fields while the buffers are valid).
This is the canonical "the user has committed a value" event —
use it for form integration, persistence, and analytics.

The detail bundle includes both the human-friendly `value` and
three industry-standard ISO / Date representations so
downstream code never has to re-format the time itself.
   */
  mdChange: EventEmitter<CustomEvent<IAwcTimePickerMdTimePickerChangeDetail>>;
  /**
   * Emitted on every intermediate change while the dialog is
open — dial drag, dial-mode keyboard typing, AM/PM toggle,
and input-variant keystrokes that produce a valid HH:MM.

Mirrors the HTML `input` event semantics ("fires for every
user-driven mutation") and matches the pattern used by
`awc-date-picker` / `awc-text-field`. Use `mdInput` for live
previews and `mdChange` for the final commit. The detail
shape is identical to `mdChange` so a previewer can read the
same fields regardless of which event arrived.
   */
  mdInput: EventEmitter<CustomEvent<IAwcTimePickerMdTimePickerChangeDetail>>;
  /**
   * Emitted when the picker opens.
   */
  mdOpen: EventEmitter<CustomEvent<void>>;
  /**
   * Emitted when the picker closes (whether confirmed, cancelled, or dismissed).
   */
  mdClose: EventEmitter<CustomEvent<void>>;
  /**
   * Emitted when the picker is cancelled or dismissed without committing.
   */
  mdCancel: EventEmitter<CustomEvent<void>>;
  /**
   * Emitted when the user switches between the dial and input
variants via the dialog's keyboard / clock toggle. Lets
analytics or sibling UI react to the variant change (e.g.
announce the new mode to screen readers, or resize a hosting
dialog wrapper).
   */
  mdModeChange: EventEmitter<CustomEvent<IAwcTimePickerMdTimePickerModeChangeDetail>>;
  /**
   * Fires when this control's validity CHANGES — never on every keystroke, and
never for a re-publish that lands on the same state.

`composed: false` is deliberate. Composites like awc-select embed an
awc-text-field, and a composed event escapes that inner shadow root, so a
listener on awc-select would receive the inner field's event as well as the
host's — two events, different payloads, for one logical control. Keeping
it uncomposed means each component reports only for itself, while
`bubbles: true` still lets a <form> or app root hear every control.
   */
  mdValidityChange: EventEmitter<CustomEvent<{ valid: boolean; validationMessage: string; flags: Record<string, boolean>; }>>;
}


@ProxyCmp({
  ssrAttributes: {"ariaLabelProp":"aria-label"},
  defineCustomElementFn: defineAwcToolbar,
  inputs: ['alignment', 'ariaLabelProp', 'ariaLabelledby', 'color', 'containerSemantics', 'density', 'layout', 'variant'],
  methods: ['setFocus']
})
@Component({
  selector: 'awc-toolbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['alignment', 'ariaLabelProp', 'ariaLabelledby', 'color', 'containerSemantics', 'density', 'layout', 'variant'],
  standalone: true
})
export class AwcToolbar {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
  }
}


export declare interface AwcToolbar extends Components.AwcToolbar {}


@ProxyCmp({
  defineCustomElementFn: defineAwcTooltip,
  inputs: ['anchor', 'autoPosition', 'crossOffset', 'density', 'disabled', 'hideDelay', 'offset', 'open', 'position', 'showDelay', 'subhead', 'text', 'variant'],
  methods: ['show', 'hide']
})
@Component({
  selector: 'awc-tooltip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['anchor', 'autoPosition', 'crossOffset', 'density', 'disabled', 'hideDelay', 'offset', 'open', 'position', 'showDelay', 'subhead', 'text', 'variant'],
  standalone: true
})
export class AwcTooltip {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdOpen', 'mdClose']);
  }
}


export declare interface AwcTooltip extends Components.AwcTooltip {
  /**
   * Emits when the tooltip becomes visible. `bubbles:false` + `composed:false` keep it
from crossing the shadow boundary and retargeting onto an embedding host (the repo's
documented composed-event-leak class — see awc-date-picker's swallow guards).
   */
  mdOpen: EventEmitter<CustomEvent<void>>;
  /**
   * Emits when the tooltip is dismissed (does not bubble or cross shadow boundaries).
   */
  mdClose: EventEmitter<CustomEvent<void>>;
}


@ProxyCmp({
  ssrAttributes: {"items":["items","json"],"value":false},
  defineCustomElementFn: defineAwcTransferList,
  inputs: ['countTemplate', 'density', 'disabled', 'emptyIcon', 'emptyText', 'items', 'moveAllLeftIcon', 'moveAllLeftLabel', 'moveAllRightIcon', 'moveAllRightLabel', 'moveLeftIcon', 'moveLeftLabel', 'moveRightIcon', 'moveRightLabel', 'searchIcon', 'searchable', 'showSelectAll', 'singleStepOnly', 'sourceSearchPlaceholder', 'sourceTitle', 'targetSearchPlaceholder', 'targetTitle', 'value'],
  methods: ['moveSelectedRight', 'moveSelectedLeft']
})
@Component({
  selector: 'awc-transfer-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content></ng-content>',
  // eslint-disable-next-line @angular-eslint/no-inputs-metadata-property
  inputs: ['countTemplate', 'density', 'disabled', 'emptyIcon', 'emptyText', 'items', 'moveAllLeftIcon', 'moveAllLeftLabel', 'moveAllRightIcon', 'moveAllRightLabel', 'moveLeftIcon', 'moveLeftLabel', 'moveRightIcon', 'moveRightLabel', 'searchIcon', 'searchable', 'showSelectAll', 'singleStepOnly', 'sourceSearchPlaceholder', 'sourceTitle', 'targetSearchPlaceholder', 'targetTitle', 'value'],
  standalone: true
})
export class AwcTransferList {
  protected el: HTMLElement;
  constructor(c: ChangeDetectorRef, r: ElementRef, protected z: NgZone) {
    c.detach();
    this.el = r.nativeElement;
    initializeSsrInputs(this);
    proxyOutputs(this, this.el, ['mdChange', 'mdMove']);
  }
}


export declare interface AwcTransferList extends Components.AwcTransferList {
  /**
   * Fires on every change to the target value.
   */
  mdChange: EventEmitter<CustomEvent<string[]>>;
  /**
   * Fires after items are moved. detail describes the operation.
   */
  mdMove: EventEmitter<CustomEvent<{ direction: 'left' | 'right'; moved: string[]; target: string[]; }>>;
}


