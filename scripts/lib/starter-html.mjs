import assert from 'node:assert/strict';

// Keep the published CDN pins tied to the starter even for local snapshot builds.
export function packedStarterHtml(html, range, version) {
  const cdn = 'https://cdn.jsdelivr.net/npm/@awc-ui/core@';
  const pins = [...html.matchAll(/https:\/\/cdn\.jsdelivr\.net\/npm\/@awc-ui\/core@(\d+\.\d+\.\d+)\/dist\/md3\/([\w.-]+)/g)];
  assert.deepEqual(pins.map(match => match[2]).sort(), ['md3.css', 'md3.esm.js', 'pre-upgrade.css']);
  const pin = pins[0][1];
  assert(pins.every(match => match[1] === pin), 'Core CDN versions must agree');
  assert.equal(range, '^' + pin, 'CDN pins must match the declared Core dependency');
  // publish.yml stamps snapshot builds with 0.0.0 regardless of the target major.
  if (!/^0\.0\.0-snapshot\.\d{14}\.[0-9a-f]{7,40}$/.test(version)) {
    assert.equal(pin.split('.')[0], version.split('.')[0], 'CDN and candidate need the same major');
  }
  return html.replaceAll(cdn + pin + '/dist/md3/', '/packed-core/');
}
