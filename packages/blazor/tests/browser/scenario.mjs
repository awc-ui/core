import { test } from '@playwright/test';

// Engine declaration (AD-19): every browser scenario names the engines it runs
// on. An engine is left out only with the observed failure and an owner story,
// recorded in the fourth argument:
//   scenario(title, ['chromium', 'firefox'], body,
//     { omitted: { webkit: { failure: '<observed failure>', story: '1.17' } } });
export const engines = ['chromium', 'firefox', 'webkit'];

const filled = (value) => typeof value === 'string' && value.trim() !== '';

// Throws when a declaration is empty, not a list, names an unknown or duplicate
// engine, or leaves an engine out without `{ failure, story }`.
export function validateEngines(title, declared, omitted = {}) {
  if (!Array.isArray(declared) || declared.length === 0) {
    throw new Error(`scenario "${title}": declare at least one engine from ${engines.join(', ')}`);
  }
  const unknown = declared.filter(engine => !engines.includes(engine));
  if (unknown.length > 0) {
    throw new Error(`scenario "${title}": unknown engine ${unknown.join(', ')}; expected ${engines.join(', ')}`);
  }
  if (new Set(declared).size !== declared.length) {
    throw new Error(`scenario "${title}": duplicate engine in ${declared.join(', ')}`);
  }
  for (const engine of Object.keys(omitted)) {
    if (!engines.includes(engine)) throw new Error(`scenario "${title}": omitted record names unknown engine ${engine}`);
    if (declared.includes(engine)) throw new Error(`scenario "${title}": ${engine} is both declared and omitted`);
  }
  for (const engine of engines.filter(each => !declared.includes(each))) {
    const record = omitted[engine];
    if (!filled(record?.failure) || !filled(record?.story)) {
      throw new Error(`scenario "${title}": ${engine} is not declared and needs omitted.${engine} = { failure, story } (the observed failure and the owner story)`);
    }
  }
  return declared;
}

export function engineTags(declared) {
  return declared.map(engine => `@${engine}`);
}

export const allEngineOptions = { tag: engineTags(engines) };

export function notDeclaredReason(engine, omitted = {}) {
  const record = omitted[engine];
  return record ? `not declared for ${engine}: ${record.failure} (owner Story ${record.story})` : `not declared for ${engine}`;
}

// Registers one scenario: tagged per declared engine, and skipped, so the
// report still shows it, on every engine it does not declare.
export function scenario(title, declared, body, { omitted = {} } = {}) {
  validateEngines(title, declared, omitted);
  test.describe(title, { tag: engineTags(declared) }, () => {
    test.beforeEach(({ browserName }, testInfo) => {
      testInfo.skip(!declared.includes(browserName), notDeclaredReason(browserName, omitted));
    });
    // Playwright reads the requested fixtures from this destructuring, so a
    // scenario receives `browser` and builds its own contexts (a scenario may
    // need no-JavaScript or routed contexts), plus `browserName`.
    test('runs', async ({ browser, browserName }, testInfo) => {
      await body({ browser, browserName }, testInfo);
    });
  });
}
