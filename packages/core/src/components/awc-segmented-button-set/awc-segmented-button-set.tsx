import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { Component, Host, h, Prop, Element, Event, EventEmitter, Listen, Watch, AttrDeserialize } from '@stencil/core';
import type { SegmentElement } from '../../utils/types';

const SEGMENT_TAG = 'awc-segmented-button';

interface Segment extends SegmentElement {
  disabled: boolean;
  softDisabled: boolean;
  groupTabindex: number | null;
}

@Component({
  tag: 'awc-segmented-button-set',
  styleUrls: ['../../utils/initial-motion.css', 'awc-segmented-button-set.css'],
  shadow: true,
})
export class MdSegmentedButtonSet {
  @Element() el!: HTMLElement;

  /** Single-select or multi-select mode */
  @Prop() multiselect: boolean = false;

  /** Density: 0 = 40px, -1 = 36px, -2 = 32px, -3 = 28px, -4 = 24px */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  /**
   * Property-only selection model for direct segments with unique, nonempty values.
   * In null mode the children own the initial selection. Setting the model
   * back to null keeps the currently rendered selection.
   */
  @Prop({ mutable: true, attribute: null }) value: string[] | null = null;

  // Stencil 4.44 still observes same-named attributes for property-only props.
  @AttrDeserialize('value')
  ignoreValueAttribute(): string[] | null {
    return this.value;
  }

  /** Reports the selection after each segment activation. */
  @Event() mdChange: EventEmitter<string[]>;

  private observer?: MutationObserver;
  private loaded = false;

  @Watch('multiselect')
  @Watch('density')
  @Watch('value')
  onPropsChange() {
    this.syncSegments();
  }

  componentDidLoad() {
    this.loaded = true;
    try {
      this.syncSegments();
    } finally {
      completeInitialInteractionMotion(this);
    }
  }

  @Listen('mdSegmentClick')
  handleSegmentClick(event: CustomEvent<{ value: string; selected: boolean }>) {
    const clicked = this.getEventSegment(event);
    if (!clicked) return;
    event.stopPropagation();
    if (clicked.disabled || clicked.softDisabled || typeof event.detail?.selected !== 'boolean') return;

    const segments = this.getSegments();
    const controlled = this.value !== null;
    if (controlled) {
      this.syncSelection(segments);
      if (!clicked.value || segments.find(segment => segment.value === clicked.value) !== clicked) return;
    }

    let changed = false;
    if (this.multiselect) {
      const selected = controlled || !clicked.segmentMultiselect ? !clicked.selected : event.detail.selected;
      changed = this.updateSelection(clicked, selected);
    } else {
      for (const segment of segments) {
        if (this.updateSelection(segment, segment === clicked)) changed = true;
      }
    }
    this.syncTabStops(segments);

    const selected = segments.filter(segment => segment.selected).map(segment => segment.value);
    if (controlled && changed) {
      this.value = selected;
      this.el.dispatchEvent(new CustomEvent('awc-segmented-set-selection', {
        detail: Object.freeze([...selected]),
      }));
    }
    this.mdChange.emit([...selected]);
  }

  @Listen('awc-segmented-member-state')
  handleMemberState(event: CustomEvent) {
    if (!this.getEventSegment(event)) return;
    event.stopPropagation();
    this.syncSegments();
  }

  @Listen('focusin')
  handleFocusIn(event: FocusEvent) {
    const segment = this.getEventSegment(event);
    if (segment) this.syncTabStops(this.getSegments(), segment);
  }

  @Listen('focusout')
  handleFocusOut(event: FocusEvent) {
    if (this.getEventSegment(event) && !this.isSegment(event.relatedTarget)) {
      this.syncTabStops(this.getSegments(), null);
    }
  }

  @Listen('keydown')
  handleNavigation(event: KeyboardEvent) {
    const current = this.getEventSegment(event);
    if (event.defaultPrevented || !current || current.disabled) return;

    const previous = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    const next = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const first = event.key === 'Home';
    const last = event.key === 'End';
    if (!previous && !next && !first && !last) return;

    const segments = this.getSegments().filter(segment => !segment.disabled);
    const index = segments.indexOf(current);
    const targetIndex = first ? 0 : last ? segments.length - 1
      : (index + (next ? 1 : -1) + segments.length) % segments.length;
    const target = segments[targetIndex];
    event.preventDefault();
    target.focus();
    if (!this.multiselect && !target.softDisabled) target.click();
  }

  private isSegment(target: EventTarget | null): target is Segment {
    const segment = target as Segment | null;
    return segment?.parentElement === this.el && segment.localName === SEGMENT_TAG;
  }

  private getEventSegment(event: globalThis.Event): Segment | undefined {
    const target = event.composedPath()[0];
    if (this.isSegment(target)) return target;
    return undefined;
  }

  private getSegments(): Segment[] {
    return Array.from(this.el.children).filter((child): child is Segment => this.isSegment(child));
  }

  private handleSlotChange = () => {
    this.syncSegments();
  };

  private updateSelection(segment: Segment, selected: boolean): boolean {
    if (segment.selected === selected) return false;
    segment.selected = selected;
    return true;
  }

  private syncSelection(segments: Segment[]) {
    if (this.value === null) return;

    const keys = new Set(this.value);
    let matched = false;
    for (const segment of segments) {
      const selected: boolean = !!segment.value && (this.multiselect || !matched) && keys.delete(segment.value);
      this.updateSelection(segment, selected);
      matched ||= selected;
    }
  }

  private syncTabStops(segments: Segment[], focused = (this.el.getRootNode() as Document | ShadowRoot).activeElement) {
    const focusable = (segment: Segment) => !segment.disabled;
    const active = segments.find(segment => segment === focused && focusable(segment))
      ?? segments.find(segment => segment.selected && focusable(segment))
      ?? segments.find(focusable);

    for (const segment of segments) {
      segment.groupTabindex = this.multiselect ? null : segment === active ? 0 : -1;
    }
  }

  private syncSegments() {
    const segments = this.getSegments();
    segments.forEach((segment, index) => {
      segment.segmentIndex = index;
      segment.segmentTotal = segments.length;
      segment.segmentDensity = this.density;
      segment.segmentMultiselect = this.multiselect;
    });
    this.syncSelection(segments);
    this.syncTabStops(segments);
  }

  render() {
    return (
      <Host
        class={{
          'md-segmented-button-set': true,
          [`md-segmented-button-set--density-${Math.abs(this.density)}`]: this.density !== 0,
        }}
        role={this.multiselect ? 'group' : 'radiogroup'}
      >
        <div class="md-segmented-button-set__segments" tabindex="-1">
          <slot onSlotchange={this.handleSlotChange}></slot>
        </div>
      </Host>
    );
  }

  componentWillLoad() {
    beginInitialInteractionMotion(this);
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
  }

  connectedCallback() {
    reconnectInteractionMotion(this);
    if (typeof MutationObserver !== 'undefined') {
      this.observer = new MutationObserver(records => {
        if (records.some(record => record.target === this.el || this.isSegment(record.target))) {
          this.syncSegments();
        }
      });
      this.observer.observe(this.el, { childList: true, subtree: true, attributeFilter: ['selected'] });
    }
    if (this.loaded) this.syncSegments();
  }

  disconnectedCallback() {
    this.observer?.disconnect();
    disconnectInteractionMotion(this);
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
