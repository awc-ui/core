/**
 * SSR smoke gate — renders every component through the hydrate output and asserts
 * `renderToString` (a) never throws and (b) emits Declarative Shadow DOM.
 *
 * This is the Phase-1 safety net from the SSR audit: server rendering can regress
 * silently (an unguarded browser API sneaks into render/willLoad), so gate it in CI.
 * Run:  pnpm --filter @awc-ui/core test:ssr   (after a build)
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { assertSsrResult } from './lib/ssr-validation.mjs';
import { CORE_TAGS, LEGACY_TAGS } from './lib/core-tags.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const coreRoot = join(here, '..');

const { renderToString } = await import(join(coreRoot, 'hydrate/index.mjs'));

/**
 * Every custom-element tag declared in src/components (derived from source),
 * then checked against the exact Core inventory: an empty, short, duplicated or
 * legacy md-* list fails the gate instead of rendering fewer components.
 */
function collectTags() {
  const root = join(coreRoot, 'src/components');
  const tags = new Map();
  const declared = [];
  const walk = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (ent.name.endsWith('.tsx')) {
        const src = readFileSync(p, 'utf8');
        for (const m of src.matchAll(/@Component\(\{([\s\S]*?)\}\)/g)) {
          const tag = m[1].match(/tag:\s*['"]([a-z][a-z0-9]*-[a-z0-9-]+)['"]/)?.[1];
          if (!tag) continue;
          declared.push(tag);
          tags.set(tag, /shadow:\s*(?:true|\{)/.test(m[1]));
        }
      }
    }
  };
  walk(root);
  return { declared, tags: [...tags].sort(([a], [b]) => a.localeCompare(b)) };
}

const { declared, tags } = collectTags();
const inventory = [];
if (declared.length === 0) inventory.push('no component tags found in src/components');
const duplicates = [...new Set(declared.filter((tag, index) => declared.indexOf(tag) !== index))];
if (duplicates.length) inventory.push(`duplicate tags: ${duplicates.join(', ')}`);
const legacy = declared.filter((tag) => LEGACY_TAGS.includes(tag) || tag.startsWith('md-'));
if (legacy.length) inventory.push(`legacy md-* tags: ${legacy.join(', ')}`);
const names = tags.map(([tag]) => tag);
const missing = CORE_TAGS.filter((tag) => !names.includes(tag));
const unexpected = names.filter((tag) => !CORE_TAGS.includes(tag));
if (missing.length) inventory.push(`missing tags: ${missing.join(', ')}`);
if (unexpected.length) inventory.push(`unexpected tags: ${unexpected.join(', ')}`);
if (names.length !== CORE_TAGS.length) inventory.push(`expected ${CORE_TAGS.length} tags, found ${names.length}`);
if (inventory.length) {
  console.error('✗ SSR smoke inventory check failed:');
  for (const problem of inventory) console.error(`    ${problem}`);
  process.exit(1);
}
console.log(`SSR smoke: rendering ${tags.length} components through @awc-ui/core/hydrate\n`);

const threw = [];

let ok = 0;

for (const [tag, expectsShadow] of tags) {
  try {
    const { html, diagnostics } = await renderToString(`<${tag}></${tag}>`, {
      fullDocument: false,
      serializeShadowRoot: 'declarative-shadow-dom',
    });
    assertSsrResult(tag, { html, diagnostics }, expectsShadow);
    for (const old of LEGACY_TAGS) {
      if (new RegExp(`<${old}(?:\\s|>|/)`).test(html)) throw new Error(`output contains legacy <${old}>`);
    }
    ok += 1;
  } catch (err) {
    threw.push({ tag, err: err?.message ?? String(err) });
  }
}

console.log(`  rendered without throwing : ${ok}/${tags.length}`);
console.log(`  validated shadow expectations: ${ok}/${tags.length}`);

if (ok !== CORE_TAGS.length && !threw.length) {
  console.error(`\n✗ rendered ${ok} of ${CORE_TAGS.length} expected components`);
  process.exit(1);
}
if (threw.length) {
  console.error(`\n✗ ${threw.length} component(s) FAILED SSR render:`);
  for (const { tag, err } of threw) console.error(`    ${tag}: ${err}`);
  process.exit(1);
}
console.log('\n✓ All components render server-side without throwing.');
