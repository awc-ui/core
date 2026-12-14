import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';
import { delayServerTransport, observeControlChannel } from './transport-latency.mjs';

const form = '#submit-flush-lab';
const route = '/submit-flush-lab';
const latest = 'Latest accepted name';

async function openLab(page, query = '') {
  await page.goto(route + query, { waitUntil: 'commit' });
  await expect(page.getByTestId('interactive')).toHaveAttribute('data-interactive', 'true');
  await expect(page.locator(form).locator('awc-shell[data-awc-kind="awc-text-field"]').first()).toHaveAttribute('data-awc-ready', /\battached\b/);
  return page.getByRole('textbox', { name: 'Name', exact: true });
}

async function checkSaved(page, value = latest) {
  await expect(page.getByTestId('submit-count')).toHaveText('1');
  await expect(page.getByTestId('saved-value')).toHaveText(value);
  await expect(page.locator('[data-awc-submit-pending]')).toHaveCount(0);
}

async function realConnection(browser, test, intercept) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const transport = await delayServerTransport(page, 150, intercept);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await test(page, transport);
    transport.assertUsed(0);
    expect(errors).toEqual([]);
  } finally {
    transport.stop();
    await context.close();
  }
}

async function recordSubmits(page) {
  await page.addInitScript(() => {
    window.awcSubmits = [];
    document.addEventListener('submit', event => {
      if (event.target.id === 'submit-flush-lab') {
        window.awcSubmits.push({
          id: event.submitter?.id ?? null,
          name: event.submitter?.name ?? null,
          value: event.submitter?.value ?? null,
          noValidate: event.submitter?.formNoValidate ?? null,
        });
      }
    }, true);
  });
}

scenario('FR-19 each submit entry point flushes a change-mode draft at 300 ms RTT', engines, async ({ browser }) => {
  await realConnection(browser, async (page, transport) => {
    for (const submit of ['Enter', 'native', 'requestSubmit', 'MdButton']) {
      const input = await openLab(page, '?ordinary=true&change=true');
      const before = transport.measure();
      await input.fill(latest);
      if (submit === 'Enter') await input.press('Enter');
      else if (submit === 'requestSubmit') await page.locator(form).evaluate(element => element.requestSubmit());
      else if (submit === 'MdButton') await page.getByRole('button', { name: 'Save with MdButton' }).click();
      else await page.locator('#native-submit').click();
      await checkSaved(page);
      transport.assertUsed(before);
    }
  });
});

scenario('FR-19 a slow contract announces the hold and replays once with the original submitter', engines, async ({ browser }) => {
  await realConnection(browser, async page => {
    await recordSubmits(page);
    const input = await openLab(page, '?hold=true&save=true&CheckNativeValidation=true');
    await input.fill(latest);
    await page.locator('#native-submit').click();
    await expect(page.locator('#native-required')).toBeFocused();
    await expect(page.getByTestId('submit-count')).toHaveText('0');
    await page.locator('#skip-validation').click();
    await expect(page.getByTestId('acceptance-count')).toHaveText('1');
    await expect(page.locator('[data-awc-submit-pending]')).toHaveText('Pending');
    await page.getByTestId('read-pending').click();
    await expect(page.getByTestId('managed-pending')).toHaveText('true');
    await expect(page.getByTestId('accepted-value')).toHaveText('Initial');
    await expect(page.getByTestId('submit-count')).toHaveText('0');
    expect(await page.evaluate(() => window.awcSubmits)).toEqual([]);

    await page.getByTestId('release-acceptance').click();
    await checkSaved(page);
    await expect(page.getByTestId('business-pending')).toHaveText('true');
    await expect(page.getByTestId('managed-pending')).toHaveText('false');
    expect(await page.evaluate(() => window.awcSubmits)).toEqual([
      { id: 'skip-validation', name: 'intent', value: 'skip', noValidate: true },
    ]);
    await page.getByTestId('release-save').click();
    await expect(page.getByTestId('business-pending')).toHaveText('false');
    await checkSaved(page);
  });
});

scenario('FR-19 a held edit acknowledgement blocks the queued draft and supports retry', engines, async ({ browser, browserName }, testInfo) => {
  const requests = [];
  const intercept = (direction, frame, forward) => {
    // BlazorPack embeds the JSON passed to and from Receive in the binary frames.
    const payload = frame.toString().replaceAll('\\u0022', '"').replaceAll('\\"', '"');
    if (direction === 'toServer') {
      const match = payload.match(/"type":"submitRequested","formKey":"([^"]+)"(?:,"after":(\{[^}]+\}))?/);
      if (match) requests.push({ key: match[1], after: match[2] && JSON.parse(match[2]) });
    }
    forward();
  };
  await realConnection(browser, async page => {
    const origin = new URL(testInfo.project.use.baseURL);
    if (browserName === 'chromium' && ['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname)) {
      // The protocol observer fulfills HTML. Keep Chromium on the actual
      // loopback WebSocket instead of its long-polling fallback.
      await page.context().grantPermissions(['local-network-access'], { origin: origin.origin });
    }
    const channel = await observeControlChannel(page, 0);
    const input = await openLab(page, '?ordinary=true');
    await page.evaluate(() => {
      window.__awcLatency.acknowledgementHolds.set('First edit', { holdCount: 0, releaseCount: 0 });
    });
    await input.fill('First edit');
    await expect.poll(() => page.evaluate(() =>
      typeof window.__awcLatency.acknowledgementHolds.get('First edit').release === 'function')).toBe(true);
    const firstEdit = (await channel.calls()).find(call => call.message.type === 'edit' && call.message.sequence === 1);
    const firstOutcome = firstEdit.reply.kind;
    expect(firstOutcome).toBe('accepted');
    expect(firstEdit.reply).toMatchObject({ type: 'outcome', sequence: 1 });
    const acknowledgementCounts = () => page.evaluate(() => {
      const { holdCount, releaseCount } = window.__awcLatency.acknowledgementHolds.get('First edit');
      return { holdCount, releaseCount };
    });
    expect(await acknowledgementCounts()).toEqual({ holdCount: 1, releaseCount: 0 });
    await input.fill(latest);
    await page.locator(form).evaluate(element => element.requestSubmit());
    await expect(page.locator('[data-awc-submit-pending]')).toHaveText('Pending');
    await expect(page.getByTestId('submit-count')).toHaveText('0');
    await expect.poll(() => requests.length).toBe(1);
    expect(requests[0].after.sequence).toBeGreaterThan(1);

    await page.locator('#native-submit').click();
    await expect.poll(() => requests.length).toBe(2);
    expect(requests[1].key).not.toBe(requests[0].key);
    expect(requests[1].after).toEqual(requests[0].after);
    expect((await channel.calls()).filter(call => call.message.type === 'edit')).toHaveLength(1);
    await page.evaluate(() => window.__awcLatency.acknowledgementHolds.get('First edit').release());
    await checkSaved(page);

    await page.getByRole('button', { name: 'Submit native form' }).click();
    await expect(page.getByTestId('native-count')).toHaveText('1');
    expect(requests).toHaveLength(2);
    expect(await acknowledgementCounts()).toEqual({ holdCount: 1, releaseCount: 1 });
    await channel.assertUsed();
    await testInfo.attach('held-acknowledgement.json', {
      body: JSON.stringify({ acknowledgement: await acknowledgementCounts(), requests, calls: await channel.calls() }, null, 2),
      contentType: 'application/json',
    });
  }, intercept);
});

scenario('FR-19 a pre-attachment draft is adopted before the pending form replays', engines, async ({ browser }) => {
  await realConnection(browser, async page => {
    await gateBlazor(page);
    let openBridge;
    const bridgeGate = new Promise(resolve => { openBridge = resolve; });
    await page.route(url => /\/awc-bridge(?:\.[^/.]+)?\.js$/.test(url.pathname), async blocked => {
      await bridgeGate;
      await blocked.continue();
    });
    try {
      await page.goto(route, { waitUntil: 'commit' });
      await expect(page.getByTestId('interactive')).toHaveAttribute('data-interactive', 'false');
      await page.evaluate(async () => {
        const { library } = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
        const asset = new URL(`_content/Awc.Blazor/v/${library}/core/components/awc-text-field.js`, document.baseURI);
        const { defineCustomElement } = await import(asset.href);
        if (!customElements.get('awc-text-field')) defineCustomElement();
      });
      const field = page.locator(form).locator('awc-shell[data-awc-kind="awc-text-field"]');
      await expect(field).toHaveAttribute('data-awc-ready', /\bcapture-ready\b/);
      await field.locator('input').fill(latest);
      await expect.poll(() => page.evaluate(() => typeof window.awcStartBlazor)).toBe('function');
      await page.evaluate(() => window.awcStartBlazor());
      await expect(page.getByTestId('interactive')).toHaveAttribute('data-interactive', 'true');
      await expect(field).not.toHaveAttribute('data-awc-ready', /\battached\b/);
      await expect(field.locator('input')).toHaveValue(latest);
      await page.locator('#native-submit').click();
      await expect(page.getByTestId('submit-count')).toHaveText('0');
      openBridge();
      await expect(field).toHaveAttribute('data-awc-ready', /\battached\b/);
      await checkSaved(page);
    } finally {
      openBridge();
    }
  });
});

scenario('FR-19 a form waits for every field and a rejected draft cannot save the old model', engines, async ({ browser }) => {
  await realConnection(browser, async page => {
    const input = await openLab(page, '?Change=true&Multiple=true&Reject=true');
    const second = page.getByRole('textbox', { name: 'Second name' });
    await expect(second).toBeEditable();
    await input.fill('Invalid');
    await second.fill('Second draft');
    await page.locator(form).evaluate(element => element.requestSubmit());
    await expect(page.locator('[data-awc-submit-pending]')).toHaveText('Pending');
    await expect(page.getByTestId('submit-count')).toHaveText('0');
    await expect(page.getByTestId('accepted-value')).toHaveText('Initial');
    await input.fill(latest);
    await page.locator('#native-submit').click();
    await checkSaved(page);
    await expect(page.getByTestId('second-saved-value')).toHaveText('Second draft');
  });
});

scenario('NFR-1 unloading a held form abandons its submit', engines, async ({ browser }) => {
  await realConnection(browser, async page => {
    await page.addInitScript(() => {
      document.addEventListener('submit', event => {
        if (event.target.id === 'submit-flush-lab') sessionStorage.setItem('awc-submit-replayed', 'true');
      }, true);
    });
    const input = await openLab(page, '?hold=true');
    await input.fill(latest);
    await page.locator('#native-submit').click();
    await expect(page.locator('[data-awc-submit-pending]')).toHaveText('Pending');
    await expect(page.getByTestId('submit-count')).toHaveText('0');
    await openLab(page, '?ordinary=true');
    await expect(page.getByTestId('submit-count')).toHaveText('0');
    await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Initial');
    expect(await page.evaluate(() => sessionStorage.getItem('awc-submit-replayed'))).toBeNull();
  });
});

scenario('FR-19 replay preserves an enhanced POST and its FormName and submitter', engines, async ({ browser }) => {
  await realConnection(browser, async page => {
    await page.goto('/submit-flush-post', { waitUntil: 'commit' });
    await expect(page.locator('awc-shell[data-awc-kind="awc-text-field"]')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await page.evaluate(() => { window.awcSameDocument = true; });
    await page.getByRole('textbox', { name: 'Posted name' }).fill(latest);
    const posts = [];
    page.on('request', request => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === '/submit-flush-post') posts.push(request);
    });
    await page.getByRole('button', { name: 'Post draft' }).click();
    await expect(page.getByTestId('posted-draft')).toHaveText(latest);
    await expect(page.getByTestId('posted-intent')).toHaveText('save');
    expect(await page.evaluate(() => window.awcSameDocument)).toBe(true);
    expect(posts).toHaveLength(1);
    expect(posts[0].resourceType()).toBe('fetch');
  });
});

scenario('FR-19 removing an enrolled field replaces a hold with a retry outcome', engines, async ({ browser }) => {
  await realConnection(browser, async page => {
    await recordSubmits(page);
    const input = await openLab(page, '?hold=true&Multiple=true');
    const second = page.getByRole('textbox', { name: 'Second name' });
    const secondShell = page.locator('awc-shell').filter({ has: second });
    await expect(secondShell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await input.fill(latest);
    await page.locator('#native-submit').click();
    await expect(page.locator('[data-awc-submit-pending]')).toHaveText('Pending');
    await page.getByTestId('read-pending').click();
    await expect(page.getByTestId('managed-pending')).toHaveText('true');

    // Remove the enrolled control from the form while keeping its Blazor component alive.
    const host = secondShell.locator('awc-text-field');
    await host.evaluate(element => element.setAttribute('form', 'no-such-form'));
    const retry = page.locator('[data-awc-submit-retry]');
    await expect(retry).toHaveText('Retry');
    await expect(retry).toHaveAttribute('role', 'status');
    await expect(page.locator('[data-awc-submit-pending]')).toHaveCount(0);
    await page.getByTestId('read-pending').click();
    await expect(page.getByTestId('managed-pending')).toHaveText('false');
    await expect(page.getByTestId('accepted-value')).toHaveText('Initial');

    await page.getByTestId('release-acceptance').click();
    await expect(page.getByTestId('accepted-value')).toHaveText(latest);
    await page.getByTestId('read-pending').click();
    await expect(page.getByTestId('managed-pending')).toHaveText('false');
    await expect(page.getByTestId('submit-count')).toHaveText('0');
    expect(await page.evaluate(() => window.awcSubmits)).toEqual([]);

    await host.evaluate(element => element.removeAttribute('form'));
    await page.locator('#native-submit').click();
    await checkSaved(page);
    await expect(retry).toHaveCount(0);
    expect(await page.evaluate(() => window.awcSubmits)).toHaveLength(1);
  });
});

scenario('FR-19 a missing decision announces waiting and expires without replay', engines, async ({ browser }) => {
  let releaseDecision;
  let blocked = false;
  const intercept = (direction, frame, forward) => {
    const payload = frame.toString().replaceAll('\\u0022', '"').replaceAll('\\"', '"');
    if (!blocked && direction === 'toPage' && payload.includes('"type":"submitDecision"')) {
      blocked = true;
      releaseDecision = forward;
      return;
    }
    forward();
  };
  await realConnection(browser, async (page, transport) => {
    await recordSubmits(page);
    const input = await openLab(page, '?ordinary=true&change=true');
    await input.fill(latest);
    await page.locator('#native-submit').click();
    await expect.poll(() => !!releaseDecision).toBe(true);

    const waiting = page.locator('[data-awc-submit-waiting]');
    const retry = page.locator('[data-awc-submit-retry]');
    await expect(waiting).toHaveText('Pending', { timeout: 4_000 });
    await expect(waiting).toHaveAttribute('role', 'status');
    await expect(page.locator('[data-awc-submit-pending]')).toHaveCount(0);
    await expect(page.getByTestId('submit-count')).toHaveText('0');
    await expect(retry).toHaveText('Retry', { timeout: 8_000 });
    await expect(waiting).toHaveCount(0);

    const before = transport.measure();
    releaseDecision();
    await expect.poll(transport.measure).toBeGreaterThan(before);
    await expect(retry).toHaveText('Retry');
    await expect(page.getByTestId('submit-count')).toHaveText('0');
    expect(await page.evaluate(() => window.awcSubmits)).toEqual([]);

    await page.locator('#native-submit').click();
    await checkSaved(page);
    await expect(retry).toHaveCount(0);
    expect(await page.evaluate(() => window.awcSubmits)).toHaveLength(1);
  }, intercept);
});

scenario('FR-19 browser expiry clears the managed hold when its decision was lost', engines, async ({ browser }) => {
  let lostHold;
  const intercept = (direction, frame, forward) => {
    const payload = frame.toString().replaceAll('\\u0022', '"').replaceAll('\\"', '"');
    if (!lostHold && direction === 'toPage' && payload.includes('"type":"submitDecision"') &&
        payload.includes('"decision":"hold"')) {
      lostHold = forward;
      return;
    }
    forward();
  };
  await realConnection(browser, async page => {
    await recordSubmits(page);
    const input = await openLab(page, '?hold=true');
    await input.fill(latest);
    await page.locator('#native-submit').click();
    await expect.poll(() => !!lostHold).toBe(true);
    await page.getByTestId('read-pending').click();
    await expect(page.getByTestId('managed-pending')).toHaveText('true');
    await expect(page.locator('[data-awc-submit-waiting]')).toHaveText('Pending');

    await expect(page.locator('[data-awc-submit-retry]')).toHaveText('Retry', { timeout: 8_000 });
    await page.getByTestId('read-pending').click();
    await expect(page.getByTestId('managed-pending')).toHaveText('false');
    await expect(page.getByTestId('accepted-value')).toHaveText('Initial');
    await expect(page.getByTestId('submit-count')).toHaveText('0');

    lostHold();
    await page.getByTestId('release-acceptance').click();
    await expect(page.getByTestId('accepted-value')).toHaveText(latest);
    expect(await page.evaluate(() => window.awcSubmits)).toEqual([]);
    await page.locator('#native-submit').click();
    await checkSaved(page);
    await expect(page.locator('[data-awc-submit-retry]')).toHaveCount(0);
  }, intercept);
});
