import { newE2EPage } from '@stencil/core/testing';

/**
 * Cross-component form participation. These controls are form-associated
 * custom elements (ElementInternals.setFormValue) and awc-button drives
 * submit/reset via the associated form. This behaviour can ONLY be verified
 * in a real browser — the spec-test mock for ElementInternals is a no-op,
 * so newSpecPage cannot catch a regression here.
 */
async function captureSubmit(page: any) {
  await page.evaluate(() => {
    const form = document.querySelector('form') as HTMLFormElement;
    (window as any).__fd = null;
    form.addEventListener(
      'submit',
      (e) => {
        e.preventDefault();
        (window as any).__fd = Array.from(new FormData(form).entries());
      },
      { once: true },
    );
  });
}

describe('form participation', () => {
  it('awc-select submits its value when awc-button type=submit is clicked', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <form>
        <awc-select name="colour" label="Colour" value="green">
          <awc-select-option value="red">Red</awc-select-option>
          <awc-select-option value="green">Green</awc-select-option>
          <awc-select-option value="blue">Blue</awc-select-option>
        </awc-select>
        <awc-button type="submit">Submit</awc-button>
      </form>
    `);
    await captureSubmit(page);
    await (await page.find('awc-button')).click();
    await page.waitForChanges();
    expect(await page.evaluate(() => (window as any).__fd)).toEqual([['colour', 'green']]);
  });

  it('awc-multi-select submits each selected value as a repeated pair', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <form>
        <awc-multi-select name="tags" label="Tags">
          <awc-select-option value="a" selected>A</awc-select-option>
          <awc-select-option value="b" selected>B</awc-select-option>
          <awc-select-option value="c">C</awc-select-option>
        </awc-multi-select>
        <awc-button type="submit">Submit</awc-button>
      </form>
    `);
    await captureSubmit(page);
    await (await page.find('awc-button')).click();
    await page.waitForChanges();
    expect(await page.evaluate(() => (window as any).__fd)).toEqual([
      ['tags', 'a'],
      ['tags', 'b'],
    ]);
  });

  it('awc-rating submits its numeric value', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <form>
        <awc-rating name="score" value="4"></awc-rating>
        <awc-button type="submit">Submit</awc-button>
      </form>
    `);
    await captureSubmit(page);
    await (await page.find('awc-button')).click();
    await page.waitForChanges();
    expect(await page.evaluate(() => (window as any).__fd)).toEqual([['score', '4']]);
  });

  it('awc-autocomplete submits its value', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <form>
        <awc-autocomplete name="fruit" label="Fruit" value="apple"></awc-autocomplete>
        <awc-button type="submit">Submit</awc-button>
      </form>
    `);
    await captureSubmit(page);
    await (await page.find('awc-button')).click();
    await page.waitForChanges();
    expect(await page.evaluate(() => (window as any).__fd)).toEqual([['fruit', 'apple']]);
  });

  it('awc-button type=reset restores controls to their initial value', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <form>
        <awc-select name="colour" value="green">
          <awc-select-option value="red">Red</awc-select-option>
          <awc-select-option value="green">Green</awc-select-option>
          <awc-select-option value="blue">Blue</awc-select-option>
        </awc-select>
        <awc-button type="reset">Reset</awc-button>
      </form>
    `);
    // Mutate away from the initial value, then reset.
    const sel = await page.find('awc-select');
    sel.setProperty('value', 'blue');
    await page.waitForChanges();
    expect(await sel.getProperty('value')).toBe('blue');

    await (await page.find('awc-button')).click();
    await page.waitForChanges();
    expect(await sel.getProperty('value')).toBe('green');
  });
});
