/**
 * Refresh the site snapshot from a local AWC Laboratory checkout.
 * node scripts/export-home-samples.mjs /path/to/awc-native
 * The static site can then build and run without a Laboratory server or sibling checkout.
 */
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

if (!process.argv[2]) throw new Error('Supply the path to the awc-native checkout.');
const root = resolve(process.argv[2]);
const lab = file => import(pathToFileURL(join(root, 'apps/native-playground', file)).href);
const { recipeFor } = await lab('recipes.js');
const { COMPONENT_ICONS } = await lab('component-icons.js');
const { recipePropertyValues, usageSnippet, snippetLanguages } = await lab('usage-snippets.js');
const { blazorUsageSnippet, blazorUsageExample } = await lab('blazor-api-examples.js');
const { components } = JSON.parse(await readFile(join(root, 'packages/native-compiler/generated/catalog.json'), 'utf8'));
const docs = new URL('../apps/docs/src/data/', import.meta.url);
const tags = (await readdir(new URL('components/', docs))).filter(name => name.endsWith('.json')).map(name => 'md-' + name.slice(0, -5));
assert.deepEqual(components.map(c => c.tag).sort(), tags.sort(), 'Refresh documentation and native catalog from the same component release.');

// Published component MDX pages are the source of truth for the homepage set.
// Pages can import child APIs alongside their main component (for example,
// accordion items); keep the one imported API whose parent metadata is null.
const docsRoot = new URL('../apps/docs/src/content/docs/components/', import.meta.url);
const componentDataRoot = new URL('../apps/docs/src/data/components/', import.meta.url);
const pages = (await readdir(docsRoot)).filter(name => name.endsWith('.mdx') && name !== 'index.mdx');
const mainComponents = [];
for (const page of pages) {
  const mdx = await readFile(new URL(page, docsRoot), 'utf8');
  const imports = [...mdx.matchAll(/from\s+["'][^"']*\/data\/components\/([^"']+\.json)["']/g)];
  const pageComponents = await Promise.all(imports.map(async ([, file]) =>
    JSON.parse(await readFile(new URL(file, componentDataRoot), 'utf8'))));
  const roots = pageComponents.filter(component => component.subComponentOf === null);
  assert.equal(roots.length, 1, `${page} must import exactly one main component API`);
  mainComponents.push(roots[0]);
}
assert.equal(new Set(mainComponents.map(component => component.tag)).size, pages.length,
  'Each published component page must resolve to one unique main component.');
const mainTags = new Set(mainComponents.map(component => component.tag));
const catalogMain = components.filter(component => mainTags.has(component.tag));
assert.equal(catalogMain.length, mainTags.size);
assert.ok(catalogMain.every(component => component.parent === null),
  'Published main components must have no parent in the native catalog.');

function razor(component, props, options) {
  // Ripple is a Core behavior built into MdButton. It has no standalone .NET wrapper.
  if (component.tag === 'md-ripple') return `@using Awc.Blazor.Components

@* MdButton includes the Material ripple on press. *@
<MdButton Variant="MdButtonVariant.Tonal" Text="Tap to see the ripple" />`;
  const example = blazorUsageExample(component, props, options);
  // For child components use the typed parent composition shipped with Blazor.
  const source = example.mode === 'typed' ? example.code : blazorUsageSnippet(component, props, options);
  assert.match(source, /<Md[A-Z]/, component.tag);
  assert.doesNotMatch(source, /JSInterop|IJSRuntime|<script|<md-/, component.tag);
  return source.replace(' data-testid="managed-value"', '');
}

const samples = catalogMain.map(component => {
  const { tag, name, category, parent } = component;
  // Use the compact composed table with its real header, body and footer.
  const recipe = recipeFor(tag === 'md-table' ? 'md-table-container' : tag);
  if (tag === 'md-snackbar') recipe.props.open = false;
  const { html, mode, text } = recipe;
  assert.ok(html.includes('<' + tag), tag);
  assert.doesNotMatch(html, /<script|javascript:|on\w+\s*=\s*['"](?:function|\()/i);
  const props = recipePropertyValues(component, recipe);
  const opts = { html, sourceHtml: html, text, chartSeriesMode: 'declarative', chartDataMode: 'declarative' };
  const code = Object.fromEntries(snippetLanguages.map(({id}) => [
    id === 'swift' ? 'swiftui' : id, usageSnippet(component, props, id, opts),
  ]));
  code.blazor = razor(component, props, opts);
  assert.equal(Object.keys(code).length, 8);
  assert.ok(Object.values(code).every(s => s.trim()), tag);
  const icon = COMPONENT_ICONS[tag === 'md-segmented-button-set' ? 'md-segmented-button' : tag];
  assert.ok(icon, `Missing Laboratory icon for ${tag}`);
  return { tag, name, icon, category, parent, html, props, mode, code };
});
await writeFile(new URL('home-samples.json', docs), '[\n' + samples.map(row => JSON.stringify(row)).join(',\n') + '\n]\n');
console.log(`Exported ${samples.length} examples for ${snippetLanguages.length + 1} platforms.`);
