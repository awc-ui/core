import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { observeControlChannel } from './transport-latency.mjs';

const path = '/md-date-picker-experimental';
const editor = page => page.getByRole('textbox', { name: 'Appointment date' });
const model = page => page.getByTestId('date-model');
const saved = page => page.getByTestId('date-saved');
const shell = page => page.locator('awc-shell[data-awc-kind="awc-date-picker"]');

async function open(page) {
  await page.goto(path);
  await expect(page.getByTestId('runtime')).toHaveText('Server');
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
  await expect(editor(page)).toHaveValue('28.02.2024');
}

scenario('Experimental MdDatePicker stages calendar selection and commits an invariant leap day', engines, async ({ browser }, testInfo) => {
  const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce', timezoneId: 'Pacific/Kiritimati' });
  try {
    await open(page);
    const openCalendar = page.getByRole('button', { name: 'Open calendar' });
    await openCalendar.click();
    let dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('gridcell', { name: /29.*Februar|Februar.*29/ }).click();
    await expect(model(page)).toHaveText('2024-02-28');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(model(page)).toHaveText('2024-02-28');

    await openCalendar.click();
    dialog = page.getByRole('dialog');
    await dialog.getByRole('gridcell', { name: /29.*Februar|Februar.*29/ }).click();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(editor(page)).toHaveValue('29.02.2024');
    await expect(model(page)).toHaveText('2024-02-29');
    const formDate = () => shell(page).evaluate(host => new FormData(host.closest('form')).get('appointment'));
    await expect.poll(formDate).toBe('2024-02-29');

    await page.getByRole('button', { name: 'Clear date' }).click();
    await expect(editor(page)).toBeEmpty();
    await expect(model(page)).toBeEmpty();
    await expect.poll(formDate).toBeNull();

    // Native required validation runs before the coordinator sees submit.
    await editor(page).fill('29.02.2024');
    await editor(page).evaluate(() => document.querySelector('awc-date-picker').closest('form').requestSubmit());
    await expect(saved(page)).toHaveText('2024-02-29');
  } finally { await page.close(); }
});

scenario('Experimental MdDatePicker flushes a focused localized draft and rejects an invalid date', engines, async ({ browser }, testInfo) => {
  const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
  try {
    const channel = await observeControlChannel(page, 0);
    await open(page);
    const input = editor(page);
    const submit = () => input.evaluate(() => document.querySelector('awc-date-picker').closest('form').requestSubmit());
    await input.fill('31.02.2024');
    await submit();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('[data-awc-submit-retry]')).toBeVisible();
    await expect(saved(page)).toBeEmpty();
    await expect(model(page)).toHaveText('2024-02-28');

    await page.evaluate(() => { window.__awcLatency.holds.set('2024-12-31', null); });
    await input.fill('31.12.2024');
    await submit();
    await expect.poll(async () => (await channel.calls()).some(call => call.message.type === 'submitRequested')).toBe(true);
    const calls = await channel.calls();
    const edit = calls.find(call => call.message.type === 'edit');
    const request = calls.find(call => call.message.type === 'submitRequested');
    expect(edit).toMatchObject({ held: true, message: { value: '2024-12-31' } });
    expect(request.message.after.sequence).toBe(edit.message.sequence);
    await expect(saved(page)).toBeEmpty();
    await page.evaluate(() => { window.__awcLatency.holds.get('2024-12-31')(); });
    await expect(saved(page)).toHaveText('2024-12-31');
    await expect(model(page)).toHaveText('2024-12-31');

    await input.evaluate(() => document.querySelector('awc-date-picker').closest('form').reset());
    await expect(input).toHaveValue('31.12.2024');
    await expect(model(page)).toHaveText('2024-12-31');
  } finally { await page.close(); }
});

scenario('Experimental MdDatePicker recovers from a failed Core module', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const entry = /\/core\/components\/awc-date-picker(?:[.][^/.]+)?[.]js$/;
  try {
    await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto('/md-date-picker-experimental', { waitUntil: 'domcontentloaded' });
    const wrapper = page.locator('awc-shell[data-awc-kind="awc-date-picker"]');
    const failure = wrapper.locator('[data-awc-startup-failure]');
    await expect(failure).toBeVisible({ timeout: 30_000 });
    await page.unroute(entry);
    await failure.getByRole('button', { name: 'Retry' }).click();
    await expect(failure).toHaveCount(0);
    await expect(wrapper).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
    await expect(wrapper.locator('awc-date-picker')).toHaveJSProperty('value', "2024-02-28");
  } finally { await page.close(); }
});
