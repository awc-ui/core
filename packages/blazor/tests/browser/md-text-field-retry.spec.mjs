import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { observeControlChannel } from './transport-latency.mjs';

const draft = 'Initialx';
const normalized = 'INITIALX';

async function append(input, key) {
  await input.focus();
  await input.evaluate(element => element.setSelectionRange(element.value.length, element.value.length));
  await input.press(key);
}

const modes = [
  { path: 'server', runtime: 'Server' },
  { path: 'wasm', runtime: 'WebAssembly' },
  { path: 'auto', runtime: 'Server', cold: true },
  { path: 'auto', runtime: 'WebAssembly', warm: true },
];

for (const { path, runtime, cold, warm } of modes) {
  scenario('FR-24 retries only known uncommitted edits on ' + path + ' (' + runtime + ')', engines, async ({ browser }) => {
    let context;
    let page;
    let channels;
    let input;
    let notice;
    let value;
    let attempts;
    const errors = [];

    async function newPage() {
      await context?.close();
      context = await browser.newContext();
      page = await context.newPage();
      channels = await observeControlChannel(page, 0);
      page.on('pageerror', error => errors.push(error.message));
      input = page.getByRole('textbox', { name: 'Name' });
      notice = page.locator('[data-awc-edit-retry]');
      value = page.getByTestId('value');
      attempts = page.getByTestId('acceptance-attempts');
      if (cold) {
        const coldPage = page;
        await coldPage.route(url => url.pathname.includes('/_framework/') && url.pathname.endsWith('.wasm'), async route => {
          await new Promise(resolve => setTimeout(resolve, 2_000));
          if (!coldPage.isClosed()) await route.continue();
        });
      }
    }

    async function open(behavior) {
      if (cold || !page) await newPage();
      await page.goto('/md-text-field-retry/' + path + '?behavior=' + behavior, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#retry-probe')).toHaveAttribute('data-renderer', runtime, { timeout: 30_000 });
      await expect(page.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
    }

    async function retry() {
      await expect(notice).toContainText('Unsaved input');
      await expect(input).toHaveValue(draft);
      await notice.getByRole('button', { name: 'Retry' }).click();
      await expect(notice).toHaveCount(0);
      const edits = (await channels.calls()).filter(call => call.message.type === 'edit');
      expect(edits).toHaveLength(2);
      const [first, replay] = edits;
      expect(replay.message).toEqual({ ...first.message, intent: 'retry' });
    }

    try {
      if (warm) {
        await newPage();
        await page.goto('/md-text-field-retry/wasm');
        await expect(page.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
      }
      for (const behavior of ['throw', 'cancel', 'retryable']) {
        await open(behavior);
        await append(input, 'x');
        await expect(value).toHaveText('Initial');
        await expect(attempts).toHaveText('1');
        await retry();
        await expect(value).toHaveText(normalized);
        await expect(input).toHaveValue(normalized);
        await expect(attempts).toHaveText('2');
      }
      for (const failure of ['before', 'after']) {
        await open('transport');
        await page.evaluate(({ draft, failure }) => window.__awcLatency.editFailures.set(draft, failure), { draft, failure });
        await append(input, 'x');
        const before = failure === 'before';
        await expect(value).toHaveText(before ? 'Initial' : normalized);
        await expect(attempts).toHaveText(before ? '0' : '1');
        await retry();
        await expect(attempts).toHaveText(before ? '0' : '1');
        await expect(value).toHaveText(before ? 'Initial' : normalized);
        if (before) {
          const unresolved = page.locator('[data-awc-edit-unresolved]');
          await expect(unresolved).toContainText('Unsaved input');
          await append(input, 'y');
          await expect(unresolved).toHaveCount(0);
          await expect(value).toHaveText('INITIALXY');
          await expect(attempts).toHaveText('1');
        } else {
          await expect(input).toHaveValue(normalized);
        }
      }
      expect(errors).toEqual([]);
    } finally {
      await context?.close();
    }
  });
}

scenario('FR-27 abandons a never-settling interop request without replaying unknown work', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const channels = await observeControlChannel(page, 0);
  try {
    await page.goto('/md-text-field-retry/server?behavior=transport');
    await expect(page.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
    const abandonMs = await page.locator('meta[name="awc-config"]').evaluate(meta => JSON.parse(meta.content).abandonmentMs);
    const input = page.getByRole('textbox', { name: 'Name' });
    const notice = page.locator('[data-awc-edit-retry]');
    await page.evaluate(value => window.__awcLatency.editFailures.set(value, 'never'), draft);
    await append(input, 'x');
    await expect(notice).toBeVisible({ timeout: abandonMs + 5_000 });
    await expect(page.getByTestId('acceptance-attempts')).toHaveText('0');
    await notice.getByRole('button', { name: 'Retry' }).click();
    await expect(notice).toHaveCount(0);
    await expect(page.getByTestId('acceptance-attempts')).toHaveText('0');
    const [first, repeat] = (await channels.calls()).filter(call => call.message.type === 'edit');
    expect(repeat.message).toEqual({ ...first.message, intent: 'retry' });
    await append(input, 'y');
    await expect(page.getByTestId('value')).toHaveText('INITIALXY');
    await expect(page.getByTestId('acceptance-attempts')).toHaveText('1');
  } finally {
    await context.close();
  }
});

scenario('FR-24 recovers a lost terminal outcome after the admission response returns', engines, async ({ browser }) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const channels = await observeControlChannel(page, 0);
    await page.goto('/md-text-field-retry/server?behavior=transport');
    await expect(page.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
    const abandonMs = await page.locator('meta[name="awc-config"]').evaluate(meta => JSON.parse(meta.content).abandonmentMs);
    const input = page.getByRole('textbox', { name: 'Name' });
    const notice = page.locator('[data-awc-edit-retry]');
    await page.evaluate(value => window.__awcLatency.editFailures.set(value, 'outcome'), draft);
    await append(input, 'x');
    await expect(page.getByTestId('value')).toHaveText(normalized);
    await expect(input).toHaveValue(draft);
    await expect(notice).toBeVisible({ timeout: abandonMs + 5_000 });
    const [first] = (await channels.calls()).filter(call => call.message.type === 'edit');
    expect(first.reply).toBeNull();
    expect(first.acknowledgedAt).toBeGreaterThanOrEqual(first.sentAt);
    await notice.getByRole('button', { name: 'Retry' }).click();
    await expect(input).toHaveValue(normalized);
    await expect(notice).toHaveCount(0);
    await expect(page.getByTestId('acceptance-attempts')).toHaveText('1');
    const [original, replay] = (await channels.calls()).filter(call => call.message.type === 'edit');
    expect(replay.message).toEqual({ ...original.message, intent: 'retry' });
  } finally {
    await context.close();
  }
});

scenario('FR-46 offers the newer unsent edit after an earlier interop invocation fails', engines, async ({ browser }) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const channels = await observeControlChannel(page, 0);
    await page.goto('/md-text-field-retry/server?behavior=transport');
    await expect(page.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
    const abandonMs = await page.locator('meta[name="awc-config"]').evaluate(meta => JSON.parse(meta.content).abandonmentMs);
    const input = page.getByRole('textbox', { name: 'Name' });
    const notice = page.locator('[data-awc-edit-retry]');
    await page.evaluate(value => window.__awcLatency.editFailures.set(value, 'never'), draft);
    await append(input, 'x');
    await expect.poll(async () => (await channels.calls()).filter(call => call.message.type === 'edit').length).toBe(1);
    await append(input, 'y');
    await expect(input).toHaveValue('Initialxy');
    await expect(notice).toBeVisible({ timeout: abandonMs + 5_000 });
    await expect(page.getByTestId('acceptance-attempts')).toHaveText('0');
    await notice.getByRole('button', { name: 'Retry' }).click();
    await expect(input).toHaveValue('INITIALXY');
    await expect(page.getByTestId('value')).toHaveText('INITIALXY');
    await expect(page.getByTestId('acceptance-attempts')).toHaveText('1');
    await expect(notice).toHaveCount(0);
    const [original, admitted] = (await channels.calls()).filter(call => call.message.type === 'edit');
    expect(admitted.message).toEqual({ ...original.message, sequence: original.message.sequence + 1, value: 'Initialxy' });
  } finally {
    await context.close();
  }
});
