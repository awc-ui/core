// Synthetic parser fixtures only. No package or browser qualification occurs here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inspectPrerenderHtml, shellCounts } from './catalog-prerender.mjs';

function fixture() {
  const declarations = {
    'md-select': '<md-select-option></md-select-option>'.repeat(2),
    'md-segmented-button-set': '<md-segmented-button></md-segmented-button>'.repeat(2),
    'md-accordion': '<md-accordion-item></md-accordion-item>',
    'md-navigation-bar': '<md-navigation-tab></md-navigation-tab>'.repeat(2),
    'md-menu': '<md-menu-item></md-menu-item>',
    'md-table': '<md-table-row><md-table-cell></md-table-cell></md-table-row>'.repeat(3)
      + '<md-table-sort-label></md-table-sort-label>',
  };
  const content = {
    'md-text-field': '<input value="Initial">', 'md-number-field': '<input value="1.5">',
    'md-date-picker': '<input value="28.02.2024">', 'md-fab': 'Create delivery',
    'md-segmented-button-set': 'List view Grid view', 'md-accordion': 'Delivery details Packed catalog details',
    'md-navigation-bar': 'Delivery overview Delivery history', 'md-dialog': 'Delivery dialog Review the delivery',
    'md-menu': 'Archive delivery', 'md-snackbar': 'Delivery archived Undo delivery',
    'md-table': 'Delivery project Beta Alpha', 'md-organization-chart': 'Delivery director Delivery analyst',
  };
  return '<output id="catalog-runtime" data-interactive="false">Static</output>'
    + '<output id="catalog-type-count">344</output><span id="catalog-rendered" hidden></span>'
    + Object.entries(shellCounts).flatMap(([tag, count]) => Array.from({ length: count }, (_, index) => {
      const shell = `<awc-shell data-awc-kind="${tag}" data-awc-restore="key">`;
      if (tag === 'md-button' && index === 0) return shell
        + '<md-button data-awc-browser-pending><span data-awc-browser-placeholder="md-button" aria-busy="true">Save delivery</span></md-button></awc-shell>';
      if (tag === 'md-status-dot') return shell
        + '<md-status-dot role="img" aria-label="Delivery service online"><template shadowrootmode="open"><style>:host {background-color:green}</style></template></md-status-dot></awc-shell>';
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
    fixture().replace(/<md-fab>[\s\S]*?<\/md-fab>/, ''),
    fixture().replace('shadowrootmode="open"', ''),
    fixture().replace('<div><input value="Initial"></div>', ''),
    fixture().replace(/<awc-shell data-awc-kind="md-switch"[\s\S]*?<\/awc-shell>/, ''),
  ]) assert.throws(() => inspectPrerenderHtml(html));
});

test('incomplete initial values, declarations, labels and interactive-only responses fail', () => {
  for (const html of [
    fixture().replace('value="1.5"', 'value=""'),
    fixture().replace('<md-navigation-tab></md-navigation-tab>', ''),
    fixture().replace('Packed catalog details', ''),
    fixture().replace('data-interactive="false"', 'data-interactive="true"'),
    fixture().replace('id="catalog-rendered"', 'id="unfinished"'),
    fixture().replace('>344<', '>343<'),
    fixture().replace('role="img"', ''),
    fixture().replace('aria-label="Delivery service online"', ''),
    fixture().replace('background-color:green', ''),
    fixture().replace('data-awc-browser-placeholder="md-button"', ''),
    fixture().replace('Save delivery', ''),
    '<html><body></body></html>',
  ]) assert.throws(() => inspectPrerenderHtml(html));
});
