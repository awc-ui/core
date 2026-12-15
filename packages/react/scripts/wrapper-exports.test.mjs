import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// Import React by package name to exercise client, server and individual export maps.
const angular = createRequire(new URL('../../angular/package.json', import.meta.url));

test('framework exports match the custom element manifest and retain the 2.0 imports', async () => {
  const manifest = JSON.parse(await readFile(new URL('../../core/custom-elements.json', import.meta.url), 'utf8'));
  const tags = manifest.modules.flatMap(m => m.declarations ?? []).map(d => d.tagName).filter(Boolean);
  assert.ok(tags.length > 0);
  await import(pathToFileURL(angular.resolve('@angular/compiler')).href);
  const { reflectComponentType } = await import(pathToFileURL(angular.resolve('@angular/core')).href);
  const entries = {
    React: await import('@awc-ui/react'),
    Server: await import('@awc-ui/react/server'),
    Angular: await import(pathToFileURL(angular.resolve('@awc-ui/angular')).href),
    Vue: await import('../../vue/dist/index.mjs'),
  };
  for (const tag of tags) {
    assert.match(tag, /^awc-/);
    const name = tag.replace(/(^|-)([a-z])/g, (_, _dash, c) => c.toUpperCase());
    const previous = 'Md' + name.slice(3);
    for (const [platform, entry] of Object.entries(entries)) {
      assert.ok(entry[name], `${platform} must export ${name}`);
      assert.equal(entry[name], entry[previous], `${platform} alias for ${name}`);
    }
    assert.equal(entries.React[name].displayName, tag);
    assert.equal(entries.Vue[name].name, tag);
    assert.equal(reflectComponentType(entries.Angular[name])?.selector, tag);
    for (const component of [name, previous]) {
      const single = await import(`@awc-ui/react/components/${component}`);
      assert.equal(single[component], entries.React[name]);
    }
  }
});
