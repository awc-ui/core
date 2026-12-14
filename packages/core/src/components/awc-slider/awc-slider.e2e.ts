import { newE2EPage } from '@stencil/core/testing';

describe('awc-slider e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-slider></awc-slider>');
    const el = await page.find('awc-slider');
    expect(el).toBeTruthy();
  });

  /* ── Form association ────────────────────────────────────
     setFormValue is a no-op under the spec-test ElementInternals mock, so the
     whole contract has to be proven in a real browser. */

  it('submits its value under `name`, like a native range input', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <form id="f"><awc-slider name="volume" value="60"></awc-slider></form>
    `);
    await page.waitForChanges();
    const entries = await page.evaluate(() =>
      [...new FormData(document.getElementById('f') as HTMLFormElement).entries()],
    );
    expect(entries).toEqual([['volume', '60']]);
  });

  it('tracks the value as it changes', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <form id="f"><awc-slider name="volume" value="60"></awc-slider></form>
    `);
    await page.waitForChanges();
    const el = await page.find('awc-slider');
    el.setProperty('value', 25);
    await page.waitForChanges();
    const entries = await page.evaluate(() =>
      [...new FormData(document.getElementById('f') as HTMLFormElement).entries()],
    );
    expect(entries).toEqual([['volume', '25']]);
  });

  it('submits nothing without a name', async () => {
    const page = await newE2EPage();
    await page.setContent('<form id="f"><awc-slider value="60"></awc-slider></form>');
    await page.waitForChanges();
    const entries = await page.evaluate(() =>
      [...new FormData(document.getElementById('f') as HTMLFormElement).entries()],
    );
    expect(entries).toEqual([]);
  });

  it('submits both ends of a range — under one name, or two', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <form id="f">
        <awc-slider range name="price" value-start="20" value-end="80"></awc-slider>
        <awc-slider range name="d" name-start="from" name-end="to"
                   value-start="5" value-end="9"></awc-slider>
      </form>
    `);
    await page.waitForChanges();
    const entries = await page.evaluate(() =>
      [...new FormData(document.getElementById('f') as HTMLFormElement).entries()],
    );
    expect(entries).toEqual([
      ['price', '20'],
      ['price', '80'],
      ['from', '5'],
      ['to', '9'],
    ]);
  });

  it('is skipped by the form while disabled', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <form id="f"><awc-slider name="volume" value="60" disabled></awc-slider></form>
    `);
    await page.waitForChanges();
    const entries = await page.evaluate(() =>
      [...new FormData(document.getElementById('f') as HTMLFormElement).entries()],
    );
    expect(entries).toEqual([]);
  });

  it('returns to its authored value on form reset', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <form id="f"><awc-slider name="volume" value="60"></awc-slider></form>
    `);
    await page.waitForChanges();
    const el = await page.find('awc-slider');
    el.setProperty('value', 10);
    await page.waitForChanges();

    await page.evaluate(() => (document.getElementById('f') as HTMLFormElement).reset());
    await page.waitForChanges();

    expect(await el.getProperty('value')).toBe(60);
    const entries = await page.evaluate(() =>
      [...new FormData(document.getElementById('f') as HTMLFormElement).entries()],
    );
    expect(entries).toEqual([['volume', '60']]);
  });
  it.each(['horizontal', 'vertical'])('keeps the managed %s thumb local and cancels a stale drag on reset', async orientation => {
    const page = await newE2EPage();
    await page.setContent(`
      <form><awc-slider style="width: 240px" name="volume" max="9" step="2"
                      orientation="${orientation}"></awc-slider></form>
    `);
    const host = await page.find('awc-slider');
    host.setProperty('awcManagedValue', { value: null });
    await page.waitForChanges();
    const changes = await host.spyOnEvent('mdChange');
    const inputs = await host.spyOnEvent('mdInput');
    const state = () => page.evaluate(() => {
      const host = document.querySelector('awc-slider')!;
      const input = host.shadowRoot!.querySelector('input')!;
      return {
        value: input.valueAsNumber,
        submitted: new FormData(host.closest('form')!).get('volume'),
        focused: host.shadowRoot!.activeElement === input,
      };
    });

    expect(await state()).toEqual({ value: 4, submitted: null, focused: false });
    const rail = await page.evaluate(() => {
      const box = document.querySelector('awc-slider')!.shadowRoot!.querySelector('.md-slider__rail')!.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, height: box.height };
    });
    const move = (fraction: number) => orientation === 'horizontal'
      ? page.mouse.move(rail.x + rail.width * fraction, rail.y + rail.height / 2)
      : page.mouse.move(rail.x + rail.width / 2, rail.y + rail.height * (1 - fraction));

    await move(0.2);
    await page.mouse.down();
    await move(0.85);
    await page.waitForChanges();
    expect((await state()).value).toBe(8);
    expect(inputs.events.length).toBeGreaterThan(0);
    expect(changes).not.toHaveReceivedEvent();
    expect((await state()).submitted).toBeNull();

    host.setProperty('awcManagedValue', { value: 2 });
    await page.waitForChanges();
    await move(0.95);
    await page.mouse.up();
    await page.waitForChanges();
    expect(await state()).toEqual({ value: 2, submitted: '2', focused: true });
    expect(changes).not.toHaveReceivedEvent();

    await page.keyboard.press('ArrowUp');
    await page.waitForChanges();
    expect(changes.events.map(event => event.detail)).toEqual([{ value: 4 }]);
    expect(await state()).toEqual({ value: 4, submitted: '4', focused: true });

    await move(0.15);
    await page.mouse.down();
    await move(0.85);
    await page.mouse.up();
    await page.waitForChanges();
    expect(changes.events.map(event => event.detail)).toEqual([{ value: 4 }, { value: 8 }]);
    expect(await state()).toEqual({ value: 8, submitted: '8', focused: true });

    const lifecycle = await host.spyOnEvent('awc-form-lifecycle');
    await page.evaluate(() => document.querySelector('form')!.reset());
    await page.waitForChanges();
    expect(lifecycle.events.map(event => event.detail)).toEqual([{ source: 'formReset', value: 8 }]);
    expect(changes.events).toHaveLength(2);
  });

  it('skips a fieldset-disabled managed thumb and cancels capture when the fieldset becomes disabled', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <form>
        <button id="before" type="button">Before</button>
        <fieldset disabled>
          <awc-slider style="width: 240px" name="volume"></awc-slider>
        </fieldset>
        <button id="after" type="button">After</button>
      </form>
    `);
    const host = await page.find('awc-slider');
    host.setProperty('awcManagedValue', { value: 25 });
    await page.waitForChanges();
    const changes = await host.spyOnEvent('mdChange');
    const setFieldsetDisabled = (disabled: boolean) => page.evaluate((disabled) => {
      document.querySelector('fieldset')!.disabled = disabled;
    }, disabled);
    const state = () => page.evaluate(() => {
      const slider = document.querySelector('awc-slider')!;
      const input = slider.shadowRoot!.querySelector('input')!;
      return {
        disabled: input.disabled,
        value: input.valueAsNumber,
        submitted: new FormData(slider.closest('form')!).get('volume'),
      };
    });

    expect(await state()).toEqual({ disabled: true, value: 25, submitted: null });
    await page.focus('#before');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');

    await setFieldsetDisabled(false);
    await page.waitForChanges();
    const rail = await page.evaluate(() => {
      const rail = document.querySelector('awc-slider')!.shadowRoot!.querySelector('.md-slider__rail')!;
      const { x, y, width, height } = rail.getBoundingClientRect();
      return { x, y, width, height };
    });
    const move = (fraction: number) => page.mouse.move(rail.x + rail.width * fraction, rail.y + rail.height / 2);
    await move(0.25);
    await page.mouse.down();
    try {
      await move(0.8);
      await page.waitForChanges();
      expect(await state()).toEqual({ disabled: false, value: 80, submitted: '25' });

      await setFieldsetDisabled(true);
      await page.waitForChanges();
      expect(await state()).toEqual({ disabled: true, value: 25, submitted: null });
      await move(0.9);
    } finally {
      await page.mouse.up();
    }
    await page.waitForChanges();
    expect(changes).not.toHaveReceivedEvent();

    await setFieldsetDisabled(false);
    await page.waitForChanges();
    await page.focus('#before');
    await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowUp');
    await page.waitForChanges();
    expect(changes.events.map(event => event.detail)).toEqual([{ value: 26 }]);
    expect(await state()).toEqual({ disabled: false, value: 26, submitted: '26' });
  });

});
