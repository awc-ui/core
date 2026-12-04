import { once } from 'node:events';
import { connect, createServer } from 'node:net';
import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { observeControlChannel } from './transport-latency.mjs';

async function interruptibleServer(target) {
  const sockets = new Set();
  const webSockets = [];
  const proxy = createServer(client => {
    const server = connect(Number(target.port), target.hostname);
    sockets.add(client).add(server);
    client.on('error', () => server.destroy());
    server.on('error', () => client.destroy());
    client.on('close', () => { sockets.delete(client); server.destroy(); });
    server.on('close', () => { sockets.delete(server); client.destroy(); });
    let header = '';
    function identify(chunk) {
      header += chunk.toString('latin1');
      const end = header.indexOf('\r\n\r\n');
      if (end < 0 && header.length < 16_384) return;
      client.off('data', identify);
      if (/^GET \/_blazor\?[^\r\n]* HTTP\/1\.1\r\n/i.test(header) &&
          /^upgrade: websocket\r?$/im.test(header.slice(0, end))) {
        webSockets.push({ client, server });
      }
    }
    client.on('data', identify);
    client.pipe(server).pipe(client);
  });
  proxy.listen(0, '127.0.0.1');
  await once(proxy, 'listening');
  return {
    origin: 'http://127.0.0.1:' + proxy.address().port,
    connections: () => webSockets.length,
    interrupt() {
      const socket = webSockets.at(-1);
      socket.client.destroy();
      socket.server.destroy();
    },
    async close() {
      for (const socket of sockets) socket.destroy();
      await new Promise(resolve => proxy.close(resolve));
    },
  };
}

async function installReconnectIndicator(page) {
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const indicator = document.createElement('div');
      indicator.id = 'components-reconnect-modal';
      indicator.hidden = true;
      indicator.addEventListener('components-reconnect-state-changed', event => {
        indicator.dataset.state = event.detail.state;
      });
      document.body.append(indicator);
    }, { once: true });
  });
}

scenario('FR-46 a retained Server circuit resumes ordinary edits after the WebSocket closes', engines, async ({ browser }, testInfo) => {
  const proxy = await interruptibleServer(new URL(testInfo.project.use.baseURL));
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await installReconnectIndicator(page);

    await page.goto(proxy.origin + '/md-text-field-binding/server/prerender-on?provider=browser');
    const shell = page.locator('awc-shell[data-awc-ready~="attached"]');
    await expect(shell).toHaveCount(1);
    const controlId = await shell.getAttribute('data-awc-id');
    const input = shell.locator('md-text-field input');
    const model = page.getByTestId('text-model');
    const commits = page.getByTestId('commit-count');
    await input.fill('Before disconnect');
    await expect(model).toHaveText('Before disconnect');
    await expect(commits).toHaveText('1');
    expect(proxy.connections()).toBe(1);

    proxy.interrupt();
    await expect.poll(proxy.connections, { timeout: 30_000 }).toBeGreaterThan(1);
    // The Blazor reconnect event confirms the retained circuit has rejoined.
    await expect(page.locator('#components-reconnect-modal')).toHaveAttribute('data-state', 'hide');
    await expect(commits).toHaveText('1');
    await input.focus();
    await input.evaluate(element => element.setSelectionRange(element.value.length, element.value.length));
    await input.press('x');
    await expect(input).toHaveValue('Before disconnectx');
    await expect(model).toHaveText('Before disconnectx');
    await expect(shell).toHaveAttribute('data-awc-id', controlId);
    await expect(commits).toHaveText('2');
  } finally {
    await context.close();
    await proxy.close();
  }
});

scenario('FR-46 an expired Server circuit requires confirmation before restoring a pending draft', engines, async ({ browser }, testInfo) => {
  const proxy = await interruptibleServer(new URL(testInfo.project.use.baseURL));
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await installReconnectIndicator(page);
    await page.goto(proxy.origin + '/md-text-field-retry/server?behavior=pending');
    const shell = page.locator('awc-shell[data-awc-ready~="attached"]');
    const input = shell.locator('md-text-field input');
    const attempts = page.getByTestId('acceptance-attempts');
    const model = page.getByTestId('value');
    await expect(shell).toHaveCount(1);
    const originalId = await shell.getAttribute('data-awc-id');
    await input.focus();
    await input.evaluate(element => element.setSelectionRange(element.value.length, element.value.length));
    await input.press('x');
    await expect(input).toHaveValue('Initialx');
    await expect(attempts).toHaveText('1');
    await expect(model).toHaveText('Initial');
    expect(proxy.connections()).toBe(1);

    await context.setOffline(true);
    proxy.interrupt();
    const indicator = page.locator('#components-reconnect-modal');
    await expect(indicator).toHaveAttribute('data-state', /^(?:show|retrying)$/);
    // The Playwright host retains disconnected circuits for 5 seconds.
    // Keep the browser offline long enough for the hub to reject the old circuit.
    await new Promise(resolve => setTimeout(resolve, 6_500));
    await context.setOffline(false);
    await expect(indicator).toHaveAttribute('data-state', 'rejected', { timeout: 35_000 });

    await page.reload();
    await expect(shell).toHaveCount(1);
    await expect(shell).not.toHaveAttribute('data-awc-id', originalId);
    const recovery = page.locator('[data-awc-draft-recovery]');
    await expect(recovery.getByRole('status')).toContainText('Unsaved input');
    await expect(input).toHaveValue('Initial');
    await expect(attempts).toHaveText('0');
    await page.getByRole('button', { name: 'Allow validation' }).click();
    await recovery.getByRole('button', { name: 'Retry' }).click();
    await expect(input).toHaveValue('INITIALX');
    await expect(model).toHaveText('INITIALX');
    await expect(attempts).toHaveText('1');
    await expect(recovery).toHaveCount(0);
  } finally {
    await context.close();
    await proxy.close();
  }
});

scenario('FR-46 a retained circuit reconciles an admitted edit without restarting validation', engines, async ({ browser, browserName }, testInfo) => {
  const proxy = await interruptibleServer(new URL(testInfo.project.use.baseURL));
  const context = await browser.newContext();
  try {
    // The protocol observer synthesizes a document response. Grant loopback
    // access only for this test origin so Chromium keeps the actual WebSocket.
    if (browserName === 'chromium') await context.grantPermissions(['local-network-access'], { origin: proxy.origin });
    const page = await context.newPage();
    const channels = await observeControlChannel(page, 0);
    await installReconnectIndicator(page);
    await page.goto(proxy.origin + '/md-text-field-retry/server?behavior=pending');
    const shell = page.locator('awc-shell[data-awc-ready~="attached"]');
    const input = shell.locator('md-text-field input');
    const attempts = page.getByTestId('acceptance-attempts');
    const model = page.getByTestId('value');
    await expect(shell).toHaveCount(1);
    await input.focus();
    await input.evaluate(element => element.setSelectionRange(element.value.length, element.value.length));
    await input.press('x');
    await expect(attempts).toHaveText('1');
    await expect(model).toHaveText('Initial');

    const edits = async () => (await channels.calls()).filter(call => call.message.type === 'edit');
    await expect.poll(async () => (await edits()).map(call => call.reply)).toEqual([null]);
    proxy.interrupt();
    await expect(page.locator('#components-reconnect-modal')).toHaveAttribute('data-state', 'hide');
    await expect.poll(async () => (await edits()).map(call => call.message.intent)).toEqual([undefined, 'retry']);
    const [original, repeated] = await edits();
    expect(repeated.message).toEqual({ ...original.message, intent: 'retry' });
    await expect(attempts).toHaveText('1');

    await page.getByRole('button', { name: 'Allow validation' }).click();
    await expect(model).toHaveText('INITIALX');
    await expect(input).toHaveValue('INITIALX');
    await expect(attempts).toHaveText('1');
    await input.focus();
    await input.evaluate(element => element.setSelectionRange(element.value.length, element.value.length));
    await input.press('y');
    await expect(model).toHaveText('INITIALXY');
    await expect(attempts).toHaveText('2');
  } finally {
    await context.close();
    await proxy.close();
  }
});

scenario('FR-46 a retained circuit preserves fresh edits while a notification completion is lost', engines, async ({ browser, browserName }, testInfo) => {
  const proxy = await interruptibleServer(new URL(testInfo.project.use.baseURL));
  let context;
  let page;
  try {
    context = await browser.newContext();
    page = await context.newPage();
    const channels = await observeControlChannel(page, 0);
    if (browserName === 'chromium') await context.grantPermissions(['local-network-access'], { origin: proxy.origin });
    await installReconnectIndicator(page);
    await page.goto(proxy.origin + '/md-text-field-retry/server?behavior=pending');
    const shell = page.locator('awc-shell[data-awc-ready~="attached"]');
    const input = shell.locator('md-text-field input');
    const attempts = page.getByTestId('acceptance-attempts');
    const model = page.getByTestId('value');
    await expect(shell).toHaveCount(1);
    await page.evaluate(() => {
      window.__awcLatency.notificationAcknowledgementHolds.set('mdSearch', { holdCount: 0, releaseCount: 0 });
    });
    const acknowledgementCounts = () => page.evaluate(() => {
      const { holdCount, releaseCount } = window.__awcLatency.notificationAcknowledgementHolds.get('mdSearch');
      return { holdCount, releaseCount };
    });
    const edits = async () => (await channels.calls()).filter(call => call.message.type === 'edit');
    const initialNotifications = async () => (await channels.calls()).filter(call =>
      call.message.type === 'notification' && call.message.name === 'mdSearch' && call.message.payload.detail === 'Initialx');

    await input.focus();
    await input.evaluate(element => element.setSelectionRange(element.value.length, element.value.length));
    await input.press('x');
    await expect(attempts).toHaveText('1');
    await expect(model).toHaveText('Initial');
    await expect.poll(acknowledgementCounts).toEqual({ holdCount: 1, releaseCount: 0 });
    const [notification] = await initialNotifications();
    expect(notification.reply).toBeNull();
    expect(notification.acknowledgementHeldAt).toBeDefined();
    expect(notification.acknowledgedAt).toBeUndefined();
    expect(proxy.connections()).toBe(1);

    proxy.interrupt();
    await expect.poll(proxy.connections, { timeout: 30_000 }).toBeGreaterThan(1);
    await expect(page.locator('#components-reconnect-modal')).toHaveAttribute('data-state', 'hide');
    await expect.poll(async () => (await edits()).map(call => call.message.intent)).toEqual([undefined, 'retry']);
    const [original, repeated] = await edits();
    expect(repeated.message).toEqual({ ...original.message, intent: 'retry' });
    await expect(attempts).toHaveText('1');
    await page.getByRole('button', { name: 'Allow validation' }).click();
    await expect(model).toHaveText('INITIALX');
    await expect(input).toHaveValue('INITIALX');
    await expect(attempts).toHaveText('1');

    await input.focus();
    await input.evaluate(element => element.setSelectionRange(element.value.length, element.value.length));
    await input.press('y');
    await expect(input).toBeFocused();
    await expect(model).toHaveText('INITIALXY');
    await expect(input).toHaveValue('INITIALXY');
    await expect(attempts).toHaveText('2');
    expect((await edits()).map(call => call.message)).toEqual([
      original.message, repeated.message, { ...original.message, sequence: 2, value: 'INITIALXy' },
    ]);
    expect(await acknowledgementCounts()).toEqual({ holdCount: 1, releaseCount: 0 });
    expect(await initialNotifications()).toHaveLength(1);
    expect((await initialNotifications())[0].acknowledgedAt).toBeUndefined();

    // A late completion must neither replay the old callback nor stop fresh input.
    await page.evaluate(() => window.__awcLatency.notificationAcknowledgementHolds.get('mdSearch').release());
    await expect.poll(async () => (await initialNotifications())[0].acknowledgedAt).toBeDefined();
    expect(await acknowledgementCounts()).toEqual({ holdCount: 1, releaseCount: 1 });
    await input.evaluate(element => element.setSelectionRange(element.value.length, element.value.length));
    await input.press('z');
    await expect(model).toHaveText('INITIALXYZ');
    await expect(input).toHaveValue('INITIALXYZ');
    await expect(attempts).toHaveText('3');
    expect((await edits()).map(call => [call.message.sequence, call.message.value])).toEqual([
      [1, 'Initialx'], [1, 'Initialx'], [2, 'INITIALXy'], [3, 'INITIALXYz'],
    ]);
    expect(await initialNotifications()).toHaveLength(1);
    await channels.assertUsed();
  } finally {
    try {
      if (page && !page.isClosed()) await testInfo.attach('retained-notification-acknowledgement.json', {
        body: JSON.stringify(await page.evaluate(() => {
          const host = document.querySelector('md-text-field');
          const input = host?.shadowRoot?.querySelector('input');
          const hold = window.__awcLatency?.notificationAcknowledgementHolds.get('mdSearch');
          return {
            calls: window.__awcLatency?.calls,
            acknowledgement: hold && { holdCount: hold.holdCount, releaseCount: hold.releaseCount },
            nativeValue: input?.value, coreValue: host?.value, focused: !!input && host.shadowRoot.activeElement === input,
            model: document.querySelector('[data-testid="value"]')?.textContent,
            attempts: document.querySelector('[data-testid="acceptance-attempts"]')?.textContent,
          };
        }), null, 2),
        contentType: 'application/json',
      });
    } finally {
      try {
        await context?.close();
      } finally {
        await proxy.close();
      }
    }
  }
});
