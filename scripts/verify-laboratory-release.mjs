// Verify the exported site without requiring the separate native checkout.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { checkLaboratoryCoverage } from './laboratory-coverage.mjs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dist = resolve(process.argv[2] || join(import.meta.dirname, '../apps/docs/dist'));
const text = file => readFile(join(dist, file), 'utf8');
const json = async file => JSON.parse(await text(file));
const lab = file => import(pathToFileURL(join(dist, 'laboratory', file)));
const { STORYBOOK_STORY_BY_TAG: stories } = await lab('storybook-links.js');
const { chartPages } = await lab('chart-navigation.js');
const { entries } = await json('storybook/index.json');
const { groups } = await json('laboratory/data/navigation.json');
const tags = groups.flatMap(group => group.items.map(item => item.tag));
const manifest = await json('laboratory/repo/packages/core/custom-elements.json');
const contracts = manifest.modules.flatMap(m => m.declarations || []).map(c => c.tagName).filter(Boolean);
const { version } = JSON.parse(await readFile(new URL('../packages/core/package.json', import.meta.url), 'utf8'));
const compose = `dev.awc-ui:compose:${version}`;
const swift = `.package(url: "https://github.com/awc-ui/swiftui.git", exact: "${version}")`;

const index = await text('laboratory/index.html');
const app = await text('laboratory/app.js');
assert.match(index, /data-static-laboratory/);
assert.ok(index.includes(`@awc-ui/core/v/${version}"`), 'Laboratory npm badge is out of sync');
assert.match(index, /<a href="\/" class="studio-brand"/);
assert.doesNotMatch(index, /preview-platform-buttons/);
assert.doesNotMatch(app, /\/api\/(?:native|blazor)|native-example-image|new WebSocket/);
assert.ok(!existsSync(join(dist, 'laboratory/native-examples')), 'Unexpected image previews');
assert.match(app, /frame\.srcdoc = /);
assert.equal(tags.length, 56);
assert.equal(new Set(tags).size, tags.length);
assert.deepEqual(new Set(contracts), new Set(Object.keys(stories)));
for (const tag of tags) assert.ok(stories[tag], `Missing Laboratory component ${tag}`);
for (const [tag, id] of Object.entries(stories)) {
  assert.equal(entries[id]?.type, 'story', `Missing Storybook target for ${tag}: ${id}`);
  const docs = await json(`laboratory/repo/apps/docs/src/data/components/${tag.slice(4)}.json`);
  assert.equal(docs.storyId, id, `Stale Laboratory documentation for ${tag}`);
  const report = await json(`laboratory/data/coverage/${tag}.json`);
  assert.equal(report.tag, tag);
  if (tags.includes(tag)) checkLaboratoryCoverage(report);
  const { markdown } = await json(`laboratory/data/ai-instructions/${tag}.json`);
  assert.ok(markdown.includes(compose) && markdown.includes(swift), `Stale native instructions for ${tag}`);
  assert.doesNotMatch(markdown, /AWCUI-[\d.]+\.zip/);
}
assert.equal(chartPages.get('md-bar-chart--events')?.tag, 'awc-bar-chart');
assert.equal(chartPages.get('md-sparkline--kpi-card')?.tag, 'awc-sparkline');
for (const page of chartPages.values()) {
  assert.equal(entries[page.storyId || stories[page.tag]]?.type, 'story', `Missing chart story for ${page.id}`);
}

// Keep previously published versions installable when updating the website.
async function checkDownload(path) {
  const digest = createHash('sha256').update(await readFile(join(dist, path))).digest('hex');
  assert.equal(digest, (await text(path + '.sha256')).trim().split(/\s+/)[0], `Wrong checksum for ${path}`);
}
const repo = 'maven/dev/awc-ui/compose';
const metadata = await text(repo + '/maven-metadata.xml');
assert.ok(metadata.includes(`<release>${version}</release>`), 'Compose and Core release versions differ');
assert.ok((await text('maven/index.html')).includes(compose));
const guide = await text('laboratory/laboratory-guide-content.js');
const { installationTechnologies } = await lab('laboratory-guide-content.js');
for (const id of ['swiftui', 'android', 'blazor']) {
  const setup = installationTechnologies.find(item => item.id === id);
  assert.ok(setup.packageLink.label.includes(version), `Outdated ${id} package link`);
  if (id === 'android') {
    assert.equal(setup.packageLink.href, `https://central.sonatype.com/artifact/dev.awc-ui/compose/${version}`);
    assert.match(JSON.stringify(setup.steps), /mavenCentral\(\)/);
    assert.doesNotMatch(JSON.stringify(setup.steps), /awc-ui\.dev\/maven/);
  }
  assert.doesNotMatch(JSON.stringify(setup.steps), /\.zip|mavenLocal\(|pack:dotnet|artifacts\/packages/);
}
assert.ok(guide.includes(`dotnet add package AWCUI.Blazor --version ${version}`));
for (const source of [guide, await text('laboratory/native-api-examples.js')]) {
  assert.ok(source.includes(compose) && source.replaceAll('\\"', '"').includes(swift), 'Stale package examples');
}
await checkDownload(repo + '/maven-metadata.xml');
for (const v of new Set(['0.1.0', '1.3.1', version])) {
  assert.ok(metadata.includes(`<version>${v}</version>`), `Missing Maven version ${v}`);
  await checkDownload(`releases/AWCUI-${v}.zip`);
  for (const suffix of ['.aar', '.module', '.pom', '-sources.jar']) {
    await checkDownload(`${repo}/${v}/compose-${v}${suffix}`);
  }
}
console.log(`Verified ${contracts.length} Laboratory contracts, ${chartPages.size} chart examples and native package checksums.`);
