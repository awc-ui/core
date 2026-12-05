import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { findTextHooks } from '../../scripts/test-hooks.mjs';

// Story 1.11 (AD-8): client/build.mjs writes the early module and copies the font sheet beside the
// bundle, so Awc.Blazor.Assets.targets maps both to _content/Awc.Blazor/v/<Version>/ and MdHead
// links them. The package-content check applies findTextHooks to every Library script, so the
// early module must pass it. No .NET is involved.
const dist = (file) => fileURLToPath(new URL(`../../src/Awc.Blazor/wwwroot/dist/${file}`, import.meta.url));
const source = (file) => fileURLToPath(new URL(`../../client/src/${file}`, import.meta.url));

test('the early module is built, non-empty, and free of test hooks', () => {
  const early = dist('awc-early.js');
  assert.ok(existsSync(early), `missing ${early}; run pnpm --filter @awc-ui/blazor build`);
  const text = readFileSync(early, 'utf8');
  assert.notEqual(text.trim(), '', 'awc-early.js is empty');
  assert.deepEqual(findTextHooks(text), []);
});

test('the font sheet is copied unchanged and loads only the icon font, by a relative URL', () => {
  const built = dist('awc-fonts.css');
  assert.ok(existsSync(built), `missing ${built}; run pnpm --filter @awc-ui/blazor build`);
  const text = readFileSync(built, 'utf8');
  assert.equal(text, readFileSync(source('awc-fonts.css'), 'utf8'));
  const urls = [...text.matchAll(/url\(\s*(['"]?)([^'")]*)\1\s*\)/g)].map((match) => match[2]);
  assert.deepEqual(urls, ['fonts/material-symbols-outlined.woff2']);
  // Exactly one url(), counted without parsing, so a malformed one is not missed.
  assert.equal(text.match(/url\(/g)?.length, 1);
});

// Review B11: the font face is the package's own, from material-symbols' outlined.css; only the
// url() differs, since the font is served beside the sheet under fonts/.
function fontFaces(css) {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body]) => Object.fromEntries(body
    .split(';')
    .map((declaration) => declaration.trim())
    .filter(Boolean)
    .map((declaration) => {
      const colon = declaration.indexOf(':');
      const value = declaration.slice(colon + 1).trim().replace(/"/g, "'").replace(/\s+/g, ' ').replace(/url\([^)]*\)/g, 'url()');
      return [declaration.slice(0, colon).trim(), value];
    })));
}

test('the font face matches material-symbols outlined.css in everything but its url()', () => {
  const upstream = fontFaces(readFileSync(fileURLToPath(new URL('../../node_modules/material-symbols/outlined.css', import.meta.url)), 'utf8'));
  const ours = fontFaces(readFileSync(source('awc-fonts.css'), 'utf8'));
  assert.equal(upstream.length, 1);
  assert.equal(ours.length, 1);
  assert.deepEqual(ours[0], upstream[0]);
  for (const descriptor of ['font-family', 'font-style', 'font-weight', 'font-display', 'src']) assert.ok(descriptor in ours[0], descriptor);
  assert.match(ours[0].src, /format\('woff2'\)/);
});
