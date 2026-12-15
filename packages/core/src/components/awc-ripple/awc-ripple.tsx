import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { Component, Element, h, Host, Method, Prop } from '@stencil/core';

const PRESS_GROW_MS = 450;
const RELEASE_FADE_MS = 150;
const DEFAULT_PRESS_OPACITY = 0.12;
const EASING_STANDARD = 'cubic-bezier(0.2, 0, 0, 1)';

const GROW_DURATION_PROP = '--md-ripple-grow-duration';
const GROW_EASING_PROP = '--md-ripple-grow-easing';

@Component({ tag: 'awc-ripple', styleUrls: ['../../utils/initial-motion.css', 'awc-ripple.css'], shadow: true })
export class MdRipple {
  @Element() el!: HTMLElement;

  @Prop() disabled: boolean = false;

  /**
   * True when ripples are switched off for this element, either globally
   * (`data-ripple="off"` on any ancestor) or on the owning component
   * (`ripple="off"`). Both spellings resolve to `--md-sys-ripple-enabled` in
   * tokens.css, so only the resolved value is read here.
   *
   * Read at interaction time rather than cached. The signal is a plain
   * inherited custom property, so it can change at any moment — a theme
   * switch, a settings toggle, a parent re-render — with no attribute mutation
   * on THIS element to observe. One getComputedStyle per press is cheap next to
   * the wave animation that follows, and it cannot go stale.
   *
   * The check is deliberately `=== '0'`: an unset property returns '' and must
   * mean ENABLED, so testing for falsiness would disable ripples everywhere the
   * token sheet has not loaded.
   */
  private rippleSuppressed(): boolean {
    if (typeof getComputedStyle !== 'function') return false;
    try {
      return (
        getComputedStyle(this.el).getPropertyValue('--md-sys-ripple-enabled').trim() === '0'
      );
    } catch {
      return false;
    }
  }

  private hostEl: HTMLElement | null = null;
  private activeWave: HTMLElement | null = null;
  private growAnimation: Animation | null = null;
  private activeOpacity: number = DEFAULT_PRESS_OPACITY;
  private bound = false;
  private settlePromise: Promise<void> | null = null;
  private settleResolve: (() => void) | null = null;

  private resolveOpacity(): number {
    if (!this.hostEl) return DEFAULT_PRESS_OPACITY;
    const raw = getComputedStyle(this.hostEl)
      .getPropertyValue('--md-ripple-opacity')
      .trim();
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) ? parsed : DEFAULT_PRESS_OPACITY;
  }

  /** Read the concrete pixel extents and millisecond durations supplied by the surface. */
  private resolvePositiveNumber(prop: string, fallback: number): number {
    const value = parseFloat(getComputedStyle(this.el).getPropertyValue(prop));
    return Number.isFinite(value) && value > 0 ? value : fallback;
  }

  private beginSettle() {
    this.finishSettle();
    this.settlePromise = new Promise<void>((resolve) => {
      this.settleResolve = resolve;
    });
  }

  private finishSettle() {
    this.settleResolve?.();
    this.settleResolve = null;
    this.settlePromise = null;
  }

  /** Resolves when the active press ripple has fully faded out. */
  @Method()
  async whenSettled(): Promise<void> {
    if (!this.settlePromise) return;
    const maxWait = new Promise<void>((resolve) => {
      setTimeout(resolve, RELEASE_FADE_MS + 50);
    });
    await Promise.race([this.settlePromise, maxWait]);
    this.finishSettle();
  }

  /**
   * An ancestor with `display: contents` generates NO BOX, and a box is the
   * whole of what this element needs from its host.
   *
   * Two things break when the wave is anchored to one. Its client rect is an
   * empty 0×0 at the viewport origin, so the farthest-corner radius and the
   * wave's offset are computed in the wrong coordinate space entirely — a
   * 56px destination produced a 520px wave centred 200px below itself. And it
   * can never be a hit target, so `pointerdown` only reaches a listener bound
   * there when the press lands on a painted DESCENDANT; a press on the
   * surface's own padding (or on any `pointer-events: none` child, which is
   * what an active-indicator pill and an icon wrapper are) targets the shadow
   * host instead, whose event path does not include this element at all, and
   * no wave is created.
   *
   * `awc-navigation-rail-tab` is exactly this shape: with `href` set it wraps
   * its whole shadow tree — ripple included — in a `display: contents` anchor,
   * because the host is the flex container and a real box there would collapse
   * the layout.
   */
  private generatesNoBox(node: HTMLElement): boolean {
    if (typeof getComputedStyle !== 'function') return false;
    try {
      return getComputedStyle(node).display === 'contents';
    } catch {
      return false;
    }
  }

  /**
   * The surface this ripple decorates.
   *
   * `parentElement` stays the starting point rather than jumping straight to
   * the shadow host: a component may render more than one ripple, and each
   * must ripple its OWN half (awc-split-button's leading and trailing buttons).
   * Those wrappers are real boxes, so the walk below stops on the first step
   * and their behaviour is unchanged. Only a box-less ancestor is skipped —
   * see {@link generatesNoBox} — and when the chain runs out of elements it
   * has left the shadow tree, so the shadow host is the surface.
   */
  private resolveHost(): HTMLElement | null {
    const root = this.el.getRootNode();
    let node: HTMLElement | null = this.el.parentElement;
    while (node && this.generatesNoBox(node)) node = node.parentElement;
    return node ??
      (root instanceof ShadowRoot ? (root.host as HTMLElement) : null);
  }

  private bind() {
    if (this.bound) return;
    this.hostEl = this.resolveHost();
    if (!this.hostEl) return;
    this.bound = true;
    this.hostEl.addEventListener('pointerdown', this.onPointerDown);
  }

  connectedCallback() {
    reconnectInteractionMotion(this);
    this.bind();
    if (!this.bound) {
      queueMicrotask(() => this.bind());
    }
  }

  disconnectedCallback() {
    disconnectInteractionMotion(this);
    this.hostEl?.removeEventListener('pointerdown', this.onPointerDown);
    this.hostEl = null;
    this.bound = false;
  }

  private onPointerDown = (e: PointerEvent) => {
    if (!this.startPress(e)) return;
    window.addEventListener('pointerup', this.onRelease, { once: true });
    window.addEventListener('pointercancel', this.onRelease, { once: true });
  };

  private onRelease = () => {
    this.endWave();
  };

  private async endWave() {
    const wave = this.activeWave;
    const grow = this.growAnimation;
    if (!wave || !grow) return;

    this.activeWave = null;
    this.growAnimation = null;

    if (grow.playState !== 'finished') {
      await grow.finished;
    }

    const fade = wave.animate(
      [{ opacity: this.activeOpacity }, { opacity: 0 }],
      { duration: RELEASE_FADE_MS, easing: EASING_STANDARD, fill: 'forwards' },
    );
    try {
      const finished = typeof fade.finished?.then === 'function'
        ? fade.finished
        : new Promise<void>(resolve => setTimeout(resolve, RELEASE_FADE_MS));
      await finished;
    } catch {
      /* animation cancelled */
    }
    wave.remove();
    this.finishSettle();
  }

  /** Programmatically trigger a centered ripple (for keyboard activations). */
  @Method()
  async trigger() {
    this.startPress()?.addEventListener('finish', this.onRelease, { once: true });
  }

  private startPress(event?: PointerEvent): Animation | undefined {
    if (this.disabled || this.rippleSuppressed()) return;

    if (!event && !this.hostEl) this.hostEl = this.resolveHost();
    const container = this.el.shadowRoot?.querySelector('.md-ripple');
    if (!container || !this.hostEl) return;

    this.endWave();

    const rect = this.hostEl.getBoundingClientRect();
    const extendInline = this.resolvePositiveNumber('--md-ripple-extend-inline', 0);
    const extendBlock = this.resolvePositiveNumber('--md-ripple-extend-block', 0);
    const x = event ? event.clientX - rect.left : rect.width / 2;
    const y = event ? event.clientY - rect.top : rect.height / 2;
    // Keep the origin on the current surface. Only the radius uses the
    // extended rectangle, so the wave can cover a surface as it grows.
    const dx = event
      ? Math.max(Math.abs(event.clientX - (rect.left - extendInline)), Math.abs(event.clientX - (rect.right + extendInline)))
      : x + extendInline;
    const dy = event
      ? Math.max(Math.abs(event.clientY - (rect.top - extendBlock)), Math.abs(event.clientY - (rect.bottom + extendBlock)))
      : y + extendBlock;
    const radius = Math.sqrt(dx * dx + dy * dy);
    const size = radius * 2;

    const wave = document.createElement('span');
    wave.classList.add('md-ripple__wave');
    wave.style.width = wave.style.height = `${size}px`;
    wave.style.left = `${x - radius}px`;
    wave.style.top = `${y - radius}px`;
    container.appendChild(wave);
    this.activeWave = wave;
    const opacity = this.activeOpacity = this.resolveOpacity();
    this.beginSettle();

    const grow = wave.animate(
      [
        { transform: 'scale(0)', opacity },
        { transform: 'scale(1)', opacity },
      ],
      {
        duration: this.resolvePositiveNumber(GROW_DURATION_PROP, PRESS_GROW_MS),
        easing: getComputedStyle(this.el).getPropertyValue(GROW_EASING_PROP).trim() || EASING_STANDARD,
        fill: 'forwards',
      },
    );
    this.growAnimation = grow;
    return grow;
  }

  render() {
    return (
      <Host key="host" aria-hidden="true">
        <div key="surface" class="md-ripple"></div>
      </Host>
    );
  }

  componentWillLoad() {
    beginInitialInteractionMotion(this);
  }

  componentDidLoad() {
    completeInitialInteractionMotion(this);
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
