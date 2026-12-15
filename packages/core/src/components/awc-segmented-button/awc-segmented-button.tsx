import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { Component, Host, h, Prop, Event, EventEmitter, Element, State, Watch } from '@stencil/core';
import { triggerRipple } from '../../utils/ripple';

@Component({
  tag: 'awc-segmented-button',
  styleUrls: ['../../utils/initial-motion.css', 'awc-segmented-button.css'],
  shadow: true,
})
export class MdSegmentedButton {
  @Element() el!: HTMLAwcSegmentedButtonElement;

  /** Unique value identifying this segment */
  @Prop() value: string = '';

  /** Whether this segment is selected */
  @Prop({ mutable: true, reflect: true }) selected: boolean = false;

  /** Disable this segment */
  @Prop({ reflect: true }) disabled: boolean = false;

  /** Visually disabled but remains focusable for screen readers */
  @Prop({ reflect: true, attribute: 'soft-disabled' }) softDisabled: boolean = false;

  /** Material Symbols icon name (optional) */
  @Prop() icon: string = '';

  /** Label text */
  @Prop() label: string = '';

  /** Show checkmark icon when selected */
  @Prop({ attribute: 'no-checkmark' }) noCheckmark: boolean = false;

  /** Enable/disable ripple */
  @Prop() ripple: boolean = true;

  /** Position index within the set (managed by awc-segmented-button-set) */
  @Prop({ reflect: true }) segmentIndex: number = 0;

  /** Total number of segments in the set (managed by awc-segmented-button-set) */
  @Prop({ reflect: true }) segmentTotal: number = 1;

  /** Density value from parent set (managed by awc-segmented-button-set) */
  @Prop({ reflect: true }) segmentDensity: number = 0;

  /** Whether the parent set is in multiselect mode (managed by awc-segmented-button-set) */
  @Prop({ reflect: true }) segmentMultiselect: boolean = false;

  /** @internal Roving tabindex override owned by the parent set. */
  @Prop({ mutable: true, reflect: true }) groupTabindex: number | null = null;

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  /** Internal event — caught by the set */
  @Event() mdSegmentClick: EventEmitter<{ value: string; selected: boolean }>;

  private wasGrouped = false;

  private get isDisabled() {
    return this.disabled || this.softDisabled;
  }

  @Watch('value')
  @Watch('disabled')
  @Watch('softDisabled')
  onMemberStateChange() {
    if (this.el.parentElement?.localName === 'awc-segmented-button-set') {
      this.el.dispatchEvent(new CustomEvent('awc-segmented-member-state', { bubbles: true }));
    }
  }

  componentDidLoad() {
    try {
      queueMicrotask(() => this.onMemberStateChange());
      if (
        typeof window !== 'undefined' &&
        window.__STENCIL_DEV_MODE__ !== false
      ) {
        // Slotted text (e.g. `<awc-segmented-button>Day</awc-segmented-button>`)
        // is a valid accessible name once we render `<slot/>` inside the label
        // wrapper below. Read textContent on the host to detect it — slot
        // assignment is already resolved by the time componentDidLoad runs.
        const hasSlottedText = !!this.el.textContent?.trim();
        if (!this.label && !hasSlottedText && !this.el.hasAttribute('aria-label')) {
          console.warn(
            `[awc-segmented-button] WCAG 1.1.1: Segment is missing an accessible name. ` +
            `Provide a label prop, slotted text content, or aria-label attribute.`,
            this.el,
          );
        }
      }
    } finally {
      completeInitialInteractionMotion(this);
    }
  }

  private isOwnInteraction(event: globalThis.Event): boolean {
    return event.composedPath().find(target => (target as Element).localName === this.el.localName) === this.el;
  }

  private handleClick = (e: MouseEvent) => {
    if (!this.isOwnInteraction(e)) return;
    if (this.isDisabled) {
      e.preventDefault();
      return;
    }

    const newSelected = this.segmentMultiselect ? !this.selected : true;
    this.mdSegmentClick.emit({ value: this.value, selected: newSelected });
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if ((e.key === 'Enter' || e.key === ' ') && this.isOwnInteraction(e)) {
      e.preventDefault();
      if (!this.isDisabled) {
        triggerRipple(this.el);
        const newSelected = this.segmentMultiselect ? !this.selected : true;
        this.mdSegmentClick.emit({ value: this.value, selected: newSelected });
      }
    }
  };

  /** Whether the consumer put anything in the default slot, captured before the
   *  first render so an unlabelled segment never renders an empty label box. */
  @State() private hasSlottedLabel = false;

  componentWillLoad() {
    beginInitialInteractionMotion(this);
    this.hasSlottedLabel = (this.el.textContent || '').trim().length > 0;
  }

  render() {
    const index = this.segmentIndex;
    const total = this.segmentTotal;
    const density = this.segmentDensity;
    const hasIcon = !!this.icon;
    const hasLabel = !!this.label || this.hasSlottedLabel;
    const showCheckmark = this.selected && !this.noCheckmark;
    const _showIcon = hasIcon && !showCheckmark;
    const isFirst = index === 0;
    const isLast = index === total - 1;

    return (
      <Host
        class={{
          'md-segmented-button': true,
          'md-segmented-button--selected': this.selected,
          'md-segmented-button--disabled': this.isDisabled,
          'md-segmented-button--with-icon': hasIcon || showCheckmark,
          'md-segmented-button--first': isFirst,
          'md-segmented-button--last': isLast,
          [`md-segmented-button--density-${Math.abs(density)}`]: density !== 0,
        }}
        role={this.segmentMultiselect ? 'checkbox' : 'radio'}
        aria-checked={String(this.selected)}
        aria-disabled={this.isDisabled ? 'true' : 'false'}
        tabindex={this.disabled ? '-1' : String(this.groupTabindex ?? 0)}
        onClick={this.handleClick}
        onKeyDown={this.handleKeyDown}
      >
        {this.ripple && <awc-ripple disabled={this.isDisabled}></awc-ripple>}
        <span class="md-segmented-button__state-layer" part="state-layer" aria-hidden="true"></span>
        <span class="md-segmented-button__outline" aria-hidden="true"></span>

        <span class="md-segmented-button__content">
          {hasIcon ? (
            // Icon segments: single element swaps icon ↔ checkmark in-place
            <span class="md-segmented-button__graphic material-symbols-outlined"
              part={showCheckmark ? 'checkmark' : 'icon'}
              aria-hidden="true"
            >{showCheckmark ? 'check' : this.icon}</span>
          ) : !this.noCheckmark ? (
            // Text-only: always reserve leading graphic space so segments
            // pre-account for the checkmark width and never cramp.
            <span class={{
                'md-segmented-button__graphic': true,
                'material-symbols-outlined': true,
                'md-segmented-button__graphic--hidden': !this.selected,
              }}
              part={this.selected ? 'checkmark' : undefined}
              aria-hidden="true"
            >{this.selected ? 'check' : ''}</span>
          ) : null}
          <slot name="icon"></slot>
          {/* Label resolves from the `label` prop first, then falls back
              to whatever the consumer passed in the default slot, matching
              the pattern used across awc-button, awc-fab-menu-item, etc.
              The wrapper is always rendered so the slot's content lands
              inside the labelled part — empty wrapper is harmless. */}
          {/* Rendered only when there IS a label. An empty wrapper is not
              harmless after all: it is a second flex item, so the content row's
              gap sits between the glyph and a zero-width span and shifts an
              icon-only segment's glyph off-centre by half the gap (measured
              -4px). The default slot still needs a home when unlabelled, so it
              sits outside the wrapper below. */}
          {hasLabel ? (
            <span class="md-segmented-button__label" part="label">
              {this.label ? this.label : <slot />}
            </span>
          ) : (
            <slot />
          )}
          {/* Trailing spacer keeps total content width stable across selection states */}
          {!hasIcon && !this.noCheckmark && (
            <span class="md-segmented-button__spacer" aria-hidden="true"></span>
          )}
        </span>
      </Host>
    );
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
  }

  connectedCallback() {
    reconnectInteractionMotion(this);
    const grouped = this.el.parentElement?.localName === 'awc-segmented-button-set';
    if (this.wasGrouped && !grouped) {
      this.groupTabindex = null;
      this.el.segmentIndex = 0;
      this.el.segmentTotal = 1;
      this.el.segmentDensity = 0;
      this.el.segmentMultiselect = false;
    }
    this.wasGrouped = grouped;

  }

  disconnectedCallback() {
    disconnectInteractionMotion(this);
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
