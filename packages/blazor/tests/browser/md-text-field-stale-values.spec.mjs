import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { delayServerTransport, observeControlChannel } from './transport-latency.mjs';

const modes = [
  { mode: 'server', route: 'server', runtime: 'Server' },
  { mode: 'wasm', route: 'wasm', runtime: 'WebAssembly' },
  { mode: 'auto-cold', route: 'auto', runtime: 'Server' },
  { mode: 'auto-warm', route: 'auto', runtime: 'WebAssembly' },
];
const latencies = [0, 300, 1000];
const path = '/md-text-field-stale-values';
const freshValue = 'Fresh from the app';
const typed = 'abcdefghij';
const observed = expect.configure({ timeout: 15_000 });
// A key can enqueue an edit and a notification on the same serialized interop channel.
const typingTimeout = rtt => 15_000 + typed.length * 2 * rtt;

async function appTimeline(page) {
  return JSON.parse(await page.getByTestId('timeline').textContent());
}

async function openLab(page, route, runtime, testCase = 'plain', strategy = 'product') {
  await page.goto(`${path}/${route}?case=${testCase}&strategy=${strategy}`, { waitUntil: 'domcontentloaded' });
  const lab = page.locator('#md-text-field-stale-values');
  await expect(lab).toHaveAttribute('data-interactive', 'true', { timeout: 120_000 });
  await expect(lab).toHaveAttribute('data-renderer', runtime);
  if (strategy === 'product') {
    await expect(lab.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
  }
  const input = lab.getByTestId('editor').locator('input');
  await observed(input, 'The attached field must expose a visible native editor').toBeVisible();
  await observed(input).toBeEditable();
  await observed(input).toHaveValue('');
  return input;
}

async function startNativeTrace(input) {
  await input.evaluate(editor => {
    const events = [];
    const frames = [];
    const trace = window.__staleValuesTrace = { events, frames, running: true };
    for (const type of ['keydown', 'input']) {
      editor.addEventListener(type, event => {
        if (event.isTrusted) events.push({ type, key: event.key, value: editor.value, at: performance.now() });
      }, { capture: true });
    }
    function frame(at) {
      if (!trace.running) return;
      if (frames.at(-1)?.value !== editor.value) frames.push({ at, value: editor.value });
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

async function nativeTrace(page) {
  return page.evaluate(() => window.__staleValuesTrace ?? null);
}

async function waitForEntry(page, operation) {
  await observed.poll(async () => (await appTimeline(page)).some(entry => entry.Operation === operation),
    { message: `Razor did not record ${operation}` }).toBe(true);
  return (await appTimeline(page)).find(entry => entry.Operation === operation);
}

async function pressAndDeliver(page, input, key, draft) {
  await input.press(key);
  await observed(input).toHaveValue(draft);
  await observed(page.getByTestId('model')).toHaveText(draft);
}

async function preparePendingPair(page, input) {
  await input.focus();
  await pressAndDeliver(page, input, 'a', 'a');
  await pressAndDeliver(page, input, 'b', 'ab');
  await observed(page.getByTestId('pending')).toHaveText('2');
  const entries = await appTimeline(page);
  expect(entries.filter(entry => entry.Operation === 'callback-start').map(entry => entry.Value)).toEqual(['a', 'ab']);
  expect(entries.filter(entry => entry.Operation === 'callback-complete')).toEqual([]);
}

async function finishCallbacks(page) {
  await page.getByTestId('release-callbacks').click();
  await observed(page.getByTestId('pending')).toHaveText('0');
}

async function typing({ page, input, testCase, rtt }) {
  const text = typed;
  await input.pressSequentially(text, { delay: 30 });
  await input.press('Tab');
  await observed(input).toHaveValue(text);
  await observed(page.getByTestId('model')).toHaveText(text, { timeout: typingTimeout(rtt) });
  await observed(page.getByTestId('input-renders')).toHaveText('10');
  const command = await waitForEntry(page, 'change-command');
  expect(command).toMatchObject({ Value: text, Model: text });
  await observed(page.getByTestId('pending')).toHaveText('0');

  const { events, frames } = await nativeTrace(page);
  const keys = events.filter(event => event.type === 'keydown' && event.key !== 'Tab');
  const drafts = events.filter(event => event.type === 'input');
  expect(keys.map(event => event.key).join('')).toBe(text);
  expect(drafts.map(event => event.value)).toEqual([...text].map((_, index) => text.slice(0, index + 1)));
  for (const [index, draft] of drafts.entries()) {
    expect(draft.at - keys[index].at, `native input for ${keys[index].key}`).toBeLessThan(30);
  }
  for (const [index, frame] of frames.entries()) {
    expect(text.startsWith(frame.value)).toBe(true);
    if (index > 0) expect(frame.value.length, 'a rendered frame rewound the draft').toBeGreaterThanOrEqual(frames[index - 1].value.length);
  }

  const timeline = await appTimeline(page);
  const commands = timeline.filter(entry => entry.Operation === 'change-command');
  expect(commands).toHaveLength(1);
  const assignment = timeline.findIndex(entry => entry.Operation === 'assignment' && entry.Value === text);
  expect(assignment).toBeGreaterThanOrEqual(0);
  expect(assignment).toBeLessThan(timeline.indexOf(commands[0]));
  if (testCase === 'seeded') {
    const starts = timeline.filter(entry => entry.Operation === 'callback-start');
    expect(starts.length).toBeGreaterThan(1);
    expect(starts[0].DelayMs).toBe(1900);
    expect(starts.map(entry => entry.DelayMs).every(ms => ms >= 0 && ms <= 2000)).toBe(true);
    expect(timeline.filter(entry => entry.Operation === 'callback-complete')).toHaveLength(starts.length);
  }
  return text;
}

async function holdEdits(page, values) {
  await page.evaluate(values => {
    for (const value of values) window.__awcLatency.holds.set(value, null);
  }, values);
}

async function waitForHeldEdit(channel, value) {
  await observed.poll(async () => (await channel.calls()).some(call => call.message.value === value &&
    call.held && call.sentAt === undefined), { message: `${value} was not held before .NET invocation` }).toBe(true);
}

async function releaseEdit(page, value) {
  await page.evaluate(value => {
    const holds = window.__awcLatency.holds;
    const release = holds.get(value);
    holds.delete(value);
    release();
  }, value);
}

async function typingCrossing({ page, input, strategy, channel, rtt }) {
  const product = strategy === 'product';
  if (product) await holdEdits(page, Array.from(typed, (_, index) => typed.slice(0, index + 1)));
  await input.pressSequentially(typed, { delay: 30 });
  await input.press('Tab');
  await observed(input).toHaveValue(typed);
  await observed(page.getByTestId('input-renders')).toHaveText('10');
  await observed(page.getByTestId('model')).toHaveText('');

  if (product) {
    await waitForHeldEdit(channel, 'a');
    await releaseEdit(page, 'a');
    await observed.poll(async () => (await channel.calls()).some(call => call.message.type === 'edit' &&
      call.message.value !== 'a' && call.held && call.sentAt === undefined)).toBe(true);
  } else {
    await waitForEntry(page, 'naive-edit-in-flight');
    expect((await appTimeline(page)).filter(entry => entry.Operation === 'naive-queued-draft').at(-1)?.Value).toBe(typed);
    await page.getByTestId('release-naive-edit').click();
  }
  await observed(page.getByTestId('model')).toHaveText('a');
  // The queued draft cannot arrive until after this observation.
  await observed(input).toHaveValue(product ? typed : 'a');

  if (product) {
    await page.evaluate(() => {
      const holds = window.__awcLatency.holds;
      const releases = [...holds.values()];
      holds.clear();
      for (const release of releases) release?.();
    });
  } else {
    await page.getByTestId('flush-naive-typing').click();
  }
  await observed(page.getByTestId('model')).toHaveText(typed, { timeout: typingTimeout(rtt) });
  await observed(input).toHaveValue(typed);
  if (product) expect(await waitForEntry(page, 'change-command')).toMatchObject({ Value: typed, Model: typed });
  await observed(page.getByTestId('pending')).toHaveText('0');
  return 'a';
}

async function deliveredWrite({ page, input, strategy }) {
  await preparePendingPair(page, input);
  await page.getByTestId('write-delivered').click();
  const write = await waitForEntry(page, 'delivered-write');
  expect(write).toMatchObject({ Value: 'a', Pending: 2 });
  await observed(page.getByTestId('model')).toHaveText('a');
  await observed(input).toHaveValue(strategy === 'naive' ? 'a' : 'ab');
  if (strategy === 'product') {
    await input.focus();
    await input.press('End');
    await pressAndDeliver(page, input, 'c', 'abc');
  }
  await finishCallbacks(page);
  await observed(input).toHaveValue(strategy === 'naive' ? 'a' : 'abc');
  if (strategy === 'product') {
    const { events, frames } = await nativeTrace(page);
    const secondDraft = events.find(event => event.type === 'input' && event.value === 'ab');
    expect(secondDraft).toBeDefined();
    expect(frames.filter(frame => frame.at > secondDraft.at).every(frame => frame.value !== 'a')).toBe(true);
  }
  return 'ab';
}

async function freshWrite({ page, input, strategy, channel }) {
  await preparePendingPair(page, input);
  if (strategy === 'product') {
    await holdEdits(page, ['abc']);
  }
  await input.press('c');
  await observed(input).toHaveValue('abc');
  if (strategy === 'product') {
    await waitForHeldEdit(channel, 'abc');
  } else {
    await waitForEntry(page, 'naive-edit-in-flight');
  }
  await observed(page.getByTestId('model')).toHaveText('ab');
  await page.getByTestId('write-fresh').click();
  const write = await waitForEntry(page, 'fresh-write');
  expect(write).toMatchObject({ Value: freshValue, Pending: 2 });
  expect((await appTimeline(page)).filter(entry => entry.Operation === 'assignment').map(entry => entry.Value))
    .toEqual(['a', 'ab']);
  await observed(input).toHaveValue(freshValue);

  if (strategy === 'product') {
    await releaseEdit(page, 'abc');
    await observed.poll(async () => (await channel.calls()).some(call => call.message.value === 'abc' &&
      call.reply?.kind === 'superseded' && call.acknowledgedAt !== undefined)).toBe(true);
  } else {
    await page.getByTestId('release-naive-edit').click();
  }
  const finalValue = strategy === 'naive' ? 'abc' : freshValue;
  await observed(input).toHaveValue(finalValue);
  await observed(page.getByTestId('model')).toHaveText(finalValue);
  await finishCallbacks(page);
  await observed(input).toHaveValue(finalValue);
  return 'ab';
}

async function lateWrite({ page, input }) {
  await preparePendingPair(page, input);
  await page.getByTestId('start-late-write').click();
  expect(await waitForEntry(page, 'late-write-start')).toMatchObject({ Value: 'a', Model: 'ab', Pending: 2 });
  await finishCallbacks(page);
  await observed(input).toHaveValue('ab');
  await observed(page.getByTestId('model')).toHaveText('ab');
  await page.getByTestId('release-late-write').click();
  expect(await waitForEntry(page, 'late-write-complete')).toMatchObject({ Value: 'a', Model: 'a', Pending: 0 });
  await observed(page.getByTestId('model')).toHaveText('a');
  await observed(input).toHaveValue('a');
  return 'ab';
}

async function verifyRoundTrip(channel, value, rtt, runtime) {
  const accepted = call => call.message.type === 'edit' && call.message.value === value &&
    call.reply?.kind === 'accepted' && call.reply.sequence === call.message.sequence &&
    call.acknowledgedAt !== undefined;
  await observed.poll(async () => (await channel.calls()).some(accepted),
    { message: `no measured accepted .NET edit round trip for ${value}` }).toBe(true);
  const call = (await channel.calls()).find(accepted);
  expect(call.requestedAt).toBeLessThanOrEqual(call.sentAt);
  expect(call.sentAt).toBeLessThanOrEqual(call.repliedAt);
  expect(call.repliedAt).toBeLessThanOrEqual(call.acknowledgedAt);
  expect(call.acknowledgedAt - call.delayStartedAt).toBeGreaterThanOrEqual(Math.max(0, rtt - 5));
  if (runtime === 'WebAssembly') {
    const leg = Math.max(0, rtt / 2 - 3);
    expect(call.sentAt - call.delayStartedAt).toBeGreaterThanOrEqual(leg);
    expect(call.acknowledgedAt - call.repliedAt).toBeGreaterThanOrEqual(leg);
  }
  return call;
}

const cases = [
  ['plain', typing],
  ['seeded', typing],
  ['typing-crossing', typingCrossing, 'naive'],
  ['seeded-crossing', typingCrossing, 'naive'],
  ['delivered', deliveredWrite, 'naive'],
  ['fresh', freshWrite, 'naive'],
  ['late-write', lateWrite],
];

async function exercise({ browser, browserName }, testInfo, config, rtt, testCase, check, strategy) {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  const page = await context.newPage();
  const errors = [];
  const failedAssets = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) failedAssets.push({ url: response.url(), status: response.status() });
  });
  const evidence = { requirement: 'FR-56', browser: browserName, ...config, rtt, testCase, strategy, errors, failedAssets };
  let socket;
  let channel;
  let releaseColdDownloads;
  let labOpened = false;
  try {
    if (config.mode === 'auto-warm') {
      await openLab(page, 'wasm', 'WebAssembly');
      await page.waitForFunction(() => Object.keys(localStorage).some(key => key.startsWith('blazor-resource-hash:')),
        null, { timeout: 120_000 });
    }
    if (config.runtime === 'Server') {
      const origin = new URL(testInfo.project.use.baseURL);
      if (browserName === 'chromium' && ['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname)) {
        // The protocol observer fulfills the HTML request. Keep Chromium on
        // the test's loopback WebSocket instead of falling back to long polling.
        await context.grantPermissions(['local-network-access'], { origin: origin.origin });
      }
      socket = await delayServerTransport(page, rtt / 2);
    }
    if (strategy === 'product') {
      channel = await observeControlChannel(page, config.runtime === 'WebAssembly' ? rtt / 2 : 0);
    }
    if (config.mode === 'auto-cold') {
      // Let Blazor read its boot configuration, then keep the first WASM
      // download pending until the delayed Server renderer is active.
      const downloadsReady = new Promise(resolve => { releaseColdDownloads = resolve; });
      evidence.coldDownloads = [];
      await page.route(url => url.pathname.includes('/_framework/') && url.pathname.endsWith('.wasm'), async route => {
        evidence.coldDownloads.push(route.request().url());
        await downloadsReady;
        await route.continue();
      });
    }
    const input = await openLab(page, config.route, config.runtime, testCase, strategy);
    releaseColdDownloads?.();
    labOpened = true;
    const forwardedBefore = socket?.measure();
    await startNativeTrace(input);
    const lastEdit = await check({ page, input, testCase, strategy, channel, rtt });
    if (channel) evidence.roundTrip = await verifyRoundTrip(channel, lastEdit, rtt, config.runtime);
    socket?.assertUsed(forwardedBefore);
    expect(errors).toEqual([]);
    evidence.status = 'passed';
  } finally {
    releaseColdDownloads?.();
    evidence.status ??= 'failed';
    evidence.readiness = await page.evaluate(() => {
      const lab = document.querySelector('#md-text-field-stale-values');
      const shell = lab?.querySelector('awc-shell');
      const host = shell?.querySelector('awc-text-field');
      const input = host?.shadowRoot?.querySelector('input') ?? lab?.querySelector('input');
      return {
        renderer: lab?.getAttribute('data-renderer'),
        interactive: lab?.getAttribute('data-interactive'),
        shellReady: shell?.getAttribute('data-awc-ready'),
        browserPending: host?.hasAttribute('data-awc-browser-pending'),
        editorVisible: Boolean(input?.getClientRects().length && getComputedStyle(input).visibility === 'visible'),
      };
    }).catch(error => ({ error: error.message }));
    if (labOpened) {
      evidence.app = await appTimeline(page).catch(error => ({ error: error.message }));
      evidence.native = await nativeTrace(page).catch(error => ({ error: error.message }));
      if (channel) evidence.interop = await channel.calls().catch(error => ({ error: error.message }));
    }
    socket?.stop();
    await context.close();
    await testInfo.attach(`${testCase}-${strategy}`, { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
  }
}

for (const config of modes) {
  for (const rtt of latencies) {
    for (const [testCase, check, comparison] of cases) {
      scenario(`FR-56 MdTextField stale values: ${config.mode} ${rtt} ms RTT ${testCase}`, engines, async (fixtures, testInfo) => {
        await exercise(fixtures, testInfo, config, rtt, testCase, check, 'product');
        if (comparison) await exercise(fixtures, testInfo, config, rtt, testCase, check, comparison);
      });
    }
  }
}
