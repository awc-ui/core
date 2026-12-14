import { Component, CUSTOM_ELEMENTS_SCHEMA, EventEmitter, Input, Output } from '@angular/core';
import { ShowcaseComponent } from '../lib/screen.base';

export interface ChartSeries {
  label: string;
  data?: (number | null)[];
  id?: string;
  /** Which entry of `yAxes` measures this series. Omit for the first axis. */
  yAxisIndex?: number;
}

/**
 * One wrapper for the plot types.
 *
 * `@switch` on the tag rather than four components: the charts take almost the
 * same props and would otherwise be four files that drift. `series`, the axes
 * and `valueFormatter` are PROPERTY bindings because they have no attribute
 * form; everything else is an attribute binding, which is the house rule — see
 * `element.md`. Build the property-bound objects with
 * `ShowcaseComponent.memo()` at the call site, or every change-detection pass
 * hands the chart a fresh reference and it redraws.
 *
 * `awc-pie-chart` TAKES `data`, NOT `series` — the one member of the family
 * with a different shape. The React build's overview hand-wires its donut for
 * the same reason (centre slot, `tableLabels`); a screen needing those should
 * hand-wire `awc-pie-chart` too rather than grow this wrapper.
 *
 * `label-plot` is defaulted here rather than at each call site. A chart's plot
 * is a focusable `role="application"` region whose accessible name comes from
 * that prop, and its default is an English sentence — so without this every
 * chart on the Romanian and Arabic pages names the region in English.
 * Defaulting it centrally means a chart cannot be added without it.
 */
@Component({
  selector: 'awc-chart',
  standalone: true,
  styles: ':host { display: contents; }',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    @switch (tag) {
      @case ('awc-line-chart') {
        <awc-line-chart
          [class]="chartClass"
          [series]="series"
          [xAxis]="xAxis"
          [yAxis]="yAxis"
          [yAxes]="yAxes"
          [valueFormatter]="valueFormatter"
          [attr.label]="label"
          [attr.subtitle]="subtitle"
          [attr.summary]="summary"
          [attr.label-plot]="t('banking.chart.plotHint')"
          [attr.height]="height"
          [attr.legend]="legend"
          [attr.curve]="curve"
          [attr.grid]="grid"
          [attr.animation]="animation"
          [attr.axis-ticks]="axisTicks ? '' : null"
          [attr.show-marks]="showMarks"
        ></awc-line-chart>
      }
      @case ('awc-area-chart') {
        <awc-area-chart
          [class]="chartClass"
          [series]="series"
          [xAxis]="xAxis"
          [yAxis]="yAxis"
          [yAxes]="yAxes"
          [valueFormatter]="valueFormatter"
          [attr.label]="label"
          [attr.subtitle]="subtitle"
          [attr.summary]="summary"
          [attr.label-plot]="t('banking.chart.plotHint')"
          [attr.height]="height"
          [attr.legend]="legend"
          [attr.curve]="curve"
          [attr.stack]="stack"
          [attr.animation]="animation"
          [attr.axis-ticks]="axisTicks ? '' : null"
        ></awc-area-chart>
      }
      @case ('awc-pie-chart') {
        <awc-pie-chart
          [class]="chartClass"
          [data]="data"
          [valueFormatter]="valueFormatter"
          [attr.label]="label"
          [attr.subtitle]="subtitle"
          [attr.summary]="summary"
          [attr.label-plot]="t('banking.chart.plotHint')"
          [attr.height]="height"
          [attr.legend]="legend"
          [attr.animation]="animation"
          [attr.inner-radius]="innerRadius"
          [attr.show-labels]="showLabels"
        >
          <!-- Forwarded so a donut can fill its center slot. -->
          <ng-content />
        </awc-pie-chart>
      }
      @default {
        <awc-bar-chart
          [class]="chartClass"
          [series]="series"
          [xAxis]="xAxis"
          [yAxis]="yAxis"
          [yAxes]="yAxes"
          [valueFormatter]="valueFormatter"
          (mdBarClick)="barClick.emit($any($event))"
          [attr.label]="label"
          [attr.subtitle]="subtitle"
          [attr.summary]="summary"
          [attr.label-plot]="t('banking.chart.plotHint')"
          [attr.height]="height"
          [attr.legend]="legend"
          [attr.layout]="layout"
          [attr.animation]="animation"
          [attr.clickable]="clickable ? '' : null"
          [attr.corner-radius]="cornerRadius"
          [attr.axis-ticks]="axisTicks ? '' : null"
        ></awc-bar-chart>
      }
    }
  `,
})
export class ChartComponent extends ShowcaseComponent {
  @Input() tag: 'awc-bar-chart' | 'awc-line-chart' | 'awc-area-chart' | 'awc-pie-chart' =
    'awc-bar-chart';
  @Input() series: ChartSeries[] = [];
  /** `awc-pie-chart` only — its slices, in place of `series`. */
  @Input() data?: Record<string, unknown>[];
  @Input() xAxis?: Record<string, unknown>;
  @Input() yAxis?: Record<string, unknown>;
  /** Multiple value axes. Supersedes `yAxis`; series pick one via `yAxisIndex`. */
  @Input() yAxes?: Record<string, unknown>[];
  @Input() valueFormatter?: (value: number | null) => string;

  @Input() label?: string;
  @Input() subtitle?: string;
  @Input() summary?: string;
  @Input() height?: string;
  @Input() legend?: string;
  @Input() curve?: string;
  @Input() grid?: string;
  @Input() stack?: string;
  @Input() layout?: string;
  @Input() animation?: string;
  @Input() cornerRadius?: string;
  @Input() showMarks?: string;
  /*
   * Pie-only, and they have to be declared inputs rather than left as loose
   * attributes: an attribute written on `<awc-chart>` stays on THAT host
   * element and never reaches the `awc-pie-chart` inside it. Measured — the
   * donut rendered at `inner-radius=0%` with `show-labels=true`, which is a
   * full pie with the overlapping slice labels this vertical turns off.
   */
  @Input() innerRadius?: string;
  @Input() showLabels?: string;
  /*
   * THE SIZE CLASS, and it is an input for exactly the reason above.
   *
   * A `class` written on `<awc-chart>` stays on THAT host, which is
   * `display: contents` — so it contributes no box, `.chart-md` matches
   * nothing that lays out, and the chart inside falls back to its intrinsic
   * height. Measured: 762px where React draws 260. The class has to be bound
   * onto the element that actually draws.
   */
  @Input() chartClass?: string;
  @Input() axisTicks = false;
  @Input() clickable = false;

  @Output() barClick = new EventEmitter<CustomEvent<{ dataIndex: number }>>();
}
