import { createHash } from 'node:crypto';
import { expect } from '@playwright/test';
import { parse } from 'parse5';

const bridgeModule = /\/_content\/Awc\.Blazor\/v\/[^/]+\/awc-bridge(?:\.[^/.]+)?\.js$/;

export async function delayServerTransport(page, oneWayMs = 150, intercept = (_direction, _message, forward) => forward()) {
  let forwarded = 0;
  let sockets = 0;
  const timers = new Set();
  await page.routeWebSocket(url => url.pathname.endsWith('/_blazor'), client => {
    sockets++;
    const server = client.connectToServer();
    const forward = (direction, target) => message => {
      intercept(direction, message, () => {
        const timer = setTimeout(() => {
          timers.delete(timer);
          forwarded++;
          target.send(message);
        }, oneWayMs);
        timers.add(timer);
      });
    };
    client.onMessage(forward('toServer', server));
    server.onMessage(forward('toPage', client));
  });
  return {
    measure: () => forwarded,
    assertUsed(before) {
      expect(sockets).toBeGreaterThan(0);
      expect(forwarded).toBeGreaterThan(before);
    },
    stop() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    },
  };
}

function originalBridgeUrl(wrappedUrl) {
  const original = new URL(wrappedUrl);
  original.searchParams.set('latencyOriginal', '1');
  return original;
}

function channelSource(original, oneWayMs) {
  return `
import * as bridge from ${JSON.stringify(original.href)};
export * from ${JSON.stringify(original.href)};
const evidence = window.__awcLatency = { calls: [], holds: new Map(), acknowledgementHolds: new Map(), notificationAcknowledgementHolds: new Map(), restoreNotices: [], editFailures: new Map() };
evidence.appliedTiming = new Map();
const lostOutcomes = new Set();
export function receive(id, connection, payload) {
  const message = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const key = id + ":" + message.sequence;
  if (message.type === "outcome" && lostOutcomes.delete(key)) return;
  const result = bridge.receive(id, connection, payload);
  if (result === "applied" && message.type === "snapshot") {
    evidence.appliedTiming.set(id, message.presentation.updateOn ?? "input");
  }
  return result;
}
export function releaseRestoreWindow(json) {
  bridge.releaseRestoreWindow(json);
  evidence.restoreNotices.push(JSON.parse(json));
}
const pause = ${oneWayMs} ? () => new Promise(resolve => setTimeout(resolve, ${oneWayMs})) : null;
export function connect(id, connection, endpoint, ...rest) {
  const delayedEndpoint = {
    async invokeMethodAsync(method, ...args) {
      const message = JSON.parse(args[0]);
      const call = { message, requestedAt: performance.now() };
      evidence.calls.push(call);
      const failure = message.type === "edit" && !message.intent ? evidence.editFailures.get(message.value) : undefined;
      if (failure) {
        evidence.editFailures.delete(message.value);
        call.transportFailure = failure;
        if (failure === "before") throw new Error("The edit did not reach the lab server.");
        if (failure === "never") await new Promise(() => {});
        lostOutcomes.add(id + ":" + message.sequence);
      }
      if (message.type === 'edit' && evidence.holds.has(message.value)) {
        call.held = true;
        const disposition = await new Promise(resolve => { evidence.holds.set(message.value, resolve); });
        if (disposition === 'reject') {
          call.transportFailure = 'held-before';
          throw new Error("The held edit did not reach the lab server.");
        }
      }
      call.delayStartedAt = performance.now();
      if (pause) await pause();
      call.sentAt = performance.now();
      const result = await endpoint.invokeMethodAsync(method, ...args);
      if (failure === "after") throw new Error("The lab edit response was lost.");
      call.repliedAt = performance.now();
      call.reply = result == null ? null : JSON.parse(result);
      // Keep framework WebSocket frames flowing in order. The real endpoint has
      // resolved; this opt-in gate holds only the returned acknowledgement.
      // Notification gates are one-shot: later notifications must keep flowing
      // while the first completion remains withheld across a real reconnect.
      const notificationHold = message.type === "notification"
        ? evidence.notificationAcknowledgementHolds.get(message.name) : undefined;
      // Reconciliation of the same Edit must pass the original call's hold.
      const acknowledgementHold = message.type === "edit"
        ? message.intent === "retry" ? undefined : evidence.acknowledgementHolds.get(message.value)
        : notificationHold?.holdCount === 0 ? notificationHold : undefined;
      if (acknowledgementHold) {
        if (++acknowledgementHold.holdCount !== 1) throw new Error("An acknowledgement was held more than once.");
        call.acknowledgementHeldAt = performance.now();
        await new Promise(resolve => {
          acknowledgementHold.release = () => {
            if (++acknowledgementHold.releaseCount !== 1) throw new Error("An acknowledgement was released more than once.");
            call.acknowledgementReleasedAt = performance.now();
            resolve();
          };
        });
      }
      if (pause) await pause();
      call.acknowledgedAt = performance.now();
      return result;
    }
  };
  return bridge.connect(id, connection, delayedEndpoint, ...rest);
}
`;
}

function withWrapperIntegrity(html, documentUrl, oneWayMs) {
  const document = parse(html, { sourceCodeLocationInfo: true });
  const head = document.childNodes.find(node => node.tagName === 'html').childNodes
    .find(node => node.tagName === 'head');
  const script = head.childNodes.find(node => node.tagName === 'script' &&
    node.attrs.some(attr => attr.name === 'type' && attr.value === 'importmap'));
  if (!script) return html;
  const base = head.childNodes.find(node => node.tagName === 'base')?.attrs.find(attr => attr.name === 'href')?.value;
  const baseUrl = new URL(base ?? documentUrl, documentUrl);
  const { startTag, endTag } = script.sourceCodeLocation;
  const importMap = JSON.parse(html.slice(startTag.endOffset, endTag.startOffset));
  let wrapped = false;
  for (const [specifier, originalDigest] of Object.entries(importMap.integrity ?? {})) {
    const url = new URL(specifier, baseUrl);
    if (!bridgeModule.test(url.pathname)) continue;
    const original = originalBridgeUrl(url);
    const digest = createHash('sha256').update(channelSource(original, oneWayMs)).digest('base64');
    importMap.integrity[specifier] = `sha256-${digest}`;
    // The original module still has to pass the product's published integrity check.
    importMap.integrity[original.href] = originalDigest;
    wrapped = true;
  }
  if (!wrapped) return html;
  const json = JSON.stringify(importMap).replaceAll('<', '\\u003c');
  return html.slice(0, startTag.endOffset) + json + html.slice(endTag.startOffset);
}

// Delay only WASM at the JS/.NET boundary. Server callers pass zero here and
// use the real Blazor WebSocket proxy above. This module exists only in Playwright.
export async function observeControlChannel(page, oneWayMs = 150) {
  let wrapped = 0;
  // Published import maps include resource integrity. Only the bridge entries need
  // additional digests for this test proxy, and all other entries stay as published.
  await page.route('**/*', async route => {
    const request = route.request();
    if (!request.isNavigationRequest() || request.resourceType() !== 'document') return route.fallback();
    const response = await route.fetch();
    const html = await response.text();
    const body = withWrapperIntegrity(html, response.url(), oneWayMs);
    await route.fulfill({ response, body });
  });
  await page.route(url => bridgeModule.test(url.pathname) && !url.searchParams.has('latencyOriginal'), async route => {
    const original = originalBridgeUrl(route.request().url());
    wrapped++;
    await route.fulfill({
      contentType: 'text/javascript',
      body: channelSource(original, oneWayMs),
    });
  });
  return {
    stop() {},
    measure() {},
    calls: () => page.evaluate(() => window.__awcLatency?.calls ?? []),
    restoreNotices: () => page.evaluate(() => window.__awcLatency?.restoreNotices ?? []),
    async assertUsed() {
      expect(wrapped).toBe(1);
      await expect.poll(() => page.evaluate(minimum =>
        (window.__awcLatency?.calls ?? []).some(call => call.acknowledgedAt - call.delayStartedAt >= minimum),
      Math.max(0, 2 * oneWayMs - 5))).toBe(true);
    },
  };
}
