import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { createId } from '../../utils/id';
import { Component, Host, h, Prop, Event, EventEmitter, Method, Watch, State, Element } from '@stencil/core';
import { OverlayLifecycle } from '../../utils/overlay-lifecycle';
import { acquireOverlayModal, requestOverlayClose } from '../../utils/overlay-modal';

/**
 * MD3 Side sheet — anchored panel for secondary content and actions.
 *
 * @slot - Main content
 * @slot headline - Custom headline content
 * @slot back - Custom back icon element (modal only)
 * @slot actions - Bottom action buttons (optional)
 * @slot close - Custom close element (replaces default close icon button)
 *
 * @part scrim - Modal scrim overlay
 * @part container - Sheet surface
 * @part header - Header row (headline + close)
 * @part headline - Headline text
 * @part close - Close button wrapper
 * @part divider-top - Top divider (between header and content)
 * @part divider-bottom - Bottom divider (between content and actions)
 * @part content - Scrollable content area
 * @part actions - Bottom action bar
 */
@Component({
  tag: 'awc-side-sheet',
  styleUrls: ['../../utils/initial-motion.css', 'awc-side-sheet.css'],
  shadow: true,
})
export class MdSideSheet {
  @Element() el!: HTMLElement;

  private overlayLifecycle = new OverlayLifecycle(() => this.el, () => this.open);

  /** Whether the sheet is visible */
  @Prop({ mutable: true, reflect: true }) open: boolean = false;

  /** `standard` coexists with page content; `modal` overlays with scrim */
  @Prop({ reflect: true }) variant: 'standard' | 'modal' = 'standard';

  /** Which edge the sheet is anchored to */
  @Prop({ reflect: true }) side: 'start' | 'end' = 'end';

  /** Headline text (or use the headline slot) */
  @Prop() headline: string = '';

  /** Show close icon button */
  @Prop({ reflect: true }) closeable: boolean = true;

  /** Show optional back navigation icon (modal only) */
  @Prop({ reflect: true, attribute: 'show-back' }) showBack: boolean = false;

  /** Whether clicking the scrim closes the sheet (modal only) */
  @Prop({ attribute: 'scrim-dismissible' }) scrimDismissible: boolean = true;

  /** Show divider between header and content */
  @Prop({ reflect: true, attribute: 'top-divider' }) topDivider: boolean = false;

  /** Show divider between content and actions */
  @Prop({ reflect: true, attribute: 'bottom-divider' }) bottomDivider: boolean = false;

  /** Detached style with rounded corners and margin */
  @Prop({ reflect: true }) detached: boolean = false;

  /** Custom aria-label for the container */
  @Prop({ attribute: 'aria-label' }) sheetAriaLabel: string = '';

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  // ── Events ──────────────────────────────────────────────

  /** Emits when the sheet opens */
  @Event() mdOpen: EventEmitter<void>;

  /** Emits when the sheet closes */
  @Event() mdClose: EventEmitter<void>;

  /** Emits when dismissed via scrim click or Escape */
  @Event({ cancelable: true }) mdCancel: EventEmitter<void>;

  /** Emits when the back button is pressed (modal only) */
  @Event() mdBack: EventEmitter<void>;

  // ── Internal state ──────────────────────────────────────

  @State() private hasActions = false;

  private slotObserver?: MutationObserver;
  private containerEl!: HTMLElement;
  private releaseModal?: () => void;
  private openFocusFrame?: number;
  private headlineId = createId('md-side-sheet-headline');

  // ── Lifecycle ───────────────────────────────────────────

  connectedCallback() {
    reconnectInteractionMotion(this);
    this.overlayLifecycle.connected();
    if (this.open) this.syncModal();
    this.syncActions();
    // React can append children after the host connects. The actions slot is
    // conditional, so its own slotchange cannot discover the first insertion.
    // Observe only changes that affect this host's direct slot assignments.
    if (typeof MutationObserver !== 'undefined') {
      this.slotObserver = new MutationObserver((records) => {
        if (records.some((record) => record.type === 'childList'
          ? record.target === this.el
          : record.target.parentNode === this.el)) {
          this.syncActions();
        }
      });
      this.slotObserver.observe(this.el, {
        childList: true,
        attributes: true,
        attributeFilter: ['slot'],
        subtree: true,
      });
    }
  }

  componentWillLoad() {
    beginInitialInteractionMotion(this);
    this.syncActions();
  }

  componentDidLoad() {
    try {
      this.syncActions();
      this.overlayLifecycle.loaded();

      if (this.open) {
        this.onOpenChange(true);
      }
    } finally {
      completeInitialInteractionMotion(this);
    }
  }

  disconnectedCallback() {
    disconnectInteractionMotion(this);
    this.slotObserver?.disconnect();
    this.slotObserver = undefined;
    this.overlayLifecycle.disconnect();
    this.leaveModal();
  }

  private syncActions = () => {
    // Nested slot attributes belong to their own component, not this sheet.
    this.hasActions = Array.from(this.el.children).some((child) => child.getAttribute('slot') === 'actions');
  };

  // ── Watchers ────────────────────────────────────────────

  @Watch('open')
  onOpenChange(open: boolean) {
    if (open) {
      this.overlayLifecycle.opened();
      this.syncModal();
      this.mdOpen.emit();
    } else {
      this.overlayLifecycle.closed();
      if (this.containerEl) this.containerEl.inert = true;
      this.leaveModal();
      this.mdClose.emit();
    }
  }

  @Watch('variant')
  private syncModal() {
    if (!(this.open && this.variant === 'modal')) {
      this.leaveModal();
      return;
    }
    if (!this.containerEl || this.releaseModal) return;
    this.containerEl.inert = false;
    this.releaseModal = acquireOverlayModal(this.el, this.containerEl, {
      focus: () => this.focusFirst(),
      trapOutsideFocus: true,
      onEscape: this.handleEscape,
    });
    this.openFocusFrame = requestAnimationFrame(() => {
      this.openFocusFrame = undefined;
      if (this.open && this.el.isConnected && !this.el.hasAttribute('data-awc-overlay-covered')) this.focusFirst();
    });
  }

  private leaveModal() {
    if (this.openFocusFrame !== undefined) {
      cancelAnimationFrame(this.openFocusFrame);
      this.openFocusFrame = undefined;
    }
    const release = this.releaseModal;
    this.releaseModal = undefined;
    release?.();
  }

  @Method()
  async show() {
    await this.overlayLifecycle.show(() => { this.open = true; });
  }

  /** Resolves after the current open cycle and shell exit motion finish; safe to unmount afterward. */
  @Method()
  async whenClosed(): Promise<void> {
    await this.overlayLifecycle.whenClosed();
  }

  @Method()
  async close() {
    this.overlayLifecycle.cancelOpen();
    this.open = false;
  }

  private handleEscape = (event: KeyboardEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (!this.scrimDismissible) return;
    this.requestClose('escape');
  };

  // ── Focus guard handlers (sentinel elements) ────────────

  private handleStartGuardFocus = () => {
    const focusable = this.getFocusableElements();
    if (focusable.length > 0) {
      focusable[focusable.length - 1].focus();
    } else {
      this.containerEl?.focus();
    }
  };

  private handleEndGuardFocus = () => {
    const focusable = this.getFocusableElements();
    if (focusable.length > 0) {
      focusable[0].focus();
    } else {
      this.containerEl?.focus();
    }
  };

  // ── Private handlers ────────────────────────────────────

  private requestClose(reason: 'escape' | 'scrim' | 'close-button') {
    if (!this.open || this.el.hasAttribute('data-awc-overlay-covered')) return;
    if (this.mdCancel.emit().defaultPrevented) return;
    if (requestOverlayClose(this.el, reason)) this.open = false;
  }

  private handleScrimClick = () => {
    if (this.scrimDismissible) this.requestClose('scrim');
  };

  private handleCloseClick = () => this.requestClose('close-button');

  private handleBackClick = () => {
    this.mdBack.emit();
  };

  // ── Focus management (modal) ────────────────────────────

  private focusFirst() {
    if (!this.containerEl) return;
    const focusable = this.getFocusableElements();
    if (focusable.length > 0) {
      focusable[0].focus();
    } else {
      this.containerEl.focus();
    }
  }

  private getFocusableElements(): HTMLElement[] {
    const selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), awc-icon-button:not([disabled]), awc-button:not([disabled]), awc-text-field:not([disabled]), awc-checkbox:not([disabled]), awc-switch:not([disabled]), awc-radio:not([disabled]), awc-slider:not([disabled])';

    const shadowEls = Array.from(
      this.containerEl?.querySelectorAll(selector) ?? [],
    ) as HTMLElement[];

    const slots = this.containerEl?.querySelectorAll('slot') ?? [];
    const slottedEls: HTMLElement[] = [];
    slots.forEach((slot) => {
      const assigned = (slot as HTMLSlotElement).assignedElements({ flatten: true });
      assigned.forEach((el) => {
        if ((el as HTMLElement).matches?.(selector)) {
          slottedEls.push(el as HTMLElement);
        }
        const nested = (el as HTMLElement).querySelectorAll?.(selector);
        if (nested) slottedEls.push(...(Array.from(nested) as HTMLElement[]));
      });
    });

    return [...shadowEls, ...slottedEls];
  }

  // ── Render ──────────────────────────────────────────────

  render() {
    const isModal = this.variant === 'modal';
    const hasHeadline = !!this.headline;
    const showBackBtn = isModal && this.showBack;

    return (
      <Host
        class={{
          'md-side-sheet': true,
          [`md-side-sheet--${this.variant}`]: true,
          [`md-side-sheet--${this.side}`]: true,
          'md-side-sheet--open': this.open,
          'md-side-sheet--detached': this.detached,
        }}
      >
        {isModal && (
          <div
            class="md-side-sheet__scrim"
            part="scrim"
            aria-hidden="true"
            onClick={this.handleScrimClick}
          ></div>
        )}

        <div
          class="md-side-sheet__container"
          part="container"
          role={isModal ? 'dialog' : 'region'}
          aria-modal={isModal ? 'true' : undefined}
          aria-labelledby={hasHeadline ? this.headlineId : undefined}
          aria-label={this.sheetAriaLabel || (!hasHeadline ? 'Side sheet' : undefined)}
          aria-hidden={!this.open ? 'true' : undefined}
          // A closed sheet stays in the DOM (slid off-screen for the
          // enter/exit motion, never display:none), so its focus guards,
          // close/back buttons, and slotted controls remain tab-reachable
          // inside an aria-hidden subtree — that fails axe `aria-hidden-focus`.
          // `inert` drops the whole panel from focus order and the a11y tree
          // while hidden; it flips off in the same render that clears
          // aria-hidden, before the modal focusFirst() runs. When open, the
          // standard variant stays non-inert so its content joins the page
          // tab order normally.
          inert={!this.open || this.el.hasAttribute('data-awc-overlay-covered')}
          tabindex={-1}
          ref={(el) => (this.containerEl = el!)}
        >
          {isModal && (
            <span
              class="md-side-sheet__focus-guard"
              tabindex={0}
              aria-hidden="true"
              onFocus={this.handleEndGuardFocus}
            ></span>
          )}

          <div class="md-side-sheet__header" part="header">
            {showBackBtn && (
              <div class="md-side-sheet__back">
                <slot name="back">
                  <awc-icon-button
                    variant="standard"
                    icon="arrow_back"
                    aria-label="Back"
                    onClick={this.handleBackClick}
                  ></awc-icon-button>
                </slot>
              </div>
            )}

            <span
              id={this.headlineId}
              class="md-side-sheet__headline"
              part="headline"
            >
              <slot name="headline">{this.headline}</slot>
            </span>

            {this.closeable && (
              <div class="md-side-sheet__close" part="close">
                <slot name="close">
                  <awc-icon-button
                    variant="standard"
                    icon="close"
                    aria-label="Close side sheet"
                    onClick={this.handleCloseClick}
                  ></awc-icon-button>
                </slot>
              </div>
            )}
          </div>

          {this.topDivider && (
            <div class="md-side-sheet__divider" part="divider-top" aria-hidden="true"></div>
          )}

          <div class="md-side-sheet__content" part="content">
            <slot></slot>
          </div>

          {this.hasActions && this.bottomDivider && (
            <div class="md-side-sheet__divider md-side-sheet__divider--bottom" part="divider-bottom" aria-hidden="true"></div>
          )}

          {this.hasActions && (
            <div class="md-side-sheet__actions" part="actions">
              <slot name="actions"></slot>
            </div>
          )}

          {isModal && (
            <span
              class="md-side-sheet__focus-guard"
              tabindex={0}
              aria-hidden="true"
              onFocus={this.handleStartGuardFocus}
            ></span>
          )}
        </div>
      </Host>
    );
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
