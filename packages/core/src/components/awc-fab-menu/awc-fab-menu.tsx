import { Component, Host, h, Prop, State, Event, EventEmitter, Element, Method, Watch, Listen } from '@stencil/core';
import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, activateInteractionMotion, canAnimateInteraction, suppressInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { OverlayLifecycle } from '../../utils/overlay-lifecycle';
import { observeElementDefinition } from '../../utils/element-definition';

type FabMenuFocusableElement = HTMLElement & { rovingFocusVisible?: boolean; label?: string };
type FabMenuAnchor = HTMLElement & { setMenuIcon?: (icon: string | null) => Promise<void> };

const MANAGED = 'data-awc-fab-menu-managed';
const TOGGLE_REQUEST = 'awc-fab-menu-toggle-request';
const DISMISS_REQUEST = 'awc-fab-menu-dismiss-request';
const DISABLED_ANCHOR = '[disabled],[soft-disabled],[aria-disabled=true]';

const CLOSE_ANIMATION_MS = 180;
const _ITEM_STAGGER_MS = 50;
const ICON_FADE_MS = 120;

const VARIANT_COLORS: Record<string, { bg: string; fg: string }> = {
  primary:   { bg: 'var(--md-sys-color-primary)',   fg: 'var(--md-sys-color-on-primary)' },
  secondary: { bg: 'var(--md-sys-color-secondary)', fg: 'var(--md-sys-color-on-secondary)' },
  tertiary:  { bg: 'var(--md-sys-color-tertiary)',  fg: 'var(--md-sys-color-on-tertiary)' },
};

let fabMenuIdCounter = 0;

@Component({
  tag: 'awc-fab-menu',
  styleUrls: ['../../utils/initial-motion.css', 'awc-fab-menu.css'],
  shadow: true,
})
export class MdFabMenu {
  @Element() el!: HTMLElement;

  private overlayLifecycle = new OverlayLifecycle(() => this.el, () => this.open);

  /** Whether the menu is open. */
  @Prop({ mutable: true, reflect: true }) open: boolean = false;

  /** ID of the anchor FAB element to position relative to. */
  @Prop() anchor: string = '';

  /**
   * Color set for the menu.
   * Controls the FAB's open-state color (vibrant) and item container color (softer).
   */
  @Prop({ reflect: true }) variant: 'primary' | 'secondary' | 'tertiary' = 'primary';

  /**
   * Direction items fan out from the FAB.
   * - 'up': items stack above the FAB (default, standard bottom-right placement)
   * - 'down': items stack below the FAB
   * - 'auto': detect based on available viewport space
   */
  @Prop({ reflect: true }) placement: 'up' | 'down' | 'auto' = 'up';

  /** Skip open/close animation. */
  @Prop() quick: boolean = false;

  /**
   * Accessible name for the popup itself (the `role="menu"` container).
   *
   * A prop rather than a hardcoded string, matching how every other
   * user-facing string in the library is localised: components stay
   * i18n-engine-agnostic and the consumer resolves the text from its own
   * dictionary. The default is English, so a translated app must set it.
   */
  @Prop({ attribute: 'menu-label' }) menuLabel: string = 'Actions';

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  /** Fires when the menu opens. */
  @Event() mdOpen: EventEmitter<void>;

  /** Fires when the menu closes. */
  @Event() mdClose: EventEmitter<void>;

  @State() private closing = false;
  @State() private effectivePlacement: 'up' | 'down' = 'up';

  private menuId = `md-fab-menu-${++fabMenuIdCounter}`;
  private loaded = false;
  private closeTimer?: ReturnType<typeof setTimeout>;
  private openTaskGeneration = 0;
  private openTaskFrames = new Set<number>();
  private openTaskTimers = new Set<ReturnType<typeof setTimeout>>();
  private iconMorphTimer?: ReturnType<typeof setTimeout>;
  private cancelAnchorDefinition?: () => void;
  private anchorIconGeneration = 0;
  private anchorObserver?: MutationObserver;
  private wiredAnchor: FabMenuAnchor | null = null;
  private focusedIndex = -1;
  private pendingAnchorFocus?: { anchor: FabMenuAnchor; showRovingFocus: boolean };
  /** Set when the anchor is activated via Enter/Space (cleared on pointer down). */
  private openedViaKeyboard = false;
  /** True after pointer/mouse down on the anchor until the following click completes. */
  private pointerActivated = false;
  /** Whether the anchor already held focus when a pointer activation began — a
      click on an already-focused FAB moves focus into the menu (like keyboard). */
  private anchorFocusedAtActivation = false;
  /** rAF handle for the open-menu anchor tracker (see startAnchorTracking). */
  private positionRafId: number | null = null;
  /** Last anchor rect observed by the tracker; reposition only when it changes. */
  private lastAnchorRect: { top: number; left: number; right: number; bottom: number } | null =
    null;

  connectedCallback() {
    reconnectInteractionMotion(this);
    this.overlayLifecycle.connected();
    this.effectivePlacement = this.placement === 'auto' ? 'up' : this.placement;
    if (this.loaded) {
      this.closing = false;
      if (this.open) this.overlayLifecycle.opened();
      this.setupInitialState();
    }
  }

  componentDidLoad() {
    try {
      this.loaded = true;
      this.overlayLifecycle.loaded();
      this.setupInitialState();
} finally {
      completeInitialInteractionMotion(this);
    }
  }

  private get managed() {
    return this.el.hasAttribute(MANAGED);
  }

  private setupInitialState() {
    this.wireAnchor();
    if (this.open) {
      this.resolveEffectivePlacement();
      // Initial open=true requires the same anchor-FAB setup that
      // `@Watch('open')` does on a closed→open transition. We deliberately skip
      // mdOpen.emit() and the autofocus dance — both are interaction
      // semantics; this branch is for "already open at mount" only.
      this.updateAnchorAria(true);
      this.morphAnchorFab(true, false);
      this.positionMenu();
      this.addGlobalListeners();
      this.updateItemDelays();
      this.scheduleFocus(() => this.initRovingTabindex());
    }
  }

  disconnectedCallback() {
    disconnectInteractionMotion(this);
    this.cancelOpenTasks();
    this.overlayLifecycle.disconnect();
    this.anchorObserver?.disconnect();
    this.anchorObserver = undefined;
    this.resetAnchorFab(this.wiredAnchor ?? this.getAnchorEl());
    this.unwireAnchor();
    this.removeGlobalListeners();
    clearTimeout(this.closeTimer);
    clearTimeout(this.typeaheadTimer);
  }

  @Watch('anchor')
  onAnchorChange() {
    if (this.wiredAnchor) {
      if (this.open) this.wiredAnchor.setAttribute('aria-expanded', 'false');
      this.resetAnchorFab(this.wiredAnchor);
    }
    this.wireAnchor();
    if (this.open && !this.closing && this.el.isConnected) {
      this.updateAnchorAria(true);
      this.morphAnchorFab(true, false);
      this.resolveEffectivePlacement();
      this.positionMenu();
    }
  }

  @Watch('placement')
  onPlacementChange() {
    if (this.placement !== 'auto') {
      this.effectivePlacement = this.placement;
    }
  }

  @Watch('open')
  onOpenChange(open: boolean) {
    this.cancelOpenTasks();
    if (open) this.overlayLifecycle.opened();
    else this.overlayLifecycle.closed();
    if (open) {
      this.resolveEffectivePlacement();
      this.deferOpenFrame(() => this.positionMenu());
      this.mdOpen.emit();
      if (!this.open || this.closing || !this.el.isConnected) return;
      this.updateAnchorAria(true);
      this.morphAnchorFab(true);
      this.addGlobalListeners();
      this.updateItemDelays();
      this.scheduleOpeningFocus();
    } else {
      this.updateAnchorAria(false);
      this.morphAnchorFab(false);
      this.removeGlobalListeners();
      this.mdClose.emit();
      this.focusedIndex = -1;
      if (this.managed) {
        this.openedViaKeyboard = false;
        this.anchorFocusedAtActivation = false;
      }
      this.resetRovingTabindex();
      if (!this.managed) this.restoreFocusToAnchor();
    }
  }

  @Listen('focusin')
  handleFocusIn(e: FocusEvent) {
    if (!this.open) return;
    const target = e.target as HTMLElement;
    const items = this.getNavigationItems();
    const index = this.getItemIndex(target, items);
    if (index >= 0 && index !== this.focusedIndex) {
      if (this.focusedIndex >= 0 && this.focusedIndex < items.length) {
        items[this.focusedIndex].setAttribute('tabindex', '-1');
      }
      this.focusedIndex = index;
      target.setAttribute('tabindex', '0');
    }
    if (index >= 0) {
      this.clearRovingFocusVisible(items);
    }
  }

  /** Opens the menu programmatically. */
  @Method()
  async show() {
    this.cancelOpenTasks();
    await this.overlayLifecycle.show(() => {
      const wasOpen = this.open;
      clearTimeout(this.closeTimer);
      if (!wasOpen || this.closing) activateInteractionMotion(this.el);
      this.closing = false;
      this.open = true;
      if (wasOpen && this.open && !this.closing) {
        this.deferOpenFrame(() => this.positionMenu());
        this.addGlobalListeners();
        this.scheduleOpeningFocus();
      }
    });
  }

  /** Resolves after the current opening cycle has fully closed, including shell motion. */
  @Method()
  async whenClosed(): Promise<void> {
    await this.overlayLifecycle.whenClosed();
  }

  /** Closes the menu programmatically. */
  @Method()
  async close() {
    this.cancelOpenTasks();
    this.overlayLifecycle.cancelOpen();
    if (!this.open || this.closing) return;

    activateInteractionMotion(this.el);
    if (this.quick) {
      this.open = false;
      return;
    }

    this.closing = true;
    this.closeTimer = setTimeout(() => {
      this.closing = false;
      this.open = false;
    }, CLOSE_ANIMATION_MS);
  }

  /* ── Anchor wiring ────────────────────────────────────── */

  private getAnchorEl(): FabMenuAnchor | null {
    return this.anchor ? this.el.ownerDocument.getElementById(this.anchor) as FabMenuAnchor | null : null;
  }

  private toggleMenu() {
    if (this.open || this.closing) {
      this.close();
    } else {
      this.show();
    }
  }

  private requestToggle() {
    this.el.dispatchEvent(new CustomEvent(TOGGLE_REQUEST, { cancelable: true }));
  }

  private requestDismiss() {
    if (this.managed) this.el.dispatchEvent(new CustomEvent(DISMISS_REQUEST, { cancelable: true }));
    else this.close();
  }

  private anchorKeyHandler = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const anchorEl = this.getAnchorEl();
    if (!anchorEl || (this.managed && anchorEl.matches(DISABLED_ANCHOR))) return;

    // awc-fab / awc-button synthesize a click — toggle there to avoid double-toggle.
    const tag = anchorEl.tagName.toLowerCase();
    if (!this.managed) this.openedViaKeyboard = true;
    if (tag === 'awc-fab' || tag === 'awc-button' || tag === 'button') return;
    this.openedViaKeyboard = true;

    e.preventDefault();
    e.stopPropagation();
    if (this.managed) this.requestToggle();
    else this.toggleMenu();
  };

  /**
   * Keyboard-synthesized clicks (Enter/Space on buttons) have `detail === 0` and
   * no preceding pointer event. Capture-phase click runs before inline handlers.
   */
  private anchorClickHandler = (e: Event) => {
    const keyboard = !this.pointerActivated && (e as MouseEvent).detail === 0;
    this.pointerActivated = false;
    if (this.managed) {
      const anchor = this.wiredAnchor;
      const focusItems = keyboard || this.anchorFocusedAtActivation;
      this.anchorFocusedAtActivation = false;
      queueMicrotask(() => {
        if (!anchor || this.wiredAnchor !== anchor || !anchor.isConnected ||
            e.defaultPrevented || anchor.matches(DISABLED_ANCHOR)) return;
        this.openedViaKeyboard = !this.open && focusItems;
        this.requestToggle();
      });
      return;
    }
    if (keyboard) this.openedViaKeyboard = true;
    e.stopPropagation();
    this.toggleMenu();
  };

  private anchorPointerHandler = () => {
    this.pointerActivated = true;
    this.openedViaKeyboard = false;
    // Capture focus state BEFORE the click moves focus to the anchor: clicking an
    // already-focused FAB should land focus on the first menu item; a fresh mouse
    // click on an unfocused FAB should leave focus on the anchor. activeElement
    // resolves to the shadow host for custom-element anchors (e.g. awc-fab).
    const anchorEl = this.getAnchorEl();
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    this.anchorFocusedAtActivation =
      !!anchorEl && !!active && (anchorEl === active || anchorEl.contains(active));
  };

  private wireAnchor() {
    this.unwireAnchor();
    if (!this.anchor || typeof document === 'undefined') return;
    if (this.managed && !this.anchorObserver && typeof MutationObserver !== 'undefined') {
      this.anchorObserver = new MutationObserver(() => {
        if (this.getAnchorEl() !== this.wiredAnchor) this.onAnchorChange();
      });
      this.anchorObserver.observe(this.el.ownerDocument, {
        subtree: true, childList: true, attributes: true, attributeFilter: ['id'],
      });
    }
    const anchorEl = this.getAnchorEl();
    if (!anchorEl) return;

    this.wiredAnchor = anchorEl;
    if (this.managed) this.updateAnchorAria(this.open);
    anchorEl.addEventListener('keydown', this.anchorKeyHandler, true);
    anchorEl.addEventListener('click', this.anchorClickHandler, true);
    anchorEl.addEventListener('mousedown', this.anchorPointerHandler);
    anchorEl.addEventListener('pointerdown', this.anchorPointerHandler);
  }

  private unwireAnchor() {
    const anchorEl = this.wiredAnchor;
    this.wiredAnchor = null;
    if (!anchorEl) return;

    anchorEl.removeEventListener('keydown', this.anchorKeyHandler, true);
    anchorEl.removeEventListener('click', this.anchorClickHandler, true);
    anchorEl.removeEventListener('mousedown', this.anchorPointerHandler);
    anchorEl.removeEventListener('pointerdown', this.anchorPointerHandler);
    if (this.managed && anchorEl.getAttribute('aria-controls') === this.menuId) {
      anchorEl.removeAttribute('aria-controls');
      anchorEl.removeAttribute('aria-expanded');
      anchorEl.removeAttribute('aria-haspopup');
    }
  }

  private updateAnchorAria(open: boolean) {
    const anchorEl = this.getAnchorEl();
    if (!anchorEl) return;

    if (open || this.managed) {
      anchorEl.setAttribute('aria-haspopup', 'menu');
      anchorEl.setAttribute('aria-controls', this.menuId);
    }
    anchorEl.setAttribute('aria-expanded', String(open));
  }

  /* ── FAB shape-morph (icon + shape + colors) ────────── */

  /**
   * Morphs the anchor FAB: shape → circle, icon cross-fades to "close",
   * colors → vibrant. Reverse on close.
   *
   * Icon cross-fade: fade-out (120ms) → swap icon → fade-in (120ms).
   */
  private morphAnchorFab(toOpen: boolean, animate = canAnimateInteraction(this.el)) {
    this.cancelAnchorIconUpdate();
    const generation = this.anchorIconGeneration;
    const anchorEl = this.getAnchorEl();
    if (!anchorEl) return;

    if (animate) {
      activateInteractionMotion(anchorEl);
      anchorEl.setAttribute('data-icon-morphing', '');
    } else {
      suppressInteractionMotion(anchorEl);
    }

    if (toOpen) {
      anchorEl.setAttribute('data-shape', 'circle');

      const colors = VARIANT_COLORS[this.variant];
      if (colors) {
        anchorEl.style.setProperty('--md-fab-container-color', colors.bg);
        anchorEl.style.setProperty('--md-fab-icon-color', colors.fg);
      }

      anchorEl.addEventListener('keydown', this.handleAnchorKeyDown);
    } else {
      anchorEl.removeAttribute('data-shape');

      anchorEl.style.removeProperty('--md-fab-container-color');
      anchorEl.style.removeProperty('--md-fab-icon-color');

      anchorEl.removeEventListener('keydown', this.handleAnchorKeyDown);
    }

    const swapIcon = () => {
      this.updateAnchorIcon(anchorEl, toOpen, generation);
      anchorEl.removeAttribute('data-icon-morphing');
    };
    if (animate) this.iconMorphTimer = setTimeout(swapIcon, ICON_FADE_MS);
    else swapIcon();
  }

  private updateAnchorIcon(anchorEl: FabMenuAnchor, toOpen: boolean, generation: number) {
    if (typeof anchorEl.setMenuIcon === 'function') {
      void anchorEl.setMenuIcon(toOpen ? 'close' : null);
    } else if (toOpen && anchorEl.localName === 'awc-fab') {
      const registry = anchorEl.ownerDocument.defaultView?.customElements;
      if (!registry) return;
      this.cancelAnchorDefinition = observeElementDefinition(registry, 'awc-fab', () => {
        if (generation !== this.anchorIconGeneration) return;
        this.cancelAnchorDefinition = undefined;
        if (!this.open || this.closing || !this.el.isConnected || !anchorEl.isConnected || this.getAnchorEl() !== anchorEl) return;
        suppressInteractionMotion(anchorEl);
        void anchorEl.setMenuIcon?.('close');
      });
    }
  }

  private cancelAnchorIconUpdate() {
    ++this.anchorIconGeneration;
    clearTimeout(this.iconMorphTimer);
    this.cancelAnchorDefinition?.();
    this.cancelAnchorDefinition = undefined;
  }

  private resetAnchorFab(anchorEl = this.getAnchorEl()) {
    this.cancelAnchorIconUpdate();
    if (!anchorEl) return;
    suppressInteractionMotion(anchorEl);
    anchorEl.removeAttribute('data-shape');
    anchorEl.removeAttribute('data-icon-morphing');
    void anchorEl.setMenuIcon?.(null);
    anchorEl.style.removeProperty('--md-fab-container-color');
    anchorEl.style.removeProperty('--md-fab-icon-color');
    anchorEl.removeEventListener('keydown', this.handleAnchorKeyDown);
  }

  private restoreFocusToAnchor() {
    this.getAnchorEl()?.focus();
  }

  /* ── Positioning ──────────────────────────────────────── */

  private resolveEffectivePlacement() {
    if (this.placement !== 'auto') {
      this.effectivePlacement = this.placement;
      return;
    }

    const anchorEl = this.getAnchorEl();
    if (!anchorEl) {
      this.effectivePlacement = 'up';
      return;
    }

    const rect = anchorEl.getBoundingClientRect();
    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;
    this.effectivePlacement = spaceAbove > spaceBelow ? 'up' : 'down';
  }

  private positionMenu() {
    const anchorEl = this.getAnchorEl();
    const container = this.el.shadowRoot?.querySelector('.md-fab-menu__container') as HTMLElement;
    if (!anchorEl || !container) return;

    const rect = anchorEl.getBoundingClientRect();
    const isRtl = getComputedStyle(this.el).direction === 'rtl';
    const gap = 8;

    if (isRtl) {
      container.style.left = `${rect.left}px`;
      container.style.right = '';
    } else {
      container.style.right = `${window.innerWidth - rect.right}px`;
      container.style.left = '';
    }

    if (this.effectivePlacement === 'up') {
      container.style.bottom = `${window.innerHeight - rect.top + gap}px`;
      container.style.top = '';
    } else {
      container.style.top = `${rect.bottom + gap}px`;
      container.style.bottom = '';
    }
  }

  /* ── Items ────────────────────────────────────────────── */

  private getItems(): HTMLElement[] {
    return Array.from(this.el.querySelectorAll('awc-fab-menu-item'));
  }

  private getItemIndex(target: HTMLElement, items: HTMLElement[]): number {
    const direct = items.indexOf(target);
    if (direct >= 0) return direct;
    return items.findIndex(item => item === target || item.contains(target));
  }

  private getNavigationItems(): HTMLElement[] {
    return this.managed ? this.getEnabledItems() : this.getItems();
  }

  private getEnabledItems(): HTMLElement[] {
    return this.getItems().filter(item => !item.hasAttribute('disabled'));
  }

  @Listen('awc-fab-menu-items-changed')
  refreshManagedItems() {
    if (!this.managed || !this.open || this.closing) return;

    this.updateItemDelays();
    const items = this.getNavigationItems();
    const active = this.el.ownerDocument.activeElement;
    const focused = items.find(item => item === active || item.matches(':focus-within'));
    const stop = focused ?? items.find(item => item.tabIndex === 0) ?? items[0];
    this.focusedIndex = items.indexOf(stop);
    for (const item of this.getItems()) item.tabIndex = item === stop ? 0 : -1;
  }

  private updateItemDelays() {
    const items = this.getItems();
    items.forEach((item, i) => {
      item.style.setProperty('--_fab-menu-item-index', String(i));
    });
  }

  /* ── Focus management (roving tabindex) ──────────────── */

  private initRovingTabindex() {
    const first = this.getNavigationItems()[0];
    for (const item of this.getItems()) item.tabIndex = item === first ? 0 : -1;
    this.focusedIndex = first ? 0 : -1;
  }

  private resetRovingTabindex() {
    const items = this.getItems();
    items.forEach(item => {
      item.setAttribute('tabindex', '-1');
    });
    this.clearRovingFocusVisible(items);
  }

  private cancelOpenTasks() {
    ++this.openTaskGeneration;
    this.pendingAnchorFocus = undefined;
    this.openTaskFrames.forEach((frame) => cancelAnimationFrame(frame));
    this.openTaskFrames.clear();
    this.openTaskTimers.forEach((timer) => clearTimeout(timer));
    this.openTaskTimers.clear();
  }

  private deferOpenFrame(fn: () => void) {
    const generation = this.openTaskGeneration;
    const frame = requestAnimationFrame(() => {
      this.openTaskFrames.delete(frame);
      if (generation !== this.openTaskGeneration || !this.open || this.closing || !this.el.isConnected) return;
      fn();
    });
    this.openTaskFrames.add(frame);
  }

  private scheduleFocus(fn: () => void) {
    const generation = this.openTaskGeneration;
    const timer = setTimeout(() => {
      this.openTaskTimers.delete(timer);
      if (generation !== this.openTaskGeneration || !this.open || this.closing || !this.el.isConnected) return;
      this.deferOpenFrame(fn);
    }, 0);
    this.openTaskTimers.add(timer);
  }

  private scheduleOpeningFocus() {
    const autofocus = this.openedViaKeyboard || this.anchorFocusedAtActivation;
    this.scheduleFocus(() => {
      // An anchor key may already have handed off focus before this task runs.
      if (this.managed && (this.pendingAnchorFocus || this.focusedIndex >= 0)) return;
      if (autofocus) this.focusFirstItem(3, true);
      else this.initRovingTabindex();
    });
    this.openedViaKeyboard = false;
    this.anchorFocusedAtActivation = false;
  }

  private setRovingFocusVisible(items: HTMLElement[], index: number, visible: boolean) {
    items.forEach((item, i) => {
      (item as FabMenuFocusableElement).rovingFocusVisible = visible && i === index;
    });
  }

  private clearRovingFocusVisible(items: HTMLElement[]) {
    items.forEach(item => {
      (item as FabMenuFocusableElement).rovingFocusVisible = false;
    });
  }

  private focusFirstItem(retries = 3, showRovingFocus = false) {
    const items = this.getNavigationItems();
    if (items.length) {
      this.focusItem(items, 0, showRovingFocus);
    } else if (retries > 0) {
      this.scheduleFocus(() => this.focusFirstItem(retries - 1, showRovingFocus));
    }
  }

  private focusAnchor() {
    const items = this.getItems();
    items.forEach(item => {
      item.setAttribute('tabindex', '-1');
    });
    this.clearRovingFocusVisible(items);
    const anchorEl = this.getAnchorEl();
    anchorEl?.focus();
    this.focusedIndex = -1;
  }

  private focusItem(items: HTMLElement[] | null, index: number, showRovingFocus = true) {
    const allItems = items ?? this.getNavigationItems();
    if (allItems.length === 0) return;

    if (index < 0) index = allItems.length - 1;
    if (index >= allItems.length) index = 0;

    if (this.focusedIndex >= 0 && this.focusedIndex < allItems.length) {
      allItems[this.focusedIndex].setAttribute('tabindex', '-1');
    }

    this.focusedIndex = index;
    allItems[index].setAttribute('tabindex', '0');
    this.setRovingFocusVisible(allItems, index, showRovingFocus);
    allItems[index].focus();
  }

  /* ── Keyboard navigation ──────────────────────────────── */

  /**
   * Handles keyboard events when focus is on menu items.
   * Bound on Host (not @Listen) so keydown from slotted light-DOM items
   * reliably reaches the handler in browsers.
   */
  private handleKeyDown = (e: KeyboardEvent) => {
    if (!this.open) return;

    const target = e.target as HTMLElement;
    if (target && target.closest('awc-fab-menu') !== this.el) return;

    const items = this.getNavigationItems();
    if (!items.length) return;

    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        this.requestDismiss();
        if (!this.managed) this.restoreFocusToAnchor();
        break;

      case 'ArrowUp':
        e.preventDefault();
        if (this.effectivePlacement === 'up') {
          this.focusItem(items, this.focusedIndex + 1);
        } else {
          if (this.focusedIndex <= 0) {
            this.focusAnchor();
          } else {
            this.focusItem(items, this.focusedIndex - 1);
          }
        }
        break;

      case 'ArrowDown':
        e.preventDefault();
        if (this.effectivePlacement === 'up') {
          if (this.focusedIndex <= 0) {
            this.focusAnchor();
          } else {
            this.focusItem(items, this.focusedIndex - 1);
          }
        } else {
          this.focusItem(items, this.focusedIndex + 1);
        }
        break;

      case 'Home':
        e.preventDefault();
        this.focusItem(items, 0);
        break;

      case 'End':
        e.preventDefault();
        this.focusItem(items, items.length - 1);
        break;

      case 'Tab': {
        const itemIndex = this.getItemIndex(target, items);
        const currentIndex = itemIndex >= 0 ? itemIndex : this.focusedIndex;

        if (e.shiftKey) {
          if (currentIndex <= 0) {
            e.preventDefault();
            this.focusAnchor();
          } else {
            e.preventDefault();
            this.focusItem(items, currentIndex - 1, false);
          }
        } else if (currentIndex >= items.length - 1) {
          e.stopPropagation();
          this.requestDismiss();
        } else {
          e.preventDefault();
          this.focusItem(items, currentIndex + 1, false);
        }
        break;
      }

      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
          this.handleTypeahead(items, e.key);
        }
        break;
    }
  };

  private typeaheadBuffer = '';
  private typeaheadTimer?: ReturnType<typeof setTimeout>;

  /**
   * Moves focus to the next item whose label starts with the typed character(s).
   * Accumulates characters typed within 300ms into a search buffer.
   */
  private handleTypeahead(items: HTMLElement[], char: string) {
    clearTimeout(this.typeaheadTimer);
    this.typeaheadBuffer += char.toLowerCase();
    this.typeaheadTimer = setTimeout(() => { this.typeaheadBuffer = ''; }, 300);

    const startIndex = this.focusedIndex >= 0 ? this.focusedIndex : 0;
    const len = items.length;

    for (let offset = 1; offset <= len; offset++) {
      const idx = (startIndex + offset) % len;
      const item = items[idx] as FabMenuFocusableElement;
      // Frameworks assign properties without reflecting attributes. Prefer
      // the live label, including an explicit empty value that reveals a slot.
      const label = (item.label ?? item.getAttribute('label') ?? '').trim() || (item.textContent || '').trim();
      if (label.toLowerCase().startsWith(this.typeaheadBuffer)) {
        this.focusItem(items, idx);
        return;
      }
    }
  }

  private focusFromAnchor(showRovingFocus = true) {
    const anchor = this.wiredAnchor;
    if (this.managed && anchor && !this.el.classList.contains('md-fab-menu--open')) {
      // The open watcher advertises aria-expanded before Stencil removes
      // display:none. A focus attempt during that gap loses the key gesture.
      this.pendingAnchorFocus = { anchor, showRovingFocus };
      return;
    }
    this.focusItem(null, 0, showRovingFocus);
  }

  /**
   * Handles keyboard events when focus is on the anchor FAB (menu is open).
   */
  private handleAnchorKeyDown = (e: KeyboardEvent) => {
    if (!this.open && !this.closing) return;

    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        this.requestDismiss();
        break;

      case 'ArrowUp':
        if (this.effectivePlacement === 'up') {
          e.preventDefault();
          this.focusFromAnchor();
        }
        break;

      case 'ArrowDown':
        if (this.effectivePlacement === 'down') {
          e.preventDefault();
          this.focusFromAnchor();
        }
        break;

      case 'Tab':
        if (!e.shiftKey) {
          if (this.managed && !this.getNavigationItems().length) {
            this.requestDismiss();
            return;
          }
          e.preventDefault();
          this.focusFromAnchor(false);
        }
        break;
    }
  };

  /* ── Global event handlers ────────────────────────────── */

  private handleOutsideClick = (e: MouseEvent) => {
    const path = e.composedPath();
    const anchorEl = this.getAnchorEl();
    if (!path.includes(this.el) && (!anchorEl || !path.includes(anchorEl))) {
      this.requestDismiss();
    }
  };

  private handleItemClick = () => {
    this.close();
    this.restoreFocusToAnchor();
  };

  /**
   * Keep the open menu glued to the anchor FAB on any layout change. A plain
   * `scroll`/`resize` listener only fires for window-level events, so it misses
   * moves that don't resize the window — e.g. dragging a CSS `resize:both`
   * container, a flex/grid reflow, or an animated ancestor. Following Floating
   * UI's `autoUpdate({ animationFrame: true })`, we poll the anchor rect each
   * frame and reposition only when it actually moves. The loop is bounded by the
   * menu's open lifetime (started in addGlobalListeners, stopped on close).
   */
  private startAnchorTracking() {
    this.stopAnchorTracking();
    const tick = () => {
      if (!this.open || !this.el.isConnected) return;
      this.repositionIfAnchorMoved();
      this.positionRafId = requestAnimationFrame(tick);
    };
    this.positionRafId = requestAnimationFrame(tick);
  }

  /** One tracking frame: reposition only if the anchor rect changed since the last. */
  private repositionIfAnchorMoved() {
    const anchorEl = this.getAnchorEl();
    if (!anchorEl) return;
    const r = anchorEl.getBoundingClientRect();
    const prev = this.lastAnchorRect;
    if (
      !prev ||
      prev.top !== r.top ||
      prev.left !== r.left ||
      prev.right !== r.right ||
      prev.bottom !== r.bottom
    ) {
      this.lastAnchorRect = { top: r.top, left: r.left, right: r.right, bottom: r.bottom };
      this.positionMenu();
    }
  }

  private stopAnchorTracking() {
    if (this.positionRafId !== null) {
      cancelAnimationFrame(this.positionRafId);
      this.positionRafId = null;
    }
    this.lastAnchorRect = null;
  }

  private addGlobalListeners() {
    this.deferOpenFrame(() => {
      document.addEventListener('click', this.handleOutsideClick);
    });
    this.startAnchorTracking();
    if (!this.managed) this.el.addEventListener('mdClick', this.handleItemClick);
  }

  private removeGlobalListeners() {
    document.removeEventListener('click', this.handleOutsideClick);
    this.stopAnchorTracking();
    this.el.removeEventListener('mdClick', this.handleItemClick);
  }

  /* ── Render ───────────────────────────────────────────── */

  render() {
    return (
      <Host
        class={{
          'md-fab-menu': true,
          'md-fab-menu--open': this.open,
          'md-fab-menu--closing': this.closing,
          [`md-fab-menu--${this.variant}`]: true,
          [`md-fab-menu--${this.effectivePlacement}`]: true,
        }}
        role="menu"
        id={this.menuId}
        aria-label={this.menuLabel}
        aria-orientation="vertical"
        aria-hidden={(!this.open && !this.closing) ? 'true' : 'false'}
        onKeyDown={this.handleKeyDown}
      >
        <div class="md-fab-menu__container">
          <div class="md-fab-menu__items">
            <slot></slot>
          </div>
        </div>
      </Host>
    );
  }

  componentWillLoad() {
    beginInitialInteractionMotion(this);
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
    const pending = this.pendingAnchorFocus;
    if (!pending || !this.open || this.closing || !this.el.classList.contains('md-fab-menu--open')) return;

    this.pendingAnchorFocus = undefined;
    const active = this.el.ownerDocument.activeElement;
    if (pending.anchor === this.wiredAnchor && pending.anchor.contains(active)) {
      this.focusItem(null, 0, pending.showRovingFocus);
    } else {
      this.initRovingTabindex();
    }
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
