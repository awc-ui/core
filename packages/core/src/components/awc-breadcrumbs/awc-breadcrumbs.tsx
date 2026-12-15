import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import {
  Build,
  Component,
  Host,
  h,
  Prop,
  Element,
  State,
  Watch,
  Event,
  EventEmitter,
  Method,
  forceUpdate,
} from '@stencil/core';

/**
 * Detail payload emitted by `awc-breadcrumbs`'s `mdExpand` event when the
 * collapsed middle section is revealed (or, less commonly, re-collapsed
 * via the `collapse()` method).
 */
export interface MdBreadcrumbsExpandDetail {
  /** New expanded state — `true` means the full trail is now visible. */
  expanded: boolean;
  /** Total number of crumbs in the trail. */
  itemCount: number;
}

// Internal placement keeps the flattened DOM and keyboard order aligned.
const trailingSlot = "awc-breadcrumbs-trailing";

@Component({
  tag: 'awc-breadcrumbs',
  styleUrls: ['../../utils/initial-motion.css', 'awc-breadcrumbs.css'],
  shadow: true,
})
export class MdBreadcrumbs {
  @Element() el!: HTMLElement;

  /** Accessible name. Defaults to "Breadcrumb". */
  @Prop() label: string = 'Breadcrumb';

  /**
   * Accessible name for the overflow ("…") toggle button. Surface this
   * in your i18n layer so screen-reader users in non-English locales hear
   * a localized announcement when collapsing is in effect.
   */
  @Prop({ attribute: 'expand-label' }) expandLabel: string = 'Show full breadcrumb trail';

  /**
   * Separator glyph placed between items. Use any single character
   * or short string (e.g. `/`, `›`, `→`, `»`). For SVG / icon
   * separators, override `::part(separator)` from the light DOM
   * with a CSS `background-image` — see readme.
   */
  @Prop() separator: string = '/';

  /**
   * When the number of crumbs exceeds `maxItems`, the middle ones
   * collapse behind an "…" toggle. Set to `0` to disable collapsing.
   */
  @Prop({ attribute: 'max-items' }) maxItems: number = 0;

  /**
   * How many items to ALWAYS show at the start of the trail when
   * collapsed. Default 1.
   */
  @Prop({ attribute: 'items-before-collapse' }) itemsBeforeCollapse: number = 1;

  /**
   * How many items to ALWAYS show at the end of the trail when
   * collapsed. Default 2.
   */
  @Prop({ attribute: 'items-after-collapse' }) itemsAfterCollapse: number = 2;

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  /**
   * Fires when the user reveals the full breadcrumb trail by activating
   * the overflow ("…") toggle, or when consumers programmatically call
   * `expand()` / `collapse()`. Not cancelable — the visibility change
   * has already happened. Use it for analytics or to react to a user
   * who wants to see the full path.
   *
   * Bubbles + composed, so consumers outside the shadow tree (the typical
   * case) receive it.
   */
  @Event({ bubbles: true, composed: true })
  mdExpand!: EventEmitter<MdBreadcrumbsExpandDetail>;

  @State() private expanded: boolean = false;
  @State() private itemCount = 0;

  private prerendered = false;
  private automaticCurrent?: HTMLAwcBreadcrumbItemElement;
  private trailingItems = new Set<HTMLAwcBreadcrumbItemElement>();

  private shouldCollapse(count: number) {
    return this.maxItems > 0 && count > this.maxItems &&
      Math.max(0, this.itemsBeforeCollapse) + Math.max(1, this.itemsAfterCollapse) < count;
  }

  componentWillLoad() {
    // A server-rendered trail is already visible. Keep its entrance complete
    // through hydration and later slot redistributions rather than replaying it.
    this.prerendered = Build.isServer || this.el.classList.contains('md-breadcrumbs--prerendered');
    beginInitialInteractionMotion(this);
    // Seed itemCount + collapsed/index/total props on items BEFORE the
    // first render so we don't trigger Stencil's "state changed during
    // componentDidLoad" warning. Light-DOM children are accessible at
    // this lifecycle, only the shadowRoot is not.
    this.refreshItems();
  }

  componentDidLoad() {
    completeInitialInteractionMotion(this);
  }

  @Watch('maxItems')
  @Watch('itemsBeforeCollapse')
  @Watch('itemsAfterCollapse')
  onCollapseConfigChange() {
    this.refreshItems();
  }

  @Watch('separator')
  onSeparatorChange() {
    this.collectItems().forEach(item => forceUpdate(item));
  }

  private refreshItems = () => {
    const items = this.collectItems();
    this.itemCount = items.length;
    items.forEach((item, i) => {
      item.itemIndex = i;
      item.itemTotal = items.length;
    });
    // A row that previously became current automatically is not an authored
    // override when that same element is retained through insertion or reorder.
    const previous = this.automaticCurrent;
    const explicitlyCurrent = items.some(item => item !== previous && item.current);
    const next = explicitlyCurrent ? undefined : items[items.length - 1];
    if (previous && previous !== next) previous.current = false;
    this.automaticCurrent = next;
    if (next) next.current = true;
    this.applyVisibility(items);
  };

  private collectItems(): HTMLAwcBreadcrumbItemElement[] {
    // Iterate direct children manually instead of using
    // `:scope > awc-breadcrumb-item` — the latter isn't supported by
    // Stencil's mock-doc test environment, and the manual loop is
    // also slightly cheaper at runtime.
    const result: HTMLAwcBreadcrumbItemElement[] = [];
    const children = this.el.children;
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i];
      if (child.tagName === 'AWC-BREADCRUMB-ITEM') {
        result.push(child as HTMLAwcBreadcrumbItemElement);
      }
    }
    return result;
  }

  private applyVisibility(items: HTMLAwcBreadcrumbItemElement[]) {
    const collapsed = !this.expanded && this.shouldCollapse(items.length);
    const before = Math.max(0, this.itemsBeforeCollapse);
    const trailingStart = items.length - Math.max(1, this.itemsAfterCollapse);
    const trailing = new Set<HTMLAwcBreadcrumbItemElement>();
    items.forEach((item, index) => {
      const afterOverflow = collapsed && index >= trailingStart;
      item.collapsed = collapsed && index >= before && !afterOverflow;
      const slot = item.getAttribute('slot');
      if (afterOverflow && (!slot || slot === trailingSlot)) {
        if (slot !== trailingSlot) item.setAttribute('slot', trailingSlot);
        trailing.add(item);
      } else if (slot === trailingSlot) {
        item.removeAttribute('slot');
      }
    });
    for (const previous of this.trailingItems) {
      // A detached crumb shouldn't retain the slot assigned by this trail.
      // Another breadcrumb parent takes over distribution if it was moved.
      if (previous.parentElement?.tagName !== 'AWC-BREADCRUMBS' && previous.getAttribute('slot') === trailingSlot) {
        previous.removeAttribute('slot');
      }
    }
    this.trailingItems = trailing;
  }

  private toggleExpanded = (event: MouseEvent) => {
    const focused = this.el.shadowRoot?.activeElement === event.currentTarget;
    const revealed = focused ? this.collectItems().filter(item => item.collapsed) : [];
    this.setExpanded(true);
    if (!revealed.length) return;

    const root = this.el.getRootNode() as Document | ShadowRoot;
    const view = this.el.ownerDocument.defaultView;
    let frames = 0;
    const transferFocus = () => {
      const current = root.activeElement;
      if (!this.el.isConnected || (current && current !== this.el && current !== this.el.ownerDocument.body)) {
        return;
      }

      const link = revealed.find(item => item.parentElement === this.el && !item.disabled && !item.current &&
        item.href && !item.collapsed && item.shadowRoot?.querySelector('a[href]'));
      if (link) {
        link.shadowRoot?.querySelector<HTMLElement>('a[href]')?.focus();
      } else if (++frames < 5) {
        view?.requestAnimationFrame(transferFocus);
      }
    };
    view?.requestAnimationFrame(transferFocus);
  };

  private setExpanded(next: boolean) {
    if (this.expanded === next) return;
    this.expanded = next;
    this.applyVisibility(this.collectItems());
    this.mdExpand.emit({ expanded: next, itemCount: this.itemCount });
  }

  /**
   * Programmatically reveal the full breadcrumb trail. Has no effect when
   * `maxItems` is `0` (collapsing disabled) or when the trail is already
   * expanded. Emits `mdExpand` when the state changes.
   */
  @Method()
  async expand(): Promise<void> {
    this.setExpanded(true);
  }

  /**
   * Programmatically re-collapse the trail to the configured
   * before/after window. Has no effect when collapsing is disabled or
   * when the trail is already collapsed. Emits `mdExpand` when the state
   * changes.
   */
  @Method()
  async collapse(): Promise<void> {
    this.setExpanded(false);
  }

  private renderSeparator(key: number) {
    // Custom visuals can be supplied via `::part(separator)` styling
    // (e.g. `content: ''` + `background-image`) — see readme. We don't
    // expose a `<slot name="separator">` because a single named slot
    // can only project content into one shadow-tree position, and a
    // breadcrumb trail needs visually-identical separators between
    // every pair of items.
    return (
      <span
        class="md-breadcrumbs__separator"
        part={`separator separator-${key}`}
        aria-hidden="true"
      >
        {this.separator}
      </span>
    );
  }

  render() {
    const showCollapseToggle = !this.expanded && this.shouldCollapse(this.itemCount);

    return (
      <Host class={{ 'md-breadcrumbs': true, 'md-breadcrumbs--prerendered': this.prerendered }} role="navigation" aria-label={this.label}>
        <ol class="md-breadcrumbs__list" part="list">
          <slot onSlotchange={this.refreshItems}></slot>
          {showCollapseToggle && (
            <li class="md-breadcrumbs__overflow" part="overflow">
              {/* Render the leading separator only when there's an
                  item to the LEFT of the overflow (i.e. a "before"
                  item). When `items-before-collapse=0`, the overflow
                  is the very first thing in the trail, so a leading
                  separator would dangle. The trailing separator is
                  intentionally NOT rendered here — the first "after"
                  item already renders its own leading separator
                  (because its `itemIndex > 0`), which serves as the
                  separator between the overflow toggle and the
                  resumed trail. */}
              {Math.max(0, this.itemsBeforeCollapse) > 0
                ? this.renderSeparator(-2)
                : null}
              <button
                type="button"
                class="md-breadcrumbs__overflow-btn"
                part="overflow-button"
                aria-label={this.expandLabel}
                aria-expanded={this.expanded ? 'true' : 'false'}
                onClick={this.toggleExpanded}
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                  <circle cx="6" cy="12" r="1.6"/>
                  <circle cx="12" cy="12" r="1.6"/>
                  <circle cx="18" cy="12" r="1.6"/>
                </svg>
              </button>
            </li>
          )}
          <slot name={trailingSlot} onSlotchange={this.refreshItems}></slot>
        </ol>
      </Host>
    );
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
