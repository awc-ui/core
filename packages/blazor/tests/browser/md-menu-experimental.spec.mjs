import { test, expect } from '@playwright/test';
import { allEngineOptions } from './scenario.mjs';

const path = '/md-menu-experimental';
const shell = page => page.locator('awc-shell[data-awc-kind=awc-menu]');
const host = page => shell(page).locator(':scope > awc-menu');
const trigger = page => page.getByRole('button', { name: 'Project actions' });
const item = (page, name, role = 'menuitem') => page.getByRole(role, { name, exact: true });

async function ready(page) {
  await page.goto(path);
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
  await expect(host(page).locator(':scope > awc-menu-item, :scope > awc-menu-item-group, :scope > awc-sub-menu-item'))
    .toHaveCount(3);
  await expect(host(page).locator('awc-shell')).toHaveCount(0);
}

test('Core roving and nested keyboard commands deliver once in order and return focus after exit', allEngineOptions, async ({ page }) => {
  await ready(page);
  await trigger(page).focus();
  await page.keyboard.press('ArrowDown');
  const toggle = item(page, 'Toggle accents', 'menuitemcheckbox');
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Space');
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('menu-commands')).toHaveText('toggle:True');

  await page.keyboard.press('ArrowDown');
  await expect(item(page, 'Copy selection')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu-commands')).toHaveText('toggle:True,copy:False');

  await page.keyboard.press('End');
  const branch = item(page, 'More actions');
  await expect(branch).toBeFocused();
  await page.keyboard.press('Enter');
  const nested = item(page, 'Export CSV');
  await expect(nested).toBeFocused();
  await expect(page.getByTestId('menu-commands')).toHaveText('toggle:True,copy:False,more');
  await page.keyboard.press('ArrowLeft');
  await expect(branch).toBeFocused();

  await page.keyboard.press('ArrowRight');
  await expect(nested).toBeFocused();
  const exit = await nested.evaluate(node => {
    window.menuExitStart = performance.now();
    const root = node.closest('awc-shell').querySelector(':scope > awc-menu');
    const observer = new MutationObserver(() => {
      if (node.isConnected) return;
      window.menuExitRemoved = performance.now() - window.menuExitStart;
      window.menuExitRemovedWhileClosing = root.classList.contains('md-menu--closing');
      observer.disconnect();
    });
    observer.observe(root, { subtree: true, childList: true });
    return node.closest('awc-menu').getAttribute('slot');
  });
  expect(exit).toBe('submenu');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu-commands')).toHaveText('toggle:True,copy:False,more,export:False');
  await expect(page.getByTestId('menu-closes')).toHaveText('1');
  await expect(trigger(page)).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.menuExitRemoved)).toBeGreaterThan(100);
  expect(await page.evaluate(() => window.menuExitRemovedWhileClosing)).toBe(false);
  await expect(host(page)).toHaveJSProperty('open', false);
  await expect(page.getByTestId('menu-opens')).toHaveText('1');
});

test('synchronous cancellation preserves native state and keyed reorder retains the focused item', allEngineOptions, async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'Toggle dismissal guard' }).click();
  await expect(host(page)).toHaveAttribute('awc-menu-cancel-dismiss', 'true');
  await trigger(page).click();
  const blocked = item(page, 'Cancelled action', 'menuitemcheckbox');
  await blocked.click();
  await expect(blocked).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('menu-commands')).toHaveText('');

  const toggle = item(page, 'Toggle accents', 'menuitemcheckbox');
  await toggle.focus();
  await page.keyboard.press('Escape');
  await expect(host(page)).toHaveJSProperty('open', true);
  await expect(toggle).toBeFocused();
  await toggle.evaluate(node => { window.retainedMenuItem = node; });
  await page.getByRole('button', { name: 'Reverse items' }).evaluate(button => button.click());
  await expect(host(page).locator(':scope > [data-awc-child-key]').first()).toHaveAttribute('data-awc-child-key', 'more');
  expect(await toggle.evaluate(node => window.retainedMenuItem === node)).toBe(true);
  await expect(toggle).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(item(page, 'More actions')).toBeFocused();

  await page.getByRole('button', { name: 'Toggle dismissal guard' }).evaluate(button => button.click());
  await expect(host(page)).toHaveAttribute('awc-menu-cancel-dismiss', 'false');
  await host(page).evaluate(node => node.addEventListener('awc-menu-dismiss-request', event => {
    event.preventDefault();
    node.setAttribute('data-menu-test-vetoed', '');
  }, { once: true }));
  await page.keyboard.press('Escape');
  await expect(host(page)).toHaveAttribute('data-menu-test-vetoed', '');
  await expect(host(page)).toHaveJSProperty('open', true);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('menu-closes')).toHaveText('1');
  await expect(trigger(page)).toBeFocused();
});

test('mouse commands fire once and an outside click keeps focus on its target', allEngineOptions, async ({ page }) => {
  await ready(page);
  await trigger(page).click();
  await item(page, 'Copy selection').click();
  const branch = item(page, 'More actions');
  await branch.click();
  const nested = item(page, 'Export CSV');
  await nested.click();
  await expect(page.getByTestId('menu-commands')).toHaveText('copy:False,more,export:False');
  await expect(page.getByTestId('menu-closes')).toHaveText('1');
  await expect(trigger(page)).toBeFocused();

  await trigger(page).click();
  const outside = page.getByRole('button', { name: 'Reverse items' });
  await outside.click();
  // WebKit does not give a plain button focus on pointer click. Model an
  // application moving focus outside during exit in every engine.
  await outside.focus();
  await expect(page.getByTestId('menu-closes')).toHaveText('2');
  await expect(page.getByTestId('menu-commands')).toHaveText('copy:False,more,export:False');
  await expect(outside).toBeFocused();
});
