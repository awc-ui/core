import { newE2EPage } from '@stencil/core/testing';

describe('awc-color-picker (e2e)', () => {
  it('renders an authored open popover at full opacity and animates show()', async () => {
    const page = await newE2EPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await page.setContent(`
      <awc-color-picker variant="popover" open style="--md-sys-motion-duration-medium2: 10s">
        <button slot="trigger">Pick a color</button>
      </awc-color-picker>
    `);
    const popover = () => page.evaluate(() => {
      const panel = document.querySelector('awc-color-picker')!.shadowRoot!.querySelector('[part="popover"]')!;
      const { opacity, animationName } = getComputedStyle(panel);
      return { opacity, animationName };
    });
    expect(await popover()).toEqual({ opacity: '1', animationName: 'none' });

    await page.evaluate(async () => {
      const picker = document.querySelector('awc-color-picker')!;
      await picker.close();
    });
    await page.waitForChanges();
    await page.evaluate(() => document.querySelector('awc-color-picker')!.show());
    await page.waitForChanges();
    expect((await popover()).animationName).toBe('md-color-picker-pop-in');
  });

  it.each(['ltr', 'rtl'])('fills a responsive settings column with the public width token (%s)', async (direction) => {
    const page = await newE2EPage();
    await page.setViewport({ width: 390, height: 844 });
    await page.setContent(`<div dir="${direction}" style="width:100%;max-width:560px;box-sizing:border-box;padding:16px">
      <awc-color-picker style="--md-color-picker-width:100%" aria-label="Primary color"></awc-color-picker>
      <awc-text-field label="Workspace name" style="display:block;width:100%"></awc-text-field>
    </div>`);
    for (const width of [390, 1024]) {
      await page.setViewport({ width, height: 844 });
      const boxes = await page.evaluate(() => {
        const picker = document.querySelector('awc-color-picker')!;
        const field = document.querySelector('awc-text-field')!;
        const panel = picker.shadowRoot!.querySelector('[part="panel"]')!;
        return { picker: picker.getBoundingClientRect().width, field: field.getBoundingClientRect().width,
          panel: panel.getBoundingClientRect().width, page: document.documentElement.scrollWidth, viewport: innerWidth };
      });
      expect(boxes.picker).toBeCloseTo(boxes.field, 0);
      expect(boxes.panel).toBeCloseTo(boxes.picker, 0);
      expect(boxes.page).toBeLessThanOrEqual(boxes.viewport);
    }
  });

  it('renders inline with the saturation plate', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-color-picker value="#6750A4"></awc-color-picker>');
    const el = await page.find('awc-color-picker');
    expect(el).toHaveClass('hydrated');
    const plate = await page.find('awc-color-picker >>> [part="plate"]');
    expect(plate).not.toBeNull();
    expect(plate.getAttribute('role')).toBe('application');
  });

  it('opens the popover panel on trigger click', async () => {
    const page = await newE2EPage();
    await page.setContent(
      '<awc-color-picker variant="popover" value="#6750A4"><awc-button slot="trigger">Pick</awc-button></awc-color-picker>',
    );
    const trigger = await page.find('awc-color-picker [slot="trigger"]');
    await trigger.click();
    await page.waitForChanges();
    const dialog = await page.find('awc-color-picker >>> [part="popover"]');
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('role')).toBe('dialog');
    const panel = await page.find('awc-color-picker >>> [part="panel"]');
    expect(panel).not.toBeNull();
  });

  it('emits mdChange when a preset is selected', async () => {
    const page = await newE2EPage();
    await page.setContent(
      '<awc-color-picker presets="#FF0000,#00FF00" value="#6750A4"></awc-color-picker>',
    );
    const change = await page.spyOnEvent('mdChange');
    const preset = await page.find('awc-color-picker >>> [part="preset"]');
    await preset.click();
    await page.waitForChanges();
    expect(change).toHaveReceivedEvent();
    const el = await page.find('awc-color-picker');
    expect(el.getAttribute('value')).toBe('#FF0000');
  });

  it('closes the popover on Escape', async () => {
    const page = await newE2EPage();
    await page.setContent(
      '<awc-color-picker variant="popover" open value="#6750A4"></awc-color-picker>',
    );
    let dialog = await page.find('awc-color-picker >>> [part="popover"]');
    expect(dialog).not.toBeNull();
    await page.keyboard.press('Escape');
    await page.waitForChanges();
    dialog = await page.find('awc-color-picker >>> [part="popover"]');
    expect(dialog).toBeNull();
    const el = await page.find('awc-color-picker');
    expect(el.getAttribute('open')).toBeNull();
  });

  it('emits mdOpenChange when toggling the popover', async () => {
    const page = await newE2EPage();
    await page.setContent(
      '<awc-color-picker variant="popover" value="#6750A4"><awc-button slot="trigger">Pick</awc-button></awc-color-picker>',
    );
    const openChange = await page.spyOnEvent('mdOpenChange');
    const trigger = await page.find('awc-color-picker [slot="trigger"]');
    await trigger.click();
    await page.waitForChanges();
    expect(openChange).toHaveReceivedEventDetail({ open: true });
    await trigger.click();
    await page.waitForChanges();
    expect(openChange).toHaveReceivedEventDetail({ open: false });
  });

  it('adjusts hue via keyboard on the slider', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-color-picker value="#FF0000"></awc-color-picker>');
    const hue = await page.find('awc-color-picker >>> [part="hue"]');
    const before = await hue.getProperty('ariaValueNow');
    await hue.press('ArrowRight');
    await page.waitForChanges();
    const after = await hue.getProperty('ariaValueNow');
    expect(after).not.toBe(before);
  });
});
