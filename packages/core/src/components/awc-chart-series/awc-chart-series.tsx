import { AttrDeserialize, Component, Element, Prop, Watch } from '@stencil/core';
import type { MdChartColorRole, MdChartCurve, MdChartDatum, MdChartLineStyle, MdChartRangeDatum, MdChartSymbol } from '../../utils/charts';
import { CHART_SERIES_CHANGE, readSeriesField } from '../../utils/charts/series-elements';

/**
 * Declarative series data for awc-line-chart, awc-area-chart and awc-bar-chart.
 * Direct, unslotted children replace the parent's series array in DOM order.
 * This is a nonvisual descriptor; assign arrays and maps as JavaScript properties.
 */
@Component({ tag: 'awc-chart-series', styleUrl: 'awc-chart-series.css', shadow: true })
export class MdChartSeries {
  @Element() el!: HTMLElement;

  /** Series name in legends/tooltips, separate from the parent chart's title. */
  @Prop() label?: string;
  /** Y values (number/null); awc-line-chart also accepts {x,y} points and [x,y] tuples. Reassign to update. */
  @Prop() data: MdChartDatum[] = [];
  /** Draw the series outline; unset inherits the parent chart default. */
  @Prop() stroke?: boolean;
  /** Fill the series area; unset inherits the parent chart default. */
  @Prop() fill?: boolean;
  /** Low/high range samples. Assign as a property and reassign to update. */
  @Prop() range?: MdChartRangeDatum[];
  /** MD color role or CSS color for this series. */
  @Prop() color?: MdChartColorRole | string;
  /** Stack group key, separate from the parent chart's stacking strategy. */
  @Prop() stack?: string;
  /** Per-series curve interpolation. */
  @Prop() curve?: MdChartCurve;
  /** Per-series stroke dash style. */
  @Prop() dash?: MdChartLineStyle;
  /** Series visibility override. Standard DOM hidden does not hide a series. */
  @Prop({ attribute: 'series-hidden' }) seriesHidden?: boolean;
  /** Connect across null samples. */
  @Prop({ attribute: 'connect-nulls' }) connectNulls?: boolean;
  /** Show data-point markers. */
  @Prop({ attribute: 'show-marks' }) showMarks?: boolean;
  /** Marker symbol or custom path. */
  @Prop() symbol?: MdChartSymbol | (string & {});
  /** Marker symbols indexed by data position. Assign as a property. */
  @Prop({ attribute: 'point-symbols' }) pointSymbols?: Record<number, MdChartSymbol | string>;
  /** Colors indexed by data position. Assign as a property. */
  @Prop({ attribute: 'point-colors' }) pointColors?: Record<number, MdChartColorRole | string>;
  /** Bar width ratios indexed by data position. Assign as a property. */
  @Prop({ attribute: 'point-widths' }) pointWidths?: Record<number, number>;
  /** Overlay bars instead of reserving a group position. */
  @Prop() overlay?: boolean;
  /** Relative bar width for this series. */
  @Prop({ attribute: 'width-ratio' }) widthRatio?: number;
  /** Stable series identity in events and legend state. Standard DOM id is unrelated. */
  @Prop({ attribute: 'series-id' }) seriesId?: string;
  /** Index of the y-axis used by this series. */
  @Prop({ attribute: 'y-axis-index' }) yAxisIndex?: number;
  /** Data index after which the line is dashed. */
  @Prop({ attribute: 'dash-after' }) dashAfter?: number;
  /** Hollow point markers. */
  @Prop() hollow?: boolean;
  /** Stroke width in CSS pixels. */
  @Prop({ attribute: 'line-width' }) lineWidth?: number;
  /** Marker radius in CSS pixels. */
  @Prop({ attribute: 'mark-size' }) markSize?: number;

  // Pure: the hydrate runtime calls deserializers before constructing an instance.
  @AttrDeserialize('data') @AttrDeserialize('range') @AttrDeserialize('pointSymbols')
  @AttrDeserialize('pointColors') @AttrDeserialize('pointWidths')
  deserializeStructuredProp(value?: unknown, prop = ''): unknown {
    const parsed = value == null ? undefined : readSeriesField(prop, value);
    return parsed === undefined && prop === 'data' ? [] : parsed;
  }

  componentDidLoad() { this.notifyChange(); }

  @Watch('label') @Watch('data') @Watch('stroke') @Watch('fill') @Watch('range')
  @Watch('color') @Watch('stack') @Watch('curve') @Watch('dash') @Watch('seriesHidden')
  @Watch('connectNulls') @Watch('showMarks') @Watch('symbol') @Watch('pointSymbols')
  @Watch('pointColors') @Watch('pointWidths') @Watch('overlay') @Watch('widthRatio')
  @Watch('seriesId') @Watch('yAxisIndex') @Watch('dashAfter') @Watch('hollow')
  @Watch('lineWidth') @Watch('markSize')
  notifyChange() {
    this.el.dispatchEvent(new CustomEvent(CHART_SERIES_CHANGE, { bubbles: true, composed: true }));
  }

  render() { return null; }
}
