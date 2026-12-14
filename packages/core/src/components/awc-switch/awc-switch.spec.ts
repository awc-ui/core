import { newSpecPage } from '@stencil/core/testing';
import type { VNode } from '@stencil/core';
import { MdSwitch } from './awc-switch';

describe('awc-switch', () => {
  async function create(html: string) {
    return newSpecPage({ components: [MdSwitch], html });
  }

  // ─── Rendering ────────────────────────────────────────────

  describe('rendering', () => {
    it('renders with defaults', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.root).toBeTruthy();
      expect(page.root).toHaveClass('md-switch');
    });

    it('renders the track', async () => {
      const page = await create('<awc-switch></awc-switch>');
      const track = page.root?.shadowRoot?.querySelector('.md-switch__track');
      expect(track).toBeTruthy();
    });

    it('renders the handle', async () => {
      const page = await create('<awc-switch></awc-switch>');
      const handle = page.root?.shadowRoot?.querySelector('.md-switch__handle');
      expect(handle).toBeTruthy();
    });

    it('renders the state layer', async () => {
      const page = await create('<awc-switch></awc-switch>');
      const stateLayer = page.root?.shadowRoot?.querySelector('.md-switch__state-layer');
      expect(stateLayer).toBeTruthy();
    });

    it('applies selected class when selected', async () => {
      const page = await create('<awc-switch selected></awc-switch>');
      expect(page.root).toHaveClass('md-switch--selected');
    });

    it('does not apply selected class by default', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.root).not.toHaveClass('md-switch--selected');
    });

    it('applies disabled class', async () => {
      const page = await create('<awc-switch disabled></awc-switch>');
      expect(page.root).toHaveClass('md-switch--disabled');
    });
  });

  it('distinguishes browser lifecycle repairs from the native selected commit', async () => {
    const page = await create('<awc-switch selected value="weekly"></awc-switch>');
    const host = page.root!;
    const lifecycle = jest.fn();
    const change = jest.fn();
    host.addEventListener('awc-form-lifecycle', lifecycle);
    host.addEventListener('mdChange', change);

    page.rootInstance.formStateRestoreCallback('weekly', 'restore');
    expect(host.selected).toBe(true);
    expect(lifecycle).not.toHaveBeenCalled();

    page.rootInstance.formStateRestoreCallback('awc-switch:0', 'restore');
    await page.waitForChanges();
    expect(host.selected).toBe(false);
    expect(host.getAttribute('aria-checked')).toBe('false');
    expect(host.value).toBe('weekly');
    expect(lifecycle.mock.calls[0][0].detail).toEqual({ source: 'stateRestore', value: false });

    page.rootInstance.formResetCallback();
    await page.waitForChanges();
    expect(host.selected).toBe(true);
    expect(lifecycle.mock.calls[1][0].detail).toEqual({ source: 'formReset', value: true });
    expect(change).not.toHaveBeenCalled();

    page.rootInstance.formStateRestoreCallback('awc-switch:0', 'autocomplete');
    expect(host.selected).toBe(false);
    expect(change.mock.calls[0][0].detail).toEqual({ selected: false });
    expect(lifecycle).toHaveBeenCalledTimes(2);
  });

  // ─── Props ────────────────────────────────────────────────

  describe('props', () => {
    it('defaults selected to false', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.rootInstance.selected).toBe(false);
    });

    it('reflects selected attribute', async () => {
      const page = await create('<awc-switch selected></awc-switch>');
      expect(page.root?.getAttribute('selected')).not.toBeNull();
    });

    it('defaults disabled to false', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.rootInstance.disabled).toBe(false);
    });

    it('reflects disabled attribute', async () => {
      const page = await create('<awc-switch disabled></awc-switch>');
      expect(page.root?.getAttribute('disabled')).not.toBeNull();
    });

    it('defaults icons to false', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.rootInstance.icons).toBe(false);
    });

    it('defaults showOnlySelectedIcon to false', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.rootInstance.showOnlySelectedIcon).toBe(false);
    });

    it('accepts external selected prop changes', async () => {
      const page = await create('<awc-switch></awc-switch>');
      page.root!.selected = true;
      await page.waitForChanges();
      expect(page.root).toHaveClass('md-switch--selected');
      expect(page.root?.getAttribute('aria-checked')).toBe('true');
    });
  });

  // ─── Accessibility ────────────────────────────────────────

  describe('accessibility', () => {
    it('has role=switch', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.root?.getAttribute('role')).toBe('switch');
    });

    it('has aria-checked=false by default', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.root?.getAttribute('aria-checked')).toBe('false');
    });

    it('has aria-checked=true when selected', async () => {
      const page = await create('<awc-switch selected></awc-switch>');
      expect(page.root?.getAttribute('aria-checked')).toBe('true');
    });

    it('has tabindex=0 when enabled', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.root?.getAttribute('tabindex')).toBe('0');
    });

    it('has tabindex=-1 when disabled', async () => {
      const page = await create('<awc-switch disabled></awc-switch>');
      expect(page.root?.getAttribute('tabindex')).toBe('-1');
    });

    it('sets aria-disabled when disabled', async () => {
      const page = await create('<awc-switch disabled></awc-switch>');
      expect(page.root?.getAttribute('aria-disabled')).toBe('true');
    });

    it('does not set aria-disabled when enabled', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.root?.getAttribute('aria-disabled')).toBeNull();
    });

    it('remains focusable when soft-disabled', async () => {
      const page = await create('<awc-switch soft-disabled></awc-switch>');
      expect(page.root?.getAttribute('tabindex')).toBe('0');
      expect(page.root?.getAttribute('aria-disabled')).toBe('true');
    });
  });

  // ─── mdInput event (pre-change, cancelable) ──────────────

  describe('mdInput event', () => {
    it('emits mdInput before state changes', async () => {
      const page = await create('<awc-switch></awc-switch>');
      const spy = jest.fn();
      page.root?.addEventListener('mdInput', spy);

      page.root?.click();
      await page.waitForChanges();

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0].detail).toEqual({ selected: true });
    });

    it('emits mdInput with { selected: false } when toggling off', async () => {
      const page = await create('<awc-switch selected></awc-switch>');
      const spy = jest.fn();
      page.root?.addEventListener('mdInput', spy);

      page.root?.click();
      await page.waitForChanges();

      expect(spy.mock.calls[0][0].detail).toEqual({ selected: false });
    });

    it('blocks internal toggle when preventDefault is called', async () => {
      const page = await create('<awc-switch></awc-switch>');
      page.root?.addEventListener('mdInput', (e: Event) => e.preventDefault());

      page.root?.click();
      await page.waitForChanges();

      expect(page.rootInstance.selected).toBe(false);
    });

    it('does not emit mdChange when mdInput is prevented', async () => {
      const page = await create('<awc-switch></awc-switch>');
      page.root?.addEventListener('mdInput', (e: Event) => e.preventDefault());

      const changeSpy = jest.fn();
      page.root?.addEventListener('mdChange', changeSpy);

      page.root?.click();
      await page.waitForChanges();

      expect(changeSpy).not.toHaveBeenCalled();
    });

    it('does not emit when disabled', async () => {
      const page = await create('<awc-switch disabled></awc-switch>');
      const spy = jest.fn();
      page.root?.addEventListener('mdInput', spy);

      page.root?.click();
      await page.waitForChanges();

      expect(spy).not.toHaveBeenCalled();
    });

    it('does not emit when soft-disabled', async () => {
      const page = await create('<awc-switch soft-disabled></awc-switch>');
      const spy = jest.fn();
      page.root?.addEventListener('mdInput', spy);

      page.root?.click();
      await page.waitForChanges();

      expect(spy).not.toHaveBeenCalled();
    });
  });

  // ─── mdChange event (post-change, not cancelable) ────────

  describe('mdChange event', () => {
    it('emits mdChange after state commits', async () => {
      const page = await create('<awc-switch></awc-switch>');
      const spy = jest.fn();
      page.root?.addEventListener('mdChange', spy);

      page.root?.click();
      await page.waitForChanges();

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0].detail).toEqual({ selected: true });
    });

    it('emits mdChange with { selected: false } when toggled off', async () => {
      const page = await create('<awc-switch selected></awc-switch>');
      const spy = jest.fn();
      page.root?.addEventListener('mdChange', spy);

      page.root?.click();
      await page.waitForChanges();

      expect(spy.mock.calls[0][0].detail).toEqual({ selected: false });
    });

    it('does not emit when disabled', async () => {
      const page = await create('<awc-switch disabled></awc-switch>');
      const spy = jest.fn();
      page.root?.addEventListener('mdChange', spy);

      page.root?.click();
      await page.waitForChanges();

      expect(spy).not.toHaveBeenCalled();
    });
  });

  // ─── Toggle behavior ─────────────────────────────────────

  describe('toggle', () => {
    it('toggles selected on click', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.rootInstance.selected).toBe(false);

      page.root?.click();
      await page.waitForChanges();
      expect(page.rootInstance.selected).toBe(true);

      page.root?.click();
      await page.waitForChanges();
      expect(page.rootInstance.selected).toBe(false);
    });

    it('does not toggle when disabled', async () => {
      const page = await create('<awc-switch disabled></awc-switch>');
      page.root?.click();
      await page.waitForChanges();
      expect(page.rootInstance.selected).toBe(false);
    });

    it('updates aria-checked after toggle', async () => {
      const page = await create('<awc-switch></awc-switch>');
      page.root?.click();
      await page.waitForChanges();
      expect(page.root?.getAttribute('aria-checked')).toBe('true');
    });
  });

  // ─── Controlled mode ─────────────────────────────────────

  describe('controlled mode', () => {
    it('allows developer to prevent toggle and manage state externally', async () => {
      const page = await create('<awc-switch></awc-switch>');

      page.root?.addEventListener('mdInput', (e: Event) => {
        e.preventDefault();
        // Developer decides to set selected=true
        page.root!.selected = true;
      });

      page.root?.click();
      await page.waitForChanges();

      expect(page.rootInstance.selected).toBe(true);
    });

    it('allows developer to reject the toggle entirely', async () => {
      const page = await create('<awc-switch></awc-switch>');
      page.root?.addEventListener('mdInput', (e: Event) => e.preventDefault());

      page.root?.click();
      await page.waitForChanges();
      expect(page.rootInstance.selected).toBe(false);

      page.root?.click();
      await page.waitForChanges();
      expect(page.rootInstance.selected).toBe(false);
    });
  });

  // ─── Keyboard ─────────────────────────────────────────────

  describe('keyboard', () => {
    it('toggles on Space', async () => {
      const page = await create('<awc-switch></awc-switch>');
      const spy = jest.fn();
      page.root?.addEventListener('mdChange', spy);

      page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
      await page.waitForChanges();

      expect(spy).toHaveBeenCalled();
      expect(page.rootInstance.selected).toBe(true);
    });

    it('renders Space pressed feedback until its 150ms release deadline', async () => {
      const page = await create('<awc-switch aria-label="Toggle setting"></awc-switch>');
      // Stencil flushes render work with process.nextTick; keep that queue real
      // while controlling the component's timeout independently of CI speed.
      jest.useFakeTimers({ doNotFake: ['nextTick'] });
      try {
        const changed = jest.fn();
        page.root!.addEventListener('mdChange', changed);
        page.root!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
        await page.waitForChanges();
        expect(page.root).toHaveClass('md-switch--pressed');
        expect(page.rootInstance.selected).toBe(true);
        expect(page.root!.getAttribute('aria-checked')).toBe('true');

        jest.advanceTimersByTime(149);
        await page.waitForChanges();
        expect(page.root).toHaveClass('md-switch--pressed');

        jest.advanceTimersByTime(1);
        await page.waitForChanges();
        expect(page.root).not.toHaveClass('md-switch--pressed');
        expect(page.rootInstance.selected).toBe(true);
        expect(changed).toHaveBeenCalledTimes(1);
      } finally {
        jest.clearAllTimers();
        jest.useRealTimers();
      }
    });

    it('does NOT toggle on Enter (WAI-ARIA switch pattern reserves Enter for form submit)', async () => {
      const page = await create('<awc-switch></awc-switch>');
      const spy = jest.fn();
      page.root?.addEventListener('mdChange', spy);

      page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await page.waitForChanges();

      expect(spy).not.toHaveBeenCalled();
      expect(page.rootInstance.selected).toBe(false);
    });

    it('ignores auto-repeat keydown (holding Space toggles once)', async () => {
      const page = await create('<awc-switch></awc-switch>');
      const spy = jest.fn();
      page.root?.addEventListener('mdChange', spy);

      page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
      page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat: true }));
      page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat: true }));
      await page.waitForChanges();

      expect(spy).toHaveBeenCalledTimes(1);
      expect(page.rootInstance.selected).toBe(true);
    });

    it('does not toggle on Space when disabled', async () => {
      const page = await create('<awc-switch disabled></awc-switch>');
      page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
      await page.waitForChanges();
      expect(page.rootInstance.selected).toBe(false);
    });

    it('respects preventDefault on keyboard toggle', async () => {
      const page = await create('<awc-switch></awc-switch>');
      page.root?.addEventListener('mdInput', (e: Event) => e.preventDefault());

      page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
      await page.waitForChanges();

      expect(page.rootInstance.selected).toBe(false);
    });
  });

  // ─── Icons ────────────────────────────────────────────────

  describe('icons', () => {
    it('does not render icon by default', async () => {
      const page = await create('<awc-switch></awc-switch>');
      const icon = page.root?.shadowRoot?.querySelector('.md-switch__icon');
      expect(icon).toBeNull();
    });

    it('renders check icon when selected with icons prop', async () => {
      const page = await create('<awc-switch selected icons></awc-switch>');
      const icon = page.root?.shadowRoot?.querySelector('.md-switch__icon');
      expect(icon).toBeTruthy();
      expect(icon?.textContent).toBe('check');
    });

    it('renders close icon when unselected with icons prop', async () => {
      const page = await create('<awc-switch icons></awc-switch>');
      const icon = page.root?.shadowRoot?.querySelector('.md-switch__icon');
      expect(icon).toBeTruthy();
      expect(icon?.textContent).toBe('close');
    });

    it('renders icon only when selected with show-only-selected-icon', async () => {
      const page = await create('<awc-switch show-only-selected-icon></awc-switch>');
      let icon = page.root?.shadowRoot?.querySelector('.md-switch__icon');
      expect(icon).toBeNull();

      page.root?.click();
      await page.waitForChanges();

      icon = page.root?.shadowRoot?.querySelector('.md-switch__icon');
      expect(icon).toBeTruthy();
      expect(icon?.textContent).toBe('check');
    });

    it('applies with-icon class when icon is visible', async () => {
      const page = await create('<awc-switch icons></awc-switch>');
      expect(page.root).toHaveClass('md-switch--with-icon');
    });

    it('overrides the glyphs via selected-icon / unselected-icon', async () => {
      const on = await create('<awc-switch selected icons selected-icon="bolt" unselected-icon="power_off"></awc-switch>');
      expect(on.root?.shadowRoot?.querySelector('.md-switch__icon')?.textContent).toBe('bolt');
      const off = await create('<awc-switch icons selected-icon="bolt" unselected-icon="power_off"></awc-switch>');
      expect(off.root?.shadowRoot?.querySelector('.md-switch__icon')?.textContent).toBe('power_off');
    });

    it('exposes per-state icon slots with glyph fallback', async () => {
      const page = await create('<awc-switch selected icons></awc-switch>');
      // when nothing is slotted the fallback glyph renders inside the slot
      const slot = page.root?.shadowRoot?.querySelector('slot[name="selected-icon"]');
      expect(slot).toBeTruthy();
      expect(slot?.querySelector('.md-switch__icon')?.textContent).toBe('check');
    });

    it('does not apply with-icon class when no icon', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.root).not.toHaveClass('md-switch--with-icon');
    });
  });

  // ─── Parts ────────────────────────────────────────────────

  describe('parts', () => {
    it('exposes track part', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.root?.shadowRoot?.querySelector('[part="track"]')).toBeTruthy();
    });

    it('exposes state-layer part', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.root?.shadowRoot?.querySelector('[part="state-layer"]')).toBeTruthy();
    });

    it('exposes handle part', async () => {
      const page = await create('<awc-switch></awc-switch>');
      expect(page.root?.shadowRoot?.querySelector('[part="handle"]')).toBeTruthy();
    });

    it('exposes icon part when icons are shown', async () => {
      const page = await create('<awc-switch icons></awc-switch>');
      expect(page.root?.shadowRoot?.querySelector('[part="icon"]')).toBeTruthy();
    });
  });

  // ─── RTL ──────────────────────────────────────────────────

  describe('RTL', () => {
    it('renders in RTL context', async () => {
      const page = await newSpecPage({
        components: [MdSwitch],
        html: `<div dir="rtl"><awc-switch></awc-switch></div>`,
      });
      expect(page.root).toBeTruthy();
    });

    it('renders selected state in RTL', async () => {
      const page = await newSpecPage({
        components: [MdSwitch],
        html: `<div dir="rtl"><awc-switch selected></awc-switch></div>`,
      });
      expect(page.root).toHaveClass('md-switch--selected');
    });
  });

  // ─── Soft-disabled ────────────────────────────────────────

  describe('soft-disabled', () => {
    it('applies disabled class', async () => {
      const page = await create('<awc-switch soft-disabled></awc-switch>');
      expect(page.root).toHaveClass('md-switch--disabled');
    });

    it('keeps tabindex=0 for focus', async () => {
      const page = await create('<awc-switch soft-disabled></awc-switch>');
      expect(page.root?.getAttribute('tabindex')).toBe('0');
    });

    it('does not toggle on click', async () => {
      const page = await create('<awc-switch soft-disabled></awc-switch>');
      page.root?.click();
      await page.waitForChanges();
      expect(page.rootInstance.selected).toBe(false);
    });
  });

  // ─── Form association ─────────────────────────────────────
  // NOTE: the Stencil spec mock no-ops ElementInternals.setFormValue, so actual
  // FormData submission is verified in e2e. These lock the API + reset wiring.

  describe('form association', () => {
    it('exposes name / value / required props', async () => {
      const page = await create('<awc-switch name="wifi" value="yes" required></awc-switch>');
      expect(page.rootInstance.name).toBe('wifi');
      expect(page.rootInstance.value).toBe('yes');
      expect(page.rootInstance.required).toBe(true);
    });
    it('reflects required to aria-required', async () => {
      const page = await create('<awc-switch required></awc-switch>');
      expect(page.root?.getAttribute('aria-required')).toBe('true');
      const off = await create('<awc-switch></awc-switch>');
      expect(off.root?.getAttribute('aria-required')).toBeNull();
    });
    it('formResetCallback restores the initial selected state', async () => {
      const page = await create('<awc-switch selected></awc-switch>');
      page.rootInstance.selected = false;
      await page.waitForChanges();
      page.rootInstance.formResetCallback();
      await page.waitForChanges();
      expect(page.rootInstance.selected).toBe(true);
    });
    it('is a form-associated custom element', () => {
      expect((MdSwitch as unknown as { formAssociated?: boolean }).formAssociated).toBe(true);
    });
  });

  // ─── Label association ────────────────────────────────────
  // As a form-associated element awc-switch is *labelable*: a wrapping <label>
  // names it and forwards clicks NATIVELY (verified in awc-switch.e2e.ts — the
  // mock-doc has no native label→control forwarding, so it can't be spec-tested).
});

describe('awc-switch native disabled callback during reflection', () => {
  afterEach(() => { jest.restoreAllMocks(); });

  it('does not render the temporary native disabled=true aggregate during initial false-attribute normalization', async () => {
    const render = MdSwitch.prototype.render;
    let first = true;
    let initialAria: string | null | undefined;
    jest.spyOn(MdSwitch.prototype, 'render').mockImplementation(function(this: MdSwitch) {
      if (first) {
        // A FACE upgrade sees the still-present disabled="false" as natively
        // disabled before Stencil removes that attribute in its first patch.
        this.formDisabledCallback(true);
        first = false;
        const vnode = render.call(this) as VNode;
        initialAria = vnode.$attrs$?.['aria-disabled'];
        this.formDisabledCallback(false);
        return vnode;
      }
      return render.call(this);
    });
    const page = await newSpecPage({ components: [MdSwitch], html: '<awc-switch disabled="false" required="false"></awc-switch>' });
    await Promise.resolve();
    await page.waitForChanges();
    expect(initialAria).toBeNull();
    expect(page.root!.getAttribute('aria-disabled')).toBeNull();
    expect(page.root!.getAttribute('aria-required')).toBeNull();
    expect(page.root!.getAttribute('tabindex')).toBe('0');
  });

  it('applies native input guards synchronously across disable and re-enable in one task', async () => {
    const page = await newSpecPage({ components: [MdSwitch], html: '<awc-switch></awc-switch>' });
    const host = page.root! as HTMLAwcSwitchElement;
    const edits = jest.fn();
    const focus = jest.spyOn(host, 'focus').mockImplementation(() => {});
    host.addEventListener('mdInput', edits);
    host.addEventListener('mdChange', edits);
    page.rootInstance.formDisabledCallback(true);
    host.click();
    host.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(host.selected).toBe(false);
    expect(edits).not.toHaveBeenCalled();
    void page.rootInstance.setFocus();
    expect(focus).not.toHaveBeenCalled();
    page.rootInstance.formDisabledCallback(false);
    host.click();
    expect(host.selected).toBe(true);
    expect(edits).toHaveBeenCalledTimes(2);
    void page.rootInstance.setFocus();
    expect(focus).toHaveBeenCalledTimes(1);
    page.rootInstance.formDisabledCallback(true);
    host.click();
    expect(host.selected).toBe(true);
    page.rootInstance.formDisabledCallback(false);
    host.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(host.selected).toBe(false);
    expect(edits).toHaveBeenCalledTimes(4);
    await Promise.resolve();
    await page.waitForChanges();
    expect(host.getAttribute('aria-disabled')).toBeNull();
    expect(host.getAttribute('tabindex')).toBe('0');
  });

  it('repaints enabled state when disabled reflection delivers the native callback during render', async () => {
    const page = await newSpecPage({ components: [MdSwitch], html: '<awc-switch disabled required selected></awc-switch>' });
    const host = page.root! as HTMLAwcSwitchElement;
    const component = page.rootInstance;
    const edits = jest.fn();
    host.addEventListener('mdInput', edits);
    host.addEventListener('mdChange', edits);
    component.formDisabledCallback(true);
    await page.waitForChanges();

    // mock-doc has no native FACE reactions. Removing the reflected boolean
    // attribute synchronously delivers this reaction in the browser, after
    // render() has already captured the prior aggregate disabled state.
    const removeAttribute = host.removeAttribute.bind(host);
    const callbacks: boolean[] = [];
    jest.spyOn(host, 'removeAttribute').mockImplementation(name => {
      removeAttribute(name);
      if (name === 'disabled') {
        callbacks.push(false);
        component.formDisabledCallback(false);
      }
    });
    host.disabled = false;
    host.required = false;
    await page.waitForChanges();
    await Promise.resolve();
    await page.waitForChanges();

    expect(callbacks).toEqual([false]);
    expect(host.disabled).toBe(false);
    expect(host.hasAttribute('disabled')).toBe(false);
    expect(host.getAttribute('aria-disabled')).toBeNull();
    expect(host.getAttribute('aria-required')).toBeNull();
    expect(host.getAttribute('tabindex')).toBe('0');
    expect(host).not.toHaveClass('md-switch--disabled');
    expect(edits).not.toHaveBeenCalled();
    host.click();
    await page.waitForChanges();
    expect(host.selected).toBe(false);
    expect(edits).toHaveBeenCalledTimes(2);
  });

  it('preserves aggregate fieldset disablement when the own disabled prop is cleared', async () => {
    const page = await newSpecPage({ components: [MdSwitch], html: '<awc-switch disabled></awc-switch>' });
    const host = page.root! as HTMLAwcSwitchElement;
    page.rootInstance.formDisabledCallback(true);
    await page.waitForChanges();
    host.disabled = false;
    await page.waitForChanges();
    expect(host.hasAttribute('disabled')).toBe(false);
    expect(host.getAttribute('aria-disabled')).toBe('true');
    expect(host.getAttribute('tabindex')).toBe('-1');
    host.click();
    expect(host.selected).toBe(false);
    page.rootInstance.formDisabledCallback(false);
    await Promise.resolve();
    await page.waitForChanges();
    expect(host.getAttribute('aria-disabled')).toBeNull();
    expect(host.getAttribute('tabindex')).toBe('0');
  });

  it.each([[true, false, false], [false, true, true]] as const)('settles callback sequence %s → %s to the latest state', async (first, last, expected) => {
    const page = await newSpecPage({ components: [MdSwitch], html: '<awc-switch></awc-switch>' });
    const host = page.root! as HTMLAwcSwitchElement;
    page.rootInstance.formDisabledCallback(first);
    page.rootInstance.formDisabledCallback(last);
    await Promise.resolve();
    await page.waitForChanges();
    expect(host.getAttribute('aria-disabled')).toBe(expected ? 'true' : null);
    expect(host.getAttribute('tabindex')).toBe(expected ? '-1' : '0');
    host.click();
    await page.waitForChanges();
    expect(host.selected).toBe(!expected);
  });

  it('retains soft-disabled presentation and blocks input after native re-enabling', async () => {
    const page = await newSpecPage({ components: [MdSwitch], html: '<awc-switch soft-disabled></awc-switch>' });
    const host = page.root! as HTMLAwcSwitchElement;
    page.rootInstance.formDisabledCallback(true);
    await Promise.resolve();
    await page.waitForChanges();
    expect(host.getAttribute('tabindex')).toBe('-1');
    page.rootInstance.formDisabledCallback(false);
    await Promise.resolve();
    await page.waitForChanges();
    expect(host.getAttribute('aria-disabled')).toBe('true');
    expect(host.getAttribute('tabindex')).toBe('0');
    host.click();
    expect(host.selected).toBe(false);
  });
});

describe('awc-switch press ownership across native disablement', () => {
  afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

  it.each([
    ['Space', false], ['Space', true], ['pointer', false], ['pointer', true],
  ] as const)('preserves a newer %s press after rapid re-enable (old press=%s)', async (input, oldPress) => {
    const page = await newSpecPage({ components: [MdSwitch], html: '<awc-switch></awc-switch>' });
    const host = page.root! as HTMLAwcSwitchElement;
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const changed = jest.fn();
    host.addEventListener('mdChange', changed);
    if (oldPress) {
      host.dispatchEvent(new Event('pointerdown'));
      await page.waitForChanges();
      expect(host).toHaveClass('md-switch--pressed');
    }

    page.rootInstance.formDisabledCallback(true);
    page.rootInstance.formDisabledCallback(false);
    host.dispatchEvent(input === 'Space' ? new KeyboardEvent('keydown', { key: ' ' }) : new Event('pointerdown'));
    await Promise.resolve();
    await page.waitForChanges();
    expect(host).toHaveClass('md-switch--pressed');
    expect(host.getAttribute('aria-disabled')).toBeNull();
    expect(host.selected).toBe(input === 'Space');
    expect(changed).toHaveBeenCalledTimes(input === 'Space' ? 1 : 0);

    jest.advanceTimersByTime(149);
    await page.waitForChanges();
    expect(host).toHaveClass('md-switch--pressed');
    jest.advanceTimersByTime(1);
    await page.waitForChanges();
    if (input === 'pointer') {
      expect(host).toHaveClass('md-switch--pressed');
      host.dispatchEvent(new Event('pointerup'));
      await page.waitForChanges();
    }
    expect(host).not.toHaveClass('md-switch--pressed');
  });

  it.each([false, true])('clears the old press without a newer accepted interaction (re-enabled=%s)', async reenabled => {
    const page = await newSpecPage({ components: [MdSwitch], html: '<awc-switch></awc-switch>' });
    const host = page.root! as HTMLAwcSwitchElement;
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    host.dispatchEvent(new Event('pointerdown'));
    await page.waitForChanges();
    expect(host).toHaveClass('md-switch--pressed');
    page.rootInstance.formDisabledCallback(true);
    // Rejected input must not take ownership away from the pending cleanup.
    host.dispatchEvent(new Event('pointerdown'));
    host.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    if (reenabled) page.rootInstance.formDisabledCallback(false);
    await Promise.resolve();
    await page.waitForChanges();
    expect(host).not.toHaveClass('md-switch--pressed');
    expect(host.selected).toBe(false);
    expect(host.getAttribute('aria-disabled')).toBe(reenabled ? null : 'true');
    expect(jest.getTimerCount()).toBe(0);
  });
});
