import { createId } from '../../utils/id';
import { notifyFormLifecycle } from '../../utils/form-lifecycle';
import { AttachInternals, Component, Element, Event, EventEmitter, Host, Listen, Method, Prop, State, Watch, forceUpdate, h } from '@stencil/core';
import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, canAnimateInteraction, prepareInteractionUpdate } from '../../utils/initial-motion';
import { triggerRipple } from '../../utils/ripple';
import {
  InlineValidationPresenter,
  setFormValue,
  setValidityState,
  checkValidityOf,
  reportValidityOf,
  getValidityOf,
} from '../../utils/form';

/**
 * `awc-checkbox` — Material Design 3 checkbox (with tri-state / indeterminate).
 *
 * Form-associated: inside a `<form>` it submits its `value` under `name` when
 * checked, and restores on form reset. It is a *labelable* element — wrap it in
 * a `<label>` (clicks on the label text toggle it AND give it its accessible
 * name natively), or pass `aria-label` / `aria-labelledby` on the host. A bare,
 * unlabeled checkbox has no accessible name (axe `aria-toggle-field-name`).
 *
 * @part state-layer - State-layer overlay
 * @part container - Box container that holds the icon
 * @part icon - Checkmark / indeterminate-dash SVG
 */
@Component({
  tag: 'awc-checkbox',
  styleUrls: ['../../utils/initial-motion.css', 'awc-checkbox.css'],
  shadow: true,
  formAssociated: true,
})
export class MdCheckbox {
  @Element() el!: HTMLElement;


  /**
   * Localized constraint-validation message shown when `required` is unmet.
   *
   * A prop rather than a hardcoded string, matching awc-time-picker's
   * `value-missing-label`: components stay i18n-engine-agnostic and the
   * consumer localizes through its own dictionary. Native inputs get their
   * message from the browser's locale for free; a form-associated custom
   * element supplies its own, so leaving this hardcoded would ship an
   * English-only form to every locale.
   */
  @Prop({ attribute: 'value-missing-label' }) valueMissingLabel: string =
    'Please check this box if you want to proceed.';

  /** Message set via setCustomValidity(); non-empty wins over valueMissing. */
  private customValidityMessage = '';

  @State() private validationMessage = '';
  private supportEl?: HTMLSpanElement;
  private validationPresenter = new InlineValidationPresenter({
    host: () => this.el,
    validity: () => getValidityOf(this.internals),
    message: (message) => { this.validationMessage = message; },
    focus: () => this.el.focus(),
  });

  @Watch('name')
  resetValidationPresentation() {
    this.validationPresenter.reset();
  }

  @Listen('invalid')
  handleInvalid(event: Event) {
    this.validationPresenter.handleInvalid(event);
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
    // The interactive host and its supporting text are in different roots.
    // Element references keep the description associated across that boundary.
    if (this.internals && 'ariaDescribedByElements' in this.internals) {
      this.internals.ariaDescribedByElements = this.supportEl ? [this.supportEl] : [];
    }
    this.renderedGlyph = this.ariaCheckedValue;
    if (!this.glyphEntering) {
      this.glyphAnimation = undefined;
      return;
    }

    const animation = this.el.shadowRoot?.querySelector('.md-checkbox__glyph--entering')
      ?.getAnimations?.().find((motion) => (motion as CSSAnimation).animationName === 'md-checkbox-glyph-in');
    if (animation && animation === this.glyphAnimation) return;
    this.glyphAnimation = animation;
    const clear = () => {
      if (this.glyphAnimation !== animation) return;
      this.glyphEntering = false;
    };
    void Promise.resolve(animation?.finished).then(clear, clear);
  }


  /** Stable id so the supporting line can be referenced by aria-describedby. */
  private uid = createId('md-checkbox');

  /** Drives aria-invalid on the host. */
  @State() private invalid = false;

  /** Show the supporting line in the error colour. */
  @Prop({ reflect: true }) error: boolean = false;

  /**
   * Supporting / error message shown beneath the control.
   *
   * A checkbox previously had nowhere to put a message, so a failed `required`
   * could only surface as the browser's own validation balloon — visually
   * unrelated to the field, and gone the moment you click away. This gives it
   * the same inline supporting line awc-text-field has.
   *
   * The host is a fixed-size touch target, so the line is positioned OUT of
   * that box rather than laid out inside it; see the CSS for why that cannot
   * simply be a flex child.
   */
  @Prop({ attribute: 'error-text', mutable: true }) errorText: string = '';

  /** Supporting text shown when there is no error. */
  @Prop({ attribute: 'supporting-text' }) supportingText: string = '';

  /**
   * Form-association handle. The checkbox submits `value` under the host's
   * `name` via `setFormValue`, so it participates in `<form>` / `FormData`
   * natively. A hidden shadow `<input>` was previously used but a shadow-DOM
   * form control is invisible to the outer form's `FormData` AND nests a native
   * checkbox inside the `role="checkbox"` host (axe `nested-interactive`).
   */
  @AttachInternals() internals!: ElementInternals;

  /** Whether the checkbox is checked */
  @Prop({ mutable: true, reflect: true }) checked: boolean = false;

  /** Whether the checkbox is in the indeterminate (mixed) state */
  @Prop({ mutable: true, reflect: true }) indeterminate: boolean = false;

  /** Disables the checkbox */
  @Prop({ reflect: true }) disabled: boolean = false;

  /** Soft-disabled: disabled visuals but remains focusable for discoverability */
  @Prop({ reflect: true, attribute: 'soft-disabled' }) softDisabled: boolean = false;

  /** Whether the checkbox is required in a form */
  @Prop({ reflect: true }) required: boolean = false;

  /** Form name */
  @Prop() name: string = '';

  /** Form value submitted when checked */
  @Prop() value: string = 'on';

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  /** Emits when checked or indeterminate state changes */
  @Event() mdChange: EventEmitter<{ checked: boolean; indeterminate: boolean }>;

  @State() private prevChecked: boolean = false;
  @State() private prevIndeterminate: boolean = false;
  @State() private pressed = false;
  @State() private glyphEntering = false;

  private renderedGlyph = 'false';
  private glyphAnimation?: Animation;

  private initialChecked = false;
  private initialIndeterminate = false;

  private get isDisabled() {
    return this.disabled || this.softDisabled;
  }

  private get browserPending() {
    return this.el.hasAttribute('data-awc-browser-pending');
  }

  @Watch('data-awc-browser-pending')
  updateBrowserPresentation() {
    forceUpdate(this);
  }

  // awc-checkbox is form-associated, so it is a *labelable* element: a wrapping
  // <label> forwards clicks and names it NATIVELY — no manual closest('label')
  // wiring (which would double-toggle, since the native label click already
  // reaches the host).

  componentWillLoad() {
    beginInitialInteractionMotion(this);
    this.initialChecked = this.checked;
    this.initialIndeterminate = this.indeterminate;
    this.prevChecked = this.checked;
    this.prevIndeterminate = this.indeterminate;
    this.renderedGlyph = this.ariaCheckedValue;
    this.syncFormValue();
  }

  @Watch('checked')
  @Watch('indeterminate')
  onStateChange() {
    const nextGlyph = this.ariaCheckedValue;
    if (nextGlyph !== this.renderedGlyph) {
      this.glyphEntering = nextGlyph !== 'false' && canAnimateInteraction(this.el);
    } else {
      // Multiple assignments can return to the committed glyph before render.
      // Preserve existing playback, but never start a new entrance for a no-op.
      this.glyphEntering = !!this.glyphAnimation &&
        this.glyphAnimation.playState !== 'finished' && this.glyphAnimation.playState !== 'idle';
    }
    this.prevChecked = this.checked;
    this.prevIndeterminate = this.indeterminate;
    this.syncFormValue();
  }

  @Watch('value')
  onValueChange() {
    this.syncFormValue();
  }

  /** Restore the initial checked / indeterminate state when the form resets. */
  formDisabledCallback(disabled: boolean) {
    if (disabled) queueMicrotask(() => this.validationPresenter.reset());
  }

  formResetCallback() {
    this.validationPresenter.reset();
    this.checked = this.initialChecked;
    this.indeterminate = this.initialIndeterminate;
    notifyFormLifecycle(this.el, 'formReset', this.checked);
  }

  formStateRestoreCallback(state: string | File | FormData | null, mode?: 'restore' | 'autocomplete') {
    if (typeof state !== 'string') return;
    const restored = /^awc-checkbox:([01])([01])$/.exec(state);
    if (!restored) return;
    const checked = restored[1] === '1';
    const indeterminate = restored[2] === '1';
    const changed = checked !== this.checked || indeterminate !== this.indeterminate;
    this.checked = checked;
    this.indeterminate = indeterminate;
    if (mode !== 'autocomplete') notifyFormLifecycle(this.el, 'stateRestore', this.checked);
    else if (changed) this.mdChange.emit({ checked, indeterminate });
  }

  private syncFormValue() {
    // Indeterminate is a visual state only; `checked` alone decides submission.
    const state = `awc-checkbox:${Number(this.checked)}${Number(this.indeterminate)}`;
    setFormValue(this.internals, this.checked ? this.value : null, state);
    this.syncValidity();
  }

  /**
   * Publish `required` to the owning form. Without this the checkbox is
   * form-associated (its value reaches FormData) yet ALWAYS reports valid, so an
   * empty required control lets the form submit — `required` renders as a visual
   * hint and nothing more. Kept in the same place as the value sync so the two
   * can never drift.
   */
  @Watch('required')
  @Watch('valueMissingLabel')
  private syncValidity() {
    // Mirror the computed validity into state so the host can expose
    // aria-invalid. WCAG 3.3.1 (Error Identification, Level A): a control that
    // is invalid must SAY SO programmatically, not just look wrong. This host
    // carries role="checkbox", so aria-invalid belongs on it. Interactive
    // validation reveals the message through the component's supporting row;
    // authored error/errorText remain owned by the application.
    this.invalid = this.required && !this.checked && !this.customValidityMessage
      ? true
      : !!this.customValidityMessage;
    setValidityState(this.internals, {
      missing: this.required && !this.checked,
      missingMessage: this.valueMissingLabel,
      customMessage: this.customValidityMessage,
    });
    this.validationPresenter.refresh();
    this.emitValidityChange();
  }

  /** Current validity: boolean, message and flags. Mirrors awc-text-field. */
  @Method()
  async getValidity(): Promise<{
    valid: boolean;
    validationMessage: string;
    flags: Record<string, boolean>;
  }> {
    return getValidityOf(this.internals);
  }

  /**
   * Fires when this control's validity CHANGES — never on every keystroke, and
   * never for a re-publish that lands on the same state.
   *
   * `composed: false` is deliberate. Composites like awc-select embed an
   * awc-text-field, and a composed event escapes that inner shadow root, so a
   * listener on awc-select would receive the inner field's event as well as the
   * host's — two events, different payloads, for one logical control. Keeping
   * it uncomposed means each component reports only for itself, while
   * `bubbles: true` still lets a <form> or app root hear every control.
   */
  @Event({ bubbles: true, composed: false }) mdValidityChange: EventEmitter<{
    valid: boolean;
    validationMessage: string;
    flags: Record<string, boolean>;
  }>;

  /** Last emitted validity, so a re-publish that changes nothing stays silent. */
  private lastValidityKey: string | null = null;

  /**
   * Emit mdValidityChange if validity actually moved.
   *
   * The FIRST call only primes the baseline. Initial state is not a change, and
   * emitting on mount would fire once per control on every page load — noise a
   * consumer would have to filter out, and misleading for anything logging
   * "field became invalid".
   */
  private emitValidityChange() {
    const v = getValidityOf(this.internals);
    const key = `${v.valid}|${v.validationMessage}`;
    if (this.lastValidityKey === key) return;
    const primed = this.lastValidityKey !== null;
    this.lastValidityKey = key;
    if (primed) this.mdValidityChange.emit(v);
  }

  /** Constraint-validation API, matching awc-text-field and the native contract. */
  @Method()
  async checkValidity(): Promise<boolean> {
    return checkValidityOf(this.internals);
  }

  /** Like checkValidity(), but also shows the browser's validation message. */
  @Method()
  async reportValidity(): Promise<boolean> {
    return reportValidityOf(this.internals);
  }

  /** App/server-side validation: a non-empty message marks the control invalid
   *  for its form until cleared with an empty string. */
  @Method()
  async setCustomValidity(message: string) {
    this.customValidityMessage = message;
    this.syncValidity();
  }

  private handleClick = () => {
    if (this.browserPending || this.isDisabled) return;

    this.prevChecked = this.checked;
    this.prevIndeterminate = this.indeterminate;

    if (this.indeterminate) {
      this.indeterminate = false;
      this.checked = true;
    } else {
      this.checked = !this.checked;
    }

    this.mdChange.emit({ checked: this.checked, indeterminate: this.indeterminate });
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.browserPending || this.isDisabled) return;
    if (e.key === ' ') {
      e.preventDefault();
      this.pressed = true;
      triggerRipple(this.el);
      this.handleClick();
      setTimeout(() => { this.pressed = false; }, 150);
    }
  };

  private handlePointerDown = () => {
    if (!this.browserPending && !this.isDisabled) this.pressed = true;
  };

  private handlePointerUp = () => {
    this.pressed = false;
  };

  private get ariaCheckedValue(): string {
    if (this.indeterminate) return 'mixed';
    return String(this.checked);
  }

  render() {
    const pending = this.browserPending;
    const isEffectivelyDisabled = this.isDisabled;
    const hasError = this.error || !!this.validationMessage;
    const supportingMessage = this.errorText || this.validationMessage || this.supportingText;
    const isSelected = this.checked || this.indeterminate;
    /* A checkbox authored `aria-hidden="true"` is a purely decorative
       indicator (e.g. an M3 list-row selection glyph mirroring the row's
       state — the row click owns the real toggle). It must NOT be focusable:
       a focusable `role="checkbox"` nested inside an interactive row
       (`role="option"`/`button`) trips axe `nested-interactive`, and an
       aria-hidden element in the tab order trips `aria-hidden-focus`. Note a
       `tabindex="-1"` is NOT enough — nested-interactive flags any focusable
       (tabindex present) widget descendant "even with aria-hidden" — so the
       attribute is dropped entirely, leaving the host non-focusable. */
    const decorative = this.el.getAttribute('aria-hidden') === 'true';

    return (
      <Host
        class={{
          'md-checkbox': true,
          'md-checkbox--checked': this.checked && !this.indeterminate,
          'md-checkbox--indeterminate': this.indeterminate,
          'md-checkbox--disabled': isEffectivelyDisabled,
          'md-checkbox--selected': isSelected,
          'md-checkbox--unselected': !isSelected,
          'md-checkbox--pressed': this.pressed,
          'md-checkbox--prev-unselected': !this.prevChecked && !this.prevIndeterminate,
          'md-checkbox--has-support': !!supportingMessage,
        }}
        role={pending ? undefined : 'checkbox'}
        aria-invalid={!pending && (this.invalid || hasError) ? 'true' : undefined}
        aria-checked={pending ? undefined : this.ariaCheckedValue}
        aria-disabled={!pending && isEffectivelyDisabled ? 'true' : undefined}
        aria-required={!pending && this.required ? 'true' : undefined}
        tabindex={pending || decorative ? null : this.disabled ? '-1' : '0'}
        onPointerDown={this.handlePointerDown}
        onPointerUp={this.handlePointerUp}
        onPointerLeave={this.handlePointerUp}
        onPointerCancel={this.handlePointerUp}
        onClick={this.handleClick}
        onKeyDown={this.handleKeyDown}
      >
        <slot name="awc-browser-placeholder"></slot>
        <span class="md-checkbox__target" part="target">
          <span class="md-checkbox__ripple-layer" aria-hidden="true">
          <awc-ripple disabled={isEffectivelyDisabled}></awc-ripple>
        </span>
        <span class="md-checkbox__state-layer" part="state-layer" aria-hidden="true"></span>

        <span class="md-checkbox__container" part="container">
          {/* Material Symbols glyphs — the same `check` awc-step draws for a
              completed step, so the two components' marks are identical rather
              than merely similar. (This replaced a hand-drawn SVG path whose
              stroke geometry never quite matched the font face.) */}
          <span class="md-checkbox__icon" part="icon" aria-hidden="true">
            <span
              key={this.ariaCheckedValue}
              class={{
                'material-symbols-outlined': true,
                'md-checkbox__glyph--entering': isSelected && this.glyphEntering,
              }}
            >
              {this.indeterminate ? 'remove' : 'check'}
            </span>
          </span>
        </span>
        </span>

        {supportingMessage && (
          <span
            id={`${this.uid}-support`}
            ref={(el) => { this.supportEl = el; }}
            part="supporting-text"
            role={hasError ? 'alert' : undefined}
            class={{
              'md-checkbox__support': true,
              'md-checkbox__support--error': hasError,
            }}
          >
            {supportingMessage}
          </span>
        )}

      </Host>
    );
  }

  componentDidLoad() {
    completeInitialInteractionMotion(this);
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
