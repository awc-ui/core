import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { Component, Element, Host, h, Prop, Event, EventEmitter, Watch } from '@stencil/core';

/** Material Symbols 24px `arrow_upward` glyph. */
const ICON_ARROW = 'M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z';

/**
 * Material Design 3 — Table Sort Label.
 *
 * A clickable header label with a sort indicator that reflects the current
 * sort state. Place inside a `<awc-table-cell head>`.
 *
 * Wiring:
 *   1. Set `column="<id>"`
 *   2. The parent `<awc-table>` listens for `mdSortRequest` (auto-bubbled),
 *      updates its `sort-by` / `sort-order`, and PUSHES the resulting
 *      `active` / `order` back into every sort label — no observers.
 *
 * The arrow is hidden at rest and fades in at 60% opacity on hover or keyboard
 * focus, so an unsorted column advertises sorting only when it is pointed at.
 * Once the column is the sort key the arrow stays fully opaque, tinted with the
 * active colour, and rotates 180° to point down for descending. The rotation
 * runs on the spatial spring, the colour/opacity on the effects spring.
 */
@Component({
  tag: 'awc-table-sort-label',
  styleUrls: ['../../utils/initial-motion.css', 'awc-table-sort-label.css'],
  shadow: true,
})
export class MdTableSortLabel {
  @Element() el!: HTMLElement;

  /**
   * Column id — matched against the `<awc-table>`'s `sort-by` value.
   * Required.
   */
  @Prop() column: string = '';

  /** Disabled — non-interactive. */
  @Prop({ reflect: true }) disabled: boolean = false;

  /**
   * Direction the arrow points by default (the value used when this column
   * becomes the active sort for the first time).
   */
  @Prop() defaultOrder: 'asc' | 'desc' = 'asc';

  /**
   * Visual position of the arrow icon relative to the label.
   * - `end`   — after the label (default)
   * - `start` — before the label
   */
  @Prop({ reflect: true }) iconPosition: 'start' | 'end' = 'end';

  /**
   * Custom sort-arrow icon: a Material Symbols ligature name (e.g. "north",
   * "expand_less"). Empty = the built-in SVG arrow. The icon still rotates
   * 180deg for descending via the same CSS, so pick an "ascending-pointing"
   * glyph.
   */
  @Prop() icon: string = '';

  /**
   * When the arrow is visible on a column that is NOT the active sort.
   *
   * - `always` — dimmed but present at rest (default). The arrow is the only
   *   thing distinguishing a sortable column from a fixed one, so hiding it
   *   until hover means the affordance cannot be discovered without hovering
   *   every header — and cannot be discovered at all on a touch device, which
   *   has no hover state to give.
   * - `hover`  — invisible until the header is hovered or focused. Quieter in a
   *   table where nearly every column sorts and the arrows become noise.
   *
   * The ACTIVE column's arrow is always fully opaque under either setting.
   */
  @Prop({ reflect: true }) inactiveIcon: 'always' | 'hover' = 'always';

  /** Whether this column is the active sort. Pushed by the parent `<awc-table>`. */
  @Prop({ mutable: true, reflect: true }) active: boolean = false;

  /** Active sort direction. Pushed by the parent `<awc-table>`. */
  @Prop({ mutable: true, reflect: true }) order: 'asc' | 'desc' | 'none' = 'none';

  /** Live-region announcement for the active ascending sort. */
  @Prop() sortedAscendingLabel: string = 'sorted ascending';

  /** Live-region announcement for the active descending sort. */
  @Prop() sortedDescendingLabel: string = 'sorted descending';

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  /** Fired when the user requests to sort by this column. */
  @Event() mdSortRequest: EventEmitter<{ column: string; defaultOrder: 'asc' | 'desc' }>;

  componentWillLoad() {
    beginInitialInteractionMotion(this);
    this.notifyColumnChange();
  }

  @Watch('column')
  notifyColumnChange() {
    // Internal coordination, like mdRowgroupSlotChange: assigning a column
    // property or adding a label inside an existing cell produces no table
    // slotchange. Let the owning table push its current sort state back.
    this.el.dispatchEvent(new CustomEvent('mdSortLabelChange', { bubbles: true }));
  }

  private handleClick = () => {
    if (this.disabled || !this.column) return;
    this.mdSortRequest.emit({ column: this.column, defaultOrder: this.defaultOrder });
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.disabled) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.handleClick();
    }
  };

  private renderArrow() {
    return (
      <span
        class={{
          'md-table-sort-label__icon': true,
          'md-table-sort-label__icon--active': this.active,
          'md-table-sort-label__icon--desc': this.active && this.order === 'desc',
        }}
        part="icon"
        aria-hidden="true"
      >
        {this.icon ? (
          <span class="material-symbols-outlined md-table-sort-label__icon-glyph">{this.icon}</span>
        ) : (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
            <path d={ICON_ARROW} />
          </svg>
        )}
      </span>
    );
  }

  render() {

    // aria-sort actually belongs on the parent columnheader cell (awc-table-cell head),
    // but we surface it on the host as well so it's present regardless of how the
    // header is composed.
    return (
      <Host
        class={{
          'md-table-sort-label': true,
          'md-table-sort-label--active': this.active,
          'md-table-sort-label--disabled': this.disabled,
        }}
        role="button"
        tabindex={this.disabled ? '-1' : '0'}
        aria-disabled={this.disabled ? 'true' : null}
        onClick={this.handleClick}
        onKeyDown={this.handleKeyDown}
      >
        {this.iconPosition === 'start' && this.renderArrow()}
        <span class="md-table-sort-label__text" part="label">
          <slot />
        </span>
        {this.iconPosition === 'end' && this.renderArrow()}
        <span class="md-table-sort-label__sr" aria-live="polite">
          {this.active ? (this.order === 'desc' ? this.sortedDescendingLabel : this.sortedAscendingLabel) : ''}
        </span>
      </Host>
    );
  }

  componentDidLoad() {
    completeInitialInteractionMotion(this);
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
