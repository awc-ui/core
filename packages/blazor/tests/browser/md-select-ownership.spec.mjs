import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

const prerenderProvider = process.env.AWC_SELECT_FR57_SSR ? "Node SSR" : "Browser-only";
const query = prerenderProvider === "Node SSR" ? "?fixture=fr57&provider=ssr" : "?fixture=fr57";
const originalDeclared = [['stable', 'b', 'Birch'], ['renamable', 'd', 'Oak']];
const originalOrdered = [['north', 'n', 'North'], ['south', 's', 'South'], ['west', 'w', 'West']];
const modes = [
  ['server', 'Server', 'cold'],
  ['wasm', 'WebAssembly', 'cold'],
  ['auto', 'Server', 'cold'],
  ['auto', 'WebAssembly', 'warm'],
];

const shell = section => section.locator('awc-shell');
const host = section => shell(section).locator(':scope > awc-select');
const options = section => host(section).locator(':scope > awc-select-option');
const trigger = section => host(section).locator('awc-text-field[part="field"] input');

async function expectDirectOptions(section, expected) {
  await expect.poll(() => options(section).evaluateAll(nodes => nodes.map(node =>
    ['data-awc-child-key', 'value', 'label'].map(attribute => node.getAttribute(attribute))))).toEqual(expected);
  await expect(host(section)).not.toHaveAttribute('options', /.+/);
  expect(await host(section).evaluate(element => element.options)).toEqual([]);
}

async function expectCoreChoices(section, expected, checkpoint) {
  const editor = trigger(section);
  await editor.press('ArrowDown');
  await expect(host(section)).toHaveClass(/\bmd-select--open\b/);
  const menuItems = host(section).locator('awc-menu-item[part~="option"]');
  const actualLabels = () => menuItems.evaluateAll(nodes => nodes.map(node => node.headline));
  // Continue independently measurable operations when Core's menu is stale.
  await expect.soft.poll(actualLabels, { message: checkpoint }).toEqual(expected.map(([, , label]) => label));
  const actual = await actualLabels();
  await editor.press('Escape');
  await expect(host(section)).not.toHaveClass(/\bmd-select--open\b/);
  return actual;
}

async function remember(section) {
  return host(section).evaluateHandle(element => ({
    host: element,
    options: new Map(Array.from(element.querySelectorAll(':scope > awc-select-option'), option =>
      [option.getAttribute('data-awc-child-key'), option])),
  }));
}

async function expectOriginals(section, original, kept, removed = []) {
  const actual = await host(section).evaluate((element, { saved, kept, removed }) => {
    const children = new Map(Array.from(element.querySelectorAll(':scope > awc-select-option'), option =>
      [option.getAttribute('data-awc-child-key'), option]));
    return {
      sameHost: element === saved.host,
      kept: kept.map(key => children.get(key) === saved.options.get(key) && children.get(key)?.parentElement === element),
      removed: removed.map(key => saved.options.get(key)?.isConnected === false && !children.has(key)),
    };
  }, { saved: original, kept, removed });
  expect(actual).toEqual({ sameHost: true, kept: kept.map(() => true), removed: removed.map(() => true) });
}

for (const [mode, runtime, temperature] of modes) {
  scenario(`FR-57 MdSelect adopts and reconciles real options in ${mode} ${temperature} with ${prerenderProvider}`, engines, async ({ browser }, testInfo) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    const evidence = { mode, runtime, temperature, prerenderProvider, choices: {}, errors };
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' || /\bAWC2012\b/.test(message.text())) errors.push(message.text());
    });
    page.on('response', response => {
      if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
    });

    try {
      if (temperature === 'warm') {
        await page.goto('/awc-select/wasm/prerender-on' + query);
        await expect(page.getByTestId('select-runtime')).toHaveText('WebAssembly', { timeout: 30_000 });
        // Finish the warm-up document's font fetch before navigating away.
        await page.evaluate(() => document.fonts.load('24px "Material Symbols Outlined"', 'arrow_drop_down'));
      }

      await gateBlazor(page);
      const response = await page.goto(`/awc-select/${mode}/prerender-on${query}`, { waitUntil: 'commit' });
      expect(response.status()).toBe(200);
      const html = await response.text();
      evidence.selectTemplates = [...html.matchAll(/<awc-select(?=[\s>])[^>]*>\s*<template\b[^>]*shadowrootmode="open"/g)].length;
      expect(evidence.selectTemplates).toBe(prerenderProvider === "Node SSR" ? 2 : 0);
      const declared = page.getByTestId('select-ownership-declared');
      const ordered = page.getByTestId('select-ownership-ordered');
      const runtimeMarker = page.getByTestId('select-runtime');
      await expect(runtimeMarker).toHaveText('Static');
      await expect(options(declared)).toHaveCount(originalDeclared.length);
      await expect(options(ordered)).toHaveCount(originalOrdered.length);
      await expect.poll(() => page.evaluate(() => typeof window.awcStartBlazor)).toBe('function');
      const prvDeclared = await remember(declared);
      const prvOrdered = await remember(ordered);

      await page.evaluate(() => window.awcStartBlazor());
      await expect(runtimeMarker).toHaveText(runtime, { timeout: 30_000 });
      await expect(shell(declared)).toHaveAttribute('data-awc-ready', /\battached\b/);
      await expect(shell(ordered)).toHaveAttribute('data-awc-ready', /\battached\b/);
      await expectOriginals(declared, prvDeclared, ['stable', 'renamable']);
      await expectOriginals(ordered, prvOrdered, ['north', 'south', 'west']);
      evidence.adopted = { declared: 2, ordered: 3 };
      await expectDirectOptions(declared, originalDeclared);
      await expectDirectOptions(ordered, originalOrdered);
      evidence.choices.initialDeclared = await expectCoreChoices(declared, originalDeclared, "initialDeclared");
      evidence.choices.initialOrdered = await expectCoreChoices(ordered, originalOrdered, "initialOrdered");

      const first = ['leading', 'a', 'Aster'];
      const middle = ['inserted', 'c', 'Cedar'];
      const last = ['trailing', 'e', 'Elm'];
      const renamed = ['renamable', 'd', 'Oak renamed'];

      await page.getByRole('button', { name: 'Insert first Select option' }).click();
      await expectDirectOptions(declared, [first, ...originalDeclared]);
      evidence.choices.insertFirst = await expectCoreChoices(declared, [first, ...originalDeclared], "insertFirst");

      await page.getByRole('button', { name: 'Insert middle Select option' }).click();
      await expectDirectOptions(declared, [first, originalDeclared[0], middle, originalDeclared[1]]);
      evidence.choices.insertBetween = await expectCoreChoices(declared, [first, originalDeclared[0], middle, originalDeclared[1]], "insertBetween");

      await page.getByRole('button', { name: 'Insert last Select option' }).click();
      await expectDirectOptions(declared, [first, originalDeclared[0], middle, originalDeclared[1], last]);
      evidence.choices.insertLast = await expectCoreChoices(declared, [first, originalDeclared[0], middle, originalDeclared[1], last], "insertLast");
      await expectOriginals(declared, prvDeclared, ['stable', 'renamable']);
      const inserted = await remember(declared);

      await page.getByRole('button', { name: 'Rename Oak option' }).click();
      await expectDirectOptions(declared, [first, originalDeclared[0], middle, renamed, last]);
      evidence.renameCarrier = await host(declared).locator(':scope > awc-select-option[data-awc-child-key="renamable"]').evaluate(node => ({
        attribute: node.getAttribute("label"),
        labelProperty: node.label ?? null,
        upgraded: Boolean(customElements.get("awc-select-option")),
      }));
      evidence.choices.rename = await expectCoreChoices(declared, [first, originalDeclared[0], middle, renamed, last], "rename");
      await expectOriginals(declared, prvDeclared, ['stable', 'renamable']);

      await page.getByRole('button', { name: 'Remove Oak option' }).click();
      await expectDirectOptions(declared, [first, originalDeclared[0], middle, last]);
      evidence.choices.remove = await expectCoreChoices(declared, [first, originalDeclared[0], middle, last], "remove");
      await expectOriginals(declared, inserted, ['leading', 'stable', 'inserted', 'trailing'], ['renamable']);
      await expect(page.getByTestId('select-declared-value')).toHaveText('b');

      const reordered = [originalOrdered[2], originalOrdered[0], originalOrdered[1]];
      await page.getByRole('button', { name: 'Reorder Select data' }).click();
      await expectDirectOptions(ordered, reordered);
      evidence.choices.reorder = await expectCoreChoices(ordered, reordered, "reorder");
      await expectOriginals(ordered, prvOrdered, ['north', 'south', 'west']);

      const diagnostic = page.getByTestId('select-precedence-diagnostic');
      await expect(diagnostic).toBeEmpty();
      await page.getByRole('button', { name: 'Add competing Select declarations' }).click();
      await expect(diagnostic).toHaveText('Warning AWC1011');
      evidence.precedenceDiagnostic = await diagnostic.textContent();
      await expectDirectOptions(ordered, reordered);
      evidence.choices.precedence = await expectCoreChoices(ordered, reordered, "precedence");
      await expectOriginals(ordered, prvOrdered, ['north', 'south', 'west']);
      await expect(page.getByTestId('select-ordered-value')).toHaveText('n');
      expect(errors).toEqual([]);
    } finally {
      await testInfo.attach('select-fr57-evidence', {
        body: Buffer.from(JSON.stringify(evidence, null, 2)), contentType: 'application/json',
      });
      await context.close();
    }
  });
}
