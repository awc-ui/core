import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-app-bar-experimental';
const entry = /\/core\/components\/awc-app-bar(?:\.[^/.]+)?\.js$/;
const shell = (page, variant) => page.getByTestId(`${variant}-bar`).locator('awc-shell');
const bar = (page, variant) => shell(page, variant).locator('awc-app-bar');
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function open(page) {
  page.setDefaultTimeout(10_000);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('runtime')).toHaveText('Server');
}

async function expectAttached(page) {
  await expect(page.locator('awc-shell[data-awc-kind="awc-app-bar"][data-awc-ready~="attached"]'))
    .toHaveCount(3, { timeout: 20_000 });
}

scenario('Experimental MdAppBar first displays the correct titles and responsive layout', engines, async ({ browser }) => {
  for (const width of [360, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 920 }, reducedMotion: 'reduce' });
    let unblock;
    const pending = new Promise(resolve => { unblock = resolve; });
    let requested = false;
    try {
      await page.route(entry, async route => {
        requested = true;
        await pending;
        await route.continue();
      });
      await page.addInitScript(() => {
        window.firstAppBars = {};
        const sample = () => {
          for (const key of ['small', 'medium', 'large']) {
            const host = document.querySelector(`[data-testid="${key}-bar"] awc-app-bar`);
            if (!host || window.firstAppBars[key] || getComputedStyle(host).visibility !== 'visible') continue;
            const rect = host.getBoundingClientRect();
            if (!rect.height) continue;
            const title = host.shadowRoot?.querySelector(key === 'small' ? '[part="title"]' : '[part="expanded-headline"]');
            window.firstAppBars[key] = { title: title?.textContent ?? '', width: rect.width, height: rect.height,
              attached: host.parentElement.getAttribute('data-awc-ready')?.includes('attached'), inert: host.inert };
          }
          if (Object.keys(window.firstAppBars).length < 3) requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      await open(page);
      await expect.poll(() => requested).toBe(true);
      await expect(bar(page, 'small')).toHaveJSProperty('inert', true);
      await expect(bar(page, 'small')).toBeHidden();
      expect(await page.evaluate(() => window.firstAppBars)).toEqual({});
      const sizes = {};
      for (const variant of ['small', 'medium', 'large']) {
        sizes[variant] = await shell(page, variant).locator('awc-app-bar').evaluate(host =>
          host.getBoundingClientRect().height);
      }


      unblock();
      await expectAttached(page);
      await expect.poll(() => page.evaluate(() => Object.keys(window.firstAppBars).length)).toBe(3);
      const first = await page.evaluate(() => window.firstAppBars);
      const expected = {
        small: ['Project overview', 64], medium: ['Editorial calendar', 128], large: ['Publication history', 152],
      };
      for (const [variant, [title, minHeight]] of Object.entries(expected)) {
        expect(first[variant]).toMatchObject({ title, attached: true, inert: false });
        expect(first[variant].width).toBeGreaterThan(0);
        expect(first[variant].width).toBeLessThanOrEqual(width);
        expect(first[variant].height).toBeGreaterThanOrEqual(minHeight);
        expect(first[variant].height).toBeCloseTo(sizes[variant], 1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await expect(bar(page, 'medium').locator('[part="title"]')).toHaveAttribute('part', 'title');
      await expect(bar(page, 'medium').locator('[part="title"]').locator('..')).toHaveAttribute('aria-hidden', 'true');
    } finally {
      unblock();
      await page.close();
    }
  }
});

scenario('Experimental MdAppBar routes the Core leading command and updates title and variant', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await open(page);
    await expectAttached(page);
    const leading = button(page, 'Open project navigation');
    await leading.focus();
    await expect(leading).toBeFocused();
    await leading.press('Enter');
    await expect(page.getByTestId('app-bar-activations')).toHaveText('1');
    await leading.press('Space');
    await expect(page.getByTestId('app-bar-activations')).toHaveText('2');
    await expect(leading).toBeFocused();

    await button(page, 'Rename project').click();
    await expect(bar(page, 'small').locator('[part="title"]')).toHaveText('Project <Planning>');
    await button(page, 'Change project bar size').click();
    await expect(bar(page, 'small')).toHaveAttribute('variant', 'medium');
    await expect(bar(page, 'small').locator('[part="expanded-headline"]')).toHaveText('Project <Planning>');
    await leading.click();
    await expect(page.getByTestId('app-bar-activations')).toHaveText('3');
  } finally { await page.close(); }
});

scenario('Experimental MdAppBar recovers from a blocked Core entry', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let blocked = true;
  try {
    await page.route(entry, route => blocked ? route.abort('failed') : route.continue());
    await open(page);
    const failure = shell(page, 'small').locator('[data-awc-startup-failure]');
    await expect(failure).toHaveAttribute('role', 'alert', { timeout: 30_000 });
    await expect(failure).toContainText('Could not load');
    await expect(button(page, 'Open project navigation')).toHaveCount(0);
    await expect(bar(page, 'small')).toHaveJSProperty('inert', true);

    blocked = false;
    await failure.getByRole('button', { name: 'Retry' }).press('Enter');
    await expectAttached(page);
    await expect(failure).toHaveCount(0);
    await expect(bar(page, 'small').locator('[part="title"]')).toHaveText('Project overview');
    await button(page, 'Open project navigation').press('Enter');
    await expect(page.getByTestId('app-bar-activations')).toHaveText('1');
  } finally { await page.close(); }
});


scenario('Experimental MdAppBar keeps text-only bars ready while the icon font is pending', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let unblock;
  const pending = new Promise(resolve => { unblock = resolve; });
  let requested = false;
  try {
    await page.route(/material-symbols-outlined(?:\.[^/.]+)?\.woff2(?:[?]|$)/, async route => {
      requested = true;
      await pending;
      await route.continue();
    });
    await open(page);
    await expect.poll(() => requested).toBe(true);
    await expect(shell(page, 'medium')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(bar(page, 'medium').locator('[part="expanded-headline"]')).toHaveText('Editorial calendar');
    await expect(button(page, 'Open project navigation')).toHaveCount(0);
    await button(page, 'Toggle calendar navigation').click();
    await expect(button(page, 'Open calendar navigation')).toHaveCount(0);
    unblock();
    await expectAttached(page);
    await button(page, 'Open project navigation').press('Enter');
    await expect(page.getByTestId('app-bar-activations')).toHaveText('1');
    await button(page, 'Open calendar navigation').press('Enter');
    await expect(page.getByTestId('app-bar-activations')).toHaveText('2');
  } finally { unblock(); await page.close(); }
});

scenario('Experimental MdAppBar uses its bundled icon dependency without a separate entry request', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.route(/\/core\/components\/awc-icon-button(?:\.[^/.]+)?\.js$/, route => route.abort());
    await open(page);
    await expectAttached(page);
    await button(page, 'Toggle calendar navigation').click();
    await button(page, 'Open calendar navigation').press('Space');
    await expect(page.getByTestId('app-bar-activations')).toHaveText('1');
  } finally { await page.close(); }
});

scenario('Experimental MdAppBar resumes a retained circuit on a fresh command', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let interrupt = false;
  let interrupted = 0;
  let forwarded = 0;
  let sockets = 0;
  try {
    await page.routeWebSocket(/\/_blazor\?/, client => {
      sockets++;
      const server = client.connectToServer();
      client.onMessage(message => {
        if (message.includes('mdLeadingClick')) {
          if (interrupt) {
            interrupt = false;
            interrupted++;
            void client.close({ code: 1011, reason: 'Command interrupted' });
            void server.close({ code: 1011, reason: 'Command interrupted' });
            return;
          }
          forwarded++;
        }
        server.send(message);
      });
    });
    await open(page);
    await expectAttached(page);
    const leading = button(page, 'Open project navigation');
    const count = page.getByTestId('app-bar-activations');
    await leading.press('Enter');
    await expect(count).toHaveText('1');
    interrupt = true;
    await leading.click();
    await expect.poll(() => interrupted).toBe(1);
    await expect.poll(() => sockets, {timeout: 20000}).toBeGreaterThan(1);
    await expect(async () => {
      await button(page, 'Rename project').click({ timeout: 1000 });
      await expect(bar(page, 'small').locator('[part="title"]')).toHaveText('Project <Planning>', { timeout: 1000 });
    }).toPass({ timeout: 20000 });
    await expect(count).toHaveText('1');
    await leading.press('Enter');
    await expect(count).toHaveText('2');
    await button(page, 'Back to publications').press('Space');
    await expect(count).toHaveText('3');
    expect(forwarded).toBe(3);
  } finally { await page.close(); }
});
