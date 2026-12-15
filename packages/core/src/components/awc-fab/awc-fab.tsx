import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { Build, Component, Host, h, Prop, State, Watch, Event, EventEmitter, Element, Method, forceUpdate } from '@stencil/core';
import { triggerRipple } from '../../utils/ripple';

// Private SSR provenance, consumed by the browser instance.
const DERIVED_LABEL = 'data-md-fab-label';

@Component({ tag: 'awc-fab', styleUrls: ['../../utils/initial-motion.css', 'awc-fab.css'], shadow: true })
export class MdFab {
  @Element() el!: HTMLElement;

  @Prop() variant: 'surface' | 'primary-container' | 'secondary-container' | 'tertiary-container' | 'primary' | 'secondary' | 'tertiary' = 'primary-container';
  @Prop() size: 'standard' | 'medium' | 'large' = 'standard';
  @Prop({ reflect: true }) disabled: boolean = false;
  @Prop({ reflect: true, attribute: 'soft-disabled' }) softDisabled: boolean = false;
  @Prop({ reflect: true }) lowered: boolean = false;
  @Prop() ripple: boolean = true;
  @Prop() icon: string = '';
  @Prop() label: string = '';

  /**
   * Whether the FAB shows its label (extended) or collapses to an icon-only
   * circle. Leave unset for the default behaviour (extended whenever a `label`
   * is provided). Set explicitly — e.g. by `<awc-navigation-rail>` on
   * collapse — to morph between extended and icon-only: the label width/opacity
   * springs closed and the container shrinks to a 56px circle, while the label
   * stays available as the accessible name.
   */
  @Prop({ reflect: true, mutable: true }) extended?: boolean;

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  /**
   * Fires when the user activates the FAB (mouse click, touch, or
   * `Enter`/`Space` while focused). Not emitted when `disabled` or
   * `soft-disabled`. Bubbles and is composed so a delegated listener
   * on a parent element works.
   *
   * ```ts
   * document.querySelector('awc-fab')!.addEventListener('mdClick', (e) => {
   *   const mouseEvent = (e as CustomEvent<MouseEvent>).detail;
   *   console.log('FAB clicked at', mouseEvent.clientX, mouseEvent.clientY);
   * });
   * ```
   */
  @Event({ bubbles: true, composed: true })
  mdClick!: EventEmitter<MouseEvent>;

  @State() private hasSlottedIcon = false;
  @State() private menuIcon: string | null = null;

  /**
   * Temporary presentation icon used by awc-fab-menu during its morph.
   * Does not change the authored `icon` property or slotted icon. Pass null to
   * reveal the latest authored icon again. Normally managed by awc-fab-menu.
   */
  @Method()
  async setMenuIcon(icon: string | null): Promise<void> {
    this.menuIcon = icon || null;
  }

  private get isDisabled() {
    return this.disabled || this.softDisabled;
  }

  private authoredAriaLabel: string | null = null;
  private nameObserver?: MutationObserver;

  /** A mutation is authorship, even when its text equals the derived label. */
  private captureAuthoredName(records: MutationRecord[]) {
    if (records.some(record => record.attributeName === 'aria-label')) {
      this.authoredAriaLabel = this.el.getAttribute('aria-label');
    }
  }

  componentWillLoad() {
    beginInitialInteractionMotion(this);
    const derived = this.el.getAttribute(DERIVED_LABEL);
    const current = this.el.getAttribute('aria-label');
    // Only explicit SSR provenance grants ownership. Comparing its recorded
    // value protects an author replacement made before upgrade; equality with
    // the label prop alone never establishes ownership.
    this.authoredAriaLabel = derived !== null && current === derived ? null : current;
    if (!Build.isServer) this.el.removeAttribute(DERIVED_LABEL);

    // Seed from the authored light DOM. `slotchange` only fires on later
    // mutations, so a FAB written with its icon in the markup never flipped
    // `--with-icon` and laid out as if it carried no icon — only FABs whose icon
    // arrived at runtime were correct.
    //
    // Done here rather than in componentDidLoad deliberately: setting @State
    // after mount forces a SECOND render, and this component's render is not
    // idempotent — it writes aria-label onto its own host — so an extra pass had
    // side effects. Seeding before the first render sidesteps that entirely.
    this.hasSlottedIcon = Array.from(this.el.children).some(
      (c) => c.getAttribute('slot') === 'icon',
    );
  }

  componentDidLoad() {
    try {
      const shadow = this.el.shadowRoot;
      if (!shadow) return;

      const iconSlot = shadow.querySelector('slot[name="icon"]') as HTMLSlotElement | null;
      iconSlot?.addEventListener('slotchange', () => {
        this.hasSlottedIcon = iconSlot.assignedElements().length > 0;
      });

      this.measureLabel();
      const document = this.el.ownerDocument;
      // Re-measure after initial layout and again when the initial fonts settle.
      requestAnimationFrame(() => {
        if (this.el.isConnected && this.el.ownerDocument === document) this.measureLabel(true);
      });
      void document.fonts?.ready.then(() => {
        if (this.el.isConnected && this.el.ownerDocument === document) this.measureLabel(true);
      });

      if (
        typeof window !== 'undefined' &&
        window.__STENCIL_DEV_MODE__ !== false
      ) {
        this.warnMissingAccessibleName();
      }
} finally {
      completeInitialInteractionMotion(this);
    }
  }

  componentDidRender() {
    if (!Build.isServer && typeof MutationObserver !== 'undefined') {
      this.nameObserver ??= new MutationObserver(records => {
        this.captureAuthoredName(records);
        forceUpdate(this);
      });
      // Observe only this host, including while detached so reconnect cannot
      // lose authored updates. Core's own VDOM writes are excluded in render().
      this.nameObserver.observe(this.el, { attributes: true, attributeFilter: ['aria-label', 'aria-labelledby'] });
    }
    initialInteractionMotionRendered(this);
    this.measureLabel();
  }

  @Watch('label')
  onLabelChange() {
    this.measureLabel();
  }

  /**
   * Record the label's natural width as `--_fab-label-w` so the extended ↔
   * icon-only morph can spring `max-inline-size` between that exact width and
   * `0` (a fixed over-large max-width would make the visible reveal finish far
   * too early). `scrollWidth` reports the full content width even while the
   * label is clipped to 0, so this stays correct in either state.
   */
  private measureLabel(initialMeasurement = false) {
    const label = this.el.shadowRoot?.querySelector('.md-fab__label') as HTMLElement | null;
    // Guard against 0 (text not yet laid out): never overwrite a good width
    // with 0, which would collapse the label even while extended.
    const width = label?.scrollWidth ?? 0;
    const value = `${width}px`;
    if (!label || width <= 0 || this.el.style.getPropertyValue('--_fab-label-w') === value) return;

    const widthDuration = '--_fab-label-width-duration';
    const snapWidth = initialMeasurement && !label.getAnimations?.().some((motion) => {
      // CSSOM can report the physical property for a logical-size transition.
      const { transitionProperty } = motion as CSSTransition;
      return transitionProperty === 'max-inline-size' || transitionProperty === 'max-width' || transitionProperty === 'max-height';
    });
    if (snapWidth) label.style.setProperty(widthDuration, '0s');
    this.el.style.setProperty('--_fab-label-w', value);
    if (snapWidth) {
      label.getBoundingClientRect();
      label.style.removeProperty(widthDuration);
    }
  }

  private warnMissingAccessibleName() {
    if (this.authoredAriaLabel === null && !this.el.hasAttribute('aria-labelledby') && !this.label) {
      console.warn(
        `[awc-fab] WCAG 1.1.1: Icon-only FAB is missing an accessible name. ` +
        `Add aria-label or aria-labelledby to <${this.el.tagName.toLowerCase()}>.`,
        this.el,
      );
    }
  }

  private handleClick = (e: MouseEvent) => {
    if (this.isDisabled) { e.preventDefault(); return; }
    this.mdClick.emit(e);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!this.isDisabled) {
        triggerRipple(this.el);
        this.el.click();
      }
    }
  };

  render() {
    // Drain author writes before a synchronous prop update, then stop observing
    // until the host VDOM has committed so our derived writes stay ours.
    this.captureAuthoredName(this.nameObserver?.takeRecords() ?? []);
    this.nameObserver?.disconnect();
    const derivedLabel = this.authoredAriaLabel === null && !this.el.hasAttribute('aria-labelledby') && this.label
      ? this.label : undefined;
    const isEffectivelyDisabled = this.isDisabled;
    const hasLabel = !!this.label;
    // Extended unless explicitly collapsed. Default (prop unset) = extended
    // whenever a label is present, preserving the original behaviour.
    const isExtended = this.extended === undefined ? hasLabel : this.extended;
    const hasIcon = !!(this.menuIcon || this.icon);
    const overridesSlottedIcon = this.menuIcon !== null && this.hasSlottedIcon;

    return (
      <Host
        class={{
          'md-fab': true,
          [`md-fab--${this.variant}`]: true,
          // Fixed circular sizes apply only to FABs that never carry a label.
          [`md-fab--${this.size}`]: !hasLabel,
          'md-fab--extended': hasLabel && isExtended,
          'md-fab--collapsed': hasLabel && !isExtended,
          'md-fab--with-icon': hasIcon || this.hasSlottedIcon,
          'md-fab--lowered': this.lowered,
          'md-fab--menu-icon': overridesSlottedIcon,
          'md-fab--disabled': this.disabled || this.softDisabled,
        }}
        role="button"
        aria-label={this.authoredAriaLabel ?? derivedLabel}
        data-md-fab-label={Build.isServer ? derivedLabel : undefined}
        aria-disabled={isEffectivelyDisabled ? 'true' : 'false'}
        tabindex={this.disabled ? '-1' : '0'}
        onClick={this.handleClick}
        onKeyDown={this.handleKeyDown}
      >
        {this.ripple && <awc-ripple disabled={isEffectivelyDisabled}></awc-ripple>}
        <span class="md-fab__state-layer" part="state-layer" aria-hidden="true"></span>
        <slot name="icon">
          {hasIcon && <span class="md-fab__icon material-symbols-outlined" part="icon" aria-hidden="true">{this.menuIcon || this.icon}</span>}
        </slot>
        {overridesSlottedIcon && <span class="md-fab__icon material-symbols-outlined" part="icon" aria-hidden="true">{this.menuIcon}</span>}
        {hasLabel && <span class="md-fab__label" part="label" aria-hidden={!isExtended ? 'true' : undefined}>{this.label}</span>}
      </Host>
    );
  }

  connectedCallback() {
    reconnectInteractionMotion(this);
  }

  disconnectedCallback() {
    disconnectInteractionMotion(this);
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
