import { Build } from '@stencil/core';
import { newSpecPage } from '@stencil/core/testing';
import { MdFab } from './awc-fab';

describe('awc-fab', () => {
  let warnSpy: jest.SpyInstance;
  beforeEach(() => { warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {}); });
  afterEach(() => { warnSpy.mockRestore(); });

  // ── Rendering ───────────────────────────────────────────────
  it('renders with default props', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    expect(page.root).toBeTruthy();
    expect(page.root?.classList.contains('md-fab')).toBe(true);
    expect(page.root?.classList.contains('md-fab--primary-container')).toBe(true);
    expect(page.root?.classList.contains('md-fab--standard')).toBe(true);
  });

  it('renders icon inside shadow root', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="edit"></awc-fab>`,
    });
    const icon = page.root?.shadowRoot?.querySelector('.md-fab__icon');
    expect(icon).toBeTruthy();
    expect(icon?.textContent).toBe('edit');
  });

  it('does not render icon when icon prop is empty', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab label="Create"></awc-fab>`,
    });
    const icon = page.root?.shadowRoot?.querySelector('.md-fab__icon');
    expect(icon).toBeNull();
  });

  it('keeps the menu icon visible through controlled prop updates, then restores the latest icon', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: '<awc-fab icon="add" label="Create"></awc-fab>',
    });
    await page.rootInstance.setMenuIcon('close');
    await page.waitForChanges();

    // React wrappers reapply even unchanged props on every parent render.
    page.root!.icon = 'add';
    page.root!.label = 'Create resource';
    await page.waitForChanges();
    const menuIcon = () => page.root!.shadowRoot!.querySelector('[part="icon"]');
    expect(page.root!.icon).toBe('add');
    expect(menuIcon()?.textContent).toBe('close');

    page.root!.icon = 'edit';
    await page.waitForChanges();
    expect(menuIcon()?.textContent).toBe('close');
    await page.rootInstance.setMenuIcon(null);
    await page.waitForChanges();
    expect(page.root!.icon).toBe('edit');
    expect(page.root!.shadowRoot!.querySelector('[part="icon"]')?.textContent).toBe('edit');
    expect(page.root!.classList.contains('md-fab--menu-icon')).toBe(false);
  });

  it('temporarily hides a slotted icon without replacing its content', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: '<awc-fab label="Create"><svg slot="icon"><path d="M0 0h4" /></svg></awc-fab>',
    });
    const authoredIcon = page.root!.querySelector('svg');
    await page.rootInstance.setMenuIcon('close');
    await page.waitForChanges();
    expect(page.root!.classList.contains('md-fab--menu-icon')).toBe(true);
    expect(page.root!.shadowRoot!.querySelector('[part="icon"]')?.textContent).toBe('close');
    await page.rootInstance.setMenuIcon(null);
    await page.waitForChanges();
    expect(page.root!.querySelector('svg')).toBe(authoredIcon);
    expect(page.root!.classList.contains('md-fab--menu-icon')).toBe(false);
    expect(page.root!.icon).toBe('');
  });

  // ── Variant ─────────────────────────────────────────────────
  it('applies variant class: primary-container (default)', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--primary-container')).toBe(true);
  });

  it('applies variant class: secondary-container', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab variant="secondary-container" icon="add"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--secondary-container')).toBe(true);
  });

  it('applies variant class: tertiary-container', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab variant="tertiary-container" icon="add"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--tertiary-container')).toBe(true);
  });

  it('applies variant class: primary (direct)', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab variant="primary" icon="add"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--primary')).toBe(true);
  });

  it('applies variant class: secondary (direct)', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab variant="secondary" icon="add"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--secondary')).toBe(true);
  });

  it('applies variant class: tertiary (direct)', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab variant="tertiary" icon="add"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--tertiary')).toBe(true);
  });

  // ── Size ────────────────────────────────────────────────────
  it('applies size class: standard (default)', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--standard')).toBe(true);
  });

  it('applies size class: medium (80px)', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab size="medium" icon="add"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--medium')).toBe(true);
  });

  it('applies size class: large', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab size="large" icon="add"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--large')).toBe(true);
  });

  // ── Extended FAB ────────────────────────────────────────────
  it.each([null, 'max-inline-size', 'max-width', 'max-height'])('settles the initial font width with active transition %s', async transitionProperty => {
    const build = jest.replaceProperty(Build, 'isBrowser', true);
    try {
      const page = await newSpecPage({ components: [MdFab], html: '' });
      let finishFonts!: () => void;
      Object.defineProperty(page.doc, 'fonts', {
        configurable: true,
        value: { ready: new Promise<void>(resolve => { finishFonts = resolve; }) },
      });
      await page.setContent('<awc-fab label="Create"></awc-fab>');
      const fab = page.root!;
      const label = fab.shadowRoot!.querySelector('.md-fab__label')!;
      Object.defineProperty(label, 'scrollWidth', { configurable: true, value: 64 });
      Object.defineProperty(label, 'getAnimations', {
        value: () => transitionProperty ? [{ transitionProperty }] : [],
      });
      const readBounds = label.getBoundingClientRect.bind(label);
      const flushWidth = jest.spyOn(label, 'getBoundingClientRect').mockImplementation(() => {
        expect((label as HTMLElement).style.getPropertyValue('--_fab-label-width-duration')).toBe('0s');
        expect(fab.style.getPropertyValue('--_fab-label-w')).toBe('64px');
        return readBounds();
      });
      fab.setAttribute('data-awc-motion-ready', '');
      finishFonts();
      await Promise.resolve();

      expect(fab.style.getPropertyValue('--_fab-label-w')).toBe('64px');
      expect(fab.hasAttribute('data-awc-motion-ready')).toBe(true);
      expect((label as HTMLElement).style.getPropertyValue('--_fab-label-width-duration')).toBe('');
      expect(flushWidth).toHaveBeenCalledTimes(transitionProperty ? 0 : 1);
    } finally {
      build.restore();
    }
  });

  it('becomes extended when label is set', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" label="Create"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--extended')).toBe(true);
    expect(page.root?.classList.contains('md-fab--standard')).toBe(false);
  });

  it('renders label text in extended mode', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" label="Create"></awc-fab>`,
    });
    const label = page.root?.shadowRoot?.querySelector('.md-fab__label');
    expect(label).toBeTruthy();
    expect(label?.textContent).toBe('Create');
  });

  it('allows extended FAB without icon', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab label="Reroute"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--extended')).toBe(true);
    const icon = page.root?.shadowRoot?.querySelector('.md-fab__icon');
    expect(icon).toBeNull();
  });

  it('does not render label in non-extended mode', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    const label = page.root?.shadowRoot?.querySelector('.md-fab__label');
    expect(label).toBeNull();
  });

  it('applies with-icon class when icon prop is set', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" label="Create"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--with-icon')).toBe(true);
  });

  it('does not apply with-icon class when icon is empty', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab label="Reroute"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--with-icon')).toBe(false);
  });

  // ── Lowered ─────────────────────────────────────────────────
  it('applies lowered class', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" lowered></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--lowered')).toBe(true);
  });

  // ── Disabled ────────────────────────────────────────────────
  it('applies disabled class and aria-disabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab disabled icon="add"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--disabled')).toBe(true);
    expect(page.root?.getAttribute('aria-disabled')).toBe('true');
  });

  it('sets tabindex -1 when disabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab disabled icon="add"></awc-fab>`,
    });
    expect(page.root?.getAttribute('tabindex')).toBe('-1');
  });

  it('does not emit mdClick when disabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab disabled icon="add"></awc-fab>`,
    });
    const spy = jest.fn();
    page.root?.addEventListener('mdClick', spy);
    page.root?.click();
    await page.waitForChanges();
    expect(spy).not.toHaveBeenCalled();
  });

  // ── Soft-Disabled ───────────────────────────────────────────
  it('applies disabled class for soft-disabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab soft-disabled icon="add"></awc-fab>`,
    });
    expect(page.root?.classList.contains('md-fab--disabled')).toBe(true);
    expect(page.root?.getAttribute('aria-disabled')).toBe('true');
  });

  it('keeps tabindex 0 when soft-disabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab soft-disabled icon="add"></awc-fab>`,
    });
    expect(page.root?.getAttribute('tabindex')).toBe('0');
  });

  it('does not emit mdClick when soft-disabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab soft-disabled icon="add"></awc-fab>`,
    });
    const spy = jest.fn();
    page.root?.addEventListener('mdClick', spy);
    page.root?.click();
    await page.waitForChanges();
    expect(spy).not.toHaveBeenCalled();
  });

  // ── Events ──────────────────────────────────────────────────
  it('emits mdClick on click', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    const spy = jest.fn();
    page.root?.addEventListener('mdClick', spy);
    page.root?.click();
    await page.waitForChanges();
    expect(spy).toHaveBeenCalled();
  });

  it('emits mdClick on Enter key', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    const spy = jest.fn();
    page.root?.addEventListener('mdClick', spy);
    page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await page.waitForChanges();
    expect(spy).toHaveBeenCalled();
  });

  it('emits mdClick on Space key', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    const spy = jest.fn();
    page.root?.addEventListener('mdClick', spy);
    page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    await page.waitForChanges();
    expect(spy).toHaveBeenCalled();
  });

  it('does not emit mdClick on Enter when disabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" disabled></awc-fab>`,
    });
    const spy = jest.fn();
    page.root?.addEventListener('mdClick', spy);
    page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await page.waitForChanges();
    expect(spy).not.toHaveBeenCalled();
  });

  it('does not emit mdClick on Enter when soft-disabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" soft-disabled></awc-fab>`,
    });
    const spy = jest.fn();
    page.root?.addEventListener('mdClick', spy);
    page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await page.waitForChanges();
    expect(spy).not.toHaveBeenCalled();
  });

  it('ignores non-Enter/Space keys', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    const spy = jest.fn();
    page.root?.addEventListener('mdClick', spy);
    page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    await page.waitForChanges();
    expect(spy).not.toHaveBeenCalled();
  });

  // ── Accessibility ───────────────────────────────────────────
  it('has role="button"', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    expect(page.root?.getAttribute('role')).toBe('button');
  });

  it('has tabindex 0 when enabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    expect(page.root?.getAttribute('tabindex')).toBe('0');
  });

  it('has aria-disabled false when enabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    expect(page.root?.getAttribute('aria-disabled')).toBe('false');
  });

  // ── CSS Parts ───────────────────────────────────────────────
  it('exposes state-layer part', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    const stateLayer = page.root?.shadowRoot?.querySelector('[part="state-layer"]');
    expect(stateLayer).toBeTruthy();
  });

  it('exposes icon part', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    const icon = page.root?.shadowRoot?.querySelector('[part="icon"]');
    expect(icon).toBeTruthy();
  });

  it('exposes label part when extended', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" label="Create"></awc-fab>`,
    });
    const label = page.root?.shadowRoot?.querySelector('[part="label"]');
    expect(label).toBeTruthy();
  });

  // ── Ripple ──────────────────────────────────────────────────
  it('renders awc-ripple by default', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    const ripple = page.root?.shadowRoot?.querySelector('awc-ripple');
    expect(ripple).toBeTruthy();
  });

  it('does not render awc-ripple when ripple=false', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" ripple="false"></awc-fab>`,
    });
    const ripple = page.root?.shadowRoot?.querySelector('awc-ripple');
    expect(ripple).toBeNull();
  });

  // ── Accessibility (extended) ──────────────────────────────
  it('passes through aria-label attribute', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" aria-label="Create new item"></awc-fab>`,
    });
    expect(page.root?.getAttribute('aria-label')).toBe('Create new item');
  });

  it('state-layer has aria-hidden', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    const stateLayer = page.root?.shadowRoot?.querySelector('.md-fab__state-layer');
    expect(stateLayer?.getAttribute('aria-hidden')).toBe('true');
  });

  it('awc-ripple is disabled when host is soft-disabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" soft-disabled></awc-fab>`,
    });
    const ripple = page.root?.shadowRoot?.querySelector('awc-ripple');
    expect(ripple?.getAttribute('disabled')).not.toBeNull();
  });

  it('awc-ripple is disabled when host is disabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" disabled></awc-fab>`,
    });
    const ripple = page.root?.shadowRoot?.querySelector('awc-ripple');
    expect(ripple?.getAttribute('disabled')).not.toBeNull();
  });

  it('icon has material-symbols-outlined class', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    const icon = page.root?.shadowRoot?.querySelector('.md-fab__icon');
    expect(icon?.classList.contains('material-symbols-outlined')).toBe(true);
  });

  // ── WCAG 2.1 AA ──────────────────────────────────────────────

  // 1.1.1 — Extended FAB auto-sets aria-label from label prop
  it('WCAG 1.1.1: extended FAB auto-sets aria-label from label prop', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" label="Create"></awc-fab>`,
    });
    expect(page.root?.getAttribute('aria-label')).toBe('Create');
  });

  // 1.1.1 — Consumer-provided aria-label takes precedence
  it('WCAG 1.1.1: explicit aria-label is preserved on extended FAB', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" label="Create" aria-label="Add new item"></awc-fab>`,
    });
    expect(page.root?.getAttribute('aria-label')).toBe('Add new item');
  });

  // 1.1.1 — aria-labelledby prevents auto aria-label
  it('WCAG 1.1.1: aria-labelledby prevents auto aria-label', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" label="Create" aria-labelledby="external-label"></awc-fab>`,
    });
    expect(page.root?.hasAttribute('aria-labelledby')).toBe(true);
    const ariaLabel = page.root?.getAttribute('aria-label');
    expect(ariaLabel == null || ariaLabel === '').toBeTruthy();
  });

  // 1.1.1 — Icon element is aria-hidden (decorative)
  it('WCAG 1.1.1: icon element has aria-hidden="true"', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    const icon = page.root?.shadowRoot?.querySelector('.md-fab__icon');
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
  });

  // 1.1.1 — Dev warning for missing accessible name
  it('WCAG 1.1.1: warns when icon-only FAB has no accessible name', async () => {
    warnSpy.mockClear();
    await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('WCAG 1.1.1'),
      expect.anything(),
    );
  });

  // 1.1.1 — No warning when aria-label is provided
  it('WCAG 1.1.1: no warning when aria-label is present', async () => {
    warnSpy.mockClear();
    await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" aria-label="Add"></awc-fab>`,
    });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  // 1.1.1 — No warning when label is provided (extended)
  it('WCAG 1.1.1: no warning for extended FAB with label', async () => {
    warnSpy.mockClear();
    await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" label="Create"></awc-fab>`,
    });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  // 4.1.2 — aria-disabled reflects disabled state
  it('WCAG 4.1.2: aria-disabled="false" when enabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add"></awc-fab>`,
    });
    expect(page.root?.getAttribute('aria-disabled')).toBe('false');
  });

  it('WCAG 4.1.2: aria-disabled="true" when disabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" disabled></awc-fab>`,
    });
    expect(page.root?.getAttribute('aria-disabled')).toBe('true');
  });

  it('WCAG 4.1.2: aria-disabled="true" when soft-disabled', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" soft-disabled></awc-fab>`,
    });
    expect(page.root?.getAttribute('aria-disabled')).toBe('true');
  });

  // 2.1.1 — Keyboard: disabled removes from tab order, soft-disabled keeps it
  it('WCAG 2.1.1: disabled FAB has tabindex=-1', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" disabled></awc-fab>`,
    });
    expect(page.root?.getAttribute('tabindex')).toBe('-1');
  });

  it('WCAG 2.1.1: soft-disabled FAB keeps tabindex=0', async () => {
    const page = await newSpecPage({
      components: [MdFab],
      html: `<awc-fab icon="add" soft-disabled></awc-fab>`,
    });
    expect(page.root?.getAttribute('tabindex')).toBe('0');
  });
});


describe('awc-fab SSR accessible-name ownership', () => {
  let server: boolean;
  let warn: jest.SpyInstance;
  beforeEach(() => { server = Build.isServer; warn = jest.spyOn(console, 'warn').mockImplementation(() => {}); });
  afterEach(() => { Build.isServer = server; warn.mockRestore(); });

  async function adopt(attributes: string) {
    Build.isServer = true;
    const ssr = await newSpecPage({ components: [MdFab], hydrateServerSide: true,
      html: `<awc-fab icon="add" label="Quick actions" extended="false" ${attributes}></awc-fab>` });
    const html = ssr.body.innerHTML;
    expect(ssr.root!.getAttribute('role')).toBe('button');
    Build.isServer = false;
    const client = await newSpecPage({ components: [MdFab], hydrateClientSide: true, html });
    return { html, client };
  }

  it('adopts the SSR-derived name and follows label changes, including empty reset', async () => {
    const { html, client } = await adopt('');
    expect(html).toContain('aria-label="Quick actions"');
    expect(client.root!.getAttribute('aria-label')).toBe('Quick actions');
    expect(client.root!.hasAttribute('data-md-fab-label')).toBe(false);
    client.root!.label = 'More actions';
    client.root!.lowered = true;
    await client.waitForChanges();
    expect(client.root!.getAttribute('aria-label')).toBe('More actions');
    client.root!.label = '';
    await client.waitForChanges();
    expect(client.root!.hasAttribute('aria-label')).toBe(false);
  });

  it.each(['Quick actions', 'Author name'])('preserves authored aria-label %s across adoption and label changes', async name => {
    const { html, client } = await adopt(`aria-label="${name}"`);
    expect(html).not.toContain('data-md-fab-label=');
    expect(client.root!.getAttribute('aria-label')).toBe(name);
    client.root!.label = 'More actions';
    await client.waitForChanges();
    expect(client.root!.getAttribute('aria-label')).toBe(name);
  });

  it('preserves authored aria-labelledby without creating a competing derived name', async () => {
    const { html, client } = await adopt('aria-labelledby="external-name"');
    expect(html).not.toContain('data-md-fab-label=');
    expect(client.root!.getAttribute('aria-labelledby')).toBe('external-name');
    expect(client.root!.hasAttribute('aria-label')).toBe(false);
    client.root!.label = 'More actions';
    await client.waitForChanges();
    expect(client.root!.hasAttribute('aria-label')).toBe(false);
  });
});
