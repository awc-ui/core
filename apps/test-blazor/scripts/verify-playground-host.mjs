// Run against the parent's newly built/published host, never the older rc.2 lab.
// AWC_BLAZOR_URL=http://127.0.0.1:5194 node apps/test-blazor/scripts/verify-playground-host.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { validateParentOrigin } from '../server/wwwroot/playground/preview.mjs';
const require = createRequire(new URL('../../../packages/blazor/package.json', import.meta.url));
const { parse } = require('parse5');
const origin = process.env.AWC_BLAZOR_URL ?? 'http://127.0.0.1:5194';
assert.ok(validateParentOrigin(origin), 'Use a loopback host origin');
async function get(path) {
  const response = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(60_000), redirect: 'error' });
  assert.equal(response.status, 200, path);
  return response;
}
const manifest = await (await get('/playground/manifest')).json();
assert.equal(manifest.schema, 1);
assert.equal(typeof manifest.version, 'string');
assert.ok(manifest.version.length > 0);
assert.equal(manifest.components.length, 80);
assert.equal(new Set(manifest.components.map(c => c.tag)).size, 80);
assert.deepEqual(manifest.unsupported.map(c => c.tag).sort(), ['awc-chart-series', 'awc-pie-slice', 'awc-ripple', 'awc-sparkline-point']);
function inventory(html) {
  const nodes = [];
  const visit = node => { nodes.push(node); for (const child of node.childNodes ?? []) visit(child); if (node.content) visit(node.content); };
  visit(parse(html));
  return nodes;
}
const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value;
for (const entry of manifest.components) {
  assert.equal(entry.path, `/playground/${entry.tag}`);
  assert.ok(entry.displayName && entry.snippet.includes('<Md'));
  const html = await (await get(entry.path)).text();
  const nodes = inventory(html);
  assert.ok(nodes.some(n => n.tagName === entry.tag), `${entry.tag}: actual target in server HTML`);
  assert.ok(nodes.some(n => n.tagName === 'awc-shell'), `${entry.tag}: real wrapper shell`);
  assert.ok(nodes.some(n => n.tagName === 'template' && attr(n, 'shadowrootmode') === 'open' && n.content?.childNodes.some(c => c.tagName)), `${entry.tag}: real private Core SSR`);
  assert.ok(nodes.some(n => attr(n, 'data-interactive') === 'false'), `${entry.tag}: initial render is prerender`);
  assert.ok(!nodes.some(n => attr(n, 'data-preview-error') !== undefined), `${entry.tag}: no rendered error boundary`);
  console.log(`SSR ${entry.tag}: passed`);
}
for (const tag of [...manifest.unsupported.map(c => c.tag), 'md-unknown-example']) {
  const html = await (await get(`/playground/${tag}`)).text();
  assert.match(html, /Blazor preview unavailable/);
}
const query = await (await get('/playground/awc-button?mode=dark&direction=rtl')).text();
assert.match(query, /data-mode="dark"/); assert.match(query, /dir="rtl"/);
const parentOrigin = 'http://127.0.0.1:4177';
const embedded = await get(`/playground/awc-button?parentOrigin=${encodeURIComponent(parentOrigin)}`);
assert.ok(embedded.headers.get('content-security-policy').includes(`frame-ancestors 'self' ${parentOrigin}`));
assert.equal(embedded.headers.get('x-frame-options'), null);
await embedded.body.cancel();
for (const path of ['/server?parentOrigin=' + encodeURIComponent(parentOrigin),
  '/playground/awc-button?parentOrigin=' + encodeURIComponent('https://example.com'),
  '/playground/awc-button?parentOrigin=' + encodeURIComponent('http://127.0.0.1:4177/')]) {
  const response = await get(path);
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'self'(?:;|$)/);
  await response.body.cancel();
}
console.log(JSON.stringify({ framingPolicy: 'passed', schema: 1, version: manifest.version, prerenderRoutes: 80, unavailableRoutes: 5, queryState: 'passed' }));
