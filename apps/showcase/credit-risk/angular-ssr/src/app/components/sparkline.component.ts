import { Component, CUSTOM_ELEMENTS_SCHEMA, Input } from '@angular/core';

@Component({
  selector: 'awc-showcase-sparkline',
  standalone: true,
  styles: ':host { display: contents; }',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <awc-sparkline
      [data]="data"
      [labels]="labels"
      [valueFormatter]="valueFormatter"
      variant="area"
      [attr.color]="color"
      curve="monotone"
      show-marks="extremes"
      height="34px"
    ></awc-sparkline>
  `,
})
export class SparklineComponent {
  @Input({ required: true }) data!: (number | null)[];
  /** Tooltip x labels — quarters or month-end dates, already formatted. */
  @Input() labels?: string[];
  @Input() valueFormatter?: (value: number | null) => string;
  @Input() color = 'primary';
}
