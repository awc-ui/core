import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import {
  Component,
  Element,
  Event,
  EventEmitter,
  Host,
  Listen,
  Method,
  Prop,
  State,
  Watch,
  h,
} from '@stencil/core';

import { sanitizeHref } from '../../utils/url';

export type MdNavigationBarLabelBehavior = 'always' | 'selected' | 'none';

/**
 * `awc-navigation-bar` — Material Design 3 navigation bar.
 *
 * A bottom-anchored row of 3–5 top-level destinations, optimized for
 * compact-width screens (mobile). Each destination is an `<awc-navigation-tab>`
 * child; the bar orchestrates selection, label visibility, keyboard
 * navigation (roving tabindex + arrow keys), and emits change events.
 *
 * References:
 *   - {@link https://m3.material.io/components/navigation-bar/overview Overview}
 *   - {@link https://m3.material.io/components/navigation-bar/specs Specs}
 *   - {@link https://m3.material.io/components/navigation-bar/guidelines Guidelines}
 *   - {@link https://m3.material.io/components/navigation-bar/accessibility Accessibility}
 *
 * @slot - One `<awc-navigation-tab>` per destination (3–5 recommended).
 *
 * @part container - Inner `tablist` container that lays out the tabs.
 */
@Component({
  tag: 'awc-navigation-bar',
  styleUrls: ['../../utils/initial-motion.css', 'awc-navigation-bar.css'],
  shadow: true,
})
export class MdNavigationBar {
  @Element() el!: HTMLElement;

  /**
   * Index of the currently selected destination. Two-way:
   * external writes drive selection, internal selection writes back.
   * In a bar with href destinations, -1 indicates no current destination.
   */
  @Prop({ mutable: true, reflect: true, attribute: 'active-index' })
  activeIndex: number = 0;

  /**
   * Label visibility for child tabs.
   *
   * - `always`   — Show all labels (default; M3 baseline).
   * - `selected` — Show only the selected tab's label.
   * - `none`     — Icon-only mode (no labels rendered).
   *
   * Per child can be overridden with `label-behavior` on the tab.
   */
  @Prop({ attribute: 'label-behavior' })
  labelBehavior: MdNavigationBarLabelBehavior = 'always';

  /**
   * Keyboard activation policy for href-less tabs. Linked bars always move
   * focus without navigating on arrow keys.
   *
   * When `false` (default), arrow keys move
   * focus AND immediately activate the focused tab (automatic activation;
   * matches the MD3 reference and most nav bar implementations).
   *
   * When `true`, arrow keys only move focus — the user must press
   * `Enter` / `Space` to activate. Use this when activation triggers
   * destructive or expensive work.
   */
  @Prop({ attribute: 'manual-activation' })
  manualActivation: boolean = false;

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  /**
   * Emitted when the selected destination changes (user click,
   * keyboard activation, or programmatic `activeIndex` / `select()` update).
   * Detail includes both the new and previous indices so listeners
   * can short-circuit no-op reselects.
   */
  @Event() mdChange: EventEmitter<{ index: number; previousIndex: number }>;

  private tabs: HTMLElement[] = [];
  private previousIndex: number = -1;
  private hasInitializedSelection = false;
  private normalizingSelection = false;
  private slotObserver?: MutationObserver;
  @State() private linked = false;

  // ─── Lifecycle ───────────────────────────────────────────────────

  componentWillLoad() {
    beginInitialInteractionMotion(this);
    // Resolve existing light-DOM children before the first paint. Waiting for
    // componentDidLoad would briefly select an invalid/disabled destination and
    // require a second render just to reflect the normalized index.
    this.tabs = Array.from(this.el.children).filter(
      (element): element is HTMLElement => element.tagName === 'AWC-NAVIGATION-TAB' && !element.getAttribute('slot'),
    );
    this.linked = this.tabs.some(tab => this.isLink(tab));
    if (this.tabs.length > 0) {
      this.hasInitializedSelection = true;
      this.tabs.forEach(tab => this.propagateLabelBehavior(tab));
      this.updateSelection(this.activeIndex, /* announce */ false);
    }
  }

  componentDidLoad() {
    try {
      this.syncTabs();
      this.observeTabs();
    } finally {
      completeInitialInteractionMotion(this);
    }
  }

  disconnectedCallback() {
    disconnectInteractionMotion(this);
    this.slotObserver?.disconnect();
    this.slotObserver = undefined;
  }

  // ─── Watchers ────────────────────────────────────────────────────

  @Watch('activeIndex')
  onActiveIndexChange(newIndex: number) {
    // Frameworks may supply the selected index before their async children
    // arrive. Keep that request until the first populated slot can resolve it.
    if (this.normalizingSelection || !this.hasInitializedSelection) return;
    this.updateSelection(newIndex, /* announce */ true);
  }

  @Watch('labelBehavior')
  onLabelBehaviorChange() {
    this.tabs.forEach(tab => this.propagateLabelBehavior(tab));
  }

  // ─── Public API ──────────────────────────────────────────────────

  /**
   * Programmatically select a destination by index. Out-of-range or
   * disabled targets are clamped to the next enabled tab.
   */
  @Method()
  async select(index: number): Promise<void> {
    this.syncTabs();
    if (!this.hasInitializedSelection) {
      this.activeIndex = index;
      return;
    }
    this.updateSelection(index, /* announce */ true);
  }

  /**
   * Focus the tab at `index` without selecting it. Used by hosts that
   * implement manual activation flows (e.g. wizards).
   */
  @Method()
  async focusTab(index: number): Promise<void> {
    const t = this.tabs[index];
    if (!t || this.isHardDisabled(t)) return; // soft-disabled stays focusable
    this.focusDestination(t);
  }

  private focusDestination(tab: HTMLElement) {
    (tab.shadowRoot?.querySelector<HTMLElement>('[part="anchor"]') ?? tab).focus();
  }

  private isLink(tab: HTMLElement): boolean {
    const href = (tab as HTMLElement & { href?: string }).href ?? tab.getAttribute('href');
    return Boolean(sanitizeHref(href));
  }

  private observeTabs() {
    if (this.slotObserver || typeof MutationObserver === 'undefined') return;
    this.slotObserver = new MutationObserver(records => {
      if (records.some(record => record.target.parentNode === this.el)) this.syncTabs();
    });
    this.slotObserver.observe(this.el, { subtree: true, attributes: true, attributeFilter: ['href', 'disabled', 'soft-disabled', 'label-behavior'] });
  }

  // ─── Slot / Tab Sync ─────────────────────────────────────────────

  private syncTabs() {
    const shadow = this.el.shadowRoot;
    if (!shadow) return;

    const slot = shadow.querySelector('slot') as HTMLSlotElement | null;
    if (!slot) return;

    const previous = this.tabs[this.previousIndex];
    this.tabs = (slot.assignedElements() as HTMLElement[]).filter(
      el => el.tagName === 'AWC-NAVIGATION-TAB',
    );

    this.linked = this.tabs.some(tab => this.isLink(tab));

    // Expose the count as a data attribute on the host without going
    // through @State (avoids the post-load re-render warning).
    if (this.tabs.length > 0) {
      this.el.setAttribute('data-tab-count', String(this.tabs.length));
    } else {
      this.el.removeAttribute('data-tab-count');
    }

    this.tabs.forEach(tab => this.propagateLabelBehavior(tab));

    if (!this.hasInitializedSelection && this.tabs.length === 0) {
      this.applyActiveState(-1, /* announce */ false);
      return;
    }
    this.hasInitializedSelection = true;
    const retained = previous ? this.tabs.indexOf(previous) : -1;
    this.updateSelection(retained >= 0 && this.activeIndex === this.previousIndex ? retained : this.activeIndex, /* announce */ false);
  }

  private propagateLabelBehavior(tab: HTMLElement) {
    // Only set when the tab hasn't been given an explicit per-instance value.
    // We treat presence of the attribute as an explicit override.
    if (!tab.hasAttribute('label-behavior')) {
      // Set via property when defined (Stencil prop), else fall back to attribute.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (tab as any).labelBehavior = this.labelBehavior;
      tab.setAttribute('data-md-inherited-label-behavior', this.labelBehavior);
    }
  }

  /**
   * Activation/selection blocked: hard `disabled` OR soft-disabled
   * (`aria-disabled="true"`, set by the tab when `soft-disabled`).
   */
  private isDisabled(tab: HTMLElement): boolean {
    return tab.hasAttribute('disabled') || tab.hasAttribute('soft-disabled') ||
      tab.getAttribute('aria-disabled') === 'true';
  }

  /**
   * Removed from the keyboard tour: only hard `disabled`. Soft-disabled tabs
   * stay arrow-key reachable so they can be discovered (but never activated).
   */
  private isHardDisabled(tab: HTMLElement): boolean {
    return tab.hasAttribute('disabled');
  }

  /**
   * Clamp `index` to a valid enabled tab. Strategy:
   *   1. If the requested index is enabled → use it.
   *   2. Otherwise search forward, then backward for the nearest enabled.
   *   3. If nothing is enabled, returns -1 (no selection).
   */
  private clampToEnabled(index: number): number {
    if (this.tabs.length === 0 || (index === -1 && this.linked)) return -1;
    // Fractional / NaN values must never become an undefined tab lookup.
    const requested = Number.isNaN(index) ? 0 : Math.trunc(index);
    const inRange = Math.max(0, Math.min(requested, this.tabs.length - 1));
    if (!this.isDisabled(this.tabs[inRange])) return inRange;

    for (let i = inRange + 1; i < this.tabs.length; i++) {
      if (!this.isDisabled(this.tabs[i])) return i;
    }
    for (let i = inRange - 1; i >= 0; i--) {
      if (!this.isDisabled(this.tabs[i])) return i;
    }
    return -1;
  }

  private updateSelection(index: number, announce: boolean) {
    const clamped = this.clampToEnabled(index);
    // Reflect the normalized value without treating this internal correction
    // as a second request. previousIndex tracks the last APPLIED selection,
    // never an invalid intermediate property value.
    if (this.activeIndex !== clamped) {
      this.normalizingSelection = true;
      try {
        this.activeIndex = clamped;
      } finally {
        this.normalizingSelection = false;
      }
    }
    this.applyActiveState(clamped, announce);
  }

  private applyActiveState(activeIndex: number, announce: boolean) {
    this.tabs.forEach((tab, i) => {
      const active = i === activeIndex;
      if ('active' in tab) (tab as HTMLAwcNavigationTabElement).active = active;
      if (active && !tab.hasAttribute('active')) tab.setAttribute('active', '');
      else if (!active && tab.hasAttribute('active')) tab.removeAttribute('active');
      if (this.isLink(tab)) {
        if (tab.hasAttribute('tabindex')) tab.removeAttribute('tabindex');
        if (tab.hasAttribute('aria-selected')) tab.removeAttribute('aria-selected');
        if (tab.hasAttribute('aria-pressed')) tab.removeAttribute('aria-pressed');
      } else {
        tab.setAttribute('role', this.linked ? 'button' : 'tab');
        tab.setAttribute('tabindex', !this.isHardDisabled(tab) && (this.linked || active) ? '0' : '-1');
        tab.setAttribute(this.linked ? 'aria-pressed' : 'aria-selected', String(active));
        if (tab.hasAttribute(this.linked ? 'aria-selected' : 'aria-pressed')) {
          tab.removeAttribute(this.linked ? 'aria-selected' : 'aria-pressed');
        }
      }
    });

    const previousIndex = this.previousIndex;
    this.previousIndex = activeIndex;
    if (announce && activeIndex !== previousIndex) {
      this.mdChange.emit({ index: activeIndex, previousIndex });
    }
  }

  // ─── Event handling ──────────────────────────────────────────────

  /**
   * Tabs signal activation via `mdTabClick` (fired for both pointer and
   * keyboard Enter/Space). Disabled / soft-disabled tabs suppress the event
   * before it reaches here, so we only see activatable destinations.
   */
  @Listen('mdTabClick')
  handleTabClick(e: CustomEvent<{ index: number }>) {
    e.stopPropagation();

    const tab = e.target as HTMLElement | null;
    if (!tab) return;
    if (this.isDisabled(tab)) return;

    const index = this.tabs.indexOf(tab);
    if (index < 0) return;
    if (index === this.activeIndex) return;

    this.activeIndex = index; // @Watch emits mdChange.
  }

  @Listen('keydown')
  handleKeyDown(e: KeyboardEvent) {
    if (this.tabs.length === 0) return;

    // Identify the focused tab (the active element walks shadow boundaries
    // when retargeted — Stencil's focus model gives us the host on focusin).
    const path = e.composedPath();
    const focusedIndex = this.tabs.findIndex(tab => path.includes(tab));
    if (focusedIndex === -1) return;

    let nextIndex: number | null = null;
    const isRTL = getComputedStyle(this.el).direction === 'rtl';
    const forward = isRTL ? 'ArrowLeft' : 'ArrowRight';
    const backward = isRTL ? 'ArrowRight' : 'ArrowLeft';

    switch (e.key) {
      case forward:
        e.preventDefault();
        nextIndex = this.nextEnabled(focusedIndex, +1);
        break;
      case backward:
        e.preventDefault();
        nextIndex = this.nextEnabled(focusedIndex, -1);
        break;
      case 'Home':
        e.preventDefault();
        nextIndex = this.firstEnabled();
        break;
      case 'End':
        e.preventDefault();
        nextIndex = this.lastEnabled();
        break;
    }

    if (nextIndex === null || nextIndex === focusedIndex) return;

    this.focusDestination(this.tabs[nextIndex]);
    // Soft-disabled tabs are reachable but never auto-activate.
    if (!this.manualActivation && !this.linked && !this.isDisabled(this.tabs[nextIndex])) {
      this.activeIndex = nextIndex;
    }
  }

  private nextEnabled(from: number, direction: 1 | -1): number {
    const len = this.tabs.length;
    let idx = from;
    for (let i = 0; i < len; i++) {
      idx = (idx + direction + len) % len;
      if (!this.isHardDisabled(this.tabs[idx])) return idx;
    }
    return from;
  }

  private firstEnabled(): number {
    for (let i = 0; i < this.tabs.length; i++) {
      if (!this.isHardDisabled(this.tabs[i])) return i;
    }
    return 0;
  }

  private lastEnabled(): number {
    for (let i = this.tabs.length - 1; i >= 0; i--) {
      if (!this.isHardDisabled(this.tabs[i])) return i;
    }
    return this.tabs.length - 1;
  }

  // ─── Render ──────────────────────────────────────────────────────

  render() {
    // A route bar exposes native links in the navigation landmark.
    // Href-less bars retain the tablist pattern.
    return (
      <Host role="navigation">
        <div
          class="md-navigation-bar__container"
          part="container"
          role={this.linked ? undefined : 'tablist'}
          aria-orientation={this.linked ? undefined : 'horizontal'}
        >
          <slot onSlotchange={() => this.syncTabs()} />
        </div>
      </Host>
    );
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
  }

  connectedCallback() {
    reconnectInteractionMotion(this);
    if (this.hasInitializedSelection) this.observeTabs();
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
