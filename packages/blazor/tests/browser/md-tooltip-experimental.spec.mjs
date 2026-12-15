import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-tooltip-experimental';
const shell = page => page.locator('awc-shell[data-awc-kind="awc-tooltip"]');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const count = (page, event) => page.getByTestId('tooltip-' + event);

async function open(page) {
  await page.goto(path);
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
}

scenario('Experimental Tooltip describes an existing Core button and preserves focus on Escape', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 402, height: 900 } });
  try {
    await open(page);
    const trigger = button(page, 'Save');
    await expect(trigger).toHaveAccessibleDescription('Save your document');
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await expect(count(page, 'open')).toHaveText('0');
    await trigger.focus();
    await expect(page.getByRole('tooltip')).toHaveText('Save your document');
    await expect(count(page, 'open')).toHaveText('1');
    await trigger.press('Escape');
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await expect(count(page, 'close')).toHaveText('1');
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(402);
  } finally { await page.close(); }
});

scenario('Experimental Tooltip restores authored descriptions on rebind and follows a replacement anchor', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await open(page);
    const native = button(page, 'Print');
    await expect(native).toHaveAccessibleDescription('Existing hint');
    await button(page, 'Switch trigger').click();
    await expect(native).toHaveAccessibleDescription('Existing hint Save your document');
    await expect(button(page, 'Save')).not.toHaveAttribute('aria-description');
    await button(page, 'Change hint').click();
    await expect(native).toHaveAccessibleDescription('Existing hint Updated hint');
    await button(page, 'Toggle Print button').click();
    await expect(native).toHaveCount(0);
    await button(page, 'Toggle Print button').click();
    await expect(native).toHaveAccessibleDescription('Existing hint Updated hint');
    await button(page, 'Toggle tooltip').click();
    await expect(native).toHaveAccessibleDescription('Existing hint');
    await native.focus();
    await expect(count(page, 'open')).toHaveText('0');
    await expect(page.getByRole('tooltip')).toHaveCount(0);
  } finally { await page.close(); }
});

scenario('Experimental Tooltip describes the MdButton shadow link across late loading and surface changes', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let releaseButton;
  const gate = new Promise(resolve => { releaseButton = resolve; });
  try {
    await page.route(/\/core\/components\/awc-button(?:\.[^/.]+)?\.js$/, async route => {
      await gate;
      await route.continue();
    });
    await page.goto(`${path}?linked=true`, { waitUntil: 'domcontentloaded' });
    await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
    releaseButton();

    const host = page.locator('awc-button#tooltip-save');
    const link = page.getByRole('link', { name: 'Save', exact: true });
    await expect(link).toHaveAccessibleDescription('Save your document');
    await expect(host).not.toHaveAttribute('aria-description');
    await link.focus();
    await expect(page.getByRole('tooltip')).toHaveText('Save your document');
    await link.press('Escape');
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await expect(link).toBeFocused();

    await link.evaluate(anchor => {
      const root = anchor.getRootNode();
      root.host.retainedTooltipTestAnchor = anchor;
    });
    await button(page, 'Toggle Save destination').click();
    await expect(button(page, 'Save')).toHaveAccessibleDescription('Save your document');
    expect(await host.evaluate(element => element.retainedTooltipTestAnchor.hasAttribute('aria-description'))).toBe(false);
    await button(page, 'Switch trigger').click();
    await expect(button(page, 'Save')).not.toHaveAttribute('aria-description');
    await expect(button(page, 'Print')).toHaveAccessibleDescription('Existing hint Save your document');
  } finally { releaseButton(); await page.close(); }
});

scenario('Experimental Tooltip uses Core show and hide through the bounded .NET channel', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await open(page);
    await button(page, 'Show tooltip').click();
    await expect(page.getByRole('tooltip')).toHaveText('Save your document');
    await expect(count(page, 'open')).toHaveText('1');
    const hide = button(page, 'Hide tooltip');
    await hide.focus();
    await hide.press('Enter');
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await expect(count(page, 'close')).toHaveText('1');
    await expect(hide).toBeFocused();
  } finally { await page.close(); }
});

scenario('Experimental Tooltip has visible independent recovery for its failed Core module', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    const entry = /\/core\/components\/awc-tooltip(?:\.[^/.]+)?\.js$/;
    let blocked = true;
    await page.route(entry, route => blocked ? route.abort('failed') : route.continue());
    await page.goto(path);
    const save = button(page, 'Save');
    await expect(save).toBeVisible();
    const failure = shell(page).locator('[data-awc-startup-failure]');
    await expect(failure).toHaveAttribute('role', 'alert');
    await save.press('Enter');
    await expect(count(page, 'save-clicks')).toHaveText('1');
    await expect(save).not.toHaveAttribute('aria-description');
    blocked = false;
    await failure.getByRole('button', { name: 'Retry' }).press('Enter');
    await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(button(page, 'Save')).toHaveAccessibleDescription('Save your document');
  } finally { await page.close(); }
});
