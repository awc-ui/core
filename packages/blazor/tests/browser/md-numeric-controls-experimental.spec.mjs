import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { delayServerTransport } from './transport-latency.mjs';

const path = '/numeric-controls-experimental';
const number = page => page.getByRole('textbox', { name: 'Target measurement', exact: true });
const slider = page => page.getByRole('slider', { name: 'Volume', exact: true });
const press = (page, name) => page.getByRole('button', { name, exact: true }).click();

const changeLanguageWithoutBlur = (page, locale) =>
  page.getByLabel('Display language').evaluate((select, value) => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, locale);

const readEditorAfterRender = input => input.evaluate(async editor => {
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  return { value: editor.value, start: editor.selectionStart, end: editor.selectionEnd,
    direction: editor.selectionDirection };
});

async function open(page) {
  await page.goto(path);
  await expect(number(page)).toHaveValue('1,5');
  await expect(slider(page)).toHaveAttribute('aria-valuenow', '5');
  await expect(page.getByTestId('volume-model')).toHaveText('none');
}

scenario('Experimental MdNumberField localizes the editor while keeping an invariant numeric model', engines, async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 850 }, reducedMotion: 'reduce' });
  try {
    await open(page);
    const input = number(page);
    for (const [locale, value] of [['de-DE', 2.5], ['cs-CZ', 3.5], ['ar-SA', 4.5]]) {
      const language = page.getByLabel('Display language');
      await language.selectOption(locale);
      await expect(page.locator('awc-number-field')).toHaveJSProperty('locale', locale);
      const formatted = new Intl.NumberFormat(locale, { useGrouping: false }).format(value);
      await input.fill(formatted);
      await input.press('Tab');
      await expect(page.getByTestId('target-model')).toHaveText(String(value));
      await expect(input).toHaveValue(formatted);
    }
    await input.fill('');
    await input.press('Tab');
    await expect(page.getByTestId('target-model')).toHaveText('none');
    await expect(page.getByText('Enter a target measurement.')).toBeVisible();
    await press(page, 'Reset target');
    await expect(page.getByTestId('target-model')).toHaveText('1.5');
    await expect(page.locator('.validation-message')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(402);
  } finally { await page.close(); }
});

scenario('Experimental MdNumberField keeps a selected range across a managed locale change', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await open(page);
    const input = number(page);
    const direction = await input.evaluate(editor => {
      editor.focus();
      editor.setSelectionRange(0, editor.value.length, 'backward');
      return editor.selectionDirection;
    });

    // Change the managed parameter without pulling focus from the editor.
    // Start the selection before formatting writes the replacement text.
    await changeLanguageWithoutBlur(page, 'ar-SA');
    await expect(page.locator('awc-number-field')).toHaveJSProperty('locale', 'ar-SA');
    const beforeTyping = await readEditorAfterRender(input);

    await page.keyboard.insertText('٤٫٥');
    await input.press('Tab');
    await expect(page.getByTestId('target-model')).toHaveText('4.5');
    await expect(input).toHaveValue('٤٫٥');
    expect(beforeTyping).toEqual({ value: '١٫٥', start: 0, end: 3, direction });

    await input.evaluate(editor => {
      editor.focus();
      editor.setSelectionRange(1, 1);
    });
    await changeLanguageWithoutBlur(page, 'de-DE');
    await expect(page.locator('awc-number-field')).toHaveJSProperty('locale', 'de-DE');
    expect(await readEditorAfterRender(input)).toMatchObject({ value: '4,5', start: 1, end: 1 });
  } finally { await page.close(); }
});

scenario('Experimental MdNumberField leaves a composing editor alone across a locale change', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await open(page);
    const input = number(page);
    await input.evaluate(editor => {
      editor.focus();
      const options = { bubbles: true, composed: true, data: '7,' };
      editor.dispatchEvent(new CompositionEvent('compositionstart', options));
      editor.value = '7,';
      editor.dispatchEvent(new InputEvent('input', { ...options, isComposing: true, inputType: 'insertCompositionText' }));
    });
    await changeLanguageWithoutBlur(page, 'ar-SA');
    await expect(page.locator('awc-number-field')).toHaveJSProperty('locale', 'ar-SA');
    expect(await readEditorAfterRender(input)).toMatchObject({ value: '7,' });
    await expect(page.getByTestId('target-model')).toHaveText('1.5');

    await input.evaluate(editor => {
      editor.value = '7,5';
      editor.dispatchEvent(new CompositionEvent('compositionend', { data: '7,5', bubbles: true, composed: true }));
    });
    await input.press('Tab');
    await expect(page.getByTestId('target-model')).toHaveText('7.5');
    await expect(input).toHaveValue('٧٫٥');
  } finally { await page.close(); }
});

scenario('Experimental MdNumberField flushes a focused localized draft before Server submit', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let transport;
  try {
    transport = await delayServerTransport(page);
    await open(page);
    const editor = number(page);
    await editor.fill('7,5');
    await expect(editor).toBeFocused();
    await expect(page.getByTestId('target-model')).toHaveText('1.5');
    const before = transport.measure();
    await editor.evaluate(() => document.querySelector('awc-number-field').closest('form').requestSubmit());
    await expect(page.getByTestId('target-saved')).toHaveText('7.5');
    transport.assertUsed(before);
  } finally {
    transport?.stop();
    await page.close();
  }
});

for (const pendingRender of [false, true]) {
  scenario(`Experimental MdSlider keeps draft motion local and resets a pending gesture${pendingRender ? ' with a pending render' : ''}`, engines, async ({ browser }) => {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    let releaseRender;
    try {
      await open(page);
      const control = slider(page);
      const surface = await page.locator('awc-slider [part="surface"]').first().boundingBox();
      expect(surface).not.toBeNull();
      const y = surface.y + surface.height / 2;
      await page.mouse.move(surface.x + surface.width / 2, y);
      await page.mouse.down();
      if (pendingRender) {
        await page.mouse.move(surface.x + surface.width * 0.65, y);
        await expect(control).toHaveAttribute('aria-valuenow', '6.5');
        // Hold rendering, not native input or model delivery: CI can observe the
        // committed model before Stencil paints the final pointer position.
        releaseRender = await page.evaluateHandle(() => {
          const request = window.requestAnimationFrame;
          const cancel = window.cancelAnimationFrame;
          const pending = new Map();
          let next = -1;
          let released = false;
          window.requestAnimationFrame = callback => { pending.set(next, callback); return next--; };
          window.cancelAnimationFrame = id => { if (!pending.delete(id)) cancel.call(window, id); };
          return () => {
            if (released) return;
            released = true;
            window.requestAnimationFrame = request;
            window.cancelAnimationFrame = cancel;
            const callbacks = [...pending.values()];
            pending.clear();
            for (const callback of callbacks) request.call(window, callback);
          };
        });
      }
      await page.mouse.move(surface.x + surface.width * 0.8, y, { steps: 4 });
      await expect(page.getByTestId('volume-draft')).toHaveText('8');
      await expect(page.getByTestId('volume-model')).toHaveText('none');
      await page.mouse.up();
      // This 0..10 fixture commits 8 at 80%; ARIA may still show an earlier frame.
      await expect(page.getByTestId('volume-model')).toHaveText('8');
      if (pendingRender) {
        await expect(control).toHaveAttribute('aria-valuenow', '6.5');
        await releaseRender.evaluate(release => release());
      }
      await expect(control).toHaveAttribute('aria-valuenow', '8');

      await page.mouse.move(surface.x + surface.width * 0.25, y);
      await page.mouse.down();
      await page.mouse.move(surface.x + surface.width * 0.3, y, { steps: 2 });
      await page.getByRole('button', { name: 'Reset volume' }).evaluate(button => button.click());
      await expect(control).toHaveAttribute('aria-valuenow', '5');
      await expect(page.getByTestId('volume-model')).toHaveText('none');
      await page.mouse.up();
      await expect(control).toHaveAttribute('aria-valuenow', '5');
      await press(page, 'Save measurements');
      await expect(page.getByTestId('volume-saved')).toHaveText('none');
    } finally {
      try {
        if (releaseRender) {
          try {
            await releaseRender.evaluate(release => release());
          } finally {
            await releaseRender.dispose();
          }
        }
      } finally {
        try {
          await page.mouse.up();
        } finally {
          await page.close();
        }
      }
    }
  });
}

scenario('Experimental numeric controls isolate a delayed NumberField and retain its newest locale', engines, async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 850 } });
  const entry = /\/core\/components\/awc-number-field(?:[.][^/.]+)?[.]js$/;
  const release = Promise.withResolvers();
  try {
    await page.addInitScript(() => {
      const sample = () => {
        const host = document.querySelector('awc-number-field');
        const field = host?.shadowRoot?.querySelector('awc-text-field');
        const input = field?.shadowRoot?.querySelector('input');
        if (!input || host.inert || getComputedStyle(input).visibility !== 'visible' ||
            !input.getBoundingClientRect().width) {
          requestAnimationFrame(sample);
          return;
        }
        window.firstNumericFrame = input.value;
      };
      requestAnimationFrame(sample);
    });
    await page.route(entry, async route => {
      await release.promise;
      await route.continue();
    });
    const requested = page.waitForRequest(entry, { timeout: 15_000 });
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await requested;
    const formatted = new Intl.NumberFormat('ar-SA', { useGrouping: false }).format(1.5);
    await expect(slider(page)).toHaveAttribute('aria-valuenow', '5');
    await expect(number(page)).toHaveCount(0);
    await page.getByLabel('Display language').selectOption('ar-SA');
    release.resolve();
    await expect(number(page)).toHaveValue(formatted);
    await expect.poll(() => page.evaluate(() => window.firstNumericFrame)).toBe(formatted);
    await expect(page.getByTestId('target-model')).toHaveText('1.5');
  } finally {
    release.resolve();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  }
});

scenario('Experimental MdSlider aligns a changed step and restores native form data after rejection', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await open(page);
    const volume = slider(page);
    const formData = key => page.locator('awc-slider').first().evaluate(
      (host, name) => new FormData(host.closest('form')).get(name), key);
    await press(page, 'Use step of three');
    await expect(volume).toHaveAttribute('aria-valuenow', '6');
    await expect(page.getByTestId('volume-model')).toHaveText('none');
    expect(await formData('volume')).toBeNull();
    await press(page, 'Use step of three');
    await expect(volume).toHaveAttribute('aria-valuenow', '5');
    await volume.press('ArrowRight');
    await expect(page.getByTestId('volume-model')).toHaveText('5.5');
    await press(page, 'Use step of three');
    await expect(volume).toHaveAttribute('aria-valuenow', '6');
    await expect(page.getByTestId('volume-model')).toHaveText('6');
    expect(await formData('volume')).toBe('6');

    const whole = page.getByRole('slider', { name: 'Whole volume' });
    await whole.press('ArrowRight');
    await expect(page.locator('.validation-message')).toBeVisible();
    await expect(whole).toHaveAttribute('aria-valuenow', '2');
    expect(await formData('whole')).toBe('2');
  } finally { await page.close(); }
});

scenario('Experimental MdSlider stops a captured drag when its fieldset becomes disabled', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await open(page);
    const control = slider(page);
    const surface = await page.locator('awc-slider [part="surface"]').first().boundingBox();
    expect(surface).not.toBeNull();
    const y = surface.y + surface.height / 2;
    await page.mouse.move(surface.x + surface.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(surface.x + surface.width * 0.8, y, { steps: 4 });
    await expect(page.getByTestId('volume-draft')).not.toHaveText('none');
    await page.getByTestId('volume-fieldset').evaluate(fieldset => { fieldset.disabled = true; });
    await expect(control).toBeDisabled();
    await expect(control).toHaveAttribute('aria-valuenow', '5');
    await page.mouse.up();
    await expect(page.getByTestId('volume-model')).toHaveText('none');
  } finally {
    await page.mouse.up();
    await page.close();
  }
});

scenario('Experimental MdNumberField rejects unfinished text without losing the previous model', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await open(page);
    const input = number(page);
    await input.fill('-');
    await input.evaluate(() => document.querySelector('awc-number-field').closest('form').requestSubmit());
    await expect(input).toHaveValue('-');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByTestId('target-model')).toHaveText('1.5');
    await expect(page.getByTestId('target-saved')).toBeEmpty();
    await input.fill('7,5');
    await input.evaluate(() => document.querySelector('awc-number-field').closest('form').requestSubmit());
    await expect(page.getByTestId('target-saved')).toHaveText('7.5');
  } finally { await page.close(); }
});

scenario('Experimental MdNumberField resets a same-value composition and accepts the next edit', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await open(page);
    const input = number(page);
    await input.focus();
    await input.evaluate(editor => {
      const options = { bubbles: true, composed: true, data: '9' };
      editor.dispatchEvent(new CompositionEvent('compositionstart', options));
      editor.value = '9';
      editor.dispatchEvent(new InputEvent('input', { ...options, isComposing: true, inputType: 'insertCompositionText' }));
    });
    await expect(input).toHaveValue('9');
    await page.getByRole('button', { name: 'Reset target', exact: true }).evaluate(button => button.click());
    await expect(input).toHaveValue('1,5');
    await expect(input).toBeFocused();
    await input.evaluate(editor => {
      editor.value = '9';
      editor.dispatchEvent(new CompositionEvent('compositionend', { data: '9', bubbles: true, composed: true }));
      document.querySelector('awc-number-field').closest('form').requestSubmit();
    });
    await expect(input).toHaveValue('1,5');
    await expect(page.getByTestId('target-saved')).toHaveText('1.5');
    await input.fill('7,5');
    await input.press('Enter');
    await expect(page.getByTestId('target-model')).toHaveText('7.5');
  } finally { await page.close(); }
});
