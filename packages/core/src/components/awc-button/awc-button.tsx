import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate, suppressInteractionMotion } from '../../utils/initial-motion';
import { Component, Fragment, Host, h, Prop, State, Event, EventEmitter, Element, AttachInternals, Watch } from '@stencil/core';
import { LazyLoadingIndicator } from '../../utils/lazy-loading-indicator';
import { triggerRipple } from '../../utils/ripple';
import { withValidationReport } from '../../utils/form';
import { sanitizeHref, SAFE_LINK_REL, SAFE_WINDOW_FEATURES } from '../../utils/url';

/**
 * Detail payload emitted by `awc-button`'s `mdClick` event when the user
 * activates the button (mouse, touch, or keyboard).
 *
 * The event is **cancelable** — calling `event.preventDefault()` from a
 * listener stops the button's default side effects (toggle-state flip
 * and `href` navigation) but does NOT stop the underlying DOM click
 * event. This is the recommended hook for SPA routing and "are you
 * sure?" confirmation flows.
 */
export interface MdButtonClickDetail {
  /** The button's `value` prop (useful when grouped via `awc-button-group`). */
  value: string;
  /** Whether toggle mode is enabled. */
  toggle: boolean;
  /**
   * Selected state the button WILL transition to if the click is not
   * cancelled. In non-toggle mode this is identical to `selected`.
   */
  selected: boolean;
  /** Navigation target (empty if the button is not a link). */
  href: string;
  /** Browsing context (`_self`, `_blank`, …). */
  target: string;
  /** The original DOM event that triggered the activation. */
  originalEvent: MouseEvent | KeyboardEvent;
}

/**
 * Detail payload emitted by `awc-button`'s `mdChange` event when toggle
 * mode flips the selected state in response to a user activation.
 */
export interface MdButtonChangeDetail {
  /** New selected state. */
  selected: boolean;
  /** The button's `value` prop. */
  value: string;
}

/**
 * @slot leading-icon - Custom leading icon, replacing the icon property.
 * @slot trailing-icon - Custom trailing icon, replacing the trailingIcon property.
 */
@Component({
  tag: 'awc-button',
  styleUrls: ['../../utils/initial-motion.css', 'awc-button.css'],
  shadow: true,
  formAssociated: true,
})
export class MdButton {
  @Element() el!: HTMLElement;

  /**
   * Form-association handle. Used to submit/reset the associated form when
   * `type` is `submit`/`reset` — works across shadow boundaries, unlike a
   * native `<button>` rendered in the shadow root (which can't see the
   * light-DOM `<form>` it lives in).
   */
  @AttachInternals() internals!: ElementInternals;

  /**
   * Activation behavior, mirroring the native `<button type>`:
   * - `button` (default): no implicit form action.
   * - `submit`: submits the associated form (`requestSubmit`, so the form's
   *   `submit` event fires and constraint validation runs).
   * - `reset`: resets the associated form.
   */
  @Prop({ reflect: true }) type: 'button' | 'submit' | 'reset' = 'button';

  @Prop() variant: 'filled' | 'outlined' | 'text' | 'elevated' | 'tonal' = 'filled';
  @Prop() size: 'xs' | 'sm' | 'md' | 'lg' | 'xl' = 'sm';
  @Prop() shape: 'round' | 'square' = 'round';
  @Prop({ reflect: true }) disabled: boolean = false;
  @Prop({ reflect: true, attribute: 'soft-disabled' }) softDisabled: boolean = false;
  @Prop() ripple: boolean = true;
  @Prop() loading: boolean = false;
  @Prop() icon: string = '';
  @Prop() trailingIcon: string = '';
  @Prop() href: string = '';
  @Prop() target: string = '_self';

  /** Enable toggle behavior (selected/unselected) */
  @Prop() toggle: boolean = false;

  /** Current selected state (toggle mode) */
  @Prop({ mutable: true }) selected: boolean = false;

  /** Enable M3 Expressive shape morphing on press and toggle */
  @Prop() shapeMorph: boolean = true;

  /**
   * Mirror leading and trailing icons horizontally when the button is
   * rendered in a right-to-left context. Set this on buttons that use
   * **directional** Material Symbols (arrows, chevrons, send, reply…)
   * — non-directional icons (add, search, favorite…) should leave it
   * `false` so the glyph stays semantically correct.
   */
  @Prop({ reflect: true, attribute: 'mirror-icon' }) mirrorIcon: boolean = false;

  /**
   * When true, suppresses the default 180° trailing-icon rotation while
   * `aria-expanded="true"`. Use when the consumer swaps the glyph (e.g.
   * docked `awc-date-picker` month/year triggers use `chevron_right`).
   */
  @Prop({ reflect: true, attribute: 'suppress-expand-icon-flip' })
  suppressExpandIconFlip: boolean = false;

  /**
   * Stretch the button to fill its inline-axis container.
   *
   * Switches the host from `inline-flex` to `flex` and sets
   * `inline-size: 100%` so the button consumes the full width of its
   * parent — the standard pattern for primary CTAs in forms, modals,
   * and bottom sheets. The size's `min-block-size` (touch target) is
   * preserved.
   *
   * For arbitrary fixed widths or heights, set the
   * `--md-button-width`, `--md-button-height`, `--md-button-min-width`,
   * `--md-button-min-height`, or `--md-button-max-width` CSS custom
   * properties on the host instead.
   */
  @Prop({ reflect: true, attribute: 'full-width' }) fullWidth: boolean = false;

  /** @internal Set by awc-button-group — left side is connected to a neighbor */
  @Prop({ reflect: true }) connectedLeft: boolean = false;

  /** @internal Set by awc-button-group — right side is connected to a neighbor */
  @Prop({ reflect: true }) connectedRight: boolean = false;

  /** @internal Value for button-group association */
  @Prop() value: string = '';

  /**
   * @internal Roving-tabindex override set by `awc-button-group`. When the
   * button is a child of a group, the group sets this to `0` on the
   * currently-active button and `-1` on the rest, so Tab enters the group
   * once instead of stepping through every button. Outside a group, this
   * stays `null` and the button uses its normal tabindex behavior.
   */
  @Prop({ mutable: true, reflect: false }) groupTabindex: number | null = null;

  /**
   * Override the default `role="button"`. Used by composite widgets such as
   * `awc-date-picker` day cells (`role="gridcell"`). Leave empty for `button`.
   */
  @Prop({ attribute: 'role-override' }) roleOverride: string = '';

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  /**
   * Fires every time the user activates the button (mouse click, touch,
   * or `Enter`/`Space` while focused). The event is **cancelable** and
   * the detail payload describes what *would* happen: the post-click
   * toggle state, the navigation `href`, and so on.
   *
   * Calling `event.preventDefault()` from a listener suppresses the
   * default side effects (toggle flip + `href` navigation) but lets
   * the underlying DOM click bubble. This is the hook to use for SPA
   * routing, "are you sure?" prompts, async confirmation, etc.
   *
   * The event bubbles and is composed, so listeners outside the
   * shadow tree (the typical case) receive it.
   *
   * ```ts
   * document.querySelector('awc-button')!.addEventListener('mdClick', (e) => {
   *   const { href, selected } = (e as CustomEvent).detail;
   *   if (!confirm('Continue?')) e.preventDefault();
   * });
   * ```
   */
  @Event({ cancelable: true, bubbles: true, composed: true })
  mdClick!: EventEmitter<MdButtonClickDetail>;

  /**
   * Fires when toggle mode flips the `selected` state in response to a
   * user activation. Not cancelable — the state change has already
   * happened. Pair with `mdClick` (cancelable) when you need a veto.
   *
   * Bubbles and is composed.
   */
  @Event({ bubbles: true, composed: true })
  mdChange!: EventEmitter<MdButtonChangeDetail>;

  @State() private slottedIcons = 0;
  @State() private pressed = false;
  @State() private browserPresentation: 'live' | 'readout' | 'prepared' = 'live';

  private get isDisabled() {
    return this.disabled || this.softDisabled || this.loading;
  }

  private get browserPending() {
    return this.el.hasAttribute('data-awc-browser-pending');
  }

  @Watch('data-awc-browser-pending')
  @Watch('data-awc-button-prepared')
  updateBrowserPresentation() {
    const next = !this.browserPending ? 'live'
      : this.el.hasAttribute('data-awc-button-prepared') ? 'prepared' : 'readout';
    if (next === 'live' && this.browserPresentation !== 'live') suppressInteractionMotion(this.el);
    this.browserPresentation = next;
  }

  private syncIconSlots = () => {
    let icons = 0;
    for (const child of this.el.children) {
      if (child.slot === 'leading-icon') icons |= 1;
      if (child.slot === 'trailing-icon') icons |= 2;
    }
    this.slottedIcons = icons;
  };

  componentDidLoad() {
    completeInitialInteractionMotion(this);
  }

  private handleClick = (e: MouseEvent) => {
    if (this.browserPending || this.isDisabled) { e.preventDefault(); return; }

    // Compute the post-click toggle state up front so the detail
    // payload describes what *would* happen — listeners can then
    // call preventDefault on the CustomEvent to veto the change.
    const nextSelected = this.toggle ? !this.selected : this.selected;

    const evt = this.mdClick.emit({
      value: this.value,
      toggle: this.toggle,
      selected: nextSelected,
      href: this.href,
      target: this.target,
      originalEvent: e,
    });

    if (evt.defaultPrevented) {
      // Suppress browser's default link navigation as well so the
      // host stays consistent. We don't flip selected and don't
      // open the href.
      e.preventDefault();
      return;
    }

    if (this.toggle && nextSelected !== this.selected) {
      this.selected = nextSelected;
      this.mdChange.emit({ selected: nextSelected, value: this.value });
    }

    /* Setting `href` makes this a link rather than a form control, so the
       branch is taken on the raw prop — an unsafe URL must not silently fall
       through to submitting the form. Only the navigation itself is refused. */
    if (this.href) {
      // A host router can handle the original click without vetoing the toggle.
      // Also honor that decision for keyboard and programmatic activation.
      if (e.defaultPrevented) return;
      /* A safe href renders a REAL <a> in the shadow root, and the browser
         owns activation from there — so do nothing here. That is what makes
         middle-click, cmd/ctrl-click and "copy link address" work, and it is
         why cancelling mdClick above (which calls preventDefault on this very
         event) still vetoes navigation.

         The fallback below covers only the case where NO anchor exists: an
         href that failed sanitising renders none, so there is nothing to
         navigate and nothing to fall back to — the navigation is refused, as
         before. window.open remains for a programmatic click() on a button
         whose href is safe but whose anchor has not rendered yet. */
      const href = sanitizeHref(this.href);
      if (!href) return;
      const anchor = this.el.shadowRoot?.querySelector('.md-button__anchor');
      /* Did this click actually pass THROUGH the anchor? composedPath sees
         across the shadow boundary, so a real pointer click — on the label, an
         icon, or the anchor's stretched ::after over the padding — is
         recognised and left alone: the browser is already navigating.

         A PROGRAMMATIC el.click() targets the host and never reaches the
         anchor, so nothing would happen at all. A native <a>.click() does
         navigate, and this component behaved that way before it grew a real
         anchor — including keyboard activation, which routes through
         el.click() in handleKeyDown. Falling back to window.open keeps both
         working, and the composedPath check is what stops a real click from
         navigating twice. */
      if (!anchor || !e.composedPath().includes(anchor)) {
        window.open(href, this.target, SAFE_WINDOW_FEATURES);
      }
      return;
    }

    // Implicit form action, mirroring a native submit/reset button. Uses
    // ElementInternals so the associated <form> is found across the shadow
    // boundary. requestSubmit() (not submit()) so the form's submit event
    // fires and built-in constraint validation runs.
    if (this.type === 'submit') {
      withValidationReport(() => this.internals.form?.requestSubmit());
    } else if (this.type === 'reset') {
      this.internals.form?.reset();
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.browserPending) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!this.isDisabled) {
        this.pressed = true;
        triggerRipple(this.el);
        this.el.click();
        setTimeout(() => { this.pressed = false; }, 150);
      }
    }
  };

  private handlePointerDown = () => {
    if (!this.browserPending && !this.isDisabled) this.pressed = true;
  };

  private handlePointerUp = () => {
    this.pressed = false;
  };

  render() {
    const pending = this.browserPresentation !== 'live';
    const isEffectivelyDisabled = this.isDisabled;
    const hasLeadingIcon = !!this.icon;
    const hasTrailingIcon = !!this.trailingIcon;
    /* A component that accepts `href` must produce a real link. Sanitising
       here (not just at click time) means an unsafe URL renders NO anchor at
       all rather than an inert one. Disabled link-buttons also drop the
       anchor: there is no disabled state for <a>, and a focusable link that
       refuses to navigate is worse than no link. */
    const linkHref =
      this.href && !isEffectivelyDisabled ? sanitizeHref(this.href) : '';
    /* rel only where it means something: a target that opens a NEW browsing
       context. Blanket noreferrer would also strip the Referer on ordinary
       same-tab navigation, quietly breaking referrer-based analytics. */
    const opensNewContext = !!this.target && this.target !== '_self';
    const groupTabindex = this.groupTabindex !== null ? String(this.groupTabindex) : '0';
    const content = this.browserPresentation !== 'readout'
      ? this.renderContent(isEffectivelyDisabled)
      : null;

    return (
      <Host
        key="host"
        class={{
          'md-button': true,
          [`md-button--${this.variant}`]: true,
          [`md-button--${this.size}`]: true,
          [`md-button--${this.shape}`]: true,
          'md-button--with-leading-icon': hasLeadingIcon || !!(this.slottedIcons & 1),
          'md-button--with-trailing-icon': hasTrailingIcon || !!(this.slottedIcons & 2),
          'md-button--disabled': this.disabled || this.softDisabled,
          'md-button--loading': this.loading,
          'md-button--toggle': this.toggle,
          'md-button--selected': this.selected,
          'md-button--shape-morph': this.shapeMorph,
          'md-button--pressed': this.shapeMorph && this.pressed,
          'md-button--connected-left': this.connectedLeft,
          'md-button--connected-right': this.connectedRight,
          'md-button--full-width': this.fullWidth,
        }}
        role={pending ? undefined : this.roleOverride || (linkHref ? null : 'button')}
        aria-busy={!pending && this.loading ? "true" : undefined}
        aria-disabled={pending ? undefined : String(isEffectivelyDisabled)}
        aria-pressed={!pending && this.toggle ? String(this.selected) : undefined}
        tabindex={
          /* When a real anchor is rendered IT is the focusable element, so the
             host must not be a tab stop as well — otherwise every link button
             costs two presses of Tab and screen readers meet a button wrapping
             a link. */
          pending || linkHref
            ? null
            : this.disabled
              ? '-1'
              : groupTabindex
        }
        onClick={this.handleClick}
        onKeyDown={this.handleKeyDown}
        onPointerDown={this.handlePointerDown}
        onPointerUp={this.handlePointerUp}
        onPointerLeave={this.handlePointerUp}
        onPointerCancel={this.handlePointerUp}
      >
        <slot key="placeholder" name="awc-browser-placeholder"></slot>
        {content && (linkHref ? (
          <a
            class="md-button__anchor"
            part="anchor"
            role="link"
            href={linkHref}
            target={this.target || undefined}
            rel={opensNewContext ? SAFE_LINK_REL : undefined}
            tabindex={groupTabindex}
          >
            {content}
          </a>
        ) : (
          content
        ))}
      </Host>
    );
  }

  /** Button innards, rendered either directly in the host or inside the
   *  anchor when `href` makes this a link. */
  private renderContent(isEffectivelyDisabled: boolean) {
    return (
      <Fragment>
        {this.ripple && <awc-ripple disabled={isEffectivelyDisabled}></awc-ripple>}
        <span class="md-button__state-layer" part="state-layer" aria-hidden="true"></span>
        {this.renderIcon('leading-icon', 'icon', this.icon)}
        <span class="md-button__label" part="label"><slot /></span>
        {this.renderIcon('trailing-icon', 'trailing-icon', this.trailingIcon)}
        {this.loading && (
          /* awc-loading-indicator, not a hand-rolled ring: never ship a custom
             loading affordance where a library component exists. It is
             awc-loading-indicator rather than awc-progress-indicator because the
             latter clamps its circular variant to a 24px M3 minimum, while a
             button spinner runs 10-28px -- every tier but xl would clamp up and
             lose the density taper. Same choice awc-select made for its trigger.

             The `loader` slot lets a consumer swap it (e.g. for a circular
             awc-progress-indicator). The size hooks sit on this WRAPPER so they
             cascade to whatever ends up inside it, default or slotted. */
          <span class="md-button__loading" part="loading" aria-hidden="true">
            <slot name="loader">
              <LazyLoadingIndicator class="md-button__loading-default" />
            </slot>
          </span>
        )}
      </Fragment>
    );
  }

  private renderIcon(slot: 'leading-icon' | 'trailing-icon', part: 'icon' | 'trailing-icon', icon: string) {
    return (
      <slot name={slot} onSlotchange={this.syncIconSlots}>
        {!!icon && <span class={`md-button__${part} material-symbols-outlined`} part={part}>{icon}</span>}
      </slot>
    );
  }

  componentWillLoad() {
    beginInitialInteractionMotion(this);
    this.updateBrowserPresentation();
  }

  componentWillRender() {
    this.syncIconSlots();
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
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
