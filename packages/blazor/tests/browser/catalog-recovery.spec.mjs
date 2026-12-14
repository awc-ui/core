import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

// Real private Core SSR plus a failed published component entry. A failed
// catalog asset must not erase the first display or block the Blazor app.
for (const fixture of [
  { path: '/catalog-prerender/md-badge-experimental', tag: 'awc-badge', text: '98',
    pendingPolicy: 'readable',
    action: 'Inbox, 98 unread', model: 'inbox-activations', result: '1' },
  { path: '/catalog-prerender/md-chip-experimental', tag: 'awc-chip', text: 'Archived',
    pendingPolicy: 'inert',
    action: 'Reverse recipients', model: 'recipients', result: 'Grace, Ada' },
]) {
  scenario(`Catalog prerender asset failure preserves ${fixture.tag} and recovers`, engines, async ({ browser }, testInfo) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const entry = url => new RegExp(`/core/components/${fixture.tag}(?:\\.[^/.]+)?\\.js$`).test(url.pathname);
    try {
      await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
      await page.goto(fixture.path, { waitUntil: 'domcontentloaded' });
      const shell = page.locator(`awc-shell[data-awc-kind="${fixture.tag}"]`).first();
      const host = shell.locator(`:scope > ${fixture.tag}`);
      await expect(shell).toHaveAttribute('data-awc-ready', /\bfailed\b/, { timeout: 30_000 });
      await expect(host).toBeVisible();
      await expect(host.getByText(fixture.text, { exact: true })).toBeVisible();
      expect(await host.evaluate(node => Boolean(node.shadowRoot))).toBe(true);
      await expect(host).toHaveJSProperty('inert', fixture.pendingPolicy === 'inert');
      if (fixture.pendingPolicy === 'readable') {
        await expect(host).toHaveAttribute('data-awc-catalog-readable', '');
        await expect(shell.getByRole('status', { name: fixture.text, exact: true })).toBeVisible();
      }
      const alert = shell.getByRole('alert');
      await expect(alert).toBeVisible();
      await expect(alert).toContainText('Could not load');
      await expect(alert).toContainText('may discard unsaved input');
      await page.getByRole('button', { name: fixture.action, exact: true }).click();
      await expect(page.getByTestId(fixture.model)).toHaveText(fixture.result);
      await testInfo.attach('failed-asset-visible-ssr.png', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });

      await page.unroute(entry);
      await alert.getByRole('button', { name: 'Retry', exact: true }).click();
      await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
      await expect(shell.getByRole('alert')).toHaveCount(0);
      await expect(host).not.toHaveAttribute('inert');
      await expect(host.getByText(fixture.text, { exact: true })).toBeVisible();
      if (fixture.tag === 'awc-badge') {
        await page.getByRole('button', { name: 'Add unread', exact: true }).click();
        await expect(host.getByText('99', { exact: true })).toBeVisible();
      } else {
        await host.click();
        await expect(page.getByTestId('commands')).toHaveText('activate filter, click filter');
      }
    } finally {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await context.close();
    }
  });
}
