import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, validateParentOrigin, validateConfiguration, colorTokens, channel } from '../server/wwwroot/playground/preview.mjs';

const parent = {};
const origin = 'http://127.0.0.1:4177';
const config = { channel, type: 'configure', tag: 'awc-button', mode: 'dark', direction: 'rtl', tokens: { '--md-sys-color-primary': '#123abc' } };
const event = data => ({ source: parent, origin, data });

test('parent origin is an exact HTTP(S) loopback origin', () => {
  for (const value of [origin, 'https://localhost:7443', 'http://[::1]:5194']) assert.equal(validateParentOrigin(value), value);
  for (const value of [null, '', '*', 'null', 'https://example.com', 'http://localhost.evil.test', 'http://127.0.0.1:4177/', 'http://localhost/path', 'http://localhost?x=1', 'http://user@localhost', 'file://localhost', 'http://2130706433', 'http://127.1']) assert.equal(validateParentOrigin(value), null, String(value));
});
test('configure requires the exact parent window, origin, channel and tag', () => {
  assert.deepEqual(validateConfiguration(event(config), parent, origin, 'awc-button'), { mode: 'dark', direction: 'rtl', tokens: config.tokens });
  for (const rejected of [
    { ...event(config), source: {} }, { ...event(config), origin: 'http://127.0.0.1:4178' },
    event({ ...config, tag: 'awc-checkbox' }), event({ ...config, channel: 'other' }), event({ ...config, type: 'ready' }),
    event({ ...config, mode: 'auto' }), event({ ...config, direction: 'auto' }), event(null), event([])
  ]) assert.equal(validateConfiguration(rejected, parent, origin, 'awc-button'), null);
  assert.equal(validateConfiguration(event(config), parent, null, 'awc-button'), null);
});
test('tokens are bounded literal colors; URLs, CSS injection, arbitrary properties and excess entries fail closed', () => {
  for (const tokens of [
    { '--md-sys-color-primary': 'url(https://example.com)' },
    { '--md-sys-color-primary': '#123;display:none' }, { '--md-sys-color-primary': 'var(--x)' },
    { '--md-sys-color-primary': '#12345' }, { '--anything': '#fff' }, { color: '#fff' },
    { '--md-sys-color-primary': { toString: () => '#fff' } }, [],
    Object.fromEntries(Array.from({ length: 33 }, (_, i) => [`--x-${i}`, '#fff']))
  ]) assert.equal(validateConfiguration(event({ ...config, tokens }), parent, origin, 'awc-button'), null);
  for (const value of ['#abc', '#abcd', '#ABCDEF', '#12345678']) assert.ok(validateConfiguration(event({ ...config, tokens: { [colorTokens[0]]: value } }), parent, origin, 'awc-button'));
});
test('bridge waits for interactive attachment, reports resize, clears old tokens and disposes observers/listeners/frames', () => {
  const saved = new Map();
  const listeners = new Map(), frames = new Map(), observers = [], messages = [];
  let frameId = 0, blockSize = 360;
  const style = () => ({ values: new Map(), setProperty(k, v) { this.values.set(k, v); }, removeProperty(k) { this.values.delete(k); } });
  const html = { dataset: {}, style: style() };
  const root = { isConnected: true, dataset: { interactive: 'false' }, style: style(), querySelector: () => null,
    querySelectorAll: () => [{ getAttribute: () => 'attached' }], firstElementChild: { getBoundingClientRect: () => ({ height: blockSize - 64 }) } };
  const parentWindow = { postMessage: (data, target) => messages.push({ data, target }) };
  const win = { parent: parentWindow, addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: (name, fn) => { if (listeners.get(name) === fn) listeners.delete(name); } };
  class Observer { constructor(callback) { this.callback = callback; this.disconnected = false; observers.push(this); } observe() {} disconnect() { this.disconnected = true; } }
  const replacements = { window: win, document: { documentElement: html, getElementById: () => null }, ResizeObserver: Observer, MutationObserver: Observer, getComputedStyle: () => ({ paddingTop: '32px', paddingBottom: '32px' }),
    requestAnimationFrame: fn => { frames.set(++frameId, fn); return frameId; }, cancelAnimationFrame: id => frames.delete(id) };
  for (const [key, value] of Object.entries(replacements)) { saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { value, writable: true, configurable: true }); }
  const tick = () => { const [id, fn] = frames.entries().next().value; frames.delete(id); fn(); };
  try {
    const bridge = connect(root, { tag: 'awc-button', version: '1.1.0', parentOrigin: origin, mode: 'light', direction: 'ltr' });
    tick(); assert.equal(messages.length, 0);
    root.dataset.interactive = 'true'; tick();
    assert.deepEqual(messages[0], { target: origin, data: { channel, type: 'ready', tag: 'awc-button', version: '1.1.0', height: 360 } });
    blockSize = 500; observers[0].callback(); tick(); assert.equal(messages[1].data.type, 'resize'); assert.equal(messages[1].data.height, 500);
    listeners.get('message')({ ...event(config), source: parentWindow });
    assert.equal(html.dir, 'rtl'); assert.equal(root.style.values.get('--md-sys-color-primary'), '#123abc');
    listeners.get('message')({ ...event({ ...config, tokens: {} }), source: parentWindow });
    assert.equal(root.style.values.size, 0); assert.equal(html.style.values.size, 0);
    bridge.dispose(); bridge.dispose();
    assert.equal(listeners.size, 0); assert.equal(frames.size, 0); assert.ok(observers.every(o => o.disconnected));
  } finally {
    for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
  }
});
