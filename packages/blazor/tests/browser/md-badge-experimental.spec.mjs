import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

async function openBadgeLab(page) {
  await page.goto('/md-badge-experimental');
  await expect(page.getByTestId('runtime')).toHaveText('Server', { timeout: 120_000 });
  await expect(page.locator('awc-shell[data-awc-kind="awc-badge"][data-awc-ready~="attached"]'))
    .toHaveCount(2, { timeout: 120_000 });
}

scenario('Experimental MdBadge updates count, threshold, icon, variant and density in place', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await openBadgeLab(page);
    const anchor = page.getByTestId('badge-rectangle');
    const badge = anchor.locator('awc-badge');
    const label = badge.locator('[part="label"]');
    const icon = badge.locator('[part="icon"]');
    const control = name => page.getByRole('button', { name, exact: true });
    const status = name => anchor.getByRole('status', { name, exact: true });
    const original = await badge.elementHandle();

    await expect(label).toHaveText('98');
    await expect(status('98')).toBeVisible();
    await expect(badge).toHaveCSS('height', '16px');
    await control('Add unread').click();
    await expect(label).toHaveText('99');
    await control('Add unread').click();
    await expect(label).toHaveText('99+');
    await expect(status('99+')).toBeVisible();
    await expect(anchor.getByRole('button', { name: 'Inbox, 100 unread' })).toBeVisible();
    await control('Cap at 9').click();
    await expect(label).toHaveText('9+');

    await control('Use text').click();
    await expect(label).toHaveText('READ');
    await expect(anchor.getByRole('button', { name: 'Inbox', exact: true })).toBeVisible();
    await control('Toggle icon').click();
    await expect(icon).toHaveText('warning');
    await expect(icon).toHaveAttribute('aria-hidden', 'true');
    await expect(label).toHaveText('READ');
    await expect(status('READ')).toBeVisible();
    await control('Clear value').click();
    await expect(label).toHaveCount(0);
    await expect(status('warning')).toBeVisible();

    await control('Toggle dot').click();
    await expect(status('notification')).toBeVisible();
    await expect(icon).toHaveCount(0);
    await expect(badge).toHaveCSS('height', '6px');
    await control('Toggle dot').click();
    await expect(icon).toHaveText('warning');
    await control('Toggle density').click();
    await expect(badge).toHaveCSS('height', '13px');

    await control('Toggle icon').click();
    await expect(icon).toHaveCount(0);
    await expect(badge).not.toHaveAttribute('aria-label');
    await control('Toggle visibility').click();
    await expect(badge).toBeHidden();
    await control('Toggle visibility').click();
    await expect(badge).toBeVisible();
    await expect(badge).not.toHaveAttribute('hidden');
    expect(await badge.evaluate((element, previous) => element === previous, original)).toBe(true);
    await original.dispose();
  } finally {
    await context.close();
  }
});

scenario('Experimental MdBadge anchors to rectangles and circles and leaves the target interactive', engines, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 900 }, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await openBadgeLab(page);
    const rect = page.getByTestId('badge-rectangle');
    const circle = page.getByTestId('badge-circle');
    const inbox = rect.getByRole('button', { name: 'Inbox, 98 unread' });
    const shapePosition = async (target, shape) => target.evaluate((anchor, shape) => {
      const badge = anchor.querySelector('awc-badge');
      const badgeBox = badge.getBoundingClientRect();
      const bounds = anchor.getBoundingClientRect();
      const x = badgeBox.left + badgeBox.width / 2;
      const y = badgeBox.top + badgeBox.height / 2;
      const inset = shape === 'circle' ? 0.146447 : 0;
      return Math.abs(x - (bounds.right - inset * bounds.width)) < 1 &&
        Math.abs(y - (bounds.top + inset * bounds.height)) < 1;
    }, shape);

    await expect(circle.getByRole('status', { name: 'Ada has an unread notification' })).toBeVisible();
    await expect.poll(() => shapePosition(rect, 'rect')).toBe(true);
    await expect.poll(() => shapePosition(circle, 'circle')).toBe(true);
    await expect(rect.locator('awc-badge')).toHaveCSS('pointer-events', 'none');
    const hit = await inbox.boundingBox();
    await page.mouse.click(hit.x + hit.width - 4, hit.y + 5);
    await expect(page.getByTestId('inbox-activations')).toHaveText('1');
    await inbox.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('inbox-activations')).toHaveText('2');

    await page.getByRole('button', { name: 'Toggle circle anchor', exact: true }).click();
    await expect.poll(() => shapePosition(circle, 'rect')).toBe(true);
    await page.locator('main').evaluate(main => { main.dir = 'rtl'; });
    await expect.poll(() => shapePosition(rect, 'rect')).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  } finally {
    await context.close();
  }
});

scenario('Experimental MdBadge keeps its anchor usable while the Core entry loads', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const entry = url => /\/core\/components\/awc-badge(?:\.[^/.]+)?\.js$/.test(url.pathname);
  const started = Promise.withResolvers();
  const load = Promise.withResolvers();

  try {
    await page.route(entry, async route => {
      started.resolve();
      await load.promise;
      await route.continue();
    });
    await page.goto('/md-badge-experimental', { waitUntil: 'commit' });
    const inbox = page.getByRole('button', { name: 'Inbox, 98 unread' });
    await expect(inbox).toBeVisible({ timeout: 30_000 });
    await started.promise;
    const initial = await inbox.boundingBox();
    await inbox.click();
    await inbox.focus();
    await expect(page.getByTestId('inbox-activations')).toHaveText('1');
    await expect(page.getByTestId('badge-rectangle').locator('awc-badge[role="status"]')).toHaveCount(0);

    load.resolve();
    await expect(page.getByRole('status', { name: '98', exact: true })).toBeVisible();
    await expect(page.getByTestId('badge-rectangle').locator('awc-badge')).toHaveAttribute('data-awc-motion-ready', '');
    expect(await inbox.boundingBox()).toEqual(initial);
    await expect(inbox).toBeFocused();
  } finally {
    load.resolve();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

scenario('Experimental MdBadge offers recovery after a failed Core download', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const entry = url => /\/core\/components\/awc-badge(?:\.[^/.]+)?\.js$/.test(url.pathname);
  try {
    await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto('/md-badge-experimental', { waitUntil: 'commit' });
    const anchor = page.getByTestId('badge-rectangle');
    const notice = anchor.getByRole('alert');
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await anchor.getByRole('button', { name: 'Inbox, 98 unread' }).click();
    await expect(page.getByTestId('inbox-activations')).toHaveText('1');

    await page.unroute(entry);
    await notice.getByRole('button', { name: 'Retry' }).click();
    await expect(anchor.getByRole('status', { name: '98', exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(notice).toHaveCount(0);
  } finally {
    await context.close();
  }
});
