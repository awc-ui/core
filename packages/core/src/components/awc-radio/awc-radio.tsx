import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { notifyFormLifecycle } from '../../utils/form-lifecycle';
import { createId } from '../../utils/id';
import { AttachInternals, Component, Element, Event, EventEmitter, Host, Listen, Method, Prop, State, Watch, h } from '@stencil/core';
import { triggerRipple } from '../../utils/ripple';
import {
  InlineValidationPresenter,
  setFormValue,
  setValidityState,
  checkValidityOf,
  reportValidityOf,
  getValidityOf,
} from '../../utils/form';

@Component({
  tag: 'awc-radio',
  styleUrls: ['../../utils/initial-motion.css', 'awc-radio.css'],
  shadow: true,
  formAssociated: true,
})
export class MdRadio {
  @Element() el!: HTMLElement;

  /**
   * Form-association handle. Radios previously declared `name`/`value` but were
   * NOT form-associated, so a checked radio never reached FormData at all — the
   * group looked wired up and submitted nothing.
   */
  @AttachInternals() internals!: ElementInternals;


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
    'Please select one of these options.';

  /** Message set via setCustomValidity(); non-empty wins over valueMissing. */
  private customValidityMessage = '';

  private uid = createId('md-radio');
  @State() private validationMessage = '';
  private supportEl?: HTMLSpanElement;
  private validationPresenter = new InlineValidationPresenter({
    host: () => this.el,
    validity: () => getValidityOf(this.internals),
    message: (message) => { this.validationMessage = message; },
    focus: () => this.setFocus(),
  });

  @Watch('name')
  onNameChange(_name: string, previous: string) {
    this.validationPresenter.reset();
    if (this.checked) this.uncheckOthers(this.el);
    this.syncGroupValidity();
    if (previous) {
      this.groupPeers(previous).forEach(radio => { void radio.syncValidityFromGroup?.(); });
    }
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
  }


  /** Drives aria-invalid on the host. */
  @State() private invalid = false;

  /** `checked` at first render, restored on form reset (native radio behaviour). */
  private defaultChecked = false;

  // ─── Public Props ──────────────────────────────────────────

  /** Whether the radio button is selected */
  @Prop({ mutable: true, reflect: true }) checked: boolean = false;

  /** Disables the radio button */
  @Prop({ reflect: true }) disabled: boolean = false;

  /** Soft-disabled: disabled visuals but remains focusable for discoverability */
  @Prop({ reflect: true, attribute: 'soft-disabled' }) softDisabled: boolean = false;

  /** Whether the radio is required in a form */
  @Prop({ reflect: true }) required: boolean = false;

  /** Form name — radios sharing a name form an exclusive group */
  @Prop({ reflect: true }) name: string = '';

  /** Form value submitted when checked */
  @Prop({ reflect: true }) value: string = '';

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  // ─── Events ────────────────────────────────────────────────

  /** Emits when the checked state changes via user interaction */
  @Event() mdChange: EventEmitter<{ checked: boolean; value: string }>;

  /** Emits when the radio receives focus */
  @Event() mdFocus: EventEmitter<void>;

  /** Emits when the radio loses focus */
  @Event() mdBlur: EventEmitter<void>;

  // ─── Internal State ────────────────────────────────────────

  @State() private pressed = false;
  @State() private focused = false;
  @State() private programmaticFocus = false;
  @State() private managedTabIndex = '0';

  private parentLabel: HTMLLabelElement | null = null;

  private get isDisabled() {
    return this.disabled || this.softDisabled;
  }

  // ─── Lifecycle ─────────────────────────────────────────────

  connectedCallback() {
    reconnectInteractionMotion(this);
    this.parentLabel = this.el.closest('label');
    this.parentLabel?.addEventListener('click', this.handleLabelClick);
  }

  componentWillLoad() {
    beginInitialInteractionMotion(this);
    this.defaultChecked = this.checked;
    this.syncFormValue();
  }

  componentDidLoad() {
    try {
      // Group validity depends on SIBLINGS, which may not have upgraded when this
      // radio first rendered. Re-sync once the whole group exists, or a group
      // whose pre-checked member upgraded last would report itself empty.
      this.syncGroupValidity();
    } finally {
      completeInitialInteractionMotion(this);
    }
  }

  disconnectedCallback() {
    disconnectInteractionMotion(this);
    this.parentLabel?.removeEventListener('click', this.handleLabelClick);
    this.parentLabel = null;
  }

  // ─── Watchers ──────────────────────────────────────────────

  @Watch('checked')
  onCheckedChange(newVal: boolean) {
    if (newVal) {
      this.uncheckOthers(this.el);
    }
    this.syncFormValue();
    // Runs for BOTH directions. Checking this radio satisfies `required` for
    // every member of the group; unchecking the last one must put the group
    // back into valueMissing. Either way every member re-publishes, not just
    // this one, because validity here is a property of the group.
    this.syncGroupValidity();
  }

  @Watch('required')
  @Watch('valueMissingLabel')
  onValidityInputChange() {
    this.syncGroupValidity();
  }

  /** Only the checked member of a name group submits — native radio semantics. */
  @Watch('value')
  syncFormValue() {
    setFormValue(this.internals, this.checked ? this.value || 'on' : null);
  }

  private groupPeers(name = this.name) {
    type Peer = HTMLElement & Partial<Pick<MdRadio, 'name' | 'checked' | 'disabled' | 'softDisabled' | 'required' | 'syncValidityFromGroup'>>;
    if (!name) return [this.el as Peer];
    const root = this.el.getRootNode() as Document | ShadowRoot | HTMLElement;
    return Array.from(root.querySelectorAll<Peer>('awc-radio')).filter(radio =>
      (radio.name ?? radio.getAttribute('name')) === name,
    );
  }

  private get groupHasSelection(): boolean {
    return this.checked || this.groupPeers().some(radio => radio.checked ?? radio.hasAttribute('checked'));
  }

  private get groupIsRequired(): boolean {
    return this.required || this.groupPeers().some(radio => radio.required ?? radio.hasAttribute('required'));
  }

  private syncValidity() {
    // See awc-checkbox: WCAG 3.3.1 requires the invalid state to be exposed
    // programmatically. For a radio the condition is a GROUP property, so every
    // member reports invalid while the group has no selection — which is what a
    // screen reader user hears whichever member they land on.
    this.invalid = this.customValidityMessage
      ? true
      : this.groupIsRequired && !this.groupHasSelection;
    setValidityState(this.internals, {
      missing: this.groupIsRequired && !this.groupHasSelection,
      missingMessage: this.valueMissingLabel,
      customMessage: this.customValidityMessage,
    });
    this.validationPresenter.refresh();
    this.emitValidityChange();
  }

  /** Re-publish validity and the tab stop for every radio in the group. */
  private syncGroupValidity() {
    this.updateRovingTabIndex();
    this.syncValidity();
    this.groupPeers().forEach(radio => {
      if (radio !== this.el) void radio.syncValidityFromGroup?.();
    });
  }

  /** Internal group-coordination hook, also used after a managed DOM batch. */
  @Method()
  async syncValidityFromGroup() {
    this.updateRovingTabIndex();
    this.syncValidity();
  }

  /** Restore the initial selection when the owning form is reset. */
  formDisabledCallback(disabled: boolean) {
    if (disabled) queueMicrotask(() => this.validationPresenter.reset());
  }

  formResetCallback() {
    this.validationPresenter.reset();
    this.checked = this.defaultChecked;
    this.syncGroupValidity();
    notifyFormLifecycle(this.el, 'formReset', this.checked);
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

  @Method()
  async reportValidity(): Promise<boolean> {
    return reportValidityOf(this.internals);
  }

  @Method()
  async setCustomValidity(message: string) {
    this.customValidityMessage = message;
    this.syncValidity();
  }

  @Watch('disabled')
  onDisabledChange() {
    this.syncGroupValidity();
  }

  // ─── Public Methods ────────────────────────────────────────

  /** Programmatically focus the radio */
  @Method()
  async setFocus() {
    // Script-initiated focus does not trigger :focus-visible, so flag it
    // explicitly to render the focus ring.
    this.programmaticFocus = true;
    this.el.focus();
  }

  /** Programmatically blur the radio */
  @Method()
  async setBlur() {
    this.el.blur();
  }

  /**
   * Programmatically select this radio and uncheck siblings.
   * Emits mdChange like a user interaction.
   */
  @Method()
  async select() {
    if (this.isDisabled || this.checked) return;
    this.checked = true;
    this.mdChange.emit({ checked: true, value: this.value });
  }

  // ─── Private — Roving tabindex (WAI-ARIA Radio Group) ─────

  /**
   * WAI-ARIA: only the active radio in a group receives Tab focus.
   *  - checked radio → tabindex 0
   *  - no radio checked → first enabled radio → tabindex 0
   *  - all others → tabindex -1
   *  - disabled → always tabindex -1
   *  - no name (standalone) → tabindex 0
   */
  private updateRovingTabIndex() {
    if (this.disabled) {
      this.managedTabIndex = '-1';
      return;
    }
    if (this.checked) {
      this.managedTabIndex = '0';
      return;
    }
    if (!this.name) {
      this.managedTabIndex = '0';
      return;
    }

    const siblings = this.groupPeers();
    const anyChecked = siblings.some(radio => radio !== this.el && (radio.checked ?? radio.hasAttribute('checked')));
    if (anyChecked) {
      this.managedTabIndex = '-1';
      return;
    }

    const firstEnabled = siblings.find(radio => !(radio.disabled ?? radio.hasAttribute('disabled')));
    this.managedTabIndex = firstEnabled === this.el ? '0' : '-1';
  }

  // ─── Private — Handlers ───────────────────────────────────

  private handleLabelClick = (e: MouseEvent) => {
    if (!e.composedPath().includes(this.el)) {
      this.handleClick();
    }
  };

  private handleClick = () => {
    if (this.isDisabled || this.checked) return;
    this.checked = true;
    this.mdChange.emit({ checked: true, value: this.value });
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.isDisabled) return;

    if (e.key === ' ') {
      e.preventDefault();
      this.pressed = true;
      this.handleClick();
      triggerRipple(this.el);
      setTimeout(() => { this.pressed = false; }, 150);
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      this.focusSibling(1);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      this.focusSibling(-1);
    }
  };

  private handleFocus = () => {
    this.focused = true;
    this.mdFocus.emit();
  };

  private handleBlur = () => {
    this.focused = false;
    this.programmaticFocus = false;
    this.mdBlur.emit();
  };

  private handlePointerDown = () => {
    // Pointer interaction should not keep the programmatic focus ring.
    this.programmaticFocus = false;
    if (!this.isDisabled) this.pressed = true;
  };

  private handlePointerUp = () => {
    this.pressed = false;
  };

  // ─── Private — Group management ───────────────────────────

  /** Uncheck all radios in the group except the given element */
  private uncheckOthers(keepChecked: HTMLElement) {
    if (!this.name) return;
    this.groupPeers().forEach(radio => {
      if (radio === keepChecked) return;
      if (radio.checked) radio.checked = false;
      else if (radio.checked === undefined) radio.removeAttribute('checked');
    });
  }

  /**
   * Focus next/previous sibling radio in the group.
   * Arrow keys move focus AND check the newly focused button (WAI-ARIA).
   * Skips disabled and soft-disabled radios.
   */
  private focusSibling(direction: 1 | -1) {
    if (!this.name) return;
    const enabled = this.groupPeers().filter(radio =>
      !(radio.disabled ?? radio.hasAttribute('disabled')) && !(radio.softDisabled ?? radio.hasAttribute('soft-disabled')),
    );
    if (enabled.length === 0) return;

    const idx = enabled.indexOf(this.el);
    const next = (idx + direction + enabled.length) % enabled.length;
    const target = enabled[next];
    target.focus();
    if (target.checked === undefined) target.setAttribute('checked', '');
    else target.checked = true;
    triggerRipple(target);
    target.dispatchEvent(new CustomEvent('mdChange', {
      detail: { checked: true, value: (target as HTMLElement & { value?: string }).value ?? target.getAttribute('value') ?? '' },
      bubbles: true,
      composed: true,
    }));
  }

  // ─── Render ────────────────────────────────────────────────

  render() {
    const isEffectivelyDisabled = this.isDisabled;

    return (
      <Host
        class={{
          'md-radio': true,
          'md-radio--checked': this.checked,
          'md-radio--unchecked': !this.checked,
          'md-radio--disabled': isEffectivelyDisabled,
          'md-radio--pressed': this.pressed,
          'md-radio--focused': this.focused,
          'md-radio--focus-ring': this.programmaticFocus,
          'md-radio--has-support': !!this.validationMessage,
        }}
        role="radio"
        aria-invalid={this.invalid ? 'true' : undefined}
        aria-checked={String(this.checked)}
        aria-disabled={isEffectivelyDisabled ? 'true' : undefined}
        aria-required={this.required ? 'true' : undefined}
        tabindex={this.managedTabIndex}
        onClick={this.handleClick}
        onKeyDown={this.handleKeyDown}
        onFocus={this.handleFocus}
        onBlur={this.handleBlur}
        onPointerDown={this.handlePointerDown}
        onPointerUp={this.handlePointerUp}
        onPointerLeave={this.handlePointerUp}
        onPointerCancel={this.handlePointerUp}
      >
        <span class="md-radio__target">
          <span class="md-radio__ripple-layer" aria-hidden="true">
            <awc-ripple disabled={isEffectivelyDisabled}></awc-ripple>
          </span>
          <span class="md-radio__state-layer" part="state-layer" aria-hidden="true"></span>

          <span class="md-radio__container" part="container" aria-hidden="true">
            <span class="md-radio__outer" part="outer-circle"></span>
            <span class="md-radio__inner" part="inner-circle"></span>
          </span>

          <input
            type="radio"
            class="md-radio__native"
            checked={this.checked}
            disabled={this.disabled}
            required={this.required}
            name={this.name}
            value={this.value}
            aria-hidden="true"
            aria-invalid={this.invalid ? 'true' : undefined}
            aria-describedby={this.validationMessage ? `${this.uid}-support` : undefined}
            tabindex="-1"
            onChange={() => {}}
          />
        </span>
        {this.validationMessage && (
          <span
            id={`${this.uid}-support`}
            ref={(el) => { this.supportEl = el; }}
            class="md-radio__support"
            role="alert"
          >
            {this.validationMessage}
          </span>
        )}
      </Host>
    );
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
