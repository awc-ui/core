import {
  canAnimateInteraction,
  beginInitialInteractionMotion,
  completeInitialInteractionMotion,
  initialInteractionMotionRendered,
  reconnectInteractionMotion,
  disconnectInteractionMotion,
  prepareInteractionUpdate,
} from '../../utils/initial-motion';
import { finishShellMotion, OverlayLifecycle } from '../../utils/overlay-lifecycle';
import { createId } from '../../utils/id';
import {
  Component,
  Host,
  h,
  Prop,
  State,
  Element,
  Event,
  EventEmitter,
  Watch,
  Method,
  Listen,
} from '@stencil/core';
import {
  Hsva,
  hsvaToHex,
  hsvaToHsl,
  hsvaToRgba,
  hslToRgb,
  parseColor,
  formatColor,
} from './color-utils';
import { colorPickerLabel } from './color-picker-labels';

export type ColorFormat = 'hex' | 'rgb' | 'hsl';
export type ColorPickerVariant = 'inline' | 'popover';
type DragSurface = 'sat' | 'hue' | 'alpha';

@Component({
  tag: 'awc-color-picker',
  styleUrls: ['../../utils/initial-motion.css', 'awc-color-picker.css'],
  shadow: true,
})
export class MdColorPicker {
  @Element() el!: HTMLElement;

  /** BCP-47 locale for built-in accessible labels (English, Arabic, Romanian). */
  @Prop() locale: string = 'en-US';

  /**
   * Layout variant.
   * - `inline` (default) — picker UI is always visible.
   * - `popover` — opens the picker in a floating panel anchored to itself,
   *   behind a trigger YOU slot into `trigger`. There is no built-in trigger.
   */
  @Prop({ reflect: true }) variant: ColorPickerVariant = 'inline';

  /**
   * Current value. Accepts any 3/4/6/8-digit hex, `rgb()`, `rgba()`, or
   * the formats emitted by this component. Two-way bindable.
   */
  @Prop({ mutable: true, reflect: true }) value: string = '#6750A4';

  /** Property-only authoritative handoff for a managed inline picker. A fresh
   * object reapplies the selection even when the value equals the last commit.
   * @internal
   */
  @Prop({ attribute: null }) awcManagedValue?: { readonly value: string };

  /** Output format for `value` and `mdChange` events. */
  @Prop({ reflect: true }) format: ColorFormat = 'hex';

  /** Show the alpha slider + alpha hex field. */
  @Prop({ reflect: true }) alpha: boolean = false;

  /** Show the hex input field below the sliders. */
  @Prop({ attribute: 'show-hex' }) showHex: boolean = true;

  /** Show the RGB/HSL numeric inputs. */
  @Prop({ attribute: 'show-inputs' }) showInputs: boolean = true;

  /** Disable the entire control. */
  @Prop({ reflect: true }) disabled: boolean = false;

  /**
   * Swatch presets. When non-empty, a small palette appears below the sliders
   * for one-tap colour selection.
   *
   * Takes either form, so it behaves like every other list-valued prop in the
   * library rather than being the one exception:
   *   - attribute — `presets="#000000,#FFFFFF,#FF5722"` (comma-separated)
   *   - property  — `el.presets = ['#000000', '#FFFFFF', '#FF5722']`
   */
  @Prop() presets: string | string[] = '';

  /**
   * Accessible label for the whole picker. Defaults to "Color picker".
   */
  @Prop({ attribute: 'aria-label' }) ariaLabelProp: string = 'Color picker';

  /** Whether the popover is open. Only meaningful when variant=`popover`. */
  @Prop({ mutable: true, reflect: true }) open: boolean = false;

  /**
   * When true and `variant="popover"`, clicking outside the component
   * closes the open panel. Defaults to `false` so existing popovers keep
   * their current behaviour until opted in.
   */
  @Prop({ attribute: 'dismiss-on-outside-click' }) dismissOnOutsideClick: boolean = false;

  /**
   * Local density rung. Drives the same `--md-sys-density-scale` signal that a
   * global `data-density` ancestor sets, so a local value simply overrides the
   * inherited one. 0 = default, -4 = ultra-compact.
   */
  @Prop({ reflect: true }) density: 0 | -1 | -2 | -3 | -4 = 0;

  /** Emitted on every change while the user drags / types. */
  @Event() mdInput: EventEmitter<{ value: string }>;

  /**
   * Emitted when the user commits a value (release pointer, blur input,
   * Enter, or click a preset).
   */
  @Event() mdChange: EventEmitter<{ value: string }>;

  /** Emitted when the popover opens or closes. */
  @Event() mdOpenChange: EventEmitter<{ open: boolean }>;

  @State() private hsva: Hsva = { h: 268, s: 53, v: 64, a: 1 };
  @State() private hexInput: string = '';
  @State() private hexInvalid: boolean = false;
  /** Whether the consumer supplied a trigger. `variant="popover"` is inert
   *  without one, so its absence is a dev-time warning rather than a silent
   *  empty host. */
  @State() private hasSlottedTrigger: boolean = false;
  @State() private popoverEntering = false;

  private overlayLifecycle = new OverlayLifecycle(() => this.el, () => this.open);
  private popoverMotionRequest = 0;

  private drag?: { kind: DragSurface; target: HTMLElement; id: number; rect: DOMRect };
  private managedCommit?: string;
  private hexDirty = false;
  private writingValue = false;
  private outsideClickHandler?: (e: MouseEvent) => void;

  /** Instance-unique prefix so each channel <label> can be associated with
   *  its <input> via for/id without colliding across multiple pickers. */
  private uid = createId('md-color-picker');

  componentWillLoad() {
    beginInitialInteractionMotion(this);
    this.applyValue(this.value);
    this.onManagedValueChange();
    this.computeSlottedTrigger();
  }

  componentDidLoad() {
    try {
      this.syncOutsideClickListener();
      this.wireSlottedTrigger();
      // A consumer may swap the trigger at runtime (a different awc-button, or
      // rendering it conditionally), so re-read on slotchange rather than once.
      const slot = this.el.shadowRoot?.querySelector('slot[name="trigger"]') as HTMLSlotElement | null;
      slot?.addEventListener('slotchange', () => {
        this.computeSlottedTrigger();
        this.wireSlottedTrigger();
      });
    } finally {
      completeInitialInteractionMotion(this);
      this.overlayLifecycle.loaded();
    }
  }

  private computeSlottedTrigger() {
    this.hasSlottedTrigger = this.el.querySelector('[slot="trigger"]') !== null;
    if (
      !this.hasSlottedTrigger &&
      this.variant === 'popover' &&
      typeof console !== 'undefined'
    ) {
      console.warn(
        '[awc-color-picker] variant="popover" needs a trigger: slot one into ' +
          '`trigger` (e.g. <awc-button slot="trigger">…</awc-button>). Without it ' +
          'there is nothing to open the panel.',
      );
    }
  }

  /** The slotted element is the consumer's, so we do not re-render it — we
   *  attach the behaviour it needs: open on activation, and the ARIA that
   *  describes the popup relationship. Both are idempotent. */
  private wireSlottedTrigger() {
    const trigger = this.el.querySelector('[slot="trigger"]') as HTMLElement | null;
    if (!trigger || trigger === this.wiredTrigger) {
      this.syncSlottedTriggerAria();
      return;
    }
    this.wiredTrigger?.removeEventListener('click', this.toggleOpen);
    trigger.addEventListener('click', this.toggleOpen);
    this.wiredTrigger = trigger;
    this.syncSlottedTriggerAria();
  }

  private syncSlottedTriggerAria() {
    const t = this.wiredTrigger;
    if (!t) return;
    t.setAttribute('aria-haspopup', 'dialog');
    t.setAttribute('aria-expanded', String(this.open));
  }

  private wiredTrigger: HTMLElement | null = null;

  @Watch('value')
  onValueChange(newVal: string) {
    if (!this.writingValue) this.applyValue(newVal);
  }

  @Watch('awcManagedValue')
  onManagedValueChange() {
    const value = this.awcManagedValue?.value;
    if (this.variant !== 'inline' || typeof value !== 'string' || !parseColor(value)) return;
    this.managedCommit = value;
    this.restoreManagedCommit();
  }

  private setValueWithoutParsing(value: string) {
    this.writingValue = true;
    try {
      this.value = value;
    } finally {
      this.writingValue = false;
    }
  }

  private restoreManagedCommit() {
    const value = this.managedCommit;
    if (value === undefined) return;
    this.releaseDrag();
    this.hexDirty = false;
    this.setValueWithoutParsing(value);
    this.applyValue(value);

    // A native editor can hold a dirty DOM value even if its rendered value
    // did not change. Reset the live inputs too, without blurring the editor.
    const { r, g, b } = hsvaToRgba(this.hsva);
    const hsl = hsvaToHsl(this.hsva);
    const fields = { hex: this.hexInput, r, g, b,
      h: Math.round(hsl.h), s: Math.round(hsl.s), l: Math.round(hsl.l), a: +this.hsva.a.toFixed(2) };
    for (const [field, text] of Object.entries(fields)) {
      const input = this.el.shadowRoot?.getElementById(`${this.uid}-${field}`) as HTMLInputElement | null;
      if (input && input.value !== String(text)) input.value = String(text);
    }
  }

  /** Whether the host (or an ancestor) is in RTL layout. */
  private isRtl(): boolean {
    return (
      typeof getComputedStyle === 'function' &&
      getComputedStyle(this.el).direction === 'rtl'
    );
  }

  /** Normalized horizontal pointer ratio (0 = inline-start, 1 = inline-end). */
  private horizontalRatio(clientX: number, rect: DOMRect): number {
    const w = rect.width;
    if (w <= 0) return 0;
    return this.isRtl()
      ? (rect.right - clientX) / w
      : (clientX - rect.left) / w;
  }

  /** Valid `linear-gradient` side keyword matching inline flow (not `inline-end`). */
  private horizontalGradientTo(): 'right' | 'left' {
    return this.isRtl() ? 'left' : 'right';
  }

  private applyValue(input: string): boolean {
    const parsed = parseColor(input);
    if (parsed) {
      this.hsva = parsed;
      this.hexInput = hsvaToHex(parsed, this.alpha && parsed.a < 1);
      this.hexInvalid = false;
      return true;
    }
    // Keep current hsva but mark hex input as invalid.
    this.hexInvalid = true;
    return false;
  }

  private emit(commit: boolean = false) {
    let out = formatColor(this.hsva, this.format);
    if (this.managedCommit !== undefined && this.format === 'hex' && out.length === 9 && out.endsWith('FF')) {
      out = out.slice(0, 7);
    }
    if (out !== this.value) {
      this.setValueWithoutParsing(out);
      this.mdInput.emit({ value: out });
    }
    if (!commit) return;
    if (this.managedCommit !== undefined) {
      if (this.value !== out || out === this.managedCommit) return;
      this.managedCommit = out;
    }
    this.mdChange.emit({ value: out });
  }

  private startDrag(event: PointerEvent, kind: DragSurface) {
    if (this.disabled || this.drag || event.isPrimary === false || event.button > 0) return;
    // Pointerdown precedes the hex editor's blur. Starting a drag must
    // retire that draft before the blur can commit the new pointer pose.
    if (this.managedCommit !== undefined && this.hexDirty) this.restoreManagedCommit();
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    this.drag = { kind, target, id: event.pointerId, rect: target.getBoundingClientRect() };
    this.onPointerMove(event);
  }

  private onPointerMove = (event: PointerEvent) => {
    const drag = this.drag;
    if (this.disabled || !drag || event.pointerId !== drag.id || event.currentTarget !== drag.target) return;
    const ratio = Math.max(0, Math.min(1, this.horizontalRatio(event.clientX, drag.rect)));
    switch (drag.kind) {
      case 'sat': {
        const y = drag.rect.height > 0 ? (event.clientY - drag.rect.top) / drag.rect.height : 0;
        this.hsva = { ...this.hsva, s: ratio * 100, v: Math.max(0, Math.min(100, 100 - y * 100)) };
        break;
      }
      case 'hue':
        this.hsva = { ...this.hsva, h: ratio * 360 };
        break;
      case 'alpha':
        this.hsva = { ...this.hsva, a: ratio };
        break;
    }
    this.hexInput = hsvaToHex(this.hsva, drag.kind === 'alpha' || (this.alpha && this.hsva.a < 1));
    this.hexInvalid = false;
    this.emit();
  };

  private releaseDrag() {
    const drag = this.drag;
    this.drag = undefined;
    if (drag && drag.target.hasPointerCapture?.(drag.id)) drag.target.releasePointerCapture(drag.id);
  }

  private onPointerEnd = (event: PointerEvent) => {
    if (!this.drag || event.pointerId !== this.drag.id || event.currentTarget !== this.drag.target) return;
    this.releaseDrag();
    if (this.managedCommit !== undefined && (this.disabled || event.type !== 'pointerup')) {
      this.restoreManagedCommit();
    } else if (event.type !== 'lostpointercapture' && !this.disabled) {
      this.emit(true);
    }
  };

  private onSatKeyDown = (e: KeyboardEvent) => {
    if (this.disabled) return;
    const step = e.shiftKey ? 10 : 1;
    const rtl = this.isRtl();
    let { s, v } = this.hsva;
    let handled = true;
    switch (e.key) {
      case 'ArrowLeft':  s += rtl ? step : -step; break;
      case 'ArrowRight': s += rtl ? -step : step; break;
      case 'ArrowDown':  v -= step; break;
      case 'ArrowUp':    v += step; break;
      case 'Home':       s = 0; break;
      case 'End':        s = 100; break;
      case 'PageDown':   v = 0; break;
      case 'PageUp':     v = 100; break;
      default: handled = false;
    }
    if (!handled) return;
    e.preventDefault();
    this.hsva = {
      ...this.hsva,
      s: Math.max(0, Math.min(100, s)),
      v: Math.max(0, Math.min(100, v)),
    };
    this.hexInput = hsvaToHex(this.hsva, this.alpha && this.hsva.a < 1);
    this.hexInvalid = false;
    this.emit(true);
  };

  // ──────────────────────────────────────────────────────────────────
  // Hue slider
  // ──────────────────────────────────────────────────────────────────

  private onHueKeyDown = (e: KeyboardEvent) => {
    if (this.disabled) return;
    const step = e.shiftKey ? 15 : 1;
    const rtl = this.isRtl();
    let { h } = this.hsva;
    let handled = true;
    switch (e.key) {
      case 'ArrowLeft':  h += rtl ? step : -step; break;
      case 'ArrowRight': h += rtl ? -step : step; break;
      case 'Home':       h = 0; break;
      case 'End':        h = 360; break;
      default: handled = false;
    }
    if (!handled) return;
    e.preventDefault();
    h = ((h % 360) + 360) % 360;
    this.hsva = { ...this.hsva, h };
    this.hexInput = hsvaToHex(this.hsva, this.alpha && this.hsva.a < 1);
    this.hexInvalid = false;
    this.emit(true);
  };

  // ──────────────────────────────────────────────────────────────────
  // Alpha slider
  // ──────────────────────────────────────────────────────────────────

  private onAlphaKeyDown = (e: KeyboardEvent) => {
    if (this.disabled) return;
    const step = e.shiftKey ? 0.1 : 0.01;
    const rtl = this.isRtl();
    let { a } = this.hsva;
    let handled = true;
    switch (e.key) {
      case 'ArrowLeft':  a += rtl ? step : -step; break;
      case 'ArrowRight': a += rtl ? -step : step; break;
      case 'Home':       a = 0; break;
      case 'End':        a = 1; break;
      default: handled = false;
    }
    if (!handled) return;
    e.preventDefault();
    a = Math.max(0, Math.min(1, a));
    this.hsva = { ...this.hsva, a };
    this.hexInput = hsvaToHex(this.hsva, true);
    this.hexInvalid = false;
    this.emit(true);
  };

  // ──────────────────────────────────────────────────────────────────
  // Inputs
  // ──────────────────────────────────────────────────────────────────

  private onHexInput = (e: Event) => {
    if (this.disabled || (this.managedCommit !== undefined && this.drag)) return;
    this.hexDirty = true;
    const v = (e.target as HTMLInputElement).value;
    this.hexInput = v;
    const parsed = parseColor(v.startsWith('#') ? v : `#${v}`);
    if (parsed) {
      this.hsva = parsed;
      this.hexInvalid = false;
      this.emit(false);
    } else {
      this.hexInvalid = true;
    }
  };

  private onHexBlur = () => {
    if (this.managedCommit !== undefined) {
      if (!this.hexDirty || this.disabled || this.drag) return;
      this.hexDirty = false;
      if (this.hexInvalid) {
        this.restoreManagedCommit();
        return;
      }
      this.hexInput = hsvaToHex(this.hsva);
    }
    // If invalid, snap back to the current colour's hex.
    if (this.hexInvalid) {
      this.hexInput = hsvaToHex(this.hsva, this.alpha && this.hsva.a < 1);
      this.hexInvalid = false;
    }
    this.emit(true);
  };

  private rgbaFromChannels(r: number, g: number, b: number) {
    const hex = `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
    const parsed = parseColor(hex);
    if (parsed) {
      this.hsva = { ...parsed, a: this.hsva.a };
      this.hexInput = hsvaToHex(this.hsva, this.alpha && this.hsva.a < 1);
      this.hexInvalid = false;
      this.emit(true);
    }
  }

  private onRgbChange = (channel: 'r' | 'g' | 'b', e: Event) => {
    if (this.disabled) return;
    const raw = (e.target as HTMLInputElement).value;
    const num = Math.max(0, Math.min(255, parseInt(raw, 10) || 0));
    const rgba = hsvaToRgba(this.hsva);
    this.rgbaFromChannels(
      channel === 'r' ? num : rgba.r,
      channel === 'g' ? num : rgba.g,
      channel === 'b' ? num : rgba.b,
    );
  };

  private onHslChange = (channel: 'h' | 's' | 'l', e: Event) => {
    if (this.disabled) return;
    const raw = (e.target as HTMLInputElement).value;
    const num = parseInt(raw, 10) || 0;
    const hsl = hsvaToHsl(this.hsva);
    const h = channel === 'h' ? Math.max(0, Math.min(360, num)) : hsl.h;
    const s = channel === 's' ? Math.max(0, Math.min(100, num)) : hsl.s;
    const l = channel === 'l' ? Math.max(0, Math.min(100, num)) : hsl.l;
    const { r, g, b } = hslToRgb(h, s, l);
    this.rgbaFromChannels(r, g, b);
  };

  private onAlphaInputChange = (e: Event) => {
    if (this.disabled) return;
    const raw = (e.target as HTMLInputElement).value;
    const num = Math.max(0, Math.min(1, parseFloat(raw) || 0));
    this.hsva = { ...this.hsva, a: num };
    this.hexInput = hsvaToHex(this.hsva, true);
    this.emit(true);
  };

  // ──────────────────────────────────────────────────────────────────
  // Presets
  // ──────────────────────────────────────────────────────────────────

  private get parsedPresets(): string[] {
    const raw = Array.isArray(this.presets)
      ? this.presets
      : String(this.presets ?? '').split(',');
    return raw.map((s) => String(s).trim()).filter(Boolean);
  }

  private onPresetClick = (hex: string) => {
    if (this.disabled) return;
    if (this.applyValue(hex)) this.emit(true);
  };

  private onPresetKeyDown = (e: KeyboardEvent, hex: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.onPresetClick(hex);
    }
  };

  // ──────────────────────────────────────────────────────────────────
  // Popover
  // ──────────────────────────────────────────────────────────────────

  /** Programmatically open the popover. */
  @Method()
  async show(): Promise<void> {
    if (this.variant !== 'popover' || this.disabled || this.open) return;
    await this.overlayLifecycle.show(() => {
      if (this.variant === 'popover' && !this.disabled) this.open = true;
    });
  }

  /** Programmatically close the popover. */
  @Method()
  async close(): Promise<void> {
    this.overlayLifecycle.cancelOpen();
    if (this.variant !== 'popover') return;
    this.open = false;
  }

  @Watch('open')
  onOpenChange(value: boolean) {
    this.updatePopoverMotion();
    if (value) this.overlayLifecycle.opened();
    else this.overlayLifecycle.closed();
    this.mdOpenChange.emit({ open: value });
    this.syncOutsideClickListener();
    // The trigger is the consumer's element, so nothing re-renders it — its
    // aria-expanded has to be pushed on EVERY transition, not just the ones the
    // trigger itself started (Escape, an outside click, or a controlled
    // `open = false` all land here).
    this.syncSlottedTriggerAria();
  }

  @Watch('variant')
  onVariantChange() {
    this.updatePopoverMotion();
    this.syncOutsideClickListener();
  }

  private updatePopoverMotion() {
    const request = ++this.popoverMotionRequest;
    this.popoverEntering = this.open && this.variant === 'popover' && canAnimateInteraction(this.el);
    if (this.popoverEntering) {
      void finishShellMotion(this.el).then(() => {
        if (request === this.popoverMotionRequest) this.popoverEntering = false;
      });
    }
  }

  @Watch('dismissOnOutsideClick')
  onDismissOnOutsideClickChange() {
    this.syncOutsideClickListener();
  }

  @Watch('disabled')
  onDisabledChange() {
    if (this.disabled) this.restoreManagedCommit();
    this.syncOutsideClickListener();
  }

  disconnectedCallback() {
    this.releaseDrag();
    this.restoreManagedCommit();
    disconnectInteractionMotion(this);
    this.overlayLifecycle.disconnect();
    this.popoverEntering = false;
    this.removeOutsideClickHandler();
    this.wiredTrigger?.removeEventListener('click', this.toggleOpen);
    this.wiredTrigger = null;
  }

  private syncOutsideClickListener() {
    this.removeOutsideClickHandler();
    if (
      this.variant !== 'popover' ||
      !this.open ||
      !this.dismissOnOutsideClick ||
      this.disabled ||
      typeof document === 'undefined'
    ) {
      return;
    }
    requestAnimationFrame(() => {
      if (
        this.variant !== 'popover' ||
        !this.open ||
        !this.dismissOnOutsideClick ||
        this.disabled
      ) {
        return;
      }
      this.attachOutsideClickHandler();
    });
  }

  private attachOutsideClickHandler() {
    this.outsideClickHandler = (e: MouseEvent) => {
      if (this.disabled || !this.open) return;
      const path = e.composedPath ? e.composedPath() : [];
      if (path.includes(this.el)) return;
      const target = e.target as Node | null;
      if (target && this.el.contains(target)) return;
      this.open = false;
    };
    document.addEventListener('mousedown', this.outsideClickHandler, true);
  }

  private removeOutsideClickHandler() {
    if (this.outsideClickHandler && typeof document !== 'undefined') {
      document.removeEventListener('mousedown', this.outsideClickHandler, true);
    }
    this.outsideClickHandler = undefined;
  }

  @Listen('keydown', { target: 'window' })
  onGlobalKeyDown(e: KeyboardEvent) {
    if (this.variant === 'popover' && this.open && e.key === 'Escape') {
      e.preventDefault();
      this.open = false;
    }
  }

  private toggleOpen = () => {
    if (this.disabled) return;
    this.open = !this.open; // @Watch('open') syncs the trigger's aria-expanded
  };

  // ──────────────────────────────────────────────────────────────────
  // Render
  // ──────────────────────────────────────────────────────────────────

  private renderSaturationPlate() {
    const hue = this.hsva.h;
    const sat = this.hsva.s;
    const val = this.hsva.v;
    const hueRgb = hsvaToRgba({ h: hue, s: 100, v: 100, a: 1 });
    const bg = `rgb(${hueRgb.r}, ${hueRgb.g}, ${hueRgb.b})`;
    return (
      <div
        class="md-color-picker__plate"
        part="plate"
        role="application"
        tabindex={this.disabled ? -1 : 0}
        aria-label={colorPickerLabel(this.locale, 'saturation')}
        style={{ background: bg }}
        onPointerDown={(event: PointerEvent) => this.startDrag(event, 'sat')}
        onPointerMove={this.onPointerMove}
        onPointerUp={this.onPointerEnd}
        onPointerCancel={this.onPointerEnd}
        onLostPointerCapture={this.onPointerEnd}
        onKeyDown={this.onSatKeyDown}
      >
        <div class="md-color-picker__plate-saturation" aria-hidden="true"></div>
        <div class="md-color-picker__plate-value" aria-hidden="true"></div>
        <div
          class="md-color-picker__thumb"
          part="thumb"
          style={{
            insetInlineStart: `${sat}%`,
            insetBlockStart: `${100 - val}%`,
            backgroundColor: hsvaToHex(this.hsva, false),
          }}
        ></div>
      </div>
    );
  }

  private renderHueSlider() {
    const hue = this.hsva.h;
    const ratio = hue / 360;
    return (
      <div
        class="md-color-picker__hue"
        part="hue"
        role="slider"
        aria-label={colorPickerLabel(this.locale, 'hue')}
        aria-valuemin="0"
        aria-valuemax="360"
        aria-valuenow={Math.round(hue)}
        aria-orientation="horizontal"
        aria-disabled={this.disabled ? 'true' : undefined}
        tabindex={this.disabled ? -1 : 0}
        onPointerDown={(event: PointerEvent) => this.startDrag(event, 'hue')}
        onPointerMove={this.onPointerMove}
        onPointerUp={this.onPointerEnd}
        onPointerCancel={this.onPointerEnd}
        onLostPointerCapture={this.onPointerEnd}
        onKeyDown={this.onHueKeyDown}
      >
        <div
          class="md-color-picker__thumb md-color-picker__thumb--slider"
          style={{
            insetInlineStart: `${ratio * 100}%`,
            backgroundColor: hsvaToHex({ h: hue, s: 100, v: 100, a: 1 }, false),
          }}
        ></div>
      </div>
    );
  }

  private renderAlphaSlider() {
    if (!this.alpha) return null;
    const alphaVal = this.hsva.a;
    const baseRgb = hsvaToRgba({ ...this.hsva, a: 1 });
    const gradient = `linear-gradient(to ${this.horizontalGradientTo()}, rgba(${baseRgb.r}, ${baseRgb.g}, ${baseRgb.b}, 0), rgba(${baseRgb.r}, ${baseRgb.g}, ${baseRgb.b}, 1))`;
    return (
      <div
        class="md-color-picker__alpha"
        part="alpha"
        role="slider"
        aria-label={colorPickerLabel(this.locale, 'opacity')}
        aria-valuemin="0"
        aria-valuemax="1"
        aria-valuenow={+alphaVal.toFixed(2)}
        aria-orientation="horizontal"
        aria-disabled={this.disabled ? 'true' : undefined}
        tabindex={this.disabled ? -1 : 0}
        onPointerDown={(event: PointerEvent) => this.startDrag(event, 'alpha')}
        onPointerMove={this.onPointerMove}
        onPointerUp={this.onPointerEnd}
        onPointerCancel={this.onPointerEnd}
        onLostPointerCapture={this.onPointerEnd}
        onKeyDown={this.onAlphaKeyDown}
      >
        <div class="md-color-picker__alpha-track" style={{ backgroundImage: gradient }}></div>
        <div
          class="md-color-picker__thumb md-color-picker__thumb--slider"
          style={{
            insetInlineStart: `${alphaVal * 100}%`,
            backgroundColor: hsvaToHex(this.hsva, true),
          }}
        ></div>
      </div>
    );
  }

  private renderHexInput() {
    if (!this.showHex) return null;
    return (
      <div class="md-color-picker__field md-color-picker__field--hex" part="field-hex">
        <label part="label" htmlFor={`${this.uid}-hex`}>Hex</label>
        <input
          id={`${this.uid}-hex`}
          type="text"
          value={this.hexInput}
          spellcheck={false}
          autoComplete="off"
          aria-invalid={this.hexInvalid ? 'true' : undefined}
          disabled={this.disabled}
          onInput={this.onHexInput}
          onBlur={this.onHexBlur}
          onKeyDown={(e: KeyboardEvent) => {
            if (e.key === 'Enter') {
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
      </div>
    );
  }

  private renderAlphaField() {
    if (!this.alpha) return null;
    return (
      <div class="md-color-picker__field" part="field-a">
        <label htmlFor={`${this.uid}-a`}>A</label>
        <input
          id={`${this.uid}-a`}
          type="number"
          min="0"
          max="1"
          step="0.01"
          value={+this.hsva.a.toFixed(2)}
          disabled={this.disabled}
          onChange={this.onAlphaInputChange}
        />
      </div>
    );
  }

  private renderRgbInputs() {
    const rgb = hsvaToRgba(this.hsva);
    return (
      <div class="md-color-picker__inputs" part="inputs">
        <div class="md-color-picker__field" part="field-r">
          <label htmlFor={`${this.uid}-r`}>R</label>
          <input
            id={`${this.uid}-r`}
            type="number"
            min="0"
            max="255"
            step="1"
            value={rgb.r}
            disabled={this.disabled}
            onChange={(e) => this.onRgbChange('r', e)}
          />
        </div>
        <div class="md-color-picker__field" part="field-g">
          <label htmlFor={`${this.uid}-g`}>G</label>
          <input
            id={`${this.uid}-g`}
            type="number"
            min="0"
            max="255"
            step="1"
            value={rgb.g}
            disabled={this.disabled}
            onChange={(e) => this.onRgbChange('g', e)}
          />
        </div>
        <div class="md-color-picker__field" part="field-b">
          <label htmlFor={`${this.uid}-b`}>B</label>
          <input
            id={`${this.uid}-b`}
            type="number"
            min="0"
            max="255"
            step="1"
            value={rgb.b}
            disabled={this.disabled}
            onChange={(e) => this.onRgbChange('b', e)}
          />
        </div>
        {this.renderAlphaField()}
      </div>
    );
  }

  private renderHslInputs() {
    const hsl = hsvaToHsl(this.hsva);
    return (
      <div class="md-color-picker__inputs" part="inputs">
        <div class="md-color-picker__field" part="field-h">
          <label htmlFor={`${this.uid}-h`}>H</label>
          <input
            id={`${this.uid}-h`}
            type="number"
            min="0"
            max="360"
            step="1"
            value={Math.round(hsl.h)}
            disabled={this.disabled}
            onChange={(e) => this.onHslChange('h', e)}
          />
        </div>
        <div class="md-color-picker__field" part="field-s">
          <label htmlFor={`${this.uid}-s`}>S</label>
          <input
            id={`${this.uid}-s`}
            type="number"
            min="0"
            max="100"
            step="1"
            value={Math.round(hsl.s)}
            disabled={this.disabled}
            onChange={(e) => this.onHslChange('s', e)}
          />
        </div>
        <div class="md-color-picker__field" part="field-l">
          <label htmlFor={`${this.uid}-l`}>L</label>
          <input
            id={`${this.uid}-l`}
            type="number"
            min="0"
            max="100"
            step="1"
            value={Math.round(hsl.l)}
            disabled={this.disabled}
            onChange={(e) => this.onHslChange('l', e)}
          />
        </div>
        {this.renderAlphaField()}
      </div>
    );
  }

  private renderChannelInputs() {
    if (!this.showInputs) return null;
    if (this.format === 'hsl') return this.renderHslInputs();
    return this.renderRgbInputs();
  }

  private isSelectedPreset(value: string): boolean {
    const color = parseColor(value);
    return color !== null && hsvaToHex(this.hsva) === hsvaToHex(color);
  }

  private renderPresets() {
    const presets = this.parsedPresets;
    if (presets.length === 0) return null;
    return (
      <div class="md-color-picker__presets" part="presets" role="listbox" aria-label={colorPickerLabel(this.locale, 'presets')}>
        {presets.map((hex) => (
          <button
            key={hex}
            type="button"
            class="md-color-picker__preset"
            part="preset"
            role="option"
            aria-label={hex}
            aria-selected={this.isSelectedPreset(hex) ? 'true' : 'false'}
            style={{ backgroundColor: hex }}
            disabled={this.disabled}
            onClick={() => this.onPresetClick(hex)}
            onKeyDown={(e: KeyboardEvent) => this.onPresetKeyDown(e, hex)}
          ></button>
        ))}
      </div>
    );
  }

  private renderPanel() {
    return (
      <div class="md-color-picker__panel" part="panel">
        {this.renderSaturationPlate()}
        <div class="md-color-picker__sliders" part="sliders">
          <div class="md-color-picker__sliders-stack">
            {this.renderHueSlider()}
            {this.renderAlphaSlider()}
          </div>
          <div
            class="md-color-picker__preview"
            part="preview"
            role="img"
            aria-label={`${colorPickerLabel(this.locale, 'current')} ${formatColor(this.hsva, this.format)}`}
          >
            <div
              class="md-color-picker__preview-inner"
              style={{ backgroundColor: hsvaToHex(this.hsva, true) }}
            ></div>
          </div>
        </div>
        {this.renderHexInput()}
        {this.renderChannelInputs()}
        {this.renderPresets()}
      </div>
    );
  }

  render() {
    if (this.variant === 'popover') {
      return (
        <Host
          class={{
            'md-color-picker': true,
            'md-color-picker--popover': true,
            'md-color-picker--open': this.open,
            'md-color-picker--disabled': this.disabled,
          }}
          aria-label={this.ariaLabelProp}
        >
          {/* The trigger is entirely the consumer's: slot any element — an
              awc-button of your chosen variant/size, an awc-icon-button, your own
              swatch — and this component wires activation plus
              aria-haspopup / aria-expanded onto it. There is deliberately NO
              built-in trigger: a default would impose a variant, a size and a
              label on every consumer. */}
          <slot name="trigger" />
          {this.open && (
            <div
              class={{
                'md-color-picker__popover': true,
                'md-color-picker__popover--entering': this.popoverEntering,
              }}
              part="popover"
              role="dialog"
              aria-label={this.ariaLabelProp}
            >
              {this.renderPanel()}
            </div>
          )}
        </Host>
      );
    }
    return (
      <Host
        class={{
          'md-color-picker': true,
          'md-color-picker--inline': true,
          'md-color-picker--disabled': this.disabled,
        }}
        role="group"
        aria-label={this.ariaLabelProp}
      >
        {this.renderPanel()}
      </Host>
    );
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
  }

  connectedCallback() {
    reconnectInteractionMotion(this);
    this.overlayLifecycle.connected();
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
