import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const requireCore = createRequire(new URL('../packages/core/package.json', import.meta.url));
const testingSource = readFileSync(requireCore.resolve('@stencil/core/testing'), 'utf8');
const start = testingSource.indexOf('async function startPuppeteerBrowser(config) {');
const end = testingSource.indexOf('\nasync function connectBrowser()', start);
assert.ok(start >= 0 && end > start, 'Locate the installed Stencil browser startup function');

// Exercise the actual installed dependency's startup code with a fake browser.
// Isolating this internal function avoids launching Chromium or changing process.env.
async function startBrowser(puppeteer, env = {}) {
  const startPuppeteerBrowser = vm.runInNewContext(
    `(${testingSource.slice(start, end)})`,
    { process: { env }, import_major: { default: version => Number(version.split('.')[0]) } },
  );
  const config = {
    rootDir: '/test',
    flags: { e2e: true },
    testing: { browserHeadless: 'shell', browserChannel: 'chrome' },
    logger: { debug() {} },
    sys: {
      platformPath: path,
      readFileSync: () => JSON.stringify({ version: '25.11.0' }),
      lazyRequire: { getModulePath: () => '/test/puppeteer', require: () => puppeteer },
    },
  };
  return startPuppeteerBrowser(config);
}

const fakeBrowser = { wsEndpoint: () => 'ws://test-browser' };

test('Stencil awaits Puppeteer 25 executablePath before launching', async () => {
  let launches = 0;
  const browser = await startBrowser({
    executablePath: async () => '/test/chrome',
    launch: async options => {
      assert.equal(options.executablePath, '/test/chrome');
      assert.equal(options.headless, 'shell');
      launches++;
      return fakeBrowser;
    },
  });
  assert.equal(browser, fakeBrowser);
  assert.equal(launches, 1);
});

for (const [name, env, expected] of [
  ['PUPPETEER_EXECUTABLE_PATH takes precedence', {
    PUPPETEER_EXECUTABLE_PATH: '/test/explicit-chrome', CHROME_PATH: '/test/fallback-chrome',
  }, '/test/explicit-chrome'],
  ['CHROME_PATH is respected', { CHROME_PATH: '/test/fallback-chrome' }, '/test/fallback-chrome'],
]) {
  test(name, async () => {
    await startBrowser({
      executablePath: () => assert.fail('An explicit browser path must skip automatic resolution'),
      launch: async options => {
        assert.equal(options.executablePath, expected);
        return fakeBrowser;
      },
    }, env);
  });
}

test('Stencil awaits the channel fallback after executablePath rejects', async () => {
  const calls = [];
  await startBrowser({
    executablePath: async options => {
      calls.push(options);
      if (typeof options !== 'string') throw new Error('Use channel-based resolution');
      return '/test/channel-chrome';
    },
    launch: async options => {
      assert.equal(options.executablePath, '/test/channel-chrome');
      return fakeBrowser;
    },
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[1], 'chrome');
});

// Exercise the installed runtime's callback proxy without compiling Core or
// loading artifacts. This keeps the pnpm patch covered by the existing CI suite.
const clientSource = readFileSync(requireCore.resolve('@stencil/core/internal/client'), 'utf8');
const proxyStart = clientSource.indexOf('var proxyComponent = ');
const proxyEnd = clientSource.indexOf('\n};', proxyStart);
assert.ok(proxyStart >= 0 && proxyEnd > proxyStart, 'Locate the installed Stencil component proxy');
const proxySource = clientSource.slice(proxyStart + 'var proxyComponent = '.length, proxyEnd + 2);
const formCallbacks = ['formAssociatedCallback', 'formResetCallback', 'formDisabledCallback', 'formStateRestoreCallback'];

function formProxy(lazyLoad = true) {
  const refs = new WeakMap();
  const proxyComponent = vm.runInNewContext(`(${proxySource})`, {
    BUILD23: { formAssociated: true, lazyLoad },
    FORM_ASSOCIATED_CUSTOM_ELEMENT_CALLBACKS: formCallbacks,
    getHostRef: host => refs.get(host),
  });
  class Host {}
  if (!lazyLoad) for (const name of formCallbacks) {
    Host.prototype[name] = function(...args) { this.calls.push({ name, args }); };
  }
  proxyComponent(Host, { $flags$: 64 }, 1);
  return () => {
    const host = new Host();
    const calls = host.calls = [];
    const instance = Object.fromEntries(formCallbacks.map(name => [name, function(...args) {
      assert.equal(this, instance, 'Lazy callbacks keep the instance receiver');
      calls.push({ name, args });
    }]));
    let resolveReady;
    const ready = new Promise(resolve => { resolveReady = resolve; });
    const ref = { $onReadyPromise$: ready };
    refs.set(host, ref);
    return {
      host, calls,
      mount() { ref.$lazyInstance$ = instance; },
      async ready() { resolveReady(host); await ready; },
    };
  };
}

for (const [queued, current] of [[true, false], [false, true], [true, true]]) {
  test(`Stencil lazy disabled ${queued} queued before mount cannot replay after current ${current}`, async () => {
    const control = formProxy()();
    control.host.formDisabledCallback(queued);
    assert.deepEqual(control.calls, []);
    control.mount();
    control.host.formDisabledCallback(current);
    const expected = [{ name: 'formDisabledCallback', args: [current] }];
    assert.deepEqual(control.calls, expected, 'Mounted callbacks run synchronously before ready');
    await control.ready();
    assert.deepEqual(control.calls, expected, 'Older ready-promise work must not overwrite or duplicate the current state');
  });
}

for (const values of [[true, false, true], [false, true, false]]) {
  test(`Stencil lazy disabled callbacks before mount deliver only latest ${values.at(-1)}`, async () => {
    const control = formProxy()();
    for (const value of values) control.host.formDisabledCallback(value);
    assert.deepEqual(control.calls, []);
    control.mount();
    await control.ready();
    assert.deepEqual(control.calls, [{ name: 'formDisabledCallback', args: [values.at(-1)] }]);
  });
}

test('Stencil pending disabled callbacks are isolated per host sharing one prototype', async () => {
  const create = formProxy();
  const a = create(), b = create();
  a.host.formDisabledCallback(true);
  b.host.formDisabledCallback(true);
  a.mount();
  a.host.formDisabledCallback(false);
  await a.ready();
  assert.deepEqual(a.calls, [{ name: 'formDisabledCallback', args: [false] }]);
  assert.deepEqual(b.calls, []);
  b.mount();
  await b.ready();
  assert.deepEqual(b.calls, [{ name: 'formDisabledCallback', args: [true] }]);
  b.host.formDisabledCallback(false);
  a.host.formDisabledCallback(true);
  assert.deepEqual(a.calls.map(call => call.args), [[false], [true]]);
  assert.deepEqual(b.calls.map(call => call.args), [[true], [false]]);
});

for (const [name, pending, immediate] of [
  ['formResetCallback', [[], []], []],
  ['formStateRestoreCallback', [['first', 'restore'], ['second', 'restore']], ['current', 'autocomplete']],
  ['formAssociatedCallback', [[{ id: 'first-form' }], [null]], [{ id: 'current-form' }]],
]) {
  test(`Stencil preserves every ${name} invocation and its arguments`, async () => {
    const control = formProxy()();
    control.host.formDisabledCallback(true);
    for (const args of pending) control.host[name](...args);
    control.mount();
    control.host.formDisabledCallback(false);
    control.host[name](...immediate);
    assert.deepEqual(control.calls, [
      { name: 'formDisabledCallback', args: [false] }, { name, args: immediate },
    ]);
    await control.ready();
    assert.deepEqual(control.calls, [
      { name: 'formDisabledCallback', args: [false] }, { name, args: immediate },
      ...pending.map(args => ({ name, args })),
    ], 'Only stale disabled state is coalesced; command/association delivery keeps existing semantics');
  });
}

test('Stencil direct form callbacks stay synchronous and retain each invocation', () => {
  const { host, calls } = formProxy(false)();
  host.formDisabledCallback(true);
  host.formDisabledCallback(false);
  host.formResetCallback();
  host.formResetCallback();
  host.formStateRestoreCallback('state', 'restore');
  assert.deepEqual(calls, [
    { name: 'formDisabledCallback', args: [true] },
    { name: 'formDisabledCallback', args: [false] },
    { name: 'formResetCallback', args: [] },
    { name: 'formResetCallback', args: [] },
    { name: 'formStateRestoreCallback', args: ['state', 'restore'] },
  ]);
});
