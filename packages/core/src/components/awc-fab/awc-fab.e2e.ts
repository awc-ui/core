import { newE2EPage } from '@stencil/core/testing';

describe('awc-fab e2e', () => {
  it('renders with M3 Expressive defaults', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-fab icon="add"></awc-fab>');
    const el = await page.find('awc-fab');
    expect(el).not.toBeNull();
    expect(el).toHaveClass('md-fab--primary-container');
    expect(el).toHaveClass('md-fab--standard');
  });

  it('fires mdClick on click', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-fab icon="add"></awc-fab>');
    const el = await page.find('awc-fab');
    const spy = await el.spyOnEvent('mdClick');
    await el.click();
    await page.waitForChanges();
    expect(spy).toHaveReceivedEvent();
  });

  it('fires mdClick on Enter key', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-fab icon="add"></awc-fab>');
    const el = await page.find('awc-fab');
    const spy = await el.spyOnEvent('mdClick');
    await el.press('Enter');
    await page.waitForChanges();
    expect(spy).toHaveReceivedEvent();
  });

  it('fires mdClick on Space key', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-fab icon="add"></awc-fab>');
    const el = await page.find('awc-fab');
    const spy = await el.spyOnEvent('mdClick');
    await el.press(' ');
    await page.waitForChanges();
    expect(spy).toHaveReceivedEvent();
  });

  it('does not fire mdClick when disabled', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-fab icon="add" disabled></awc-fab>');
    const el = await page.find('awc-fab');
    const spy = await el.spyOnEvent('mdClick');
    await el.click();
    await page.waitForChanges();
    expect(spy).not.toHaveReceivedEvent();
  });

  it('renders as extended FAB with label', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-fab icon="add" label="Create"></awc-fab>');
    const el = await page.find('awc-fab');
    expect(el).toHaveClass('md-fab--extended');
    const label = await page.find('awc-fab >>> .md-fab__label');
    expect(label).not.toBeNull();
    expect(label.textContent).toBe('Create');
  });

  for (const authoredName of ['Author actions', 'Quick actions']) {
    it(`captures post-upgrade authored aria-label "${authoredName}" across label updates and removal`, async () => {
      const page = await newE2EPage();
      await page.setContent('<awc-fab icon="add" label="Quick actions" extended="false"></awc-fab>');
      await page.waitForFunction(() => document.querySelector('awc-fab')!.hasAttribute('data-awc-motion-ready'));
      expect(await page.evaluate(() => document.querySelector('awc-fab')!.getAttribute('aria-label'))).toBe('Quick actions');

      await page.evaluate((name: string) => {
        const fab = document.querySelector('awc-fab')!;
        // Both writes happen after upgrade. Even a same-text attribute write is
        // authored; it must not be reclassified as Core's label-derived name.
        fab.setAttribute('aria-label', name);
        fab.label = 'Updated label';
      }, authoredName);
      await page.waitForChanges();
      expect(await page.evaluate(() => {
        const fab = document.querySelector('awc-fab')!;
        return { name: fab.getAttribute('aria-label'), label: fab.shadowRoot!.querySelector('.md-fab__label')!.textContent };
      })).toEqual({ name: authoredName, label: 'Updated label' });

      await page.evaluate(() => { document.querySelector('awc-fab')!.label = 'Latest label'; });
      await page.waitForChanges();
      expect(await page.evaluate(() => document.querySelector('awc-fab')!.getAttribute('aria-label'))).toBe(authoredName);

      await page.evaluate(() => document.querySelector('awc-fab')!.removeAttribute('aria-label'));
      await page.waitForChanges();
      expect(await page.evaluate(() => document.querySelector('awc-fab')!.getAttribute('aria-label'))).toBe('Latest label');
      await page.evaluate(() => { document.querySelector('awc-fab')!.label = 'Derived again'; });
      await page.waitForChanges();
      expect(await page.evaluate(() => document.querySelector('awc-fab')!.getAttribute('aria-label'))).toBe('Derived again');
    });
  }

  it('applies lowered attribute', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-fab icon="add" lowered></awc-fab>');
    const el = await page.find('awc-fab');
    expect(el).toHaveClass('md-fab--lowered');
  });

  it('applies all variant classes', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <awc-fab variant="primary-container" icon="add" id="pc"></awc-fab>
      <awc-fab variant="secondary-container" icon="add" id="sc"></awc-fab>
      <awc-fab variant="tertiary-container" icon="add" id="tc"></awc-fab>
      <awc-fab variant="primary" icon="add" id="p"></awc-fab>
      <awc-fab variant="secondary" icon="add" id="s"></awc-fab>
      <awc-fab variant="tertiary" icon="add" id="t"></awc-fab>
    `);
    expect(await page.find('#pc')).toHaveClass('md-fab--primary-container');
    expect(await page.find('#sc')).toHaveClass('md-fab--secondary-container');
    expect(await page.find('#tc')).toHaveClass('md-fab--tertiary-container');
    expect(await page.find('#p')).toHaveClass('md-fab--primary');
    expect(await page.find('#s')).toHaveClass('md-fab--secondary');
    expect(await page.find('#t')).toHaveClass('md-fab--tertiary');
  });

  it('applies all size classes', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <awc-fab size="standard" icon="add" id="standard"></awc-fab>
      <awc-fab size="medium" icon="add" id="medium"></awc-fab>
      <awc-fab size="large" icon="add" id="large"></awc-fab>
    `);
    expect(await page.find('#standard')).toHaveClass('md-fab--standard');
    expect(await page.find('#medium')).toHaveClass('md-fab--medium');
    expect(await page.find('#large')).toHaveClass('md-fab--large');
  });
});
