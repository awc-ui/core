import { AttrDeserialize, Component, Element, Prop, Watch } from '@stencil/core';
import type { MdChartAxisValue } from '../../utils/charts/types';
import { SPARKLINE_POINT_CHANGE, readSparklineValue, readSparklineLabel } from '../../utils/charts/data-elements';

/** Nonvisual indexed sparkline point. Missing values retain their position as gaps. */
@Component({ tag: 'awc-sparkline-point', styleUrl: 'awc-sparkline-point.css', shadow: true })
export class MdSparklinePoint {
  @Element() el!: HTMLElement;
  /** Numeric value, or null for a gap. Omission, removal and value="null" are gaps. */
  @Prop() value: number | null = null;
  /** Optional tooltip/category label; missing labels inherit the parent's label at this index. */
  @Prop() label?: MdChartAxisValue;

  // Pure: the hydrate runtime calls this before constructing an instance.
  @AttrDeserialize('value')
  deserializeValue(value?: unknown): number | null { return readSparklineValue(value); }

  @AttrDeserialize('label')
  deserializeLabel(value?: unknown): unknown { return readSparklineLabel(value); }

  componentDidLoad() { this.notifyChange(); }
  @Watch('value') @Watch('label')
  notifyChange() { this.el.dispatchEvent(new CustomEvent(SPARKLINE_POINT_CHANGE, { bubbles: true, composed: true })); }
  render() { return null; }
}
