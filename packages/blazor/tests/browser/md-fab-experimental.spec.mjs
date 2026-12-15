import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

scenario('Experimental MdFab delivers Server commands and preserves its host through updates', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await gateBlazor(page);
    await page.goto('/md-fab-experimental');
    await page.waitForFunction(() => typeof window.awcStartBlazor === 'function');
    const fabRegion = page.getByTestId('fab-control');
    const host = fabRegion.locator('awc-fab');
    const shell = fabRegion.locator('awc-shell');
    const fab = fabRegion.getByRole('button', { name: 'Create', exact: true });
    const commands = page.getByTestId('commands');
    const completed = page.getByTestId('completed-commands');
    const control = name => page.getByRole('button', { name, exact: true });

    await expect(fabRegion).toHaveCount(0);
    await page.evaluate(() => window.awcStartBlazor());
    await expect(page.getByTestId('runtime')).toHaveText('Server', { timeout: 120_000 });
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 120_000 });
    await expect(fab).toBeVisible();

    const original = await host.elementHandle();
    const id = await shell.getAttribute('data-awc-id');
    expect(id).toMatch(/^[a-f0-9]{32}$/);
    await original.evaluate(element => {
      const probe = { pointerHits: 0, activations: [] };
      element.addEventListener('click', event => { if (event.isTrusted) probe.pointerHits++; });
      element.addEventListener('mdClick', event => probe.activations.push(event));
      window.fabProbe = probe;
    });
    const readProbe = () => page.evaluate(() => ({
      pointerHits: window.fabProbe.pointerHits,
      activations: window.fabProbe.activations.map(event => event.defaultPrevented),
    }));

    async function pointerClick(count = 1) {
      const rect = await host.boundingBox();
      expect(rect).not.toBeNull();
      for (let index = 0; index < count; index++) {
        await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
      }
    }

    await pointerClick();
    await expect(commands).toHaveText('1');
    await fab.press('Enter');
    await expect(commands).toHaveText('2');
    await fab.press('Space');
    await expect(commands).toHaveText('3');
    await pointerClick(20);
    await expect(commands).toHaveText('23');
    await expect(completed).toHaveText('0');
    await control('Release commands').click();
    await expect(completed).toHaveText('23');
    const activated = await readProbe();
    expect(activated).toEqual({ pointerHits: 21, activations: Array(23).fill(false) });

    await control('Toggle disabled').click();
    await expect(host).toHaveAttribute('aria-disabled', 'true');
    await expect(host).toHaveAttribute('tabindex', '-1');
    await pointerClick();
    expect(await readProbe()).toEqual(activated);
    await control('Toggle disabled').click();
    await expect(host).toHaveAttribute('aria-disabled', 'false');

    await control('Toggle soft disabled').click();
    await expect(host).toHaveAttribute('aria-disabled', 'true');
    await expect(host).toHaveAttribute('tabindex', '0');
    await host.focus();
    await expect(host).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await pointerClick();
    expect(await readProbe()).toEqual({ pointerHits: 22, activations: activated.activations });
    await control('Toggle soft disabled').click();
    await expect(host).toHaveAttribute('aria-disabled', 'false');

    await control('Toggle cancellation').click();
    await expect(host).toHaveAttribute('data-cancel', 'true');
    await pointerClick();
    await fab.press('Enter');
    expect(await readProbe()).toEqual({ pointerHits: 23, activations: [...activated.activations, true, true] });
    await expect(commands).toHaveText('23');
    await control('Toggle cancellation').click();
    await expect(host).toHaveAttribute('data-cancel', 'false');
    await pointerClick();
    await expect(commands).toHaveText('24');
    await expect(completed).toHaveText('24');

    const extension = () => host.evaluate(element => element.extended === undefined ? 'unset' : element.extended);
    const label = host.locator('[part="label"]');
    await expect.poll(extension).toBe('unset');
    await expect(host).toHaveClass(/\bmd-fab--extended\b/);
    await control('Extend').click();
    await expect.poll(extension).toBe(true);
    await control('Collapse').click();
    await expect.poll(extension).toBe(false);
    await expect(label).toHaveAttribute('aria-hidden', 'true');
    await expect(fab).toBeVisible();
    await control('Use automatic extension').click();
    await expect.poll(extension).toBe('unset');
    await expect(host).toHaveClass(/\bmd-fab--extended\b/);
    await expect(label).not.toHaveAttribute('aria-hidden', 'true');
    await expect(host).toHaveClass(/\blab-fab\b/);
    await expect(host).toHaveCSS('--lab-fab-marker', '1');
    await expect(shell).toHaveAttribute('data-awc-id', id);
    expect(await host.evaluate((current, initial) => current === initial, original)).toBe(true);

    await control('Remove FAB').click();
    await expect(shell).toHaveCount(0);
    await expect.poll(() => page.evaluate(controlId =>
      window[Symbol.for('awc.blazor.ownership')].controlIds().includes(controlId), id)).toBe(false);
    expect(await original.evaluate(element => element.isConnected)).toBe(false);

    await control('Restore FAB').click();
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(shell).not.toHaveAttribute('data-awc-id', id);
    await pointerClick();
    await expect(commands).toHaveText('25');
    await expect(completed).toHaveText('25');
    await original.dispose();
  } finally {
    await context.close();
  }
});
