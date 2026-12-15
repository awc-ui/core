import { newE2EPage } from '@stencil/core/testing';

describe('awc-select clearable trailing layout', () => {
  it('keeps clear + caret adjacent and inside the field', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <awc-select label="Colour" clearable value="blue" style="width:320px">
        <awc-select-option value="red">Red</awc-select-option>
        <awc-select-option value="green">Green</awc-select-option>
        <awc-select-option value="blue">Blue</awc-select-option>
      </awc-select>
    `);
    await page.waitForChanges();

    const rects = await page.evaluate(() => {
      const sel = document.querySelector('awc-select')!;
      const sr = sel.shadowRoot!;
      const trailing = sr.querySelector('.md-select__trailing') as HTMLElement;
      const clear = sr.querySelector('.md-select__clear') as HTMLElement;
      const caret = sr.querySelector('.md-select__caret') as HTMLElement;
      const field = sr.querySelector('awc-text-field')!.shadowRoot!
        .querySelector('.md-text-field__container') as HTMLElement;
      const r = (el: HTMLElement) => { const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, width: b.width }; };
      return { trailing: r(trailing), clear: r(clear), caret: r(caret), field: r(field) };
    });
    console.log('RECTS', JSON.stringify(rects, null, 2));

    // Cluster must size to content (both icons + gap), not be squashed to 24px.
    expect(rects.trailing.width).toBeGreaterThan(40);
    // Clear sits immediately left of the caret (gap ~2px, allow a little slack).
    const gap = rects.caret.left - rects.clear.right;
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(8);
    // Caret stays inside the field container (not overflowing the right edge).
    expect(rects.caret.right).toBeLessThanOrEqual(rects.field.right + 0.5);
  });

  it('uses awc-icon-button for the clear affordance', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <awc-select label="Colour" clearable value="blue">
        <awc-select-option value="blue">Blue</awc-select-option>
      </awc-select>
    `);
    await page.waitForChanges();
    const tag = await page.evaluate(
      () => document.querySelector('awc-select')!.shadowRoot!
        .querySelector('.md-select__clear')?.tagName.toLowerCase(),
    );
    expect(tag).toBe('awc-icon-button');
  });

  it('clicking clear empties the value without opening the menu', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <awc-select label="Colour" clearable value="blue">
        <awc-select-option value="red">Red</awc-select-option>
        <awc-select-option value="blue">Blue</awc-select-option>
      </awc-select>
    `);
    await page.waitForChanges();
    const change = await page.spyOnEvent('mdChange');
    const open = await page.spyOnEvent('mdOpen');

    const clear = await page.find('awc-select >>> .md-select__clear');
    await clear.click();
    await page.waitForChanges();

    expect(await (await page.find('awc-select')).getProperty('value')).toBe('');
    expect(change).toHaveReceivedEventDetail('');
    expect(open).not.toHaveReceivedEvent();
  });
});
