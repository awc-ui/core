import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

const labPath = '/md-icon-button-experimental';
const destination = labPath + '/next';

function lab(page) {
  const region = page.getByTestId('icon-button-control');
  return {
    region,
    shell: region.locator('awc-shell'),
    host: region.locator('awc-icon-button'),
    button: region.getByRole('button', { name: 'Bookmark', exact: true }),
    commands: page.getByTestId('commands'),
    eventSelected: page.getByTestId('event-selected'),
    assignedSelected: page.getByTestId('assigned-selected'),
    control: name => page.getByRole('button', { name, exact: true }),
  };
}

async function attached(shell) {
  await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 120_000 });
}

async function pointerClick(page, host) {
  const rect = await host.boundingBox();
  expect(rect).not.toBeNull();
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
}

scenario('Experimental MdIconButton delivers toggle commands and can be removed and reattached', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await gateBlazor(page);
    await page.goto(labPath);
    await page.waitForFunction(() => typeof window.awcStartBlazor === 'function');
    const { region, shell, host, button, commands, eventSelected, assignedSelected, control } = lab(page);

    await expect(region).toHaveCount(0);
    await page.evaluate(() => window.awcStartBlazor());
    await expect(page.getByTestId('runtime')).toHaveText('Server', { timeout: 120_000 });
    await attached(shell);
    await expect(button).toBeVisible();
    await expect(host).toHaveClass(/\blab-icon-button\b/);
    await expect(host).toHaveCSS('--lab-icon-button-marker', '1');
    await expect(host).toHaveAttribute('aria-pressed', 'false');

    const original = await host.elementHandle();
    const id = await shell.getAttribute('data-awc-id');
    expect(id).toMatch(/^[a-f0-9]{32}$/);
    await original.evaluate(element => {
      const probe = { pointerHits: 0, selected: [] };
      element.addEventListener('click', event => { if (event.isTrusted) probe.pointerHits++; });
      element.addEventListener('mdClick', event => probe.selected.push(event.detail.selected));
      window.iconButtonProbe = probe;
    });
    const readProbe = () => page.evaluate(() => window.iconButtonProbe);

    await pointerClick(page, host);
    await expect(commands).toHaveText('1');
    await expect(eventSelected).toHaveText('true');
    await expect(assignedSelected).toHaveText('off');
    await expect(host).toHaveAttribute('aria-pressed', 'true');

    await control('Toggle disabled').click();
    await expect(host).toHaveAttribute('aria-disabled', 'true');
    await expect(host).toHaveAttribute('tabindex', '-1');
    await expect(host).toHaveAttribute('aria-pressed', 'true');
    await pointerClick(page, host);
    expect(await readProbe()).toEqual({ pointerHits: 1, selected: [true] });
    await control('Toggle disabled').click();
    await expect(host).toHaveAttribute('aria-disabled', 'false');

    await control('Toggle soft disabled').click();
    await expect(host).toHaveAttribute('aria-disabled', 'true');
    await expect(host).toHaveAttribute('tabindex', '0');
    await host.focus();
    await expect(host).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await pointerClick(page, host);
    expect(await readProbe()).toEqual({ pointerHits: 2, selected: [true] });
    await expect(commands).toHaveText('1');
    await control('Toggle soft disabled').click();
    await expect(host).toHaveAttribute('aria-disabled', 'false');

    await control('Toggle cancellation').click();
    await expect(host).toHaveAttribute('data-cancel', 'true');
    await pointerClick(page, host);
    await button.press('Enter');
    expect(await readProbe()).toEqual({ pointerHits: 3, selected: [true] });
    await expect(host).toHaveAttribute('aria-pressed', 'true');
    await expect(commands).toHaveText('1');
    await control('Toggle cancellation').click();
    await expect(host).toHaveAttribute('data-cancel', 'false');

    // Queue two activations in one browser turn to exercise command ordering.
    await host.evaluate(element => {
      element.click();
      element.click();
    });
    await expect(commands).toHaveText('3');
    await expect(eventSelected).toHaveText('true');
    expect(await readProbe()).toEqual({ pointerHits: 3, selected: [true, false, true] });

    await control('Mirror selection').click();
    await expect(assignedSelected).toHaveText('true');
    await expect(host).toHaveAttribute('data-assigned-selected', 'true');
    await button.press('Enter');
    await expect(commands).toHaveText('4');
    await expect(eventSelected).toHaveText('false');
    await expect(assignedSelected).toHaveText('false');
    await expect(host).toHaveAttribute('data-assigned-selected', 'false');
    await expect(host).toHaveAttribute('aria-pressed', 'false');
    await button.press('Space');
    await expect(commands).toHaveText('5');
    await expect(eventSelected).toHaveText('true');
    await expect(assignedSelected).toHaveText('true');
    await expect(host).toHaveAttribute('aria-pressed', 'true');
    expect(await readProbe()).toEqual({ pointerHits: 3, selected: [true, false, true, false, true] });
    await expect(shell).toHaveAttribute('data-awc-id', id);
    expect(await host.evaluate((current, initial) => current === initial, original)).toBe(true);

    await control('Remove icon button').click();
    await expect(shell).toHaveCount(0);
    await expect.poll(() => page.evaluate(controlId =>
      window[Symbol.for('awc.blazor.ownership')].controlIds().includes(controlId), id)).toBe(false);
    expect(await original.evaluate(element => element.isConnected)).toBe(false);

    await control('Restore icon button').click();
    await attached(shell);
    await expect(shell).not.toHaveAttribute('data-awc-id', id);
    await expect(host).toHaveAttribute('aria-pressed', 'true');
    await pointerClick(page, host);
    await expect(commands).toHaveText('6');
    await expect(assignedSelected).toHaveText('false');
    await original.dispose();
  } finally {
    await context.close();
  }
});

scenario('Experimental MdIconButton vetoes link activation and routes admitted local links through Blazor', engines, async ({ browser }) => {
  const context = await browser.newContext();
  let releaseDestination;
  const destinationGate = new Promise(resolve => { releaseDestination = resolve; });
  try {
    const page = await context.newPage();
    await page.route(url => url.pathname === destination, async route => {
      await destinationGate;
      await route.continue();
    });
    await page.goto(labPath);
    const { shell, host, button, commands, eventSelected, control } = lab(page);
    await attached(shell);
    await page.evaluate(() => {
      window.iconButtonNavigation = { native: [], routes: [] };
      const navigateTo = window.Blazor.navigateTo.bind(window.Blazor);
      window.Blazor.navigateTo = (href, ...options) => {
        window.iconButtonNavigation.routes.push(new URL(href, document.baseURI).pathname);
        return navigateTo(href, ...options);
      };
      window.open = (href, target) => {
        window.iconButtonNavigation.native.push({ path: new URL(href, document.baseURI).pathname, target });
        return null;
      };
    });
    const readNavigation = () => page.evaluate(() => window.iconButtonNavigation);

    await control('Toggle link').click();
    await expect.poll(() => host.evaluate(element => element.href)).toBe(destination);
    await control('Toggle cancellation').click();
    await expect(host).toHaveAttribute('data-cancel', 'true');
    await pointerClick(page, host);
    await button.press('Enter');
    await expect(commands).toHaveText('0');
    await expect(eventSelected).toHaveText('none');
    await expect(host).toHaveAttribute('aria-pressed', 'false');
    expect(await readNavigation()).toEqual({ native: [], routes: [] });

    await control('Toggle native navigation').click();
    await expect(host).toHaveAttribute('data-disable-enhanced-navigation', 'true');
    await control('Toggle cancellation').click();
    await expect(host).toHaveAttribute('data-cancel', 'false');
    await pointerClick(page, host);
    await expect(commands).toHaveText('1');
    await expect(eventSelected).toHaveText('true');
    await expect(host).toHaveAttribute('aria-pressed', 'true');
    const nativeCall = { path: destination, target: '_self' };
    expect(await readNavigation()).toEqual({ native: [nativeCall], routes: [] });

    await control('Toggle native navigation').click();
    await expect(host).toHaveAttribute('data-disable-enhanced-navigation', 'false');
    await button.press('Enter');
    await expect(commands).toHaveText('2');
    await expect(eventSelected).toHaveText('false');
    await expect.poll(readNavigation).toEqual({ native: [nativeCall], routes: [destination] });
    releaseDestination();
    await expect(page.getByRole('heading', { name: 'MdIconButton destination' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(destination + '$'));
    expect(await readNavigation()).toEqual({ native: [nativeCall], routes: [destination] });
  } finally {
    releaseDestination();
    await context.close();
  }
});
