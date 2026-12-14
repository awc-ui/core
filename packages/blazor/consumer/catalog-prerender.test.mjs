// Synthetic parser fixtures only. No package or browser qualification occurs here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inspectPrerenderHtml, shellCounts } from './catalog-prerender.mjs';

function fixture() {
  const declarations = {
    'awc-select': '<awc-select-option></awc-select-option>'.repeat(2),
    'awc-segmented-button-set': '<awc-segmented-button></awc-segmented-button>'.repeat(2),
    'awc-accordion': '<awc-accordion-item></awc-accordion-item>',
    'awc-navigation-bar': '<awc-navigation-tab></awc-navigation-tab>'.repeat(2),
    'awc-menu': '<awc-menu-item></awc-menu-item>',
    'awc-table': '<awc-table-row><awc-table-cell></awc-table-cell></awc-table-row>'.repeat(3)
      + '<awc-table-sort-label></awc-table-sort-label>',
  };
  const content = {
    'awc-text-field': '<input value="Initial">', 'awc-number-field': '<input value="1.5">',
    'awc-date-picker': '<input value="28.02.2024">', 'awc-fab': 'Create delivery',
    'awc-segmented-button-set': 'List view Grid view', 'awc-accordion': 'Delivery details Packed catalog details',
    'awc-navigation-bar': 'Delivery overview Delivery history', 'awc-dialog': 'Delivery dialog Review the delivery',
    'awc-menu': 'Archive delivery', 'awc-snackbar': 'Delivery archived Undo delivery',
    'awc-table': 'Delivery project Beta Alpha', 'awc-organization-chart': 'Delivery director Delivery analyst',
  };
  return '<output id="catalog-runtime" data-interactive="false">Static</output>'
    + '<output id="catalog-type-count">344</output><span id="catalog-rendered" hidden></span>'
    + Object.entries(shellCounts).flatMap(([tag, count]) => Array.from({ length: count }, (_, index) => {
      const shell = `<awc-shell data-awc-kind="${tag}" data-awc-restore="key">`;
      if (tag === 'awc-button' && index === 0) return shell
        + '<awc-button data-awc-browser-pending><span data-awc-browser-placeholder="awc-button" aria-busy="true">Save delivery</span></awc-button></awc-shell>';
      if (tag === 'awc-status-dot') return shell
        + '<awc-status-dot role="img" aria-label="Delivery service online"><template shadowrootmode="open"><style>:host {background-color:green}</style></template></awc-status-dot></awc-shell>';
      return shell + `<${tag}>`
        + `<template shadowrootmode="open"><style>:host {display:block}</style><div>${content[tag] ?? ''}</div></template>`
        + `${declarations[tag] ?? ''}</${tag}></awc-shell>`;
    })).join('');
}

test('parser checks a complete synthetic catalog response', () => {
  assert.equal(inspectPrerenderHtml(fixture()).shellCount, 23);
  const template = readFileSync(new URL('./PackedCatalog.razor.in', import.meta.url), 'utf8');
  assert.equal(template.match(/<Md(?:TextField|Checkbox|Select|Button|Fab|Switch|SegmentedButtonSet|Search|NumberField|DatePicker|Accordion|NavigationBar|Dialog|Menu|Snackbar|Avatar|Divider|Meter|StatusDot|Table|Sparkline|OrganizationChart)(?=[\s>])/g).length, 23);
});

test('empty shell, absent DSD, style-only DSD and absent family cannot pass', () => {
  for (const html of [
    fixture().replace(/<awc-fab>[\s\S]*?<\/awc-fab>/, ''),
    fixture().replace('shadowrootmode="open"', ''),
    fixture().replace('<div><input value="Initial"></div>', ''),
    fixture().replace(/<awc-shell data-awc-kind="awc-switch"[\s\S]*?<\/awc-shell>/, ''),
  ]) assert.throws(() => inspectPrerenderHtml(html));
});

test('incomplete initial values, declarations, labels and interactive-only responses fail', () => {
  for (const html of [
    fixture().replace('value="1.5"', 'value=""'),
    fixture().replace('<awc-navigation-tab></awc-navigation-tab>', ''),
    fixture().replace('Packed catalog details', ''),
    fixture().replace('data-interactive="false"', 'data-interactive="true"'),
    fixture().replace('id="catalog-rendered"', 'id="unfinished"'),
    fixture().replace('>344<', '>343<'),
    fixture().replace('role="img"', ''),
    fixture().replace('aria-label="Delivery service online"', ''),
    fixture().replace('background-color:green', ''),
    fixture().replace('data-awc-browser-placeholder="awc-button"', ''),
    fixture().replace('Save delivery', ''),
    '<html><body></body></html>',
  ]) assert.throws(() => inspectPrerenderHtml(html));
});
