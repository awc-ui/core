import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { Component, Host, h, Prop, Event, EventEmitter, Element } from '@stencil/core';
import { triggerRipple } from '../../utils/ripple';

type SplitButtonPart = 'leading' | 'trailing';
type ControlsTrigger = HTMLButtonElement & { ariaControlsElements?: Element[] | null };

@Component({
  tag: 'awc-split-button',
  styleUrls: ['../../utils/initial-motion.css', 'awc-split-button.css'],
  shadow: true,
})
export class MdSplitButton {
  @Element() el!: HTMLElement;

  /** Color variant */
  @Prop() variant: 'elevated' | 'filled' | 'tonal' | 'outlined' = 'filled';

  /** Size */
  @Prop() size: 'xs' | 'sm' | 'md' | 'lg' | 'xl' = 'sm';

  /** Disable the entire split button */
  @Prop({ reflect: true }) disabled: boolean = false;

  /** Visually disabled but remains focusable for screen readers */
  @Prop({ reflect: true, attribute: 'soft-disabled' }) softDisabled: boolean = false;

  /** Material Symbols icon name for the leading button */
  @Prop() icon: string = '';

  /** Leading button label text */
  @Prop() label: string = '';

  /** Trailing button icon (default: keyboard_arrow_down) */
  @Prop() trailingIcon: string = 'keyboard_arrow_down';

  /** Whether the trailing button is in "open/checked" state */
  @Prop({ mutable: true, reflect: true, attribute: 'trailing-checked' }) trailingChecked: boolean = false;

  /**
   * Accessible label for the trailing (menu-toggle) button. Localize per the
   * page locale. (WCAG 4.1.2 — the icon-only trailing button needs a name.)
   */
  @Prop({ attribute: 'menu-label' }) menuLabel: string = 'Toggle menu';

  /**
   * `aria-haspopup` value for the trailing button — the kind of popup it opens.
   * Defaults to `'menu'` (the split-button menu-trigger pattern). Set to
   * `'false'` when the trailing button toggles state rather than opening a popup.
   */
  @Prop({ attribute: 'haspopup' }) haspopup:
    | 'menu' | 'listbox' | 'dialog' | 'grid' | 'tree' | 'true' | 'false' = 'menu';

  /**
   * `id` of the element the trailing button controls (the menu/listbox it
   * opens). Wires `aria-controls` so assistive tech links trigger → popup.
   */
  @Prop() controls: string = '';

  /**
   * Stretch the split button to fill its container. The leading segment grows
   * and its label truncates with an ellipsis when space is tight; the trailing
   * toggle keeps its intrinsic width.
   */
  @Prop({ reflect: true, attribute: 'full-width' }) fullWidth: boolean = false;

  /** Enable/disable ripple */
  @Prop() ripple: boolean = true;

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  /** Fired when the leading button is activated */
  @Event() mdLeadingClick: EventEmitter<void>;

  /** Fired when the trailing button is toggled */
  @Event() mdTrailingClick: EventEmitter<{ checked: boolean }>;

  private controlsRoot?: Document | ShadowRoot;
  private controlsObserver?: MutationObserver;

  private clearControlsObserver() {
    this.controlsObserver?.disconnect();
    this.controlsObserver = undefined;
    this.controlsRoot = undefined;
  }

  private syncPopupReference = () => {
    const target = this.el.shadowRoot?.querySelector<ControlsTrigger>('[part="trailing"]');
    const root = this.el.getRootNode();
    if (!target || !this.el.isConnected || !('ariaControlsElements' in target) || !('getElementById' in root)) {
      this.clearControlsObserver();
      return;
    }
    const lookup = root as Document | ShadowRoot;
    const popup = this.controls ? lookup.getElementById(this.controls) : null;
    if (popup) {
      if (target.ariaControlsElements?.[0] !== popup) target.ariaControlsElements = [popup];
    } else if (target.getAttribute('aria-controls') === '') {
      if (this.controls) target.setAttribute('aria-controls', this.controls);
      else target.removeAttribute('aria-controls');
    }

    if (!this.controls) {
      this.clearControlsObserver();
    } else if (this.controlsRoot !== lookup && typeof MutationObserver === 'function') {
      this.clearControlsObserver();
      this.controlsRoot = lookup;
      this.controlsObserver = new MutationObserver(this.syncPopupReference);
      this.controlsObserver.observe(lookup, {
        attributes: true, attributeFilter: ['id'], childList: true, subtree: true,
      });
    }
  };

  private get isDisabled() {
    return this.disabled || this.softDisabled;
  }

  componentDidLoad() {
    try {
      if (
        typeof window !== 'undefined' &&
        window.__STENCIL_DEV_MODE__ !== false
      ) {
        if (!this.label && !this.el.hasAttribute('aria-label')) {
          console.warn(
            `[awc-split-button] WCAG 1.1.1: Leading button is missing an accessible name. ` +
            `Provide a label prop or aria-label attribute.`,
            this.el,
          );
        }
      }
} finally {
      completeInitialInteractionMotion(this);
    }
  }

  private activate(part: SplitButtonPart, showRipple: boolean): boolean {
    if (this.isDisabled) return false;

    let callback: ((checked?: boolean) => void) | undefined;
    let register: ((handler: (checked?: boolean) => void) => void) | undefined = handler => { callback = handler; };
    const activation = new CustomEvent('awc-split-button-activate', {
      detail: { part, onActivated(handler: (checked?: boolean) => void) { register?.(handler); } },
      bubbles: false,
      cancelable: true,
    });
    let admitted: boolean;
    try {
      admitted = this.el.dispatchEvent(activation);
    } finally {
      register = undefined;
    }
    const notify = callback;
    callback = undefined;
    if (!admitted) return false;

    if (showRipple) {
      triggerRipple(this.el, `.md-split-button__${part} awc-ripple`);
    }

    if (part === 'leading') {
      notify?.();
      this.mdLeadingClick.emit();
    } else {
      const checked = !this.trailingChecked;
      this.trailingChecked = checked;
      notify?.(checked);
      this.mdTrailingClick.emit({ checked });
    }
    return true;
  }

  private handleClick(e: MouseEvent, part: SplitButtonPart) {
    e.stopPropagation();
    if (!this.activate(part, false)) {
      e.preventDefault();
    }
  }

  private handleKeyDown(e: KeyboardEvent, part: SplitButtonPart) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.activate(part, true);
    }
  }

  render() {
    const hasIcon = !!this.icon;

    return (
      <Host
        class={{
          'md-split-button': true,
          [`md-split-button--${this.variant}`]: true,
          [`md-split-button--${this.size}`]: true,
          'md-split-button--disabled': this.isDisabled,
          'md-split-button--trailing-checked': this.trailingChecked,
          'md-split-button--with-icon': hasIcon,
          'md-split-button--full-width': this.fullWidth,
        }}
      >
        <button
          class="md-split-button__leading"
          part="leading"
          disabled={this.disabled}
          aria-disabled={this.isDisabled ? 'true' : undefined}
          aria-label={!this.label ? this.el.getAttribute('aria-label') ?? undefined : undefined}
          tabindex={this.disabled ? -1 : 0}
          onClick={e => this.handleClick(e, 'leading')}
          onKeyDown={e => this.handleKeyDown(e, 'leading')}
        >
          {this.ripple && <awc-ripple disabled={this.isDisabled}></awc-ripple>}
          <span class="md-split-button__leading-state-layer" part="leading-state-layer" aria-hidden="true"></span>
          {hasIcon && (
            <span class="md-split-button__icon material-symbols-outlined" part="icon" aria-hidden="true">
              {this.icon}
            </span>
          )}
          {this.label && <span class="md-split-button__label" part="label">{this.label}</span>}
          <slot></slot>
        </button>

        <button
          class={{
            'md-split-button__trailing': true,
            'md-split-button__trailing--checked': this.trailingChecked,
          }}
          part="trailing"
          disabled={this.disabled}
          aria-disabled={this.isDisabled ? 'true' : undefined}
          aria-haspopup={this.haspopup === 'false' ? undefined : this.haspopup}
          aria-expanded={String(this.trailingChecked)}
          aria-controls={this.controls || undefined}
          aria-label={this.menuLabel}
          tabindex={this.disabled ? -1 : 0}
          onClick={e => this.handleClick(e, 'trailing')}
          onKeyDown={e => this.handleKeyDown(e, 'trailing')}
        >
          {this.ripple && <awc-ripple disabled={this.isDisabled}></awc-ripple>}
          <span class="md-split-button__trailing-state-layer" part="trailing-state-layer" aria-hidden="true"></span>
          <span class="md-split-button__trailing-icon material-symbols-outlined" part="trailing-icon" aria-hidden="true">
            {this.trailingIcon}
          </span>
        </button>
      </Host>
    );
  }

  componentWillLoad() {
    beginInitialInteractionMotion(this);
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
    this.syncPopupReference();
  }

  connectedCallback() {
    reconnectInteractionMotion(this);
    this.syncPopupReference();
  }

  disconnectedCallback() {
    disconnectInteractionMotion(this);
    this.clearControlsObserver();
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
