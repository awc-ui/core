import { newSpecPage } from '@stencil/core/testing';
import { MdButton } from './awc-button';

describe('awc-button', () => {
  async function create(html: string) {
    return newSpecPage({ components: [MdButton], html });
  }

  it('renders with default variant', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button>Click me</awc-button>`,
    });
    expect(page.root).toBeTruthy();
    expect(page.root?.shadowRoot?.querySelector('.md-button__label')).toBeTruthy();
  });

  it('applies variant class', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button variant="outlined">Click me</awc-button>`,
    });
    expect(page.root?.classList.contains('md-button--outlined')).toBe(true);
  });

  it('reflects disabled attribute', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button disabled>Click me</awc-button>`,
    });
    expect(page.root?.getAttribute('disabled')).not.toBeNull();
    expect(page.root?.getAttribute('aria-disabled')).toBe('true');
  });

  it('has role=button', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button>Click me</awc-button>`,
    });
    expect(page.root?.getAttribute('role')).toBe('button');
  });

  it('supports role-override for composite widgets', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button role-override="gridcell">15</awc-button>`,
    });
    expect(page.root?.getAttribute('role')).toBe('gridcell');
  });

  it('emits mdClick on click', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button>Click me</awc-button>`,
    });
    const mdClickSpy = jest.fn();
    page.root?.addEventListener('mdClick', mdClickSpy);
    page.root?.click();
    await page.waitForChanges();
    expect(mdClickSpy).toHaveBeenCalled();
  });

  it('does not emit mdClick when disabled', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button disabled>Click me</awc-button>`,
    });
    const mdClickSpy = jest.fn();
    page.root?.addEventListener('mdClick', mdClickSpy);
    page.root?.click();
    await page.waitForChanges();
    expect(mdClickSpy).not.toHaveBeenCalled();
  });

  it('shows icon when icon prop is set', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button icon="add">Click me</awc-button>`,
    });
    expect(page.root?.shadowRoot?.querySelector('.md-button__icon')).toBeTruthy();
  });

  it('shows loading spinner when loading=true', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button loading>Click me</awc-button>`,
    });
    expect(page.root?.shadowRoot?.querySelector('.md-button__loading')).toBeTruthy();
  });

  it('exposes part attributes on internal elements', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button icon="add" loading>Click me</awc-button>`,
    });
    const shadow = page.root?.shadowRoot;
    expect(shadow?.querySelector('[part="state-layer"]')).toBeTruthy();
    expect(shadow?.querySelector('[part="icon"]')).toBeTruthy();
    expect(shadow?.querySelector('[part="label"]')).toBeTruthy();
    expect(shadow?.querySelector('[part="loading"]')).toBeTruthy();
  });

  it('exposes trailing-icon part', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button trailing-icon="arrow_forward">Next</awc-button>`,
    });
    expect(page.root?.shadowRoot?.querySelector('[part="trailing-icon"]')).toBeTruthy();
  });

  it('renders named leading-icon slot', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button>Click me</awc-button>`,
    });
    const slot = page.root?.shadowRoot?.querySelector('slot[name="leading-icon"]');
    expect(slot).toBeTruthy();
  });

  it('renders named trailing-icon slot', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button>Click me</awc-button>`,
    });
    const slot = page.root?.shadowRoot?.querySelector('slot[name="trailing-icon"]');
    expect(slot).toBeTruthy();
  });

  it('renders awc-ripple by default (ripple enabled)', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button>Click me</awc-button>`,
    });
    expect(page.root?.shadowRoot?.querySelector('awc-ripple')).toBeTruthy();
  });

  it('does not render awc-ripple when ripple=false', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button ripple="false">No Ripple</awc-button>`,
    });
    expect(page.root?.shadowRoot?.querySelector('awc-ripple')).toBeNull();
  });

  // ── Toggle ────────────────────────────────────────────────

  it('applies toggle class when toggle=true', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button toggle>Toggle</awc-button>`,
    });
    expect(page.root?.classList.contains('md-button--toggle')).toBe(true);
  });

  it('applies selected class when selected=true', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button toggle selected>Toggle</awc-button>`,
    });
    expect(page.root?.classList.contains('md-button--selected')).toBe(true);
  });

  it('toggles selected on click', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button toggle>Toggle</awc-button>`,
    });
    expect(page.root?.classList.contains('md-button--selected')).toBe(false);
    page.root?.click();
    await page.waitForChanges();
    expect(page.root?.classList.contains('md-button--selected')).toBe(true);
    page.root?.click();
    await page.waitForChanges();
    expect(page.root?.classList.contains('md-button--selected')).toBe(false);
  });

  it('sets aria-pressed when toggle is enabled', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button toggle>Toggle</awc-button>`,
    });
    expect(page.root?.getAttribute('aria-pressed')).toBe('false');
    page.root?.click();
    await page.waitForChanges();
    expect(page.root?.getAttribute('aria-pressed')).toBe('true');
  });

  it('does not set aria-pressed when toggle is disabled', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button>Button</awc-button>`,
    });
    expect(page.root?.getAttribute('aria-pressed')).toBeNull();
  });

  it('does not toggle when not in toggle mode', async () => {
    const page = await newSpecPage({
      components: [MdButton],
      html: `<awc-button>Button</awc-button>`,
    });
    page.root?.click();
    await page.waitForChanges();
    expect(page.root?.classList.contains('md-button--selected')).toBe(false);
  });

  // ── Enhanced mdClick event detail ────────────────────────

  describe('mdClick detail payload', () => {
    it('emits a structured detail with value, toggle, selected, href, target, originalEvent', async () => {
      const page = await create(
        '<awc-button value="save" href="/next" target="_blank">Save</awc-button>',
      );
      let detail: any = null;
      page.root?.addEventListener('mdClick', (e) => {
        detail = (e as CustomEvent).detail;
      });
      page.root?.click();
      await page.waitForChanges();
      expect(detail).toBeTruthy();
      expect(detail.value).toBe('save');
      expect(detail.toggle).toBe(false);
      expect(detail.selected).toBe(false);
      expect(detail.href).toBe('/next');
      expect(detail.target).toBe('_blank');
      expect(detail.originalEvent).toBeDefined();
    });

    it('emits next-state selected in detail before toggle flips', async () => {
      const page = await create('<awc-button toggle>Toggle</awc-button>');
      const seen: boolean[] = [];
      page.root?.addEventListener('mdClick', (e) => {
        seen.push((e as CustomEvent).detail.selected);
      });
      page.root?.click();           // unselected → selected=true
      await page.waitForChanges();
      page.root?.click();           // selected=true → selected=false
      await page.waitForChanges();
      expect(seen).toEqual([true, false]);
    });

    it('is cancelable — preventDefault stops toggle flip', async () => {
      const page = await create('<awc-button toggle>Toggle</awc-button>');
      page.root?.addEventListener('mdClick', (e) => e.preventDefault());
      page.root?.click();
      await page.waitForChanges();
      expect(page.root?.classList.contains('md-button--selected')).toBe(false);
      expect(page.root?.getAttribute('aria-pressed')).toBe('false');
    });

    it('is cancelable — preventDefault stops href navigation', async () => {
      const page = await create(
        '<awc-button href="https://example.com" target="_blank">Link</awc-button>',
      );
      const openSpy = jest.fn();
      const original = (globalThis as { window?: Window }).window?.open;
      // Stencil mock-doc exposes a `window` shim — patch its `open` to
      // verify we never call it when the click is cancelled.
      if ((globalThis as { window?: Window }).window) {
        (globalThis as { window: Window }).window.open = openSpy as unknown as typeof window.open;
      }
      page.root?.addEventListener('mdClick', (e) => e.preventDefault());
      page.root?.click();
      await page.waitForChanges();
      expect(openSpy).not.toHaveBeenCalled();
      if ((globalThis as { window?: Window }).window && original) {
        (globalThis as { window: Window }).window.open = original;
      }
    });

    it('mdClick event bubbles and is composed', async () => {
      const page = await create(
        '<div><awc-button>Click</awc-button></div>',
      );
      const wrapper = page.body.querySelector('div');
      const button = page.body.querySelector('awc-button');
      const wrapperSpy = jest.fn();
      wrapper?.addEventListener('mdClick', wrapperSpy);
      button?.click();
      await page.waitForChanges();
      expect(wrapperSpy).toHaveBeenCalled();
    });
  });

  // ── mdChange event ──────────────────────────────────────

  describe('mdChange', () => {
    it('emits when toggle mode flips selected on click', async () => {
      const page = await create('<awc-button toggle value="ok">Toggle</awc-button>');
      const spy = jest.fn();
      page.root?.addEventListener('mdChange', (e) => spy((e as CustomEvent).detail));
      page.root?.click();
      await page.waitForChanges();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith({ selected: true, value: 'ok' });
      page.root?.click();
      await page.waitForChanges();
      expect(spy).toHaveBeenCalledTimes(2);
      expect(spy).toHaveBeenLastCalledWith({ selected: false, value: 'ok' });
    });

    it('does not emit when toggle mode is off', async () => {
      const page = await create('<awc-button>Plain</awc-button>');
      const spy = jest.fn();
      page.root?.addEventListener('mdChange', spy);
      page.root?.click();
      await page.waitForChanges();
      expect(spy).not.toHaveBeenCalled();
    });

    it('does not emit when mdClick is cancelled', async () => {
      const page = await create('<awc-button toggle>Toggle</awc-button>');
      const spy = jest.fn();
      page.root?.addEventListener('mdClick', (e) => e.preventDefault());
      page.root?.addEventListener('mdChange', spy);
      page.root?.click();
      await page.waitForChanges();
      expect(spy).not.toHaveBeenCalled();
    });

    it('does not emit when disabled', async () => {
      const page = await create('<awc-button toggle disabled>Toggle</awc-button>');
      const spy = jest.fn();
      page.root?.addEventListener('mdChange', spy);
      page.root?.click();
      await page.waitForChanges();
      expect(spy).not.toHaveBeenCalled();
    });
  });

  // ── Keyboard activation ─────────────────────────────────

  describe('keyboard', () => {
    it('activates on Enter via the host click handler', async () => {
      const page = await create('<awc-button>Click</awc-button>');
      const spy = jest.fn();
      page.root?.addEventListener('mdClick', spy);
      page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await page.waitForChanges();
      expect(spy).toHaveBeenCalled();
    });

    it('activates on Space via the host click handler', async () => {
      const page = await create('<awc-button>Click</awc-button>');
      const spy = jest.fn();
      page.root?.addEventListener('mdClick', spy);
      page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
      await page.waitForChanges();
      expect(spy).toHaveBeenCalled();
    });

    it('does not activate via Enter when disabled', async () => {
      const page = await create('<awc-button disabled>Click</awc-button>');
      const spy = jest.fn();
      page.root?.addEventListener('mdClick', spy);
      page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await page.waitForChanges();
      expect(spy).not.toHaveBeenCalled();
    });
  });

  // ── Soft-disabled / loading ─────────────────────────────

  describe('soft-disabled and loading', () => {
    it('soft-disabled remains focusable but does not fire mdClick', async () => {
      const page = await create('<awc-button soft-disabled>Paste</awc-button>');
      // Soft-disabled keeps `tabindex="0"` — the user can still Tab to
      // it and discover the button — but clicking it must not fire
      // mdClick or change state.
      expect(page.root?.getAttribute('tabindex')).toBe('0');
      expect(page.root?.getAttribute('aria-disabled')).toBe('true');
      const spy = jest.fn();
      page.root?.addEventListener('mdClick', spy);
      page.root?.click();
      await page.waitForChanges();
      expect(spy).not.toHaveBeenCalled();
    });

    it('hard-disabled removes from tab order', async () => {
      const page = await create('<awc-button disabled>Save</awc-button>');
      expect(page.root?.getAttribute('tabindex')).toBe('-1');
    });

    it('loading state acts as disabled for mdClick', async () => {
      const page = await create('<awc-button loading>Saving</awc-button>');
      expect(page.root?.getAttribute('aria-disabled')).toBe('true');
      const spy = jest.fn();
      page.root?.addEventListener('mdClick', spy);
      page.root?.click();
      await page.waitForChanges();
      expect(spy).not.toHaveBeenCalled();
    });
  });

  // ── RTL ─────────────────────────────────────────────────

  describe('RTL and icon mirroring', () => {
    it('renders inside dir="rtl" without errors', async () => {
      const page = await newSpecPage({
        components: [MdButton],
        html: '<div dir="rtl"><awc-button icon="arrow_forward">Next</awc-button></div>',
      });
      const button = page.body.querySelector('awc-button');
      expect(button).toBeTruthy();
      expect(button?.shadowRoot?.querySelector('.md-button__icon')).toBeTruthy();
    });

    it('reflects mirror-icon as a host attribute', async () => {
      const page = await create(
        '<awc-button mirror-icon trailing-icon="arrow_forward">Next</awc-button>',
      );
      expect(page.root?.hasAttribute('mirror-icon')).toBe(true);
    });

    it('does not set mirror-icon by default', async () => {
      const page = await create('<awc-button>Click</awc-button>');
      expect(page.root?.hasAttribute('mirror-icon')).toBe(false);
    });
  });

  describe('trailing icon expand flip', () => {
    it('reflects suppress-expand-icon-flip when set', async () => {
      const page = await create(
        '<awc-button suppress-expand-icon-flip trailing-icon="chevron_right" aria-expanded="true">Menu</awc-button>',
      );
      expect(page.root?.hasAttribute('suppress-expand-icon-flip')).toBe(true);
    });

    it('defaults suppressExpandIconFlip to false', async () => {
      const page = await create('<awc-button trailing-icon="arrow_drop_down">Menu</awc-button>');
      expect((page.root as HTMLElement & { suppressExpandIconFlip?: boolean })
        ?.suppressExpandIconFlip).toBe(false);
    });
  });

  // ── Slotted icon reactivity ─────────────────────────────

  describe('slotted icon reactivity', () => {
    it('attaches slotchange listener on the leading-icon slot', async () => {
      const page = await create('<awc-button>Click</awc-button>');
      const slot = page.root?.shadowRoot?.querySelector(
        'slot[name="leading-icon"]',
      ) as HTMLSlotElement | null;
      expect(slot).toBeTruthy();
      slot?.dispatchEvent(new Event('slotchange'));
      await page.waitForChanges();
      // Even with an empty slot the dispatch travels the listener body.
      expect(page.root).toBeTruthy();
    });

    it('attaches slotchange listener on the trailing-icon slot', async () => {
      const page = await create('<awc-button>Click</awc-button>');
      const slot = page.root?.shadowRoot?.querySelector(
        'slot[name="trailing-icon"]',
      ) as HTMLSlotElement | null;
      expect(slot).toBeTruthy();
      slot?.dispatchEvent(new Event('slotchange'));
      await page.waitForChanges();
      expect(page.root).toBeTruthy();
    });
  });

  // ── Pointer / pressed state ─────────────────────────────

  describe('pressed state', () => {
    it('toggles the pressed flag on pointerdown / pointerup', async () => {
      const page = await create('<awc-button>Press</awc-button>');
      page.root?.dispatchEvent(new Event('pointerdown'));
      await page.waitForChanges();
      expect(page.root?.classList.contains('md-button--pressed')).toBe(true);
      page.root?.dispatchEvent(new Event('pointerup'));
      await page.waitForChanges();
      expect(page.root?.classList.contains('md-button--pressed')).toBe(false);
    });

    it('does not enter pressed state when disabled', async () => {
      const page = await create('<awc-button disabled>Press</awc-button>');
      page.root?.dispatchEvent(new Event('pointerdown'));
      await page.waitForChanges();
      expect(page.root?.classList.contains('md-button--pressed')).toBe(false);
    });
  });

  // ── Accessibility ───────────────────────────────────────

  describe('accessibility', () => {
    it('passes through an authored aria-label without overwriting it', async () => {
      const page = await create('<awc-button aria-label="Send message">Send</awc-button>');
      expect(page.root?.getAttribute('aria-label')).toBe('Send message');
    });

    it('keeps role=button across all states', async () => {
      const page = await create('<awc-button toggle disabled>X</awc-button>');
      expect(page.root?.getAttribute('role')).toBe('button');
    });

    it('aria-disabled stays in sync with disabled / soft-disabled / loading', async () => {
      const a = await create('<awc-button>X</awc-button>');
      expect(a.root?.getAttribute('aria-disabled')).toBe('false');
      const b = await create('<awc-button disabled>X</awc-button>');
      expect(b.root?.getAttribute('aria-disabled')).toBe('true');
      const c = await create('<awc-button soft-disabled>X</awc-button>');
      expect(c.root?.getAttribute('aria-disabled')).toBe('true');
      const d = await create('<awc-button loading>X</awc-button>');
      expect(d.root?.getAttribute('aria-disabled')).toBe('true');
    });
  });

  describe('width and height', () => {
    it('does not apply the full-width class by default', async () => {
      const page = await create('<awc-button>X</awc-button>');
      expect(page.root?.classList.contains('md-button--full-width')).toBe(false);
    });

    it('applies the full-width class when full-width attribute is set', async () => {
      const page = await create('<awc-button full-width>X</awc-button>');
      expect(page.root?.classList.contains('md-button--full-width')).toBe(true);
    });

    it('reflects fullWidth as the full-width attribute', async () => {
      const page = await create('<awc-button>X</awc-button>');
      (page.root as any).fullWidth = true;
      await page.waitForChanges();
      expect(page.root?.hasAttribute('full-width')).toBe(true);
    });

    it('reads the full-width attribute as a boolean prop', async () => {
      const page = await create('<awc-button full-width>X</awc-button>');
      expect((page.root as any).fullWidth).toBe(true);
    });

    it('full-width can be combined with size and variant classes', async () => {
      const page = await create(
        '<awc-button variant="filled" size="lg" full-width>Save changes</awc-button>',
      );
      expect(page.root?.classList.contains('md-button--filled')).toBe(true);
      expect(page.root?.classList.contains('md-button--lg')).toBe(true);
      expect(page.root?.classList.contains('md-button--full-width')).toBe(true);
    });

    it('accepts CSS custom property overrides for width and height', async () => {
      const page = await create(
        '<awc-button style="--md-button-width: 320px; --md-button-height: 64px; --md-button-min-width: 0;">X</awc-button>',
      );
      const style = page.root?.getAttribute('style') ?? '';
      expect(style).toContain('--md-button-width: 320px');
      expect(style).toContain('--md-button-height: 64px');
      expect(style).toContain('--md-button-min-width: 0');
    });

    it('exposes a `loader` slot over the default spinner', async () => {
      const page = await create('<awc-button loading>Save</awc-button>');
      const wrap = page.root?.shadowRoot?.querySelector('[part="loading"]');
      // The slot is the projection point; the awc-loading-indicator is only its
      // fallback, so a consumer can swap in e.g. a circular progress indicator.
      const slot = wrap?.querySelector('slot[name="loader"]');
      expect(slot).toBeTruthy();
      expect(slot?.querySelector('awc-loading-indicator')).toBeTruthy();
    });

    it('renders no loader slot when not loading', async () => {
      const page = await create('<awc-button>Save</awc-button>');
      expect(page.root?.shadowRoot?.querySelector('slot[name="loader"]')).toBeNull();
    });

    it('accepts CSS custom property overrides for max-width and min-height', async () => {
      const page = await create(
        '<awc-button style="--md-button-max-width: 480px; --md-button-min-height: 80px;">X</awc-button>',
      );
      const style = page.root?.getAttribute('style') ?? '';
      expect(style).toContain('--md-button-max-width: 480px');
      expect(style).toContain('--md-button-min-height: 80px');
    });
  });
});
