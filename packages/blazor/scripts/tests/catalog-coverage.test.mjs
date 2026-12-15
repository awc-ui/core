import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildCatalog, catalogSummary, mergeCatalogResults } from '../catalog-coverage.mjs';

test('the inventory accounts for public metadata and Core-internal manifest members', () => {
  const catalog = buildCatalog();
  assert.equal(catalog.length, 84);
  const totals = {};
  for (const row of catalog) {
    const seen = new Set();
    assert.match(row.component, /^Md[A-Z]/);
    if (row.status === 'explicitly deferred') assert.ok(row.reason, row.tag);
    for (const member of row.members) {
      totals[member.kind] = (totals[member.kind] ?? 0) + 1;
      const key = member.kind + ':' + member.name;
      assert.equal(seen.has(key), false, row.tag + ':' + key);
      if (member.status === 'explicitly deferred') assert.ok(member.reason, row.tag + ':' + key);
      seen.add(key);
    }
  }
  for (const tag of ['awc-chart-series', 'awc-pie-slice', 'awc-sparkline-point']) {
    const descriptor = catalog.find(component => component.tag === tag);
    assert.equal(descriptor.status, 'explicitly deferred', tag);
    assert.ok(descriptor.members.every(member => member.status === 'explicitly deferred'), tag);
  }
  assert.deepEqual(totals, { property: 1251, event: 199, method: 195, slot: 185 });
});

test('every Core tag has a canonical React component and a public alias matching the Blazor name', () => {
  const react = new URL('../../../react/src/', import.meta.url);
  const entryPoint = readFileSync(new URL('index.ts', react), 'utf8');
  assert.match(entryPoint, /^export \* from '\.\/components\.js';$/m);
  const barrel = readFileSync(new URL('components.ts', react), 'utf8');
  const publicNames = [...barrel.matchAll(/^export \* from '\.\/components\/(\w+)\.js';$/gm)];
  const catalog = buildCatalog();
  assert.equal(publicNames.length, catalog.length);
  const reactNames = new Map();
  for (const [, name] of publicNames) {
    const declaration = readFileSync(new URL('components/' + name + '.ts', react), 'utf8');
    const tag = declaration.match(/\btagName:\s*'(awc-[a-z0-9-]+)'/)?.[1];
    assert.ok(tag, 'Missing Core tag in React wrapper ' + name);
    assert.ok(!reactNames.has(tag), 'Multiple React names for ' + tag);
    assert.equal(declaration.match(/^export const (Awc\w+)\b/m)?.[1], name, tag);
    const alias = declaration.match(/^export \{ (Awc\w+) as (Md\w+)\s*[,}]/m);
    assert.equal(alias?.[1], name, 'Missing React compatibility export for ' + name);
    reactNames.set(tag, { name, alias: alias[2] });
  }
  for (const { tag, component } of catalog) {
    assert.deepEqual(reactNames.get(tag), { name: 'Awc' + component.slice(2), alias: component }, tag);
  }
});

test('Core command semantics and dependent options are visible without claiming release qualification', () => {
  const catalog = buildCatalog();
  const button = catalog.find(component => component.tag === 'awc-button');
  const click = button.members.find(member => member.kind === 'event' && member.name === 'mdClick');
  assert.deepEqual([click.class, click.cancelable, click.frequency, click.cancellationPolicy],
    ['command', true, 'every', 'snapshot']);
  const checkbox = catalog.find(component => component.tag === 'awc-checkbox');
  const toggle = checkbox.members.find(member => member.kind === 'event' && member.name === 'mdChange');
  assert.deepEqual([toggle.class, toggle.frequency, toggle.cancellationPolicy], ['value', 'every', 'none']);
  const field = catalog.find(component => component.tag === 'awc-text-field');
  const input = field.members.find(member => member.kind === 'event' && member.name === 'mdInput');
  assert.deepEqual([input.class, input.frequency], ['value', 'latest']);
  const option = catalog.find(component => component.tag === 'awc-select-option');
  assert.equal(option.status, 'dependent/internal');
  const selected = option.members.find(member => member.kind === 'property' && member.name === 'selected');
  assert.equal(selected.status, 'explicitly deferred');
  assert.ok(selected.reason);
  assert.equal(catalog.some(component => component.status === 'supported and tested'), false);
});

test('the summary reports supported hosting without inventing qualification evidence', () => {
  const catalog = buildCatalog();
  const fab = catalog.find(component => component.tag === 'awc-fab');
  assert.equal(fab.status, 'generated, awaiting qualification');
  assert.equal(fab.supportProfile, 'server-prerender');
  assert.equal(fab.experimentalDiagnostic, undefined);
  const group = catalog.find(component => component.tag === 'awc-button-group');
  assert.equal(group.status, 'generated, awaiting qualification');
  assert.equal(group.supportProfile, 'server-prerender');
  assert.equal(group.experimentalDiagnostic, undefined);
  const selection = group.members.find(member => member.kind === 'event' && member.name === 'mdSelectionChange');
  assert.deepEqual([selection.callback, selection.class, selection.frequency, selection.cancellationPolicy],
    ['OnMdSelectionChange', 'command', 'every', 'none']);
  const slot = group.members.find(member => member.kind === 'slot' && member.name === '');
  assert.equal(slot.status, 'explicitly deferred');
  assert.match(slot.reason, /Use Items/);
  const summary = catalogSummary(catalog);
  assert.deepEqual([...summary.matchAll(/^\| \`(Md[^`]+)\` \|/gm)].map(match => match[1]),
    ['MdAccordion', 'MdAccordionItem', 'MdAppBar', 'MdAreaChart', 'MdAutocomplete', 'MdAvatar', 'MdBadge', 'MdBarChart', 'MdBottomSheet', 'MdBreadcrumbItem', 'MdBreadcrumbs', 'MdButton', 'MdButtonGroup', 'MdCard', 'MdCheckbox', 'MdChip', 'MdColorPicker', 'MdDatePicker', 'MdDialog', 'MdDivider', 'MdFab', 'MdFabMenu', 'MdFabMenuItem', 'MdIconButton', 'MdLineChart', 'MdList', 'MdListItem', 'MdLoadingIndicator', 'MdMenu', 'MdMenuItem', 'MdMenuItemGroup', 'MdMeter', 'MdMultiSelect', 'MdNavigationBar', 'MdNavigationRail', 'MdNavigationRailTab', 'MdNavigationTab', 'MdNumberField', 'MdOrganizationChart', 'MdOtpField', 'MdPieChart', 'MdProgressIndicator', 'MdRadio', 'MdRating', 'MdSearch', 'MdSegmentedButton', 'MdSegmentedButtonSet',
      'MdSelect', 'MdSideSheet', 'MdSkeleton', 'MdSlider', 'MdSnackbar', 'MdSparkline', 'MdSplitButton', 'MdStatusDot', 'MdStep', 'MdStepper', 'MdSubMenuItem', 'MdSwitch', 'MdTab', 'MdTabPanel', 'MdTabPanels', 'MdTable', 'MdTableBody', 'MdTableCell', 'MdTableContainer', 'MdTableExpandToggle', 'MdTableFoot', 'MdTableHead', 'MdTablePagination', 'MdTableRow', 'MdTableSortLabel', 'MdTableToolbar', 'MdTabs', 'MdTextField', 'MdTimePicker', 'MdToolbar', 'MdTooltip', 'MdTransferList']);
  assert.match(summary, /MdTable.*server-prerender/);
  assert.match(summary, /MdTableContainer.*server-prerender/);
  assert.match(summary, /MdButtonGroup.*server-prerender/);
  assert.match(summary, /MdIconButton.*server-prerender/);
  assert.match(summary, /MdSplitButton.*server-prerender/);
  assert.match(summary, /MdFab.*server-prerender/);
  assert.match(summary, /MdChip.*server-prerender/);
  assert.match(summary, /MdAvatar.*server-prerender/);
  assert.match(summary, /MdBadge.*server-prerender/);
  const badge = catalog.find(component => component.tag === 'awc-badge');
  assert.equal(badge.supportProfile, 'server-prerender');
  assert.equal(badge.experimentalDiagnostic, undefined);
  assert.deepEqual(badge.members.filter(member => member.kind === 'property').map(member => member.parameter),
    ['Density', 'Icon', 'Max', 'Shape', 'Value', 'Variant']);
  assert.equal(badge.members.find(member => member.kind === 'slot' && member.name === 'icon').status,
    'explicitly deferred');
  assert.match(summary, /MdDivider.*server-prerender/);
  const divider = catalog.find(component => component.tag === 'awc-divider');
  assert.equal(divider.status, 'generated, awaiting qualification');
  assert.equal(divider.supportProfile, 'server-prerender');
  assert.equal(divider.experimentalDiagnostic, undefined);
  assert.deepEqual(divider.members.map(member => [member.kind, member.parameter, member.ownership]), [
    ['property', 'Inset', 'consumer'], ['property', 'InsetEnd', 'consumer'],
    ['property', 'InsetStart', 'consumer'], ['property', 'Vertical', 'consumer'],
  ]);
  assert.match(summary, /MdLoadingIndicator.*server-prerender/);
  assert.match(summary, /MdProgressIndicator.*server-prerender/);
  assert.match(summary, /MdMeter.*server-prerender/);
  const appBar = catalog.find(component => component.tag === 'awc-app-bar');
  assert.equal(appBar.supportProfile, 'server-prerender');
  assert.equal(appBar.experimentalDiagnostic, undefined);
  assert.equal(appBar.prerender, true);
  assert.match(appBar.members.find(member => member.name === 'variant').deferredLiterals.search, /qualification/);
  assert.equal(appBar.members.find(member => member.name === 'trailing').status, 'explicitly deferred');
  const multiSelect = catalog.find(component => component.tag === 'awc-multi-select');
  assert.equal(multiSelect.supportProfile, 'server-prerender');
  assert.equal(multiSelect.experimentalDiagnostic, undefined);
  assert.equal(multiSelect.prerender, true);
  assert.equal(multiSelect.members.find(member => member.name === 'loadOptions').status, 'explicitly deferred');
  const meter = catalog.find(component => component.tag === 'awc-meter');
  assert.equal(meter.status, 'generated, awaiting qualification');
  assert.equal(meter.members.length, 14);
  assert.ok(meter.members.every(member => member.kind === 'property' && member.ownership === 'consumer'));
  const skeleton = catalog.find(component => component.tag === 'awc-skeleton');
  assert.match(summary, /MdSkeleton.*server-prerender/);
  assert.equal(skeleton.status, 'generated, awaiting qualification');
  assert.deepEqual(skeleton.members.map(member => member.parameter),
    ['Animation', 'Announce', 'Label', 'Density', 'FullHeight', 'FullWidth', 'Height', 'Lines', 'Variant', 'Width']);
  const statusDot = catalog.find(component => component.tag === 'awc-status-dot');
  assert.match(summary, /MdStatusDot.*server-prerender/);
  assert.equal(statusDot.status, 'generated, awaiting qualification');
  assert.deepEqual(statusDot.members.map(member => member.parameter),
    ['Density', 'Inline', 'Label', 'Live', 'Shape', 'Size', 'State']);
  const progress = catalog.find(component => component.tag === 'awc-progress-indicator');
  const complete = progress.members.find(member => member.kind === 'event' && member.name === 'mdComplete');
  assert.deepEqual([complete.callback, complete.class, complete.frequency], ['OnComplete', 'command', 'every']);
  assert.ok(!summary.includes('MdSelectOption'));
});

test('the segmented set and dependent segment expose the supported ownership contract', () => {
  const catalog = buildCatalog();
  const set = catalog.find(component => component.tag === 'awc-segmented-button-set');
  const segment = catalog.find(component => component.tag === 'awc-segmented-button');
  assert.equal(set.supportProfile, 'server-prerender');
  assert.equal(set.experimentalDiagnostic, undefined);
  assert.deepEqual([segment.supportProfile, segment.status, segment.parent, segment.discovery],
    ['server-prerender', 'dependent/internal', set.tag, 'direct']);
  const value = set.members.find(member => member.kind === 'property' && member.name === 'value');
  assert.deepEqual([value.parameter, value.ownership, value.attribute, value.nullable], ['Value', 'bound', null, true]);
  const change = set.members.find(member => member.kind === 'event' && member.name === 'mdChange');
  assert.deepEqual([change.class, change.callback, change.status], ['value', undefined, 'dependent/internal']);
  const selected = segment.members.find(member => member.kind === 'property' && member.name === 'selected');
  assert.deepEqual([selected.parameter, selected.ownership, selected.status], [null, 'parent-owned', 'dependent/internal']);
});

test('combining qualification evidence requires a common package pair', () => {
  const packageDigests = { 'AWCUI.Blazor': 'a'.repeat(64), 'AWCUI.Blazor.Ssr': 'b'.repeat(64) };
  const hosted = { source: 'CI', run: 'https://github.com/awc-ui/core/actions/runs/27/attempts/1' };
  const first = { results: [{ rowKey: 'first', ...hosted }], packageDigests };
  const second = { results: [{ rowKey: 'second', ...hosted }], packageDigests };
  assert.deepEqual(mergeCatalogResults([first, second]), { results: [...first.results, ...second.results], packageDigests });
  assert.throws(() => mergeCatalogResults([first, { ...second, packageDigests: { ...packageDigests, 'AWCUI.Blazor.Ssr': 'c'.repeat(64) } }]),
    /same NuGet package pair/);
  assert.throws(() => buildCatalog({ results: { results: [] } }), /no passing result/);
});

test('catalog evidence requires a single hosted attempt for every automated result', () => {
  const packageDigests = { 'AWCUI.Blazor': 'a'.repeat(64), 'AWCUI.Blazor.Ssr': 'b'.repeat(64) };
  const run = 'https://github.com/awc-ui/core/actions/runs/27';
  const batch = url => ({ packageDigests, results: [{ rowKey: 'first', source: 'CI', run: url }] });
  const first = batch(run + '/attempts/1');
  assert.doesNotThrow(() => mergeCatalogResults([first, first]));
  for (const batches of [
    [batch(run), batch(run)],
    [first, batch(run + '/attempts/2')],
    [{ packageDigests, results: [] }],
    [first, { packageDigests, results: [{ rowKey: 'manual', source: 'manual record' }] }],
  ]) {
    assert.throws(() => mergeCatalogResults(batches), /same CI run attempt/);
  }
});

test('Autocomplete inventories managed selection and explicit API deferrals', () => {
  const component = buildCatalog().find(({ tag }) => tag === 'awc-autocomplete');
  assert.equal(component.supportProfile, 'server-prerender');
  assert.equal(component.experimentalDiagnostic, undefined);
  assert.equal(component.prerender, true);
  const member = (kind, name) => component.members.find(row => row.kind === kind && row.name === name);
  assert.equal(member('property', 'options').parameter, 'Options');
  assert.equal(member('property', 'options').status, 'generated, awaiting qualification');
  assert.equal(member('property', 'value').ownership, 'bound');
  assert.equal(member('event', 'mdChange').class, 'value');
  assert.equal(member('event', 'mdInput').class, 'notification');
  assert.equal(member('event', 'mdInput').frequency, 'latest');
  for (const name of ['multiple', 'chipPosition', 'maxSelected', 'virtualize', 'filterMode', 'rowHeight', 'filterer', 'inputValue', 'open']) {
    assert.equal(member('property', name).status, 'explicitly deferred', name);
    assert.ok(member('property', name).reason, name);
  }
  for (const name of ['getLabels', 'loadOptions', 'getValidity']) {
    assert.equal(member('method', name).status, 'explicitly deferred', name);
  }
  assert.ok(component.members.filter(row => row.kind === 'slot').every(row => row.status === 'explicitly deferred'));
});

test('support profiles are explicit and cannot substitute for runtime evidence', () => {
  const catalog = buildCatalog();
  assert.equal(catalog.filter(row => row.supportProfile === 'server-prerender').length, 75);
  assert.equal(catalog.filter(row => row.supportProfile === 'baseline-render-modes').length, 5);
  assert.equal(catalog.find(row => row.tag === 'awc-ripple').supportProfile, undefined);
  assert.ok(catalog.every(row => row.experimentalDiagnostic === undefined));
  assert.ok(catalog.every(row => row.members.every(member => member.status !== 'supported and tested')));
});


test('prerender summary keeps dependent declarations without claiming member qualification', () => {
  const summary = catalogSummary([
    { component: 'MdTabs', status: 'generated, awaiting qualification', supportProfile: 'server-prerender',
      members: [{ status: 'generated, awaiting qualification' }, { status: 'explicitly deferred' }] },
    { component: 'MdTab', status: 'dependent/internal', supportProfile: 'server-prerender',
      members: [{ status: 'generated, awaiting qualification' }] },
  ]);
  assert.match(summary, /\| `MdTabs` \| server-prerender \|  \| 0 \| 1 \|/);
  assert.match(summary, /\| `MdTab` \| server-prerender \|  \| 0 \| 1 \|/);
  assert.match(summary, /matching private SSR provider/);
  assert.match(summary, /does not count as per-member qualification evidence/);
});
