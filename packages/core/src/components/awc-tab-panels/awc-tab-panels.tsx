import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { createId } from '../../utils/id';
import { Component, Element, Host, h, Prop, Watch } from '@stencil/core';
import { getTablistTabs, resolveTabIndex } from '../awc-tabs/tablist-selection';

/**
 * Panel region for `awc-tabs`: place directly AFTER the tablist (or point
 * `for` at its id) with one `awc-tab-panel` per tab, in tab order.
 *
 * - Shows the panel matching the tabs' `activeTabIndex`, following
 *   `mdTabChange` automatically.
 * - `sizing="stable"` (default): all panels stack in one grid cell and
 *   inactive ones stay in layout (hidden), so the region — and any
 *   shrink-to-fit card around it — keeps the SAME width/height no matter
 *   which tab is active. `sizing="active"` sizes to the active panel only.
 * - Wires the APG ARIA contract both ways: each tab gets `aria-controls`,
 *   each panel gets `aria-labelledby`, ids auto-assigned where missing.
 *
 * @slot - `awc-tab-panel` elements, one per tab
 */
@Component({
  tag: 'awc-tab-panels',
  styleUrls: ['../../utils/initial-motion.css', 'awc-tab-panels.css'],
  shadow: true,
})
export class MdTabPanels {
  @Element() el!: HTMLElement;

  /** id of the `awc-tabs` to follow. Empty = nearest preceding awc-tabs sibling. */
  @Prop() for: string = '';

  /** stable = reserve the largest panel's box; active = size to the active panel. */
  @Prop({ reflect: true }) sizing: 'stable' | 'active' = 'stable';

  private tabsEl: (HTMLElement & { activeTabIndex?: number }) | null = null;
  private tabObserver?: MutationObserver;
  private hasLoaded = false;
  private connectionGeneration = 0;
  private uid = createId('md-tab-panels');

  private onTabChange = (e: Event) => {
    const detail = (e as CustomEvent<{ index: number }>).detail;
    if (detail && typeof detail.index === 'number') this.show(detail.index);
  };

  @Watch('for')
  onForChange() {
    this.unwire();
    this.wire();
  }

  componentDidLoad() {
    try {
      this.hasLoaded = true;
      const slot = this.el.shadowRoot?.querySelector('slot');
      slot?.addEventListener('slotchange', () => this.sync());
      this.wire();
} finally {
      completeInitialInteractionMotion(this);
    }
  }

  connectedCallback() {
    reconnectInteractionMotion(this);
    const generation = ++this.connectionGeneration;
    // house rule: reconnects must rebind (disconnect tears the listener down)
    if (this.hasLoaded) queueMicrotask(() => {
      if (this.el.isConnected && generation === this.connectionGeneration) this.wire();
    });
  }

  disconnectedCallback() {
    disconnectInteractionMotion(this);
    ++this.connectionGeneration;
    this.unwire();
  }

  private findTabs(): (HTMLElement & { activeTabIndex?: number }) | null {
    if (this.for) {
      return (this.el.getRootNode() as Document | ShadowRoot).getElementById?.(this.for) ?? this.el.ownerDocument.getElementById(this.for);
    }
    let n: Element | null = this.el.previousElementSibling;
    while (n) {
      if (n.tagName === 'AWC-TABS') return n as HTMLElement;
      n = n.previousElementSibling;
    }
    return null;
  }

  private wire() {
    const tabs = this.findTabs();
    if (this.tabsEl !== tabs) {
      this.unwire();
      this.tabsEl = tabs;
      tabs?.addEventListener('mdTabChange', this.onTabChange);
      const Observer = tabs?.ownerDocument.defaultView?.MutationObserver;
      if (tabs && Observer) {
        this.tabObserver = new Observer(() => this.sync());
        // A programmatic activeTabIndex assignment updates native tab state
        // without emitting a user mdTabChange event.
        this.tabObserver.observe(tabs, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['active', 'aria-selected'],
        });
      }
    }
    this.sync();
  }

  private unwire() {
    this.tabObserver?.disconnect();
    this.tabObserver = undefined;
    this.tabsEl?.removeEventListener('mdTabChange', this.onTabChange);
    this.tabsEl = null;
  }

  private panels(): HTMLElement[] {
    const slot = this.el.shadowRoot?.querySelector('slot');
    // flatten — panels forwarded through wrapper slots are managed too
    return (slot?.assignedElements({ flatten: true }) ?? []).filter(
      (e) => e.tagName === 'AWC-TAB-PANEL',
    ) as HTMLElement[];
  }

  /** Current index + ARIA wiring (tabs aria-controls ↔ panels aria-labelledby). */
  private sync(panels = this.panels(), tabs = this.tabsEl) {
    const tabEls = tabs ? getTablistTabs(tabs) : [];
    panels.forEach((panel, i) => {
      if (!panel.id) panel.id = `${this.uid}-panel-${i}`;
      const tab = tabEls[i];
      if (tab) {
        if (!tab.id) tab.id = `${this.uid}-tab-${i}`;
        panel.setAttribute('aria-labelledby', tab.id);
        const tabElement = tab as HTMLAwcTabElement;
        const authoredControls = tab.getAttribute('controls') ?? tab.getAttribute('aria-controls');
        const controls = tabElement.controls || (authoredControls ?? panel.id);
        if ('controls' in tab && tabElement.controls !== controls) tabElement.controls = controls;
        if (authoredControls === null) tab.setAttribute('controls', controls);
        if (controls) tab.setAttribute('aria-controls', controls);
      }
    });
    const index = typeof tabs?.activeTabIndex === 'number'
      ? tabs.activeTabIndex
      : Number(tabs?.getAttribute('active-tab-index') ?? 0);
    this.show(tabEls.length ? resolveTabIndex(tabEls, index) : index, panels);
  }

  private show(index: number, panels = this.panels()) {
    panels.forEach((panel, i) => {
      const active = i === index;
      if ('active' in panel) (panel as HTMLAwcTabPanelElement).active = active;
      // mock-doc has no toggleAttribute — set/remove explicitly
      if (active) {
        panel.setAttribute('active', '');
        panel.removeAttribute('inert');
      } else {
        panel.removeAttribute('active');
        panel.setAttribute('inert', '');
      }
    });
    /*
     * Only now may the stylesheet hide the inactive panels.
     *
     * `sizing="active"` hides every panel without `active`, and nothing carries
     * `active` until the loop above resolves the selection. While children
     * are still being assigned, the region falls back to the size-stable
     * grid and keeps a real height.
     */
    this.el.setAttribute('data-active-resolved', '');
  }

  render() {
    return (
      <Host>
        <slot />
      </Host>
    );
  }

  componentWillLoad() {
    beginInitialInteractionMotion(this);
    const children = Array.from(this.el.children).filter(child => !child.getAttribute('slot'));
    if (children.some(child => child.tagName === 'SLOT')) return;
    const panels = children.filter((child): child is HTMLElement => child.tagName === 'AWC-TAB-PANEL');
    if (panels.length) this.sync(panels, this.findTabs());
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
