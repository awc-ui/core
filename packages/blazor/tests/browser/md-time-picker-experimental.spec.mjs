import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { delayServerTransport } from './transport-latency.mjs';

const path = '/md-time-picker-experimental';
const picker = page => page.locator('awc-time-picker');
const trigger = page => picker(page).locator('[part="trigger"] input');
const dialog = page => page.getByRole('dialog');
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function open(page) {
  page.setDefaultTimeout(10_000);
  await page.goto(path);
  await expect(page.getByTestId('runtime')).toHaveText('Server');
  await expect(trigger(page)).toHaveValue('09:05');
  await expect(page.locator('awc-shell[data-awc-kind="awc-time-picker"]')).toHaveAttribute('data-awc-ready', /capture-ready/);
}

function formValue(page) {
  return picker(page).evaluate(host => new FormData(host.closest('form')).get(host.name));
}

async function enterTime(page, hours, minutes) {
  await dialog(page).getByRole('spinbutton', { name: 'Hour', exact: true }).fill(hours);
  const minute = dialog(page).getByRole('spinbutton', { name: 'Minute', exact: true });
  await minute.fill(minutes);
  return minute;
}

scenario('Experimental MdTimePicker commits invariant time on Enter and retains the native form entry', engines, async ({ browser }) => {
  const page = await browser.newPage({ locale: 'ar-SA', timezoneId: 'Pacific/Auckland', reducedMotion: 'reduce' });
  let transport;
  try {
    transport = await delayServerTransport(page);
    await open(page);
    await trigger(page).press('Enter');
    await expect(dialog(page)).toBeVisible();
    const minute = await enterTime(page, '16', '42');
    await expect(page.getByTestId('time-model')).toHaveText('09:05');
    expect(await formValue(page)).toBe('09:05');
    const before = transport.measure();
    await minute.press('Enter');
    await expect(dialog(page)).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();
    expect(await formValue(page)).toBe('16:42');
    await button(page, 'Save appointment').click();
    await expect(page.getByTestId('time-saved')).toHaveText('16:42');
    transport.assertUsed(before);
    await button(page, 'Switch clock format').click();
    await expect(trigger(page)).toHaveValue('4:42 PM');
    await expect(page.getByTestId('time-model')).toHaveText('16:42');
  } finally {
    transport?.stop();
    await page.close();
  }
});

scenario('Experimental MdTimePicker keeps cancellation and native lifecycle changes out of the model', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await open(page);
    const opener = button(page, 'Open time picker');
    await opener.press('Enter');
    await expect(dialog(page)).toBeVisible();
    await enterTime(page, '10', '13');
    await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(page.getByTestId('time-model')).toHaveText('09:05');

    await opener.click();
    await expect(dialog(page)).toBeVisible();
    await button(page, 'Close time picker').evaluate(element => element.click());
    await expect(dialog(page)).toHaveCount(0);

    await trigger(page).press('Enter');
    await enterTime(page, '14', '30');
    await button(page, 'Restore current time').evaluate(element => element.click());
    await expect(dialog(page)).toHaveCount(0);
    await expect(trigger(page)).toHaveValue('09:05');

    await trigger(page).press('Enter');
    await enterTime(page, '11', '15');
    await dialog(page).getByRole('button', { name: 'OK', exact: true }).click();
    await expect(page.getByTestId('time-model')).toHaveText('11:15');
    await button(page, 'Reset native form').click();
    await expect(trigger(page)).toHaveValue('11:15');
    expect(await formValue(page)).toBe('11:15');

    await picker(page).evaluate(host => host.formStateRestoreCallback('03:00', 'restore'));
    await expect(trigger(page)).toHaveValue('11:15');
    await expect(page.getByTestId('time-model')).toHaveText('11:15');
    await button(page, 'Clear appointment').click();
    await expect(page.getByTestId('time-model')).toHaveText('none');
    await expect(trigger(page)).toHaveValue('');
    expect(await formValue(page)).toBe('');
    expect(await picker(page).evaluate(host => host.closest('form').checkValidity())).toBe(false);
  } finally { await page.close(); }
});

scenario('Experimental MdTimePicker recovers from a failed Core module', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const entry = /\/core\/components\/awc-time-picker(?:[.][^/.]+)?[.]js$/;
  try {
    await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto('/md-time-picker-experimental', { waitUntil: 'domcontentloaded' });
    const wrapper = page.locator('awc-shell[data-awc-kind="awc-time-picker"]');
    const failure = wrapper.locator('[data-awc-startup-failure]');
    await expect(failure).toBeVisible({ timeout: 30_000 });
    await page.unroute(entry);
    await failure.getByRole('button', { name: 'Retry' }).click();
    await expect(failure).toHaveCount(0);
    await expect(wrapper).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
    await expect(wrapper.locator('awc-time-picker')).toHaveJSProperty('value', "09:05");
  } finally { await page.close(); }
});
