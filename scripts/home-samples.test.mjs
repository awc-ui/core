import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { laboratoryExampleURL } from '../apps/docs/src/components/home/playground.ts';

const root = resolve(import.meta.dirname, '..');
const samples = JSON.parse(readFileSync(resolve(root, 'apps/docs/src/data/home-samples.json'), 'utf8'));
const platforms = ['html', 'react', 'angular', 'vue', 'svelte', 'swiftui', 'android', 'blazor'];
const componentData = resolve(root, 'apps/docs/src/data/components');
const componentDocs = resolve(root, 'apps/docs/src/content/docs/components');
const playground = readFileSync(resolve(root, 'apps/docs/src/components/home/Playground.astro'), 'utf8');
const playgroundLogic = readFileSync(resolve(root, 'apps/docs/src/components/home/playground.ts'), 'utf8');

function publishedMainTags() {
  return readdirSync(componentDocs)
    .filter((name) => name.endsWith('.mdx') && name !== 'index.mdx')
    .map((page) => {
      const mdx = readFileSync(resolve(componentDocs, page), 'utf8');
      const imports = [...mdx.matchAll(/from\s+["'][^"']*\/data\/components\/([^"']+\.json)["']/g)];
      const roots = imports
        .map(([, file]) => JSON.parse(readFileSync(resolve(componentData, file), 'utf8')))
        .filter((component) => component.subComponentOf === null);
      assert.equal(roots.length, 1, `${page} imports exactly one main component API`);
      return roots[0].tag;
    })
    .sort();
}

test('homepage samples cover the 56 published main components with all eight real platform examples', () => {
  const inventory = publishedMainTags();
  assert.equal(inventory.length, 56);
  assert.deepEqual(samples.map(({ tag }) => tag).sort(), inventory);
  assert.equal(new Set(samples.map(({ tag }) => tag)).size, samples.length);

  for (const sample of samples) {
    const component = JSON.parse(readFileSync(resolve(componentData, `${sample.tag.slice(4)}.json`), 'utf8'));
    assert.equal(component.subComponentOf, null, `${sample.tag} is a main component`);
    assert.equal(sample.parent, null, `${sample.tag} is not a subcomponent`);
    assert.match(sample.icon, /^[a-z][a-z0-9_]*$/, `${sample.tag} has a Material Symbol`);
    assert.ok(sample.name && sample.category && sample.html.includes(`<${sample.tag}`), `${sample.tag} has a live HTML example`);
    assert.match(sample.code.android, /mavenCentral\(\)/);
    assert.doesNotMatch(sample.code.android, /awc-ui\.dev\/maven/);
    assert.deepEqual(Object.keys(sample.code), platforms, `${sample.tag} platform order`);
    for (const technology of platforms) {
      const code = sample.code[technology];
      assert.equal(typeof code, 'string', `${sample.tag}/${technology} code exists`);
      assert.ok(code.trim().length >= 45, `${sample.tag}/${technology} contains an example`);
      assert.doesNotMatch(code, /TODO|replace this|your code here|example goes here/i, `${sample.tag}/${technology} is not a placeholder`);
    }
  }
});

test('Android and Blazor starter snippets import their typed component APIs', () => {
  const platforms = readFileSync(resolve(root, 'apps/docs/src/data/home-platforms.ts'), 'utf8');
  const android = platforms.match(/id: 'android',[\s\S]*?code: `([\s\S]*?)`,\n    install:/)?.[1]?.replaceAll('\\n', '\n');
  const blazor = platforms.match(/id: 'blazor',[\s\S]*?code: `([\s\S]*?)`,\n    install:/)?.[1]?.replaceAll('\\n', '\n');
  assert.ok(android);
  assert.match(android, /import androidx\.compose\.runtime\.Composable/);
  assert.match(android, /import androidx\.compose\.material3\.Text/);
  assert.match(android, /import dev\.awc\.nativeui\.AWCTheme/);
  assert.match(android, /import dev\.awc\.nativeui\.generated\.AWCButton/);
  assert.match(android, /import dev\.awc\.nativeui\.generated\.AWCButtonProperties/);
  assert.match(android, /import dev\.awc\.nativeui\.generated\.AWCButtonVariant/);
  assert.ok(blazor);
  assert.match(blazor, /^@using Awc\.Blazor\.Components/m);
  assert.match(blazor, /^@using Microsoft\.AspNetCore\.Components\.Web/m);
  assert.match(blazor, /new InteractiveServerRenderMode/);
});

test('Blazor examples stay native and the line chart carries its dashboard series', () => {
  for (const sample of samples) {
    assert.doesNotMatch(sample.code.blazor, /IJSRuntime|JS\.Invoke|eval\s*\(|<script\b/i, `${sample.tag} has no Razor JavaScript fallback`);
  }

  const chart = samples.find(({ tag }) => tag === 'awc-line-chart');
  assert.ok(chart, 'line chart sample exists');
  assert.match(chart.code.blazor, /<MdLineChart\b/);
  assert.match(chart.code.blazor, /<MdChartSeriesContent\b/);
  assert.match(chart.code.blazor, /"This week"/);
  assert.match(chart.code.blazor, /"Last week"/);
  assert.match(chart.code.blazor, /18d, 28d, 23d, 42d, 36d, 52d, 46d/);
  assert.match(chart.code.blazor, /12d, 18d, 16d, 25d, 29d, 36d, 33d/);
});

test('sample selectors and component launchers have live targets', () => {
  const ids = new Set([...playground.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id));
  assert.ok(ids.has('laboratory'));
  assert.ok(ids.has('lab-heading'));
  assert.ok(ids.has('component-showcase'));
  for (const selector of [
    '[data-component-picker]', '[data-platform-picker]', '[data-preview]', '[data-variants]',
    '.sample-message', 'output', '[data-sample]', '[data-reset]', '[data-tag]',
    '[data-reference]', '[data-open-lab]', '.preview-tools',
  ]) assert.ok(playground.includes(selector.replaceAll('[', '').replaceAll(']', '').replaceAll('.', '')), `Playground has ${selector}`);

  assert.match(playgroundLogic, /get\('\[data-preview\] '\s*\+\s*current\.tag\)/);
  assert.equal(playground.match(/href=\{laboratory \+ '#awc-button'\}/g)?.length, 2);
  assert.ok(readFileSync(resolve(componentDocs, 'button.mdx'), 'utf8').length > 0, 'default component launcher target exists');

  for (const sample of samples) {
    const slug = (sample.parent ?? sample.tag).replace(/^awc-/, '').replace(/^segmented-button-set$/, 'segmented-button');
    assert.ok(readFileSync(resolve(componentDocs, `${slug}.mdx`), 'utf8').length > 0, `${sample.tag} reference target exists`);
  }
});

test('Laboratory links open the web preview with the chosen component and Usage example', () => {
  const base = new URL('https://awc-ui.dev/laboratory/');
  for (const { tag } of samples) {
    for (const technology of platforms) {
      const url = new URL(laboratoryExampleURL(base, tag, technology));
      assert.equal(url.origin + url.pathname, base.href);
      assert.equal(url.hash, '#' + tag);
      assert.equal(url.searchParams.get('technology'), technology);
      assert.equal(url.searchParams.has('platform'), false);
    }
  }
});

test('Laboratory links drop legacy platform overrides without mutating the base URL', () => {
  for (const [platform, technology] of [['ios', 'swiftui'], ['android', 'android']]) {
    const base = new URL(`https://awc-ui.dev/laboratory/?platform=${platform}#awc-card`);
    assert.equal(laboratoryExampleURL(base, 'awc-button', technology),
      `https://awc-ui.dev/laboratory/?technology=${technology}#awc-button`);
    assert.equal(base.searchParams.get('platform'), platform);
  }
});
