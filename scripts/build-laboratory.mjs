#!/usr/bin/env node
// Export the Web Laboratory shell and static summaries into a built docs site.
// node scripts/build-laboratory.mjs [offline-helper-dir] [built-site] [--reuse-coverage]
// Reuse validates the checked-in measurements instead of requiring a fresh coverage run.
import assert from 'node:assert/strict';
import { cp, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { collectLaboratoryCoverage } from './laboratory-coverage.mjs';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
const source = await realpath(args[0] || join(root, 'scripts/laboratory'));
const nativeRoot = resolve(source, '../..');
const output = resolve(args[1] || join(root, 'apps/docs/dist'));
const lab = join(output, 'laboratory');
const fromLab = name => import(pathToFileURL(join(source, name)));
const { enrichEventDocumentation } = await fromLab('event-documentation.mjs');
const { readDocumentationNavigation } = await fromLab('component-navigation.mjs');
const { getAIInstructions } = await fromLab('ai-instructions.mjs');
import { STORYBOOK_STORY_BY_TAG } from '../apps/docs/public/laboratory/storybook-links.js';
import { chartPages } from '../apps/docs/public/laboratory/chart-navigation.js';
const json = async file => JSON.parse(await readFile(file, 'utf8'));
const { version } = await json(join(root, 'packages/core/package.json'));
const { entries } = await json(process.argv.find(arg => arg.startsWith('--storybook='))?.slice(12) || join(output, 'storybook/index.json'));
const navigation = await readDocumentationNavigation(root);
const tags = navigation.groups.flatMap(group => group.items.map(item => item.tag));
const manifest = await json(join(root, 'packages/core/custom-elements.json'));
const manifestTags = manifest.modules.flatMap(m => m.declarations || []).map(c => c.tagName).filter(Boolean);
assert.equal(new Set(tags).size, 56);
for (const tag of manifestTags) assert(entries[STORYBOOK_STORY_BY_TAG[tag]]?.type === 'story', `Missing Storybook target for ${tag}`);
for (const chart of chartPages.values()) {
  if (chart.storyId) assert(entries[chart.storyId]?.type === 'story', `Missing Storybook target for ${chart.id}`);
}

async function emit(name, data) {
  const file = resolve(lab, name);
  assert(file.startsWith(lab + '/'));
  if (typeof data === 'string') assert(!/\/Users\/|\/private\/tmp\/|BEGIN [A-Z ]*PRIVATE KEY/.test(data), `Local data in ${name}`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, data);
}
const emitJSON = (name, data) => emit(name, JSON.stringify(data));

// Copy only public Web assets and verified data.
const coverage = await collectLaboratoryCoverage(root, source, tags, manifestTags, process.argv.includes('--reuse-coverage'));
const web = join(root, 'apps/docs/public/laboratory');
if (lab !== web) await cp(web, lab, { recursive: true });
await emitJSON('data/navigation.json', navigation);
await emitJSON('repo/packages/core/custom-elements.json', manifest);
for (const file of ['catalog.json', 'tokens.json']) {
  const name = 'packages/native-compiler/generated/' + file;
  await emitJSON('repo/' + name, await json(join(nativeRoot, name)));
}
for (const [i, tag] of manifestTags.entries()) {
  const path = `apps/docs/src/data/components/${tag.slice(3)}.json`;
  const docs = await enrichEventDocumentation(root, tag, await json(join(root, path)));
  await emitJSON('repo/' + path, { ...docs, storyId: STORYBOOK_STORY_BY_TAG[tag] });
  await emitJSON(`data/coverage/${tag}.json`, coverage[i]);
  await emitJSON(`data/ai-instructions/${tag}.json`, await getAIInstructions(nativeRoot, tag));
}
console.log(`Laboratory v${version} built for ${tags.length} components, ${manifestTags.length} contracts and ${chartPages.size} chart examples.`);
