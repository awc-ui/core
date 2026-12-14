import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

async function openLab(page) {
  await page.goto('/md-chip-experimental');
  await expect(page.getByTestId('runtime')).toHaveText('Server', { timeout: 120_000 });
  await expect(page.locator('awc-shell[data-awc-kind="awc-chip"][data-awc-ready~="attached"]'))
    .toHaveCount(4, { timeout: 120_000 });
}

scenario('Experimental MdChip keeps keyed recipients until Razor approves removal', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await openLab(page);
    const recipients = page.getByRole('region', { name: 'Recipients' });
    const ada = recipients.getByRole('group', { name: 'Ada', exact: true });
    const removeAda = ada.getByRole('button', { name: 'Remove Ada', exact: true });
    const graceRemove = recipients.getByRole('button', { name: 'Remove Grace', exact: true });
    await expect(graceRemove).toHaveAttribute('aria-disabled', 'true');
    await expect(graceRemove).toHaveJSProperty('disabled', false);
    await removeAda.focus();
    await page.keyboard.press('Tab');
    await expect(graceRemove).toBeFocused();
    await graceRemove.press('Enter');
    await expect(page.getByTestId('pending-removal')).toHaveText('None');

    const original = await ada.elementHandle();

    const observed = await ada.evaluateHandle(element => {
      const events = [];
      element.addEventListener('mdRemove', event => events.push(event), { once: true });
      return events;
    });
    await removeAda.click();
    await expect(page.getByTestId('pending-removal')).toHaveText('Ada');
    await expect(ada).toBeVisible();
    expect(await observed.evaluate(events => events.map(event => event.defaultPrevented))).toEqual([true]);
    await observed.dispose();
    expect(await original.evaluate(element => element.isConnected)).toBe(true);
    await recipients.getByRole('button', { name: 'Decline removal' }).click();
    await expect(page.getByTestId('pending-removal')).toHaveText('None');
    await recipients.getByRole('button', { name: 'Reverse recipients' }).click();
    await expect(page.getByTestId('recipients')).toHaveText('Grace, Ada');
    expect(await ada.evaluate((element, previous) => element === previous, original)).toBe(true);

    await removeAda.press('Enter');
    await expect(page.getByTestId('pending-removal')).toHaveText('Ada');
    await expect(page.getByTestId('commands')).toHaveText('request Ada, request Ada');
    await recipients.getByRole('button', { name: 'Approve removal' }).click();
    await expect(ada).toHaveCount(0);
    await expect(recipients.locator('awc-chip')).toHaveCount(1);
    await expect(page.getByTestId('recipients')).toHaveText('Grace');
    await expect(recipients.getByRole('button', { name: 'Reverse recipients' })).toBeFocused();
    expect(await original.evaluate(element => element.isConnected)).toBe(false);
    await original.dispose();
  } finally {
    await context.close();
  }
});

scenario('Experimental MdChip synchronizes accessible labels, nullable removal, and ordered selection', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await openLab(page);
    const filter = page.getByRole('button', { name: 'Archived', exact: true });
    await expect(filter).toHaveAttribute('aria-pressed', 'false');
    await expect(filter.locator('[part="outline"]')).toHaveCSS('border-top-color', 'rgb(134, 35, 91)');
    await filter.press('Space');
    await expect(filter).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('commands')).toHaveText('activate filter, click filter');
    await filter.press('Enter');
    await expect(filter).toHaveAttribute('aria-pressed', 'false');
    const accepted = 'activate filter, click filter, deactivate filter, click filter';
    await expect(page.getByTestId('commands')).toHaveText(accepted);
    await filter.click();
    await expect(filter).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Clear filter selection' }).click();
    await expect(filter).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('commands')).toHaveText(accepted + ', activate filter, click filter');

    const recipients = page.getByRole('region', { name: 'Recipients' });
    await expect(recipients.getByRole('button', { name: 'Remove Ada', exact: true })).toBeVisible();
    await recipients.getByRole('button', { name: 'Rename Ada' }).click();
    const removeAda = recipients.getByRole('button', { name: 'Remove Ada Lovelace' });
    await expect(removeAda).toBeVisible();
    await recipients.getByRole('button', { name: 'Disable Ada removal' }).click();
    await expect(removeAda).toHaveCount(0);
    await recipients.getByRole('button', { name: 'Restore Ada remove default' }).click();
    await expect(removeAda).toBeVisible();

    const primary = recipients.getByRole('button', { name: 'Ada Lovelace', exact: true });
    await expect(primary).toHaveCount(0);
    await recipients.getByRole('button', { name: 'Restore Ada select default' }).click();
    await expect(primary).toBeVisible();
    await expect(primary).toHaveAttribute('aria-pressed', 'false');
    await primary.press('Delete');
    await expect(page.getByTestId('pending-removal')).toHaveText('Ada');
    await expect(page.getByTestId('commands')).toHaveText(accepted + ', activate filter, click filter, request Ada');
    await expect(primary).toBeVisible();
  } finally {
    await context.close();
  }
});

scenario('Experimental MdChip preserves Core toggles while controlled proposals require app acceptance', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await openLab(page);
    const local = page.getByRole('button', { name: 'Pinned', exact: true });
    await local.click();
    await expect(local).toHaveAttribute('aria-pressed', 'true');
    const controlled = page.getByRole('button', { name: 'Archived', exact: true });
    await page.getByRole('button', { name: 'Decline filter proposals' }).click();
    await controlled.press('Enter');
    await controlled.press('Space');
    await expect(page.getByTestId('commands')).toHaveText('activate filter, click filter, activate filter, click filter');
    await expect(controlled).toHaveAttribute('aria-pressed', 'false');
    await expect(local).toHaveAttribute('aria-pressed', 'true');
    await local.click();
    await expect(local).toHaveAttribute('aria-pressed', 'false');
  } finally {
    await context.close();
  }
});

scenario('MdChip lab aligns selected and idle chips at a narrow viewport', engines, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 900 }, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await openLab(page);
    const filters = page.getByRole('region', { name: 'Filters' });
    const pinned = filters.getByRole('button', { name: 'Pinned', exact: true });
    await pinned.click();
    await expect(pinned).toHaveAttribute('aria-pressed', 'true');
    const layout = await filters.evaluate(section => {
      const [first, second] = [...section.querySelectorAll('awc-chip')].map(chip => chip.getBoundingClientRect());
      return {
        aligned: Math.abs(first.top - second.top) < 1,
        separated: second.left - first.right >= 8,
        fits: document.documentElement.scrollWidth === document.documentElement.clientWidth,
      };
    });
    expect(layout).toEqual({ aligned: true, separated: true, fits: true });
  } finally {
    await context.close();
  }
});
