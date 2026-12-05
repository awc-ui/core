import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { loadModules } from './support/bundle.mjs';

const { CIRCUIT_CONNECTION_EVENT, installCircuitReconnection } = await loadModules(['./client/src/reconnection.ts']);
function fixture(t) {
  const dom = new JSDOM('<body></body>');
  t.after(() => dom.window.close());
  const window = dom.window, events = [];
  window.document.addEventListener(CIRCUIT_CONNECTION_EVENT, event => {
    assert.equal(event.target, window.document);
    assert.deepEqual(Object.keys(event.detail), ['state']);
    events.push(event.detail.state);
  });
  return { window, events };
}

test('the default handler is resolved lazily and keeps its receiver and return values', t => {
  const f = fixture(t), options = {}, order = [];
  assert.equal(CIRCUIT_CONNECTION_EVENT, 'awc-circuit-connection-changed');
  f.window.document.addEventListener(CIRCUIT_CONNECTION_EVENT, event => order.push(event.detail.state));
  installCircuitReconnection(f.window, options);
  assert.equal(f.window.Blazor, undefined);
  const downResult = {}, upResult = Promise.resolve('host-up');
  const handler = {
    onConnectionDown() { assert.equal(this, handler); order.push('host-down'); return downResult; },
    onConnectionUp() { assert.equal(this, handler); order.push('host-up'); return upResult; },
  };
  f.window.Blazor = { defaultReconnectionHandler: handler };
  assert.equal(options.reconnectionHandler.onConnectionDown({}), downResult);
  assert.equal(options.reconnectionHandler.onConnectionUp(), upResult);
  assert.equal(f.window.Blazor.defaultReconnectionHandler, handler);
  assert.deepEqual(order, ['down', 'host-down', 'host-up', 'up']);
});

test('host handler receives every argument and its own receiver without changing host options', t => {
  const f = fixture(t), downResult = Promise.resolve('host-down'), upResult = {};
  const retryOptions = Object.freeze({ dialogId: 'host-dialog', maxRetries: 7, retryIntervalMilliseconds: () => 123 });
  const downArgs = [retryOptions, Error('transport'), false, true], upArgs = [{ futureArgument: true }];
  const handler = Object.freeze({
    onConnectionDown(...args) { assert.equal(this, handler); assert.deepEqual(args, downArgs); return downResult; },
    onConnectionUp(...args) { assert.equal(this, handler); assert.deepEqual(args, upArgs); return upResult; },
  });
  Object.defineProperty(f.window, 'Blazor', { get() { throw Error('custom handler must not read the default'); } });
  const configureSignalR = () => {}, circuitHandlers = [], options = { reconnectionHandler: handler, reconnectionOptions: retryOptions, configureSignalR, circuitHandlers };
  installCircuitReconnection(f.window, options);
  const wrapped = options.reconnectionHandler;
  assert.equal(wrapped.onConnectionDown.call({}, ...downArgs), downResult);
  assert.equal(wrapped.onConnectionUp.call({}, ...upArgs), upResult);
  assert.deepEqual(Object.keys(options), ['reconnectionHandler', 'reconnectionOptions', 'configureSignalR', 'circuitHandlers']);
  assert.equal(options.reconnectionOptions, retryOptions);
  assert.equal(options.configureSignalR, configureSignalR);
  assert.equal(options.circuitHandlers, circuitHandlers);
  assert.deepEqual(f.events, ['down', 'up']);
});

test('host exceptions propagate unchanged and a confirmed up is reported once even if its delegate throws', t => {
  const f = fixture(t), downError = Error('host down'), upError = Error('host up');
  const options = { reconnectionHandler: {
    onConnectionDown() { assert.deepEqual(f.events, ['down']); throw downError; },
    onConnectionUp() { throw upError; },
  } };
  installCircuitReconnection(f.window, options);
  assert.throws(() => options.reconnectionHandler.onConnectionDown({}), error => error === downError);
  assert.throws(() => options.reconnectionHandler.onConnectionUp(), error => error === upError);
  assert.deepEqual(f.events, ['down', 'up']);
  assert.throws(() => options.reconnectionHandler.onConnectionUp(), error => error === upError);
  assert.deepEqual(f.events, ['down', 'up']);
});

test('rejected host promises are returned intact without delaying connection observation', async t => {
  const f = fixture(t), failure = Error('host async'), pending = Promise.reject(failure);
  const rejection = assert.rejects(pending, error => error === failure);
  const options = { reconnectionHandler: { onConnectionDown() { return pending; }, onConnectionUp() { return pending; } } };
  installCircuitReconnection(f.window, options);
  assert.equal(options.reconnectionHandler.onConnectionDown({}), pending);
  assert.equal(options.reconnectionHandler.onConnectionUp(), pending);
  assert.deepEqual(f.events, ['down', 'up']);
  await rejection;
});

test('unsolicited and duplicate up callbacks are delegated but do not report recovery', t => {
  const f = fixture(t); let upCalls = 0;
  const options = { reconnectionHandler: { onConnectionDown() {}, onConnectionUp() { upCalls++; } } };
  installCircuitReconnection(f.window, options);
  const handler = options.reconnectionHandler;
  handler.onConnectionUp();
  assert.deepEqual(f.events, []);
  handler.onConnectionDown({});
  handler.onConnectionDown({});
  handler.onConnectionUp();
  handler.onConnectionUp();
  assert.deepEqual(f.events, ['down', 'down', 'up']);
  assert.equal(upCalls, 3);
});

test('local and remote graceful pauses cancel pending recovery and preserve all pause arguments', t => {
  for (const remote of [false, true]) {
    const f = fixture(t), calls = [], retryOptions = {};
    const options = { reconnectionHandler: { onConnectionDown(...args) { calls.push(args); }, onConnectionUp() {} } };
    installCircuitReconnection(f.window, options);
    const handler = options.reconnectionHandler;
    handler.onConnectionDown(retryOptions);
    handler.onConnectionDown(retryOptions, undefined, true, remote);
    handler.onConnectionUp();
    assert.deepEqual(calls, [[retryOptions], [retryOptions, undefined, true, remote]]);
    assert.deepEqual(f.events, ['down', 'cancelled']);
    handler.onConnectionDown(retryOptions);
    handler.onConnectionUp();
    assert.deepEqual(f.events, ['down', 'cancelled', 'down', 'up']);
  }
});

test('repeated initialization is idempotent and a later host replacement remains authoritative', t => {
  const f = fixture(t), options = { reconnectionHandler: { onConnectionDown() {}, onConnectionUp() {} } };
  installCircuitReconnection(f.window, options);
  const wrapped = options.reconnectionHandler;
  installCircuitReconnection(f.window, options);
  assert.equal(options.reconnectionHandler, wrapped);
  wrapped.onConnectionDown({}); wrapped.onConnectionUp();
  assert.deepEqual(f.events, ['down', 'up']);
  const replacement = { onConnectionDown() { return 'replacement'; }, onConnectionUp() {} };
  options.reconnectionHandler = replacement;
  installCircuitReconnection(f.window, options);
  assert.equal(options.reconnectionHandler, replacement);
  assert.equal(options.reconnectionHandler.onConnectionDown(), 'replacement');
  assert.deepEqual(f.events, ['down', 'up']);
});

test('separate documents and circuit options do not share interruption state', t => {
  const first = fixture(t), second = fixture(t);
  const host = { onConnectionDown() {}, onConnectionUp() {} };
  const a = { reconnectionHandler: host }, b = { reconnectionHandler: host };
  installCircuitReconnection(first.window, a); installCircuitReconnection(second.window, b);
  a.reconnectionHandler.onConnectionDown({});
  b.reconnectionHandler.onConnectionUp();
  assert.deepEqual(first.events, ['down']); assert.deepEqual(second.events, []);
  a.reconnectionHandler.onConnectionUp();
  assert.deepEqual(first.events, ['down', 'up']); assert.deepEqual(second.events, []);
});

test('a reentrant interruption or pause cannot be completed by an older up callback', t => {
  for (const paused of [false, true]) {
    const f = fixture(t); let again = true;
    const options = { reconnectionHandler: {
      onConnectionDown() {},
      onConnectionUp() { if (again) { again = false; options.reconnectionHandler.onConnectionDown({}, undefined, paused); } },
    } };
    installCircuitReconnection(f.window, options);
    options.reconnectionHandler.onConnectionDown({});
    options.reconnectionHandler.onConnectionUp();
    assert.deepEqual(f.events, ['down', paused ? 'cancelled' : 'down']);
    options.reconnectionHandler.onConnectionUp();
    assert.deepEqual(f.events, paused ? ['down', 'cancelled'] : ['down', 'down', 'up']);
  }
});

test('observer and reporting failures do not replace host returns or exceptions', t => {
  const f = fixture(t), result = {}, failure = Error('host failure');
  f.window.document.dispatchEvent = () => { throw Error('observer failure'); };
  f.window.console.error = () => { throw Error('report failure'); };
  const options = { reconnectionHandler: { onConnectionDown() { return result; }, onConnectionUp() { throw failure; } } };
  installCircuitReconnection(f.window, options);
  assert.equal(options.reconnectionHandler.onConnectionDown({}), result);
  assert.throws(() => options.reconnectionHandler.onConnectionUp(), error => error === failure);
});
