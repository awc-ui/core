import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { Component, Host, h, Prop, Element, Listen, forceUpdate } from '@stencil/core';

/**
 * Material Design 3 — Table Container
 *
 * The outer surface that wraps a `<awc-table>`, optional `<awc-table-toolbar>`
 * and `<awc-table-pagination>`. Provides elevation, shape, and the scroll
 * context (with optional max-height) for sticky headers / columns.
 *
 * Compose freely:
 *
 * ```html
 * <awc-table-container variant="elevated" max-height="480px">
 *   <awc-table-toolbar slot="top" headline="Users"></awc-table-toolbar>
 *   <awc-table>…</awc-table>
 *   <awc-table-pagination slot="bottom"></awc-table-pagination>
 * </awc-table-container>
 * ```
 */
@Component({
  tag: 'awc-table-container',
  styleUrls: ['../../utils/initial-motion.css', 'awc-table-container.css'],
  shadow: true,
})
export class MdTableContainer {
  @Element() el!: HTMLElement;

  /**
   * Visual surface variant.
   * - `elevated` — surface-container-low + box-shadow
   * - `outlined` — surface + 1px outline
   * - `filled`   — surface-container-low, no shadow / outline
   * - `flat`     — transparent (use when nesting inside another surface)
   */
  @Prop({ reflect: true }) variant: 'elevated' | 'outlined' | 'filled' | 'flat' = 'elevated';

  /**
   * Container shape — large for dashboards, medium for dense, small for compact.
   * Maps to MD3 `--md-sys-shape-corner-{size}` tokens.
   */
  @Prop({ reflect: true }) shape: 'extra-large' | 'large' | 'medium' | 'small' | 'none' = 'large';

  /**
   * If set, the table area becomes scrollable up to this max-height
   * (e.g. `"480px"`, `"60vh"`). Required for sticky header / column.
   */
  @Prop({ attribute: 'max-height' }) maxHeight: string = '';

  /**
   * If set, the table area becomes scrollable up to this min-height
   * (useful to keep an empty-state visible).
   */
  @Prop({ attribute: 'min-height' }) minHeight: string = '';

  /**
   * Vibrant tonality: tints the whole table with primary/tertiary container
   * tones (coloured header, primary hover, tertiary selection, primary-tinted
   * surface). Cascades to the contained awc-table via CSS custom properties.
   */
  @Prop({ reflect: true }) vibrant: boolean = false;

  /**
   * Explicit MD3 elevation level (0–5), overriding the variant's default
   * shadow. Handy to raise/flatten the surface without changing `variant`
   * (e.g. `variant="outlined" elevation="2"`). Also settable via
   * `--md-table-container-elevation`.
   */
  @Prop({ reflect: true }) elevation?: 0 | 1 | 2 | 3 | 4 | 5;

  /**
   * Bracket page changes with the table's built-in FLIP motion. Pagination is
   * slotted into the CONTAINER (not the table), so its events never pass
   * through awc-table — the container hears them instead, in the CAPTURE phase
   * (i.e. BEFORE the consumer's own handler mutates the rows), and arms the
   * slotted table synchronously via the internal `mdMotionArm` event. The
   * table's rAF-deferred play() then animates whatever the handler changed.
   */
  // The frozen class mirrors the slotted table's reflected frozen-header
  // attribute — that can change at RUNTIME (the prop is reactive), so watch
  // for it; without this the mirror goes stale and the two scroll owners
  // disagree (nested scrollbars).
  private frozenMirror?: MutationObserver;
  private childMirror?: MutationObserver;
  private scrollResize?: ResizeObserver;
  private scrollEl?: HTMLDivElement;
  private measuredTable?: Element;
  private measuredGrid?: Element;

  connectedCallback() {
    reconnectInteractionMotion(this);
    this.observeScroll();
    if (typeof MutationObserver === 'undefined') return;
    // Two narrowly-scoped observers: subtree childList would forceUpdate on
    // EVERY row mutation (pagination re-slices, sorts). We only care about
    // (a) the frozen-header attribute anywhere below, (b) direct children
    // changing (the awc-table itself being added/removed).
    this.frozenMirror = new MutationObserver(() => {
      forceUpdate(this);
      this.measureOverflow();
    });
    this.frozenMirror.observe(this.el, {
      subtree: true,
      attributes: true,
      attributeFilter: ['frozen-header'],
    });
    this.childMirror = new MutationObserver((muts) => {
      for (const m of muts) {
        for (const n of [...m.addedNodes, ...m.removedNodes]) {
          if ((n as HTMLElement).tagName === 'AWC-TABLE') {
            forceUpdate(this);
            return;
          }
        }
      }
    });
    this.childMirror.observe(this.el, { childList: true });
  }

  disconnectedCallback() {
    disconnectInteractionMotion(this);
    this.frozenMirror?.disconnect();
    this.frozenMirror = undefined;
    this.childMirror?.disconnect();
    this.childMirror = undefined;
    this.scrollResize?.disconnect();
    this.scrollResize = undefined;
    this.measuredTable = undefined;
    this.measuredGrid = undefined;
  }

  private observeScroll = () => {
    if (!this.scrollEl || !this.el.isConnected) return;
    if (!this.scrollResize && typeof ResizeObserver !== 'undefined') {
      this.scrollResize = new ResizeObserver(this.measureOverflow);
      this.scrollResize.observe(this.scrollEl);
      this.measuredTable = undefined;
      this.measuredGrid = undefined;
    }
    this.measureOverflow();
  };

  private measureOverflow = () => {
    const scroll = this.scrollEl;
    if (!scroll || !this.el.isConnected) return;
    const table = this.el.querySelector('awc-table') ?? undefined;
    const grid = table?.shadowRoot?.querySelector('[part="grid"]') ?? undefined;
    // Observe the grid as well as the viewport. Changing min-width can resize
    // the grid without changing the container or table host's border box.
    if (this.measuredTable !== table) {
      if (this.measuredTable) this.scrollResize?.unobserve(this.measuredTable);
      if (table) this.scrollResize?.observe(table);
      this.measuredTable = table;
    }
    if (this.measuredGrid !== grid) {
      if (this.measuredGrid) this.scrollResize?.unobserve(this.measuredGrid);
      if (grid) this.scrollResize?.observe(grid);
      this.measuredGrid = grid;
    }
    const overflow = !table?.hasAttribute('frozen-header') &&
      (scroll.scrollWidth > scroll.clientWidth ||
        (!!this.maxHeight && scroll.scrollHeight > scroll.clientHeight));
    if (overflow === scroll.hasAttribute('tabindex')) return;
    if (overflow) {
      scroll.tabIndex = 0;
      scroll.setAttribute('role', 'region');
      scroll.setAttribute('aria-label', 'Scrollable table');
    } else {
      scroll.removeAttribute('tabindex');
      scroll.removeAttribute('role');
      scroll.removeAttribute('aria-label');
    }
  };

  private onScrollKeyDown = (event: KeyboardEvent) => {
    const scroll = this.scrollEl;
    if (!scroll || event.target !== scroll || !scroll.hasAttribute('tabindex') ||
        event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;

    // WebKit can focus this region but does not horizontally scroll it for arrow keys.
    // Leave keys at either edge available to the browser and surrounding page.
    const max = scroll.scrollWidth - scroll.clientWidth;
    if (max <= 0) return;
    const rtl = getComputedStyle(scroll).direction === 'rtl';
    const delta = event.key === 'ArrowRight' ? 48 : -48;
    const next = Math.max(rtl ? -max : 0, Math.min(rtl ? 0 : max, scroll.scrollLeft + delta));
    if (next === scroll.scrollLeft) return;
    scroll.scrollLeft = next;
    event.preventDefault();
  };

  @Listen('mdPageChange', { capture: true })
  @Listen('mdRowsPerPageChange', { capture: true })
  handlePaginationChange(e: CustomEvent) {
    // Only bracket events coming from a slotted pagination bar — a nested table
    // (which manages its own motion) swallows its internal events already.
    if ((e.target as HTMLElement | null)?.tagName !== 'AWC-TABLE-PAGINATION') return;
    const table = this.el.querySelector('awc-table');
    table?.dispatchEvent(new CustomEvent('mdMotionArm'));
  }

  render() {
    const style: { [k: string]: string } = {};
    if (this.maxHeight) {
      style['--_max-h'] = this.maxHeight;
      // A frozen-header awc-table owns its own body scroll — hand the
      // max-height to it so the scrollbar spans only the body.
      style['--md-table-body-max-h'] = this.maxHeight;
    }
    if (this.minHeight) style['--_min-h'] = this.minHeight;

    // Mirrors the slotted table's EXPLICIT frozen-header prop (reflected as an
    // attribute), so the two never disagree about who scrolls — a mismatch
    // would nest two scrollbars. max-height only controls the SIZE of the
    // frozen body; the architecture is opt-in on the table.
    const frozen = !!this.el.querySelector('awc-table[frozen-header]');

    return (
      <Host
        class={{
          'md-table-container': true,
          [`md-table-container--${this.variant}`]: true,
          [`md-table-container--shape-${this.shape}`]: true,
          'md-table-container--scrollable': !!this.maxHeight,
          'md-table-container--frozen-header': frozen,
          'md-table-container--vibrant': this.vibrant,
        }}
        style={style}
      >
        <div class="md-table-container__top" part="top">
          <slot name="top"></slot>
        </div>

        <div
          class="md-table-container__scroll"
          part="scroll"
          onKeyDown={this.onScrollKeyDown}
          ref={(el) => { this.scrollEl = el; }}
        >
          <slot onSlotchange={this.observeScroll}></slot>
        </div>

        <div class="md-table-container__bottom" part="bottom">
          <slot name="bottom"></slot>
        </div>
      </Host>
    );
  }

  componentWillLoad() {
    beginInitialInteractionMotion(this);
  }

  componentDidLoad() {
    completeInitialInteractionMotion(this);
    this.observeScroll();
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
