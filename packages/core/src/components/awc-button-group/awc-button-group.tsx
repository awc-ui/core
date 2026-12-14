import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { Component, Host, h, Prop, Element, Event, EventEmitter, Watch } from '@stencil/core';

type GroupButton = HTMLAwcButtonElement | HTMLAwcIconButtonElement;

const BUTTON_SELECTOR = 'awc-button, awc-icon-button';

const MANAGED_PROPS = ['toggle', 'shape', 'size', 'connectedLeft', 'connectedRight', 'groupTabindex'] as const;
type ManagedProps = Pick<GroupButton, typeof MANAGED_PROPS[number]>;

interface MemberOwnership {
  owner: HTMLElement;
  original: ManagedProps;
  applied: Partial<ManagedProps>;
}

// Transfer ownership even when the destination's observer runs first.
const memberOwnership = new WeakMap<GroupButton, MemberOwnership>();

function restoreMemberProp<K extends keyof ManagedProps>(child: ManagedProps, key: K, state: MemberOwnership) {
  if (key in state.applied && child[key] === state.applied[key]) {
    child[key] = state.original[key];
  }
}

function releaseMember(child: GroupButton, state: MemberOwnership) {
  for (const key of MANAGED_PROPS) restoreMemberProp(child, key, state);
  memberOwnership.delete(child);
}

/**
 * Pixel delta per side for the active button in standard mode.
 * Neighbors absorb the same total so the group width stays constant.
 */
const EXPAND_PX: Record<string, number> = {
  xs: 3, sm: 4, md: 5, lg: 6, xl: 8,
};

/**
 * Detail payload emitted by `awc-button-group`'s `mdSelectionChange` event
 * when the set of selected child buttons changes due to a user activation.
 *
 * The detail is a structured object so consumers can react to the
 * specific delta (which value was just added or removed) instead of
 * diffing the previous selection themselves.
 */
export interface MdButtonGroupChangeDetail {
  /** Snapshot of every selected `value` after this change. */
  values: string[];
  /** Values newly added by this change (usually 0 or 1 entries). */
  added: string[];
  /** Values newly removed by this change (usually 0 or 1 entries). */
  removed: string[];
  /** The original click event that triggered the change. */
  originalEvent: MouseEvent;
}

@Component({
  tag: 'awc-button-group',
  styleUrls: ['../../utils/initial-motion.css', 'awc-button-group.css'],
  shadow: true,
})
export class MdButtonGroup {
  @Element() el!: HTMLElement;

  /** Standard groups add padding between buttons; connected groups fuse them together */
  @Prop() variant: 'standard' | 'connected' = 'standard';

  /** Button size — controls gap (standard) and inner corner radii (connected) */
  @Prop() size: 'xs' | 'sm' | 'md' | 'lg' | 'xl' = 'sm';

  /** Default shape applied to all child buttons */
  @Prop() shape: 'round' | 'square' = 'round';

  /** Selection mode */
  @Prop() selectionMode: 'single-select' | 'multi-select' = 'single-select';

  /** When true, at least one button must remain selected */
  @Prop() required: boolean = false;

  /**
   * When `true` the group stretches to 100% of its container's inline-size
   * and its children share that space equally (`flex: 1 1 0`). Combine with
   * the `--md-button-group-width` / `--md-button-group-max-width` CSS custom
   * properties for fine-grained control over the final size.
   */
  @Prop({ reflect: true, attribute: 'full-width' }) fullWidth: boolean = false;

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  /**
   * Fires for each admitted child activation, including when a required
   * selection is kept. The detail object describes both the new selection
   * snapshot (`values`) and the diff from the previous selection
   * (`added`, `removed`), plus the underlying `originalEvent`.
   *
   * Distinct from each child button's own `mdChange` (which fires per
   * individual button toggle); the group's `mdSelectionChange` fires
   * once per user activation and reports the *group-level* state.
   *
   * Bubbles and is composed so listeners outside the shadow tree
   * receive it.
   *
   * @example
   * ```ts
   * group.addEventListener('mdSelectionChange', (e: CustomEvent<MdButtonGroupChangeDetail>) => {
   *   console.log('now selected:', e.detail.values);
   *   console.log('just added:', e.detail.added);
   *   console.log('just removed:', e.detail.removed);
   * });
   * ```
   */
  @Event({ bubbles: true, composed: true })
  mdSelectionChange!: EventEmitter<MdButtonGroupChangeDetail>;

  private motionAnimations: Animation[] = [];

  @Watch('variant')
  @Watch('size')
  @Watch('shape')
  @Watch('selectionMode')
  @Watch('required')
  onPropsChange() {
    if (!this.loaded || !this.el.isConnected || this.refreshQueued) return;
    this.refreshQueued = true;
    queueMicrotask(() => {
      if (this.refreshQueued) this.flushChildren();
    });
  }

  componentWillLoad() {
    beginInitialInteractionMotion(this);
  }

  componentDidLoad() {
    try {
      this.loaded = true;
      if (this.el.isConnected) this.connectChildren();
    } finally {
      completeInitialInteractionMotion(this);
    }
  }

  disconnectedCallback() {
    disconnectInteractionMotion(this);
    this.observer?.disconnect();
    this.refreshQueued = false;
    for (const child of this.members) this.releaseChild(child);
    this.el.removeEventListener('click', this.captureGroupClick, true);
    this.el.removeEventListener('click', this.onGroupClick);
    this.el.removeEventListener('keydown', this.onArrowNav);
    this.el.removeEventListener('focusin', this.onFocusIn);
    this.el.removeEventListener('pointerdown', this.onGroupPointerDown);
    this.el.removeEventListener('keydown', this.onGroupKeyDown, true);
  }

  private loaded = false;
  private refreshQueued = false;
  private observer?: MutationObserver;

  private connectChildren() {
    if (typeof MutationObserver !== 'undefined') {
      this.observer ??= new MutationObserver(this.onChildrenMutated);
      this.observer.observe(this.el, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['disabled'],
      });
    }
    this.syncChildren();
    this.el.addEventListener('click', this.captureGroupClick, true);
    this.el.addEventListener('click', this.onGroupClick);
    this.el.addEventListener('keydown', this.onArrowNav);
    this.el.addEventListener('focusin', this.onFocusIn);
    this.el.addEventListener('pointerdown', this.onGroupPointerDown);
    this.el.addEventListener('keydown', this.onGroupKeyDown, true);
  }

  private flushChildren() {
    this.onChildrenMutated(this.observer?.takeRecords() ?? []);
  }

  private onChildrenMutated = (records: MutationRecord[]) => {
    const refresh = this.refreshQueued || records.some(record =>
      (record.type === 'childList' && record.target === this.el) ||
      (record.type === 'attributes' && this.getOwnedButton(record.target) === record.target)
    );
    this.refreshQueued = false;
    if (refresh) this.syncChildren();
  };

  // ── Standard variant: press motion via Web Animations API ──

  private shouldMotion(target: GroupButton): boolean {
    if (target.disabled || target.softDisabled || ('loading' in target && target.loading)) return false;
    if (!target.selected) return true;
    if (this.required) return false;
    return true;
  }

  private onGroupPointerDown = (e: PointerEvent) => {
    if (this.variant !== 'standard') return;
    const target = this.getOwnedButton(e.target);
    if (target && this.shouldMotion(target)) this.runMotion(target);
  };

  private onGroupKeyDown = (e: KeyboardEvent) => {
    if (this.variant !== 'standard') return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = this.getOwnedButton(e.target);
    if (target && this.shouldMotion(target)) this.runMotion(target);
  };

  private runMotion(target: GroupButton) {
    const children = this.getChildren();
    const index = children.indexOf(target);
    if (index === -1) return;

    for (const anim of this.motionAnimations) {
      anim.cancel();
    }
    this.motionAnimations = [];

    const active = EXPAND_PX[this.size];

    const hasLeft = index > 0;
    const hasRight = index < children.length - 1;
    const neighborCount = (hasLeft ? 1 : 0) + (hasRight ? 1 : 0);
    if (neighborCount === 0) return;

    const neighborDelta = active / neighborCount;

    // Same easing as awc-icon-button shape morph press/release,
    // using easing-standard for both to keep it crisp (no overshoot).
    const ease = 'cubic-bezier(0.2, 0, 0, 1)';
    const totalMs = 400;
    const peakOffset = 150 / totalMs;

    for (let i = 0; i < children.length; i++) {
      const isActive = i === index;
      const isNeighbor = i === index - 1 || i === index + 1;
      if (!isActive && !isNeighbor) continue;

      const child = children[i];
      const delta = isActive ? active : -neighborDelta;

      let anim: Animation;

      if (child.tagName === 'AWC-BUTTON') {
        const cs = getComputedStyle(child);
        const pl = parseFloat(cs.paddingLeft);
        const pr = parseFloat(cs.paddingRight);
        const peakL = `${Math.max(0, pl + delta)}px`;
        const peakR = `${Math.max(0, pr + delta)}px`;
        const baseL = `${pl}px`;
        const baseR = `${pr}px`;

        anim = child.animate(
          [
            { offset: 0,          paddingLeft: baseL, paddingRight: baseR, easing: ease },
            { offset: peakOffset,  paddingLeft: peakL, paddingRight: peakR, easing: ease },
            { offset: 1,          paddingLeft: baseL, paddingRight: baseR },
          ],
          { duration: totalMs },
        );
      } else {
        const w = parseFloat(getComputedStyle(child).width);
        const peakW = `${Math.max(0, w + delta * 2)}px`;
        const baseW = `${w}px`;

        anim = child.animate(
          [
            { offset: 0,          width: baseW, easing: ease },
            { offset: peakOffset,  width: peakW, easing: ease },
            { offset: 1,          width: baseW },
          ],
          { duration: totalMs },
        );
      }

      this.motionAnimations.push(anim);
    }
  }

  // ── Selection ──────────────────────────────────────────

  private clicks = new WeakMap<MouseEvent, { target: GroupButton; selected: boolean }>();

  private captureGroupClick = (e: MouseEvent) => {
    const target = this.getOwnedButton(e.target);
    if (!target) return;

    // A renderer can edit the collection and activate a member in the same task.
    // Apply pending membership changes before the child's click handler runs.
    this.flushChildren();
    this.clicks.set(e, { target, selected: target.selected });
  };

  private onGroupClick = (e: MouseEvent) => {
    const click = this.clicks.get(e);
    this.clicks.delete(e);
    const target = this.getOwnedButton(e.target);
    // Disabled or vetoed children leave their selection unchanged. This also
    // covers the icon-button veto, which leaves the original click uncancelled.
    if (!click || click.target !== target || click.selected === target.selected) return;

    const children = this.getChildren();
    // Use the live membership and the activated child's pre-click state so
    // structural changes do not become part of this activation's delta.
    const previousValues = children
      .filter(child => child === target ? click.selected : child.selected)
      .map(child => child.value || '');

    // The child already toggled its own selected state via its onClick.
    if (this.selectionMode === 'single-select') {
      for (const child of children) {
        if (child !== target) child.selected = false;
      }
    }

    // Enforce required: if nothing is selected, re-select the clicked button.
    if (this.required) {
      const anySelected = children.some(child => child.selected);
      if (!anySelected) {
        target.selected = true;
      }
    }

    const nextValues = children.filter(child => child.selected).map(child => child.value || '');
    const previousSet = new Set(previousValues);
    const nextSet = new Set(nextValues);
    const added = nextValues.filter(v => !previousSet.has(v));
    const removed = previousValues.filter(v => !nextSet.has(v));

    // Selection change in single-select mode promotes the clicked button to
    // the active roving-tabindex child so Tab returns here next time.
    this.activeChild = target;
    this.updateRovingTabindex();

    // Adapters receive an independent snapshot before public listeners run.
    if (nextValues.length !== previousValues.length || nextValues.some((value, i) => value !== previousValues[i])) {
      this.el.dispatchEvent(new CustomEvent('awc-button-group-selection', {
        detail: Object.freeze({
          values: Object.freeze([...nextValues]),
          added: Object.freeze([...added]),
          removed: Object.freeze([...removed]),
        }),
      }));
    }

    this.mdSelectionChange.emit({
      values: nextValues,
      added,
      removed,
      originalEvent: e,
    });
  };

  // ── Roving keyboard navigation ──

  /**
   * ArrowLeft/Right move focus between buttons in the group; Home/End jump
   * to the first/last. In RTL, Left/Right semantics swap so focus follows
   * the visual flow. Disabled buttons are skipped.
   */
  private onArrowNav = (e: KeyboardEvent) => {
    const key = e.key;
    if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return;

    const active = this.getOwnedButton(e.target);
    if (e.defaultPrevented || (!active && e.target !== this.el)) return;

    this.flushChildren();
    const children = this.getChildren().filter(child => !child.disabled);
    if (children.length === 0) return;
    const currentIndex = active ? children.indexOf(active) : -1;
    const isRtl = this.resolveDirection() === 'rtl';

    let nextIndex = currentIndex;
    if (key === 'Home') {
      nextIndex = 0;
    } else if (key === 'End') {
      nextIndex = children.length - 1;
    } else {
      const forward = (key === 'ArrowRight') !== isRtl;
      const delta = forward ? 1 : -1;
      nextIndex = currentIndex < 0
        ? (forward ? 0 : children.length - 1)
        : (currentIndex + delta + children.length) % children.length;
    }

    const next = children[nextIndex];
    if (!next || next === active) return;

    e.preventDefault();
    this.activeChild = next;
    this.updateRovingTabindex();
    next.focus();
  };

  // ── Roving tabindex (one-stop Tab into the group) ──────

  /**
   * Tracks which child currently owns the group's single tab stop.
   * Updated by focusin (user interaction), arrow-key navigation,
   * and click-driven selection changes.
   */
  private activeChild: GroupButton | null = null;

  private onFocusIn = (e: FocusEvent) => {
    const target = this.getOwnedButton(e.target);
    if (!target || target.disabled) return;
    this.flushChildren();
    if (target === this.activeChild) return;
    this.activeChild = target;
    this.updateRovingTabindex();
  };

  /**
   * Picks one child as the group's tab stop and sets `groupTabindex` on
   * each: `0` for the active child, `-1` for the rest. Active child is:
   *   1. the most recently focused/clicked child (if still in the group), or
   *   2. the selected child in single-select mode, or
   *   3. the first non-disabled child.
   * Falls back to the first child if everything is disabled.
   */
  private updateRovingTabindex() {
    const children = this.getChildren().filter(child => this.members.has(child));
    let active: GroupButton | null = null;

    if (this.activeChild && children.includes(this.activeChild) && !this.activeChild.disabled) {
      active = this.activeChild;
    }

    if (!active && this.selectionMode === 'single-select') {
      active = children.find(child => child.selected && !child.disabled) || null;
    }

    if (!active) {
      active = children.find(child => !child.disabled) || children[0] || null;
    }

    this.activeChild = active;

    for (const child of children) {
      this.setChildProp(child, 'groupTabindex', child === active ? 0 : -1);
    }
  }

  private resolveDirection(): 'ltr' | 'rtl' {
    let node: HTMLElement | null = this.el;
    while (node) {
      const dir = node.getAttribute?.('dir');
      if (dir === 'rtl' || dir === 'ltr') return dir;
      node = node.parentElement;
    }
    return 'ltr';
  }

  // ── Child syncing ──────────────────────────────────────

  private members = new Set<GroupButton>();

  private getOwnedButton(target: EventTarget | null): GroupButton | null {
    const button = (target as Element | null)?.closest?.<GroupButton>(BUTTON_SELECTOR);
    return button?.parentElement === this.el ? button : null;
  }

  private getChildren(): GroupButton[] {
    return Array.from(this.el.children).filter((child): child is GroupButton => child.matches(BUTTON_SELECTOR));
  }

  private releaseChild(child: GroupButton) {
    const state = memberOwnership.get(child);
    if (state?.owner === this.el) releaseMember(child, state);
  }

  private setChildProp<K extends keyof ManagedProps>(child: GroupButton, key: K, value: ManagedProps[K]) {
    let state = memberOwnership.get(child);
    if (state?.owner !== this.el) {
      if (state) releaseMember(child, state);
      state = {
        owner: this.el,
        original: {
          toggle: child.toggle,
          shape: child.shape,
          size: child.size,
          connectedLeft: child.connectedLeft,
          connectedRight: child.connectedRight,
          groupTabindex: child.groupTabindex,
        },
        applied: {},
      };
      memberOwnership.set(child, state);
    }

    const props: ManagedProps = child;
    const current = props[key];
    if (!(key in state.applied) || current !== state.applied[key]) {
      state.original[key] = current;
    }
    state.applied[key] = value;
    props[key] = value;
  }

  private syncChildren() {
    const children = this.getChildren();
    const members = new Set(children);
    for (const child of this.members) {
      if (!members.has(child)) this.releaseChild(child);
    }

    const selected = children.filter(child => child.selected);
    if (this.selectionMode === 'single-select' && selected.length > 1) {
      // An inserted initial selection must not displace a live, retained one.
      const keep = this.activeChild && selected.includes(this.activeChild)
        ? this.activeChild
        : selected.find(child => this.members.has(child)) ?? selected[0];
      for (const child of selected) {
        if (child !== keep) child.selected = false;
      }
    }
    if (this.required && selected.length === 0) {
      const firstEnabled = children.find(child => !child.disabled);
      if (firstEnabled) firstEnabled.selected = true;
    }

    this.members = members;
    for (const [i, child] of children.entries()) {
      this.setChildProp(child, 'toggle', true);
      this.setChildProp(child, 'shape', this.shape);
      this.setChildProp(child, 'size', this.size);
      this.setChildProp(child, 'connectedLeft', this.variant === 'connected' && i > 0);
      this.setChildProp(child, 'connectedRight', this.variant === 'connected' && i < children.length - 1);
    }
    this.updateRovingTabindex();
  }

  render() {
    return (
      <Host
        class={{
          'md-button-group': true,
          [`md-button-group--${this.variant}`]: true,
          [`md-button-group--${this.size}`]: true,
          [`md-button-group--${this.shape}`]: true,
          'md-button-group--full-width': this.fullWidth,
        }}
        role="group"
      >
        <slot></slot>
      </Host>
    );
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
  }

  connectedCallback() {
    reconnectInteractionMotion(this);
    if (this.loaded) this.connectChildren();
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
