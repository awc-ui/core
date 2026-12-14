import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { OverlayLifecycle } from '../../utils/overlay-lifecycle';
import { Component, Host, h, Prop, State, Event, EventEmitter, Element, Method, Watch } from '@stencil/core';

/**
 * @slot - Supporting text (overrides `message` prop)
 * @slot action - Custom action element (overrides `action` prop)
 * @slot close - Custom close element (overrides default X icon button)
 *
 * @part surface - Outer container surface
 * @part message - Supporting text wrapper
 * @part actions - Action button wrapper
 * @part close - Close button wrapper
 */
@Component({
  tag: 'awc-snackbar',
  styleUrls: ['../../utils/initial-motion.css', 'awc-snackbar.css'],
  shadow: true,
})
export class MdSnackbar {
  @Element() el!: HTMLElement;

  // ─── Public Props ──────────────────────────────────────────

  /** Whether the snackbar is visible */
  @Prop({ mutable: true, reflect: true }) open: boolean = false;

  /** Primary supporting text */
  @Prop() message: string = '';

  /** Action button label (leave empty for no action) */
  @Prop() action: string = '';

  /** Show a close (X) icon button */
  @Prop({ reflect: true }) closeable: boolean = false;

  /** Auto-dismiss after `autoHideDuration` ms (dismissive behavior) */
  @Prop() autoHide: boolean = true;

  /** Time in ms before auto-dismiss */
  @Prop() autoHideDuration: number = 4000;

  /** Screen position */
  @Prop({ reflect: true }) position:
    | 'bottom' | 'bottom-start' | 'bottom-end'
    | 'top' | 'top-start' | 'top-end'
    | 'start' | 'end' | 'center' = 'bottom';

  /** Stack action below text (for longer action labels) */
  @Prop({ reflect: true }) stacked: boolean = false;

  /**
   * Live-region politeness. `'polite'` (default) → `role="status"` /
   * `aria-live="polite"` (announced when idle). `'assertive'` → `role="alert"` /
   * `aria-live="assertive"` — interrupts the screen reader; use sparingly for
   * important / error messages.
   */
  @Prop({ reflect: true }) politeness: 'polite' | 'assertive' = 'polite';

  /** Accessible label for the close button. Localize per the page locale. */
  @Prop({ attribute: 'dismiss-label' }) dismissLabel: string = 'Dismiss';

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  // ─── Events ────────────────────────────────────────────────

  /** Emits when the snackbar becomes visible */
  @Event() mdOpen: EventEmitter<void>;

  /** Emits when the snackbar is dismissed, with reason */
  @Event() mdClose: EventEmitter<{ reason: 'auto' | 'action' | 'close' }>;

  /** Emits when the action button is clicked */
  @Event() mdAction: EventEmitter<void>;

  // ─── Internal State ────────────────────────────────────────

  @State() private hasSlottedAction = false;
  @State() private hasSlottedClose = false;
  private slotObserver?: MutationObserver;
  private hasLoaded = false;

  private autoHideTimer?: ReturnType<typeof setTimeout>;
  private rippleDismissTimer?: ReturnType<typeof setTimeout>;
  private timerRequested = false;
  private hovered = false;
  private focused = false;
  @State() private slottedMessage: string | null = null;
  private messageObserver?: MutationObserver;
  private overlayLifecycle = new OverlayLifecycle(() => this.el, () => this.open);

  /** Coerce autoHide — HTML attribute `auto-hide="false"` arrives as string "false" */
  private get isAutoHide(): boolean {
    return this.autoHide !== false && (this.autoHide as unknown) !== 'false';
  }

  // ─── Lifecycle ─────────────────────────────────────────────

  componentDidLoad() {
    try {
      this.hasLoaded = true;
      this.observeSlots();
      this.el.shadowRoot?.querySelector('slot:not([name])')?.addEventListener('slotchange', this.syncMessage);
      this.syncMessage();

      if (this.open) {
        this.onOpenChange(true, false);
      }
    } finally {
      this.overlayLifecycle.loaded();
      completeInitialInteractionMotion(this);
    }
  }

  disconnectedCallback() {
    disconnectInteractionMotion(this);
    this.overlayLifecycle.disconnect();
    this.messageObserver?.disconnect();
    this.messageObserver = undefined;
    this.clearInteraction();
    this.el.ownerDocument.defaultView?.removeEventListener('keydown', this.handleEscape);
    this.slotObserver?.disconnect();
    this.slotObserver = undefined;
  }

  private syncMessage = () => {
    const slot = this.el.shadowRoot?.querySelector<HTMLSlotElement>('slot:not([name])');
    // Fallback slot text belongs to the shadow tree and must keep following
    // the live message prop instead of being captured as authored content.
    const nodes = (slot?.assignedNodes({ flatten: false }) ?? []).filter(node => node.parentNode === this.el);
    const text = nodes.length ? nodes.map(node => node.textContent ?? '').join('') : null;
    if (text !== this.slottedMessage) this.slottedMessage = text;

    // A slotchange detects assignments. Watch the assigned content so an
    // update inside a retained slotted node also reaches the live region.
    if (!nodes.length) {
      this.messageObserver?.disconnect();
      this.messageObserver = undefined;
      return;
    }
    const Observer = this.el.ownerDocument.defaultView?.MutationObserver;
    if (Observer && !this.messageObserver && this.el.isConnected) {
      this.messageObserver = new Observer(this.syncMessage);
      this.messageObserver.observe(this.el, { subtree: true, childList: true, characterData: true });
    }
  };

  // ─── Watchers ──────────────────────────────────────────────

  /**
   * Lift this snackbar above any that are already open.
   *
   * All snackbars share one z-index token, and equal z-index falls back to DOM
   * order — so showing a snackbar declared earlier in the markup put it BEHIND
   * one already on screen. Ranking against the currently-open peers (rather
   * than counting every open ever) keeps the offset bounded by how many are up
   * at once, so it never climbs into the range of dialogs above it.
   */
  private raiseAboveOpenPeers() {
    const peers = Array.from(this.el.ownerDocument.querySelectorAll('awc-snackbar')).filter(
      (s) => s !== this.el && (s as HTMLAwcSnackbarElement).open,
    );
    const highest = peers.reduce(
      (max, s) => Math.max(max, Number((s as HTMLElement).style.getPropertyValue('--_stack-order')) || 0),
      0,
    );
    this.el.style.setProperty('--_stack-order', String(highest + 1));
  }

  @Watch('open')
  onOpenChange(newVal: boolean, _oldVal?: boolean) {
    const view = this.el.ownerDocument.defaultView;
    if (newVal) {
      this.overlayLifecycle.opened();
      this.raiseAboveOpenPeers();
      view?.addEventListener('keydown', this.handleEscape);
      this.mdOpen.emit();
      this.timerRequested = this.isAutoHide;
      this.scheduleAutoHide();
    } else {
      this.overlayLifecycle.closed();
      this.timerRequested = false;
      this.clearInteraction();
      view?.removeEventListener('keydown', this.handleEscape);
    }
  }

  // ─── Public Methods ────────────────────────────────────────

  /** Show the snackbar */
  @Method()
  async show() {
    if (!this.open) await this.overlayLifecycle.show(() => { this.open = true; });
  }

  /** Resolves when the current open cycle and its exit motion finish. */
  @Method()
  async whenClosed(): Promise<void> {
    await this.overlayLifecycle.whenClosed();
  }

  /** Hide the snackbar with an optional reason */
  @Method()
  async hide(reason: 'auto' | 'action' | 'close' = 'close') {
    this.overlayLifecycle.cancelOpen();
    if (!this.open) return;
    this.open = false;
    this.mdClose.emit({ reason });
  }

  // ─── Private ───────────────────────────────────────────────

  @Watch('autoHide')
  onAutoHideChange() {
    this.timerRequested = this.open && this.isAutoHide;
    this.scheduleAutoHide();
  }

  @Watch('autoHideDuration')
  onAutoHideDurationChange() { this.scheduleAutoHide(); }

  private startAutoHide() {
    // An action explicitly requests a fresh timer even when autoHide is false.
    this.timerRequested = true;
    this.scheduleAutoHide();
  }

  private scheduleAutoHide() {
    this.clearAutoHide();
    if (!this.open || !this.timerRequested || this.hovered || this.focused || !this.el.isConnected || this.rippleDismissTimer != null) return;
    this.autoHideTimer = setTimeout(() => {
      this.autoHideTimer = undefined;
      void this.hide('auto');
    }, this.autoHideDuration);
  }

  private clearAutoHide() {
    if (this.autoHideTimer != null) {
      clearTimeout(this.autoHideTimer);
      this.autoHideTimer = undefined;
    }
  }

  private clearInteraction() {
    this.clearAutoHide();
    clearTimeout(this.rippleDismissTimer);
    this.rippleDismissTimer = undefined;
    this.hovered = false;
    this.focused = false;
  }

  private handleActionClick = () => {
    if (!this.open || this.rippleDismissTimer != null) return;
    this.mdAction.emit();
    // Core actions start a fresh countdown even when opening did not start one.
    if (this.open) {
      this.startAutoHide();
    }
  };

  private handleCloseClick = () => {
    if (!this.open || this.rippleDismissTimer != null) return;
    this.clearAutoHide();
    this.rippleDismissTimer = setTimeout(() => { void this.hide(); }, 150);
  };

  private handleEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.repeat || !this.open || !this.closeable) return;
    const rank = Number(this.el.style.getPropertyValue('--_stack-order'));
    const newerPeer = Array.from(this.el.ownerDocument.querySelectorAll('awc-snackbar')).some(peer =>
      peer !== this.el && peer.open && peer.closeable &&
      Number(peer.style.getPropertyValue('--_stack-order')) > rank,
    );
    if (newerPeer) return;
    event.preventDefault();
    this.handleCloseClick();
  };

  /** Each interaction keeps the timer paused until BOTH hover and focus leave. */
  private handleSurfaceEnter = () => { this.hovered = true; this.clearAutoHide(); };
  private handleSurfaceLeave = () => { this.hovered = false; this.scheduleAutoHide(); };
  private handleSurfaceFocusIn = () => { this.focused = true; this.clearAutoHide(); };
  private handleSurfaceFocusOut = (e: FocusEvent) => {
    const surface = e.currentTarget as HTMLElement;
    if (e.relatedTarget && (surface.contains(e.relatedTarget as Node) || this.el.contains(e.relatedTarget as Node))) return;
    this.focused = false;
    this.scheduleAutoHide();
  };

  private readSlots = () => {
    const children = Array.from(this.el.children);
    this.hasSlottedAction = children.some(child => child.getAttribute('slot') === 'action');
    this.hasSlottedClose = children.some(child => child.getAttribute('slot') === 'close');
  };

  private observeSlots() {
    this.readSlots();
    const Observer = this.el.ownerDocument.defaultView?.MutationObserver;
    if (Observer && !this.slotObserver) {
      this.slotObserver = new Observer(this.readSlots);
      this.slotObserver.observe(this.el, { childList: true, subtree: true, attributes: true, attributeFilter: ['slot'] });
    }
  }

  // ─── Render ────────────────────────────────────────────────

  render() {
    const hasAction = !!this.action || this.hasSlottedAction;
    const hasClose = this.closeable || this.hasSlottedClose;

    return (
      <Host
        class={{
          'md-snackbar': true,
          'md-snackbar--open': this.open,
          'md-snackbar--stacked': this.stacked,
          [`md-snackbar--${this.position}`]: true,
          'md-snackbar--with-action': hasAction,
          'md-snackbar--with-close': hasClose,
        }}
      >
        <span
          class="md-snackbar__announcement"
          role={this.politeness === 'assertive' ? 'alert' : 'status'}
          aria-live={this.politeness}
          aria-atomic="true"
        >{this.open ? this.slottedMessage ?? this.message : ''}</span>
        <div
          class="md-snackbar__surface"
          part="surface"
          inert={!this.open}
          onMouseEnter={this.handleSurfaceEnter}
          onMouseLeave={this.handleSurfaceLeave}
          onFocusin={this.handleSurfaceFocusIn}
          onFocusout={this.handleSurfaceFocusOut}
        >
          <span class="md-snackbar__message" part="message" aria-hidden={this.slottedMessage === null ? 'true' : null}>
            <slot>{this.message}</slot>
          </span>

          {hasAction && (
            <div class="md-snackbar__actions" part="actions">
              <slot name="action">
                {this.action && (
                  <awc-button
                    variant="text"
                    size="sm"
                    class="md-snackbar__action-btn"
                    onClick={this.handleActionClick}
                  >
                    {this.action}
                  </awc-button>
                )}
              </slot>
            </div>
          )}

          {hasClose && (
            <div class="md-snackbar__close" part="close">
              <slot name="close">
                {this.closeable && (
                  <awc-icon-button
                    variant="standard"
                    icon="close"
                    aria-label={this.dismissLabel}
                    onClick={this.handleCloseClick}
                    exportparts="icon:close-icon"
                  ></awc-icon-button>
                )}
              </slot>
            </div>
          )}
        </div>
      </Host>
    );
  }

  componentWillLoad() {
    beginInitialInteractionMotion(this);
    this.readSlots();
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
  }

  connectedCallback() {
    reconnectInteractionMotion(this);
    this.overlayLifecycle.connected();
    if (this.hasLoaded) {
      this.observeSlots();
      this.syncMessage();
      if (this.open) {
        // A retained open cycle may have an action-requested countdown.
        this.scheduleAutoHide();
        this.el.ownerDocument.defaultView?.addEventListener('keydown', this.handleEscape);
      }
    }
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
