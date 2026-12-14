import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { delayServerTransport } from './transport-latency.mjs';

const initial = '#126A7080';
const open = async page => {
  await page.goto('/md-color-picker-experimental');
  const host = page.locator('awc-color-picker');
  await expect(host.locator('[part="preview"]')).toHaveAttribute('aria-label', new RegExp(initial));
  await expect(host.locator('[part="field-hex"] input')).toBeEditable();
  return host;
};

scenario('Experimental MdColorPicker attaches with the selected alpha preset and keeps hex drafts local', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    const host = await open(page);
    const editor = host.locator('[part="field-hex"] input');
    const changes = page.getByTestId('color-changes');
    const model = page.getByTestId('color-model');
    await expect(host.locator('[part="preset"][aria-selected="true"]')).toHaveAttribute('aria-label', initial);
    await expect(changes).toHaveText('0');
    await expect(model).toHaveText(initial);
    expect(await host.evaluate(element => Array.isArray(element.presets))).toBe(true);
    await page.locator('#color-picker-locale').selectOption('ar-SA');
    await expect(host.getByRole('listbox')).toHaveAccessibleName('ألوان جاهزة');
    await editor.fill('#AABBCC');
    await expect(host).toHaveJSProperty('value', '#AABBCC');
    await expect(model).toHaveText(initial);
    await page.getByRole('button', { name: 'Reset to committed color' }).evaluate(button => button.click());
    await expect(editor).toHaveValue(initial);
    await editor.press('Tab');
    await expect(changes).toHaveText('0');
    await editor.fill('#000000');
    await editor.press('Enter');
    await expect(model).toHaveText('#000000');
    await expect(changes).toHaveText('1');
    await page.getByRole('button', { name: 'Change presets' }).click();
    await expect(host.locator('[part="preset"][aria-selected="true"]')).toHaveAttribute('aria-label', '#000000');
  } finally { await page.close(); }
});

scenario('Experimental MdColorPicker lets reset retire a real drag and flushes the next commit before submit', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let transport;
  try {
    transport = await delayServerTransport(page);
    const host = await open(page);
    const changes = page.getByTestId('color-changes');
    const model = page.getByTestId('color-model');
    const plate = host.locator('[part="plate"]');
    const box = await plate.boundingBox();
    expect(box).toBeTruthy();
    await page.mouse.move(box.x + box.width - 6, box.y + box.height - 6);
    await page.mouse.down();
    await expect(host).not.toHaveJSProperty('value', initial);
    await expect(model).toHaveText(initial);
    await page.getByRole('button', { name: 'Reset to committed color' }).evaluate(button => button.click());
    await expect(host).toHaveJSProperty('value', initial);
    await page.mouse.move(box.x + 5, box.y + 5);
    await page.mouse.up();
    await expect(changes).toHaveText('0');
    await expect(host).toHaveJSProperty('value', initial);

    const before = transport.measure();
    await host.locator('[part="preset"][aria-label="#FF3300"]').evaluate(button => {
      button.click();
      button.getRootNode().host.closest('form').requestSubmit();
    });
    await expect(page.getByTestId('color-saved')).toHaveText('#FF3300');
    await expect(changes).toHaveText('1');
    transport.assertUsed(before);
    const formBehavior = await host.evaluate(element => {
      const form = element.closest('form');
      element.setAttribute('name', 'accent');
      const included = new FormData(form).has('accent');
      form.reset();
      return { included, value: element.value };
    });
    expect(formBehavior).toEqual({ included: false, value: '#FF3300' });
    await expect(model).toHaveText('#FF3300');
  } finally {
    transport?.stop();
    await page.close();
  }
});

scenario('Experimental MdColorPicker recovers from a failed Core module', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const entry = /\/core\/components\/awc-color-picker(?:[.][^/.]+)?[.]js$/;
  try {
    await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto('/md-color-picker-experimental', { waitUntil: 'domcontentloaded' });
    const wrapper = page.locator('awc-shell[data-awc-kind="awc-color-picker"]');
    const failure = wrapper.locator('[data-awc-startup-failure]');
    await expect(failure).toBeVisible({ timeout: 30_000 });
    await page.unroute(entry);
    await failure.getByRole('button', { name: 'Retry' }).click();
    await expect(failure).toHaveCount(0);
    await expect(wrapper).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
    await expect(wrapper.locator('awc-color-picker')).toHaveJSProperty('value', "#126A7080");
  } finally { await page.close(); }
});
