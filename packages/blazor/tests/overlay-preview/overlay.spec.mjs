import { expect } from '@playwright/test';
import { engines, scenario } from '../browser/scenario.mjs';

function preview(title, test) {
  scenario(title, engines, async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'no-preference' });
    try {
      await page.goto('/');
      await page.waitForFunction(() => window.overlayPreview);
      await test(page);
    } finally { await page.close(); }
  });
}

const shell = page => page.locator('#mount > awc-shell');
const host = page => shell(page).locator(':scope > awc-dialog');
const trigger = page => page.getByRole('button', { name: 'Open overlay' });
const editor = page => page.getByRole('textbox', { name: 'Preview input' });
const surface = page => page.getByRole('alertdialog', { name: 'Preview dialog' });
const send = (page, name, args) => page.evaluate(([name, args]) => overlayPreview.call(name, args), [name, args]);
const commands = page => page.evaluate(() => overlayPreview.messages.filter(x => x.type === 'command').map(x => x.name));
const settings = (page, blocked) => page.evaluate(blocked => overlayPreview.snapshot(blocked), blocked);

async function attach(page, { blocked = false, beforeSnapshot } = {}) {
  await page.evaluate(() => {
    window.unownedNode = document.querySelector('#unowned');
    overlayPreview.mount();
    overlayPreview.connect();
  });
  const result = await beforeSnapshot?.();
  await settings(page, blocked);
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
  return result;
}

async function expectFocusInside(page) {
  await expect.poll(() => host(page).evaluate(node =>
    node.contains(document.activeElement) || Boolean(node.shadowRoot.activeElement)
  )).toBe(true);
}

async function reply(page, correlationId, expected) {
  await expect.poll(() => page.evaluate(id => {
    const result = overlayPreview.messages.find(x => x.type === 'methodResult' && x.correlationId === id);
    return result && [result.status, result.result ?? null];
  }, correlationId)).toEqual(expected);
}

preview('Overlay keeps one Shell host through native Escape and the real exit motion', async page => {
  await page.evaluate(() => { document.body.style.setProperty('overflow', 'scroll', 'important'); });
  await trigger(page).focus();
  const opening = await attach(page, { blocked: true, beforeSnapshot: () => send(page, 'show') });
  await reply(page, opening, ['ok', true]);
  await expect(surface(page)).toBeVisible();
  await expectFocusInside(page);
  await editor(page).focus();
  await expect(host(page)).toHaveJSProperty('open', true);

  const identities = await host(page).evaluate(node => {
    window.overlayNode = node;
    window.inputNode = node.querySelector('input');
    return [document.querySelectorAll('awc-dialog').length, node.parentElement.localName, document.body.style.overflow];
  });
  expect(identities).toEqual([1, 'awc-shell', 'hidden']);
  await editor(page).press('Escape');
  await expect(host(page)).toHaveJSProperty('open', true);
  await expect(editor(page)).toBeFocused();
  expect(await commands(page)).toEqual([]);

  await settings(page, false);
  await expect(host(page)).toHaveAttribute('data-preview-block-dismiss', 'false');
  await expect.poll(() => surface(page).evaluate(node => getComputedStyle(node).opacity)).toBe('1');
  await host(page).evaluate(async node => {
    const surface = node.shadowRoot.querySelector('[role="alertdialog"]');
    await Promise.all(surface.getAnimations().map(animation => animation.finished));
    window.exitTransitions = [];
    surface.addEventListener('transitionend', event => window.exitTransitions.push(event.propertyName));
    node.querySelector('input').dispatchEvent(new CustomEvent('mdClose', { bubbles: true, composed: true }));
  });
  expect(await commands(page)).toEqual([]);

  await editor(page).press('Escape');
  await expect.poll(() => commands(page)).toEqual(['previewNativeClose', 'previewClosed']);
  await expect(trigger(page)).toBeFocused();
  const finished = await host(page).evaluate(node => ({
    same: node === window.overlayNode && node.querySelector('input') === window.inputNode &&
      document.querySelector('#unowned') === window.unownedNode,
    transitions: window.exitTransitions,
    overflow: document.body.style.overflow,
    priority: document.body.style.getPropertyPriority('overflow'),
  }));
  expect(finished.same).toBe(true);
  expect(finished.transitions).toContain('opacity');
  expect(finished.overflow).toBe('scroll');
  expect(finished.priority).toBe('important');
  await expect(host(page)).toHaveJSProperty('open', false);

  // The host controller may remove the Shell only after the native exit.
  await shell(page).evaluate(node => node.remove());
  await expect(host(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('scroll');
  await expect(trigger(page)).toBeFocused();
});

preview('App close preserves a newer focus target and admits only one cycle', async page => {
  await attach(page, { blocked: true });
  await trigger(page).focus();
  await reply(page, await send(page, 'show'), ['ok', true]);
  await expectFocusInside(page);
  await reply(page, await send(page, 'show'), ['ok', false]);
  await reply(page, await send(page, 'close', ['unexpected']), ['error', null]);

  const outside = page.getByRole('button', { name: 'Outside' });
  await outside.focus();
  await reply(page, await send(page, 'close'), ['ok', true]);
  await reply(page, await send(page, 'close'), ['ok', false]);
  await expect.poll(() => commands(page)).toEqual(['previewNativeClose', 'previewClosed']);
  await expect(outside).toBeFocused();
});

preview('Permanent Shell removal drops the old cycle and fresh attachment can reopen', async page => {
  await attach(page);
  await trigger(page).focus();
  await reply(page, await send(page, 'show'), ['ok', true]);
  await expectFocusInside(page);
  await host(page).evaluate(node => { window.overlayNode = node; });
  await shell(page).evaluate(node => node.remove());
  await expect(host(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('');
  await page.getByRole('button', { name: 'Outside' }).focus();
  await attach(page);
  await expect(page.getByRole('button', { name: 'Outside' })).toBeFocused();
  expect(await host(page).evaluate(node => node === window.overlayNode)).toBe(false);
  expect(await commands(page)).toEqual([]);
  await trigger(page).focus();
  await reply(page, await send(page, 'show'), ['ok', true]);
  await expectFocusInside(page);
  await editor(page).press('Escape');
  await expect.poll(() => commands(page)).toEqual(['previewNativeClose', 'previewClosed']);
  await expect(trigger(page)).toBeFocused();
});

preview('Method readiness expiry cannot open a newly recovered Shell', async page => {
  const stale = await page.evaluate(() => {
    const config = document.querySelector('meta[name="awc-config"]');
    config.content = JSON.stringify({ assetFailureMs: 120, abandonmentMs: 1000 });
    overlayPreview.mount();
    overlayPreview.connect();
    return overlayPreview.call('show');
  });
  await reply(page, stale, ['notReady', null]);
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\bfailed\b/);
  await expect(shell(page).getByRole('alert')).toBeVisible();
  expect(await commands(page)).toEqual([]);

  await page.evaluate(() => {
    document.querySelector('awc-shell').remove();
    const config = document.querySelector('meta[name="awc-config"]');
    config.content = JSON.stringify({ assetFailureMs: 1800, abandonmentMs: 1000 });
  });
  await attach(page);
  await expect(host(page)).toHaveJSProperty('open', false);
  await trigger(page).focus();
  await reply(page, await send(page, 'show'), ['ok', true]);
  await expectFocusInside(page);
});

preview('Connection replacement retains the node and retires the previous cycle', async page => {
  await attach(page);
  await trigger(page).focus();
  await reply(page, await send(page, 'show'), ['ok', true]);
  await expectFocusInside(page);
  await host(page).evaluate(node => { window.overlayNode = node; });

  await page.evaluate(() => {
    overlayPreview.disconnect();
    overlayPreview.connect();
    overlayPreview.snapshot();
  });
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
  const same = await host(page).evaluate(async node => {
    await node.whenClosed();
    return node === window.overlayNode;
  });
  expect(same).toBe(true);
  await expect(host(page)).toHaveJSProperty('open', false);
  expect(await commands(page)).toEqual([]);

  await trigger(page).focus();
  await reply(page, await send(page, 'show'), ['ok', true]);
  await expectFocusInside(page);
  await editor(page).press('Escape');
  await expect.poll(() => commands(page)).toEqual(['previewNativeClose', 'previewClosed']);
  await expect(trigger(page)).toBeFocused();
});

preview('A missing Core module fails visibly and reload starts a fresh overlay', async page => {
  const module = '**/core/components/awc-dialog.js';
  await page.route(module, route => route.fulfill({ status: 404, body: 'Missing overlay module' }));
  const call = await page.evaluate(() => {
    overlayPreview.mount();
    overlayPreview.connect();
    const call = overlayPreview.call('show');
    overlayPreview.snapshot();
    return call;
  });
  await reply(page, call, ['notReady', null]);
  await expect(shell(page).getByRole('alert')).toBeVisible();
  expect(await commands(page)).toEqual([]);
  await page.unroute(module);

  await Promise.all([
    page.waitForEvent('load'),
    shell(page).getByRole('button', { name: /retry/i }).click(),
  ]);
  await page.waitForFunction(() => window.overlayPreview);
  await attach(page);
  await expect(host(page)).toHaveJSProperty('open', false);
  await trigger(page).focus();
  await reply(page, await send(page, 'show'), ['ok', true]);
  await expectFocusInside(page);
});
