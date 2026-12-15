import { AttrDeserialize, Component, Element, Prop, Watch, h } from '@stencil/core';
import type { MdPieDatum } from '../awc-pie-chart/awc-pie-chart.types';
import { PIE_SLICE_CHANGE, readPieChildren } from '../../utils/charts/data-elements';

/** Nonvisual pie datum. Direct default-slot slices override the parent's data array. */
@Component({ tag: 'awc-pie-slice', styleUrl: 'awc-pie-slice.css', shadow: true })
export class MdPieSlice {
  @Element() el!: HTMLElement;
  /** Slice name in the legend, tooltip and accessible table. */
  @Prop() label: string = '';
  /** Value proportional to the slice's angle. */
  @Prop() value: number = 0;
  /** Material color role or CSS color. */
  @Prop() color?: string;
  /** Explode this slice outward. */
  @Prop() selected?: boolean;
  /** Relative outer radius, interpreted by the pie chart. */
  @Prop() radius?: number;
  /** Stable datum identity; the standard DOM id remains independent. */
  @Prop({ attribute: 'slice-id' }) sliceId?: string;
  /** Datum visibility; the standard DOM hidden attribute remains independent. */
  @Prop({ attribute: 'slice-hidden' }) sliceHidden?: boolean;
  /** Child-data fallback when there are no direct default-slot awc-pie-slice children. Reassign to update. */
  @Prop({ attribute: 'child-slices' }) childSlices?: MdPieDatum[];

  // Pure: the hydrate runtime calls this before constructing an instance.
  @AttrDeserialize('childSlices')
  deserializeChildren(value?: unknown): MdPieDatum[] | null | undefined { return value == null ? undefined : readPieChildren(value); }

  componentDidLoad() { this.notifyChange(); }
  @Watch('label') @Watch('value') @Watch('color') @Watch('selected') @Watch('radius')
  @Watch('sliceId') @Watch('sliceHidden') @Watch('childSlices')
  notifyChange() { this.el.dispatchEvent(new CustomEvent(PIE_SLICE_CHANGE, { bubbles: true, composed: true })); }
  render() { return <slot />; }
}
