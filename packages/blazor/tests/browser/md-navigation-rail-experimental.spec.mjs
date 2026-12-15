import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

const path = '/md-navigation-rail-experimental/';
const shellFor = page => page.locator('awc-shell[data-awc-kind="awc-navigation-rail"]');
const railFor = page => shellFor(page).locator(':scope > awc-navigation-rail');
const keyed = (rail, key) => rail.locator(`awc-navigation-rail-tab[data-awc-child-key="${key}"]`);
const changes = (page, values) => expect(page.getByTestId('changes')).toHaveText(JSON.stringify(values));

async function open(page, route = 'overview') {
  await page.goto(path + route);
  await expect(page.getByTestId('runtime')).toHaveText('Server');
  await expect(shellFor(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
  return railFor(page);
}

scenario('Experimental MdNavigationRail retains keyed Core tabs and routes ordinary links through Blazor', engines,
  async ({ browser }, testInfo) => {
    testInfo.setTimeout(60_000);
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    try {
      await gateBlazor(page);
      await page.goto(path + 'overview');
      await page.waitForFunction(() => typeof window.awcStartBlazor === 'function');
      await expect(shellFor(page)).toHaveCount(0);
      await page.evaluate(() => window.awcStartBlazor());
      await expect(shellFor(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
      await page.unrouteAll({ behavior: 'wait' });
      const rail = railFor(page);
      const overview = keyed(rail, 'overview');
      const reports = keyed(rail, 'reports');
      const native = keyed(rail, 'native');
      await expect(rail).toHaveRole('navigation');
      await expect(rail).toHaveAccessibleName('Workspace');
      await expect(overview).toHaveRole('link');
      await expect(overview).toHaveAttribute('aria-current', 'page');
      await expect(keyed(rail, 'disabled')).toBeDisabled();
      await expect.poll(() => rail.evaluate(host => Array.from(host.shadowRoot.querySelector('slot:not([name])').assignedElements(),
        node => node.localName === 'awc-navigation-rail-tab' && node.parentElement === host))).toEqual(Array(6).fill(true));

      await page.getByRole('textbox', { name: 'Before rail' }).focus();
      await page.keyboard.press('Tab');
      await expect(overview).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(reports).toBeFocused();
      await expect(overview).toHaveAttribute('aria-current', 'page');
      await page.keyboard.press('End');
      await expect(keyed(rail, 'new-window')).toBeFocused();
      await page.keyboard.press('Home');
      await expect(overview).toBeFocused();

      const originalReports = await reports.elementHandle();
      await page.getByRole('button', { name: 'Reverse tabs' }).dispatchEvent('click');
      await expect.poll(() => rail.locator('awc-navigation-rail-tab').evaluateAll(nodes => nodes.map(node => node.value)))
        .toEqual(['new-window', 'external', 'native', 'reports', 'disabled', 'overview']);
      expect(await reports.evaluate((node, old) => node === old, originalReports)).toBe(true);
      await expect(overview).toBeFocused();
      await expect(overview).toHaveAttribute('aria-current', 'page');
      await expect(rail).toHaveJSProperty('activeIndex', 5);
      await page.getByRole('button', { name: 'Toggle variant' }).dispatchEvent('click');
      await expect(rail).toHaveJSProperty('variant', 'expanded');
      await expect(reports).toHaveAttribute('expanded', '');

      await rail.evaluate(host => {
        window.railRoutes = [];
        const navigate = window.Blazor.navigateTo.bind(window.Blazor);
        window.Blazor.navigateTo = (href, ...options) => {
          window.railRoutes.push(new URL(href).pathname);
          return navigate(href, ...options);
        };
        window.railNative = [];
        host.addEventListener('click', event => {
          if (!event.composedPath().some(node => node instanceof Element && node.hasAttribute('data-rail-probe'))) return;
          window.railNative.push(event.defaultPrevented);
          event.preventDefault();
        });
      });
      // Cancel after the rail's listener and before document-level navigation.
      // This observes the native default without contacting an external origin.
      for (const [key, modifiers] of [['external', {}], ['new-window', {}], ['native', {}],
        ['reports', { ctrlKey: true }], ['reports', { metaKey: true }], ['reports', { button: 1 }]]) {
        await keyed(rail, key).locator('a[part~=anchor]').evaluate((anchor, modifiers) => {
          anchor.setAttribute('data-rail-probe', '');
          anchor.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, ...modifiers }));
          anchor.removeAttribute('data-rail-probe');
        }, modifiers);
        await expect(overview).toHaveAttribute('aria-current', 'page');
      }
      expect(await page.evaluate(() => window.railNative)).toEqual(Array(6).fill(false));
      expect(await page.evaluate(() => window.railRoutes)).toEqual([]);

      await reports.evaluate(tab => {
        window.railKeyboardClicks = 0;
        tab.addEventListener('mdTabClick', () => window.railKeyboardClicks++);
      });
      await reports.press('Enter');
      await expect(page).toHaveURL(/\/reports\?view=latest#details$/);
      await expect(page.getByTestId('section')).toHaveText('reports');
      await expect(reports).toHaveAttribute('aria-current', 'page');
      expect(await page.evaluate(() => window.railRoutes)).toEqual([path + 'reports']);
      expect(await page.evaluate(() => window.railKeyboardClicks)).toBe(1);

      await page.goBack();
      await expect(page.getByTestId('section')).toHaveText('overview');
      await expect(shellFor(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
      await expect(overview).toHaveAttribute('aria-current', 'page');
      await native.locator('a[part~=anchor]').click();
      await expect(page).toHaveURL(/\/native$/);
      await expect(native).toHaveAttribute('aria-current', 'page');
      expect(await page.evaluate(() => typeof window.railRoutes)).toBe('undefined');
    } finally { await page.close(); }
  });

scenario('Experimental MdNavigationRail keeps native selection for button destinations', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    const rail = await open(page, 'buttons');
    const alpha = keyed(rail, 'alpha');
    const beta = keyed(rail, 'beta');
    await expect(alpha).toHaveRole('tab');
    await expect(alpha).toHaveAttribute('tabindex', '0');
    await expect(alpha).toHaveAttribute('aria-selected', 'false');
    await alpha.focus();
    await page.keyboard.press('ArrowDown');
    await expect(beta).toBeFocused();
    await page.keyboard.press('Space');
    await expect(beta).toHaveAttribute('aria-selected', 'true');
    await changes(page, ['beta']);
    await page.getByRole('button', { name: 'Reverse tabs' }).dispatchEvent('click');
    await expect.poll(() => rail.locator('awc-navigation-rail-tab').evaluateAll(nodes => nodes.map(node => node.value)))
      .toEqual(['gamma', 'beta', 'alpha']);
    await expect(beta).toHaveAttribute('aria-selected', 'true');
    await expect(beta).toBeFocused();
    await changes(page, ['beta']);
  } finally { await page.close(); }
});

for (const missing of ['awc-navigation-rail', 'awc-navigation-rail-tab']) {
  scenario(`Experimental MdNavigationRail recovers after a failed ${missing} module`, engines,
    async ({ browser }, testInfo) => {
      testInfo.setTimeout(60_000);
      const page = await browser.newPage({ reducedMotion: 'reduce' });
      const asset = new RegExp(`/core/components/${missing}(?:[.][^/.]+)?[.]js$`);
      try {
        let failures = 0;
        await page.route(asset, route => {
          failures++;
          return route.fulfill({ status: 404, contentType: 'text/javascript', body: '' });
        });
        await page.goto(path + 'overview');
        const shell = shellFor(page);
        const failure = shell.locator('[data-awc-startup-failure]');
        await expect(failure).toBeVisible({ timeout: 30_000 });
        expect(failures).toBeGreaterThan(0);
        await page.unroute(asset);
        await failure.getByRole('button', { name: 'Retry' }).click();
        await expect(failure).toHaveCount(0);
        await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
        const rail = railFor(page);
        await expect(keyed(rail, 'overview')).toHaveAttribute('aria-current', 'page');
        await keyed(rail, 'reports').press('Enter');
        await expect(page).toHaveURL(/\/reports\?view=latest#details$/);
        await expect(keyed(rail, 'reports')).toHaveAttribute('aria-current', 'page');
      } finally { await page.close(); }
    });
}


scenario('Experimental MdNavigationRail matches query and fragment and honors the ancestor native opt-out', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
    try {
      let rail = await open(page, 'reports?view=archive#other');
      await expect(rail.locator('[aria-current="page"]')).toHaveCount(0);
      rail = await open(page, 'reports?view=latest#details');
      await expect(keyed(rail, 'reports')).toHaveAttribute('aria-current', 'page');
      rail = await open(page);
      await rail.evaluate(node => {
        node.closest('main').setAttribute('data-enhance-nav', 'false');
        window.navigationProbe = true;
      });
      await keyed(rail, 'reports').press('Enter');
      await expect(page).toHaveURL(/\/reports\?view=latest#details$/);
      await expect(shellFor(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
      expect(await page.evaluate(() => window.navigationProbe)).toBeUndefined();
    } finally { await page.close(); }
  });
