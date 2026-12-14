import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { zipSync, strToU8 } from 'fflate';
import { assemblyFindings, checkPackages, initializerEntry, nuspecIdentity, sourceLinkFindings, staticAssetFindings } from '../check-package-content.mjs';

const cleanScript = 'export function createBridge(scope) { return scope.customElements; }\n';
const hookScript = "export function createBridge(scope) { if (new URLSearchParams(location.search).get('x')) return; }\n";

function pack(file, entries) {
  return { file, entries: Object.fromEntries(Object.entries(entries).map(([name, value]) => [name, typeof value === 'string' ? strToU8(value) : value])) };
}

const dll = new Uint8Array([1, 2, 3]);
const nuspec = (id, version = '1.1.0', extra = '') => `<package><metadata><id>${id}</id><version>${version}</version>${extra}</metadata></package>`;
const registrationPath = 'build/Microsoft.AspNetCore.StaticWebAssets.props';
const registration = `<Project><ItemGroup><StaticWebAsset Include="../staticwebassets/AWCUI.Blazor.lib.module.js">
  <SourceId>AWCUI.Blazor</SourceId><BasePath>_content/Awc.Blazor</BasePath><RelativePath>AWCUI.Blazor.lib.module.js</RelativePath>
  <AssetTraitName>JSModule</AssetTraitName><AssetTraitValue>JSLibraryModule</AssetTraitValue>
</StaticWebAsset></ItemGroup></Project>`;
// The versioned static web assets every Awc.Blazor package must carry (Story 1.10).
const stamp = version => `export const mark = ctor => Object.defineProperty(ctor, Symbol.for("@awc-ui/core:definition-version:v1"), { value: "${version}" });`;
const coreTags = ['awc-button', 'awc-checkbox', 'awc-select', 'awc-select-option', 'awc-text-field', 'awc-fab', 'awc-icon-button',
  'awc-split-button', 'awc-button-group', 'awc-segmented-button-set', 'awc-segmented-button', 'awc-chip', 'awc-avatar', 'awc-badge', 'awc-divider', 'awc-loading-indicator', 'awc-meter', 'awc-progress-indicator', 'awc-ripple', 'awc-skeleton', 'awc-status-dot', 'awc-autocomplete', 'awc-search', 'awc-otp-field', 'awc-rating', 'awc-number-field', 'awc-slider', 'awc-switch', 'awc-multi-select', 'awc-date-picker', 'awc-radio', 'awc-time-picker', 'awc-color-picker', 'awc-transfer-list', 'awc-card', 'awc-toolbar', 'awc-app-bar', 'awc-accordion', 'awc-accordion-item', 'awc-list', 'awc-list-item', 'awc-tabs', 'awc-tab', 'awc-stepper', 'awc-breadcrumbs', 'awc-breadcrumb-item', 'awc-navigation-bar', 'awc-navigation-tab', 'awc-navigation-rail', 'awc-navigation-rail-tab', 'awc-menu', 'awc-menu-item', 'awc-menu-item-group', 'awc-sub-menu-item', 'awc-fab-menu', 'awc-fab-menu-item', 'awc-snackbar', 'awc-sparkline', 'awc-tooltip', 'awc-step', 'awc-table', 'awc-table-head', 'awc-table-body', 'awc-table-foot', 'awc-table-row', 'awc-table-cell', 'awc-table-container', 'awc-table-sort-label', 'awc-table-expand-toggle', 'awc-table-pagination', 'awc-table-toolbar', 'awc-dialog', 'awc-bottom-sheet', 'awc-side-sheet', 'awc-area-chart', 'awc-bar-chart', 'awc-line-chart', 'awc-pie-chart', 'awc-tab-panel', 'awc-tab-panels', 'awc-organization-chart'];
const versionedAssets = (version = '1.1.0') => ({
  [registrationPath]: registration,
  [initializerEntry]: 'export function beforeWebStart() {}\n',
  [`staticwebassets/v/${version}/awc-bridge.js`]: cleanScript,
  [`staticwebassets/v/${version}/awc-blazor.css`]: 'awc-shell { display: contents; }\n',
  ...Object.fromEntries(coreTags.map(tag =>
    [`staticwebassets/v/${version}/core/components/${tag}.js`, 'export { mark } from "./runtime.js";'])),
  [`staticwebassets/v/${version}/core/components/runtime.js`]: stamp(version),
  // Story 1.11: MdHead's assets.
  [`staticwebassets/v/${version}/awc-appearance-assets.js`]: 'export {};',
  [`staticwebassets/v/${version}/awc-early.js`]: "export const awcEarlyModule = 'awc-early';\n",
  [`staticwebassets/v/${version}/awc-fonts.css`]: "@font-face { font-family: 'Material Symbols Outlined'; src: url('fonts/material-symbols-outlined.woff2') format('woff2'); }\n",
  [`staticwebassets/v/${version}/core/md3/md3.css`]: ':root { --md-sys-color-primary: #6750A4; }\n',
  [`staticwebassets/v/${version}/core/md3/pre-upgrade.css`]: 'awc-text-field:not(.hydrated) { display: block; }\n',
  [`staticwebassets/v/${version}/fonts/material-symbols-outlined.woff2`]: new Uint8Array([0x77, 0x4f, 0x46, 0x32]),
  [`staticwebassets/v/${version}/fonts/LICENSE-material-symbols.txt`]: 'Apache License\n',
});
const libraryMetadata = '<license type="expression">MIT</license><repository type="git" url="https://github.com/awc-ui/core" /><readme>README.md</readme><icon>icon.png</icon>';
const library = (extra = {}, version = '1.1.0') => pack(`AWCUI.Blazor.${version}.nupkg`, {
  'AWCUI.Blazor.nuspec': nuspec('AWCUI.Blazor', version, libraryMetadata),
  'README.md': '# Awc.Blazor',
  'icon.png': new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
  'lib/net10.0/Awc.Blazor.dll': dll,
  'lib/net10.0/Awc.Blazor.xml': '<doc><members><member name="T:Awc.Blazor.Components.MdTextField"></member></members></doc>',
  ...versionedAssets(version),
  ...extra,
});
const encoder = 'export function encodeSsrAttributes() {}';
const hydrateEntry = 'awc-ssr/hydrate/index.mjs';
const hashEntry = 'awc-ssr/hydrate.sha256';
const workerEntry = 'awc-ssr/worker.mjs';
const coreManifest = '{"name":"@awc-ui/core","version":"1.1.0"}';
const hydrate = 'export function renderToString() { return document.cookie; }';
const hash = text => createHash('sha256').update(text).digest('hex').toUpperCase() + '\n';
const worker = `const stdout = process.stdout;
const url = new URL('./hydrate/index.mjs', import.meta.url);
const version = process.versions.node;
const stdin = process.stdin;
const stderr = process.stderr;
process.stderr.write('worker stopped');
process.stdin.destroy();
process.exitCode = 1;
`;
const ssrAssets = {
  [hydrateEntry]: hydrate,
  [hashEntry]: hash(hydrate),
  'awc-ssr/attributes.mjs': encoder,
  [workerEntry]: worker,
  'awc-ssr/core-package.json': coreManifest,
  'awc-ssr/framing.mjs': 'export {};',
  'awc-ssr/renderer-core.mjs': 'export {};',
  'awc-ssr/catalog-renderer.mjs': 'export {};',
  'awc-ssr/catalog-children.mjs': 'export {};',
  'awc-ssr/catalog-data.mjs': 'export {};',
  'awc-ssr/catalog-table.mjs': 'export {};',
  'awc-ssr/catalog-metadata.generated.json': '{}',
  'buildTransitive/AWCUI.Blazor.Ssr.targets': '<Project />',
};
const readCoreAsset = path => strToU8({ 'hydrate/index.mjs': hydrate, 'package.json': coreManifest, 'ssr/attributes.mjs': encoder }[path]);
const ssr = (extra = {}, version = '1.1.0') => pack(`AWCUI.Blazor.Ssr.${version}.nupkg`, { 'AWCUI.Blazor.Ssr.nuspec': nuspec('AWCUI.Blazor.Ssr', version), 'lib/net10.0/Awc.Blazor.Ssr.dll': dll, ...ssrAssets, ...extra });

const canary = { name: 'Awc.Blazor.PackageInspector', friends: ['Awc.Blazor.PackageInspector.Canary'], references: ['System.Runtime'], namespaces: ['Awc.Blazor.Testing.Canary'] };
const blind = { name: 'Awc.Blazor.PackageInspector', friends: [], references: [], namespaces: [] };

const stableComponents = ['MdButton', 'MdCheckbox', 'MdHead', 'MdSelectOption', 'MdSelect`1', 'MdTextField']
  .map(name => 'Awc.Blazor.Components.' + name);
const avatar = 'Awc.Blazor.Components.MdAvatar';
const badge = 'Awc.Blazor.Components.MdBadge';
const chip = 'Awc.Blazor.Components.MdChip';
const divider = 'Awc.Blazor.Components.MdDivider';
const loadingIndicator = 'Awc.Blazor.Components.MdLoadingIndicator';
const progressIndicator = 'Awc.Blazor.Components.MdProgressIndicator';
const meter = 'Awc.Blazor.Components.MdMeter';
const skeleton = 'Awc.Blazor.Components.MdSkeleton';
const statusDot = 'Awc.Blazor.Components.MdStatusDot';
const autocomplete = 'Awc.Blazor.Components.MdAutocomplete';
const search = 'Awc.Blazor.Components.MdSearch';
const otpField = 'Awc.Blazor.Components.MdOtpField';
const rating = 'Awc.Blazor.Components.MdRating`1';
const numberField = 'Awc.Blazor.Components.MdNumberField`1';
const slider = 'Awc.Blazor.Components.MdSlider`1';
const switchComponent = 'Awc.Blazor.Components.MdSwitch';
const radio = 'Awc.Blazor.Components.MdRadio';
const radioGroup = 'Awc.Blazor.Components.MdRadioGroup';
const multiSelect = 'Awc.Blazor.Components.MdMultiSelect';
const datePicker = 'Awc.Blazor.Components.MdDatePicker';
const fab = 'Awc.Blazor.Components.MdFab';
const iconButton = 'Awc.Blazor.Components.MdIconButton';
const splitButton = 'Awc.Blazor.Components.MdSplitButton';
const buttonGroup = 'Awc.Blazor.Components.MdButtonGroup';
const segmentedSet = 'Awc.Blazor.Components.MdSegmentedButtonSet';
const segment = 'Awc.Blazor.Components.MdSegmentedButton';
const timePicker = 'Awc.Blazor.Components.MdTimePicker';
const colorPicker = 'Awc.Blazor.Components.MdColorPicker';
const transferList = 'Awc.Blazor.Components.MdTransferList';
const card = 'Awc.Blazor.Components.MdCard';
const appBar = 'Awc.Blazor.Components.MdAppBar';
const toolbar = 'Awc.Blazor.Components.MdToolbar';
const accordion = 'Awc.Blazor.Components.MdAccordion';
const accordionItem = 'Awc.Blazor.Components.MdAccordionItem';
const list = 'Awc.Blazor.Components.MdList';
const listItem = 'Awc.Blazor.Components.MdListItem';
const tabs = 'Awc.Blazor.Components.MdTabs';
const tab = 'Awc.Blazor.Components.MdTab';
const step = 'Awc.Blazor.Components.MdStep';
const stepper = 'Awc.Blazor.Components.MdStepper';
const menu = 'Awc.Blazor.Components.MdMenu';
const menuItem = 'Awc.Blazor.Components.MdMenuItem';
const menuItemGroup = 'Awc.Blazor.Components.MdMenuItemGroup';
const subMenuItem = 'Awc.Blazor.Components.MdSubMenuItem';
const fabMenu = 'Awc.Blazor.Components.MdFabMenu';
const fabMenuItem = 'Awc.Blazor.Components.MdFabMenuItem';
const snackbar = 'Awc.Blazor.Components.MdSnackbar';
const sparkline = 'Awc.Blazor.Components.MdSparkline';
const tabPanel = 'Awc.Blazor.Components.MdTabPanel';
const tabPanels = 'Awc.Blazor.Components.MdTabPanels';
const chartComponents = {
  'Awc.Blazor.Components.MdOrganizationChart': ['AWC1195'],
  'Awc.Blazor.Components.MdAreaChart': ['AWC1191'],
  'Awc.Blazor.Components.MdBarChart': ['AWC1192'],
  'Awc.Blazor.Components.MdLineChart': ['AWC1193'],
  'Awc.Blazor.Components.MdPieChart': ['AWC1194'],
};
const tooltip = 'Awc.Blazor.Components.MdTooltip';
const navigationBar = 'Awc.Blazor.Components.MdNavigationBar';
const navigationTab = 'Awc.Blazor.Components.MdNavigationTab';
const navigationRail = 'Awc.Blazor.Components.MdNavigationRail';
const navigationRailTab = 'Awc.Blazor.Components.MdNavigationRailTab';
const breadcrumbs = 'Awc.Blazor.Components.MdBreadcrumbs';
const breadcrumbItem = 'Awc.Blazor.Components.MdBreadcrumbItem';
const tableComponents = {
  'Awc.Blazor.Components.MdTable': ['AWC1176'],
  'Awc.Blazor.Components.MdTableHead': ['AWC1177'],
  'Awc.Blazor.Components.MdTableBody': ['AWC1178'],
  'Awc.Blazor.Components.MdTableFoot': ['AWC1179'],
  'Awc.Blazor.Components.MdTableRow': ['AWC1180'],
  'Awc.Blazor.Components.MdTableCell': ['AWC1181'],
  'Awc.Blazor.Components.MdTableContainer': ['AWC1182'],
  'Awc.Blazor.Components.MdTableSortLabel': ['AWC1183'],
  'Awc.Blazor.Components.MdTableExpandToggle': ['AWC1184'],
  'Awc.Blazor.Components.MdTablePagination': ['AWC1185'],
  'Awc.Blazor.Components.MdTableToolbar': ['AWC1186'],
};
const overlayComponents = {
  'Awc.Blazor.Components.MdDialog': ['AWC1161'],
  'Awc.Blazor.Components.MdBottomSheet': ['AWC1162'],
  'Awc.Blazor.Components.MdSideSheet': ['AWC1163'],
};
const historicalSurface = {
  publicComponents: [...stableComponents, ...Object.keys(tableComponents), ...Object.keys(overlayComponents), ...Object.keys(chartComponents), fab, iconButton, splitButton, buttonGroup, segmentedSet, segment, chip, badge, avatar, divider, loadingIndicator, progressIndicator, meter, skeleton, statusDot, autocomplete, search, otpField, rating, numberField, slider, switchComponent, radio, radioGroup, multiSelect, datePicker, timePicker, colorPicker, transferList, card, toolbar, appBar, accordion, accordionItem, list, listItem, tabs, tab, breadcrumbs, breadcrumbItem, navigationBar, navigationTab, navigationRail, navigationRailTab, stepper, step, menu, menuItem, menuItemGroup, subMenuItem, fabMenu, fabMenuItem, snackbar, sparkline, tooltip, tabPanel, tabPanels],
  experimentalDiagnostics: { ...tableComponents, ...overlayComponents, ...chartComponents, [fab]: ['AWC1110'], [iconButton]: ['AWC1111'], [splitButton]: ['AWC1112'],
    [buttonGroup]: ['AWC1113'], [segmentedSet]: ['AWC1114'], [segment]: ['AWC1115'], [chip]: ['AWC1116'], [badge]: ['AWC1117'], [avatar]: ['AWC1118'], [divider]: ['AWC1119'],
    [loadingIndicator]: ['AWC1120'], [progressIndicator]: ['AWC1121'], [meter]: ['AWC1122'], [skeleton]: ['AWC1123'], [statusDot]: ['AWC1124'], [autocomplete]: ['AWC1125'], [search]: ['AWC1126'], [otpField]: ['AWC1127'], [rating]: ['AWC1128'], [numberField]: ['AWC1129'], [slider]: ['AWC1130'], [switchComponent]: ['AWC1131'], [radio]: ['AWC1132'], [radioGroup]: ['AWC1133'], [multiSelect]: ['AWC1134'], [datePicker]: ['AWC1135'], [timePicker]: ['AWC1136'], [colorPicker]: ['AWC1137'], [transferList]: ['AWC1138'], [card]: ['AWC1140'], [toolbar]: ['AWC1141'], [appBar]: ['AWC1142'], [accordion]: ['AWC1143'], [accordionItem]: ['AWC1144'], [list]: ['AWC1145'], [listItem]: ['AWC1146'], [tabs]: ['AWC1147'], [tab]: ['AWC1148'], [stepper]: ['AWC1157'], [breadcrumbs]: ['AWC1155'], [breadcrumbItem]: ['AWC1156'], [navigationBar]: ['AWC1151'], [navigationTab]: ['AWC1152'], [navigationRail]: ['AWC1153'], [navigationRailTab]: ['AWC1154'], [step]: ['AWC1158'], [menu]: ['AWC1165'], [menuItem]: ['AWC1166'], [menuItemGroup]: ['AWC1167'], [subMenuItem]: ['AWC1168'], [fabMenu]: ['AWC1169'], [fabMenuItem]: ['AWC1170'], [snackbar]: ['AWC1171'], [sparkline]: ['AWC1190'], [tabPanel]: ['AWC1187'], [tabPanels]: ['AWC1188'], [tooltip]: ['AWC1172'] },
};

const librarySurface = { ...historicalSurface, experimentalDiagnostics: {} };

// A stub inspector keyed by the DLL's package and entry.
function inspector(overrides = {}) {
  return (assemblies) => assemblies.map(({ file, entry }) => {
    const name = entry.split('/').pop().replace(/\.dll$/, '');
    const surface = name === 'Awc.Blazor' ? librarySurface : {};
    return {
      name,
      friends: name === 'Awc.Blazor' ? ['Awc.Blazor.Testing', 'Awc.Blazor.Tests'] : [],
      references: ['System.Runtime'],
      namespaces: ['Awc.Blazor'],
      ...surface,
      ...overrides[`${file}:${entry}`],
    };
  });
}

const run = (packages, { overrides, self = canary, readCore = readCoreAsset } = {}) =>
  checkPackages({ packages, inspect: inspector(overrides), inspectSelf: () => self, folder: 'artifacts/packages', readCoreAsset: readCore });

const corePath = 'staticwebassets/v/1.1.0/core/components/';
test('rejects a stale Core component even when another component leads to a stamped runtime', () => {
  const { errors } = run([library({
    [corePath + 'awc-checkbox.js']: 'export { define } from "./stale.js";',
    [corePath + 'stale.js']: 'export function define() {}',
  })]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /awc-checkbox\.js: Core constructor version marker is missing, expected 1\.1\.0/);
});

test('rejects a stale Core runtime version even when the package version matches', () => {
  const { errors } = run([library({ [corePath + 'runtime.js']: stamp('1.0.9') })]);
  assert.equal(errors.length, coreTags.length);
  assert.ok(errors.every(error => /Core constructor version marker is 1\.0\.9, expected 1\.1\.0/.test(error)));
});

test('rejects mixed runtime marker versions reachable from one entry', () => {
  const { errors } = run([library({
    [corePath + 'awc-text-field.js']: 'export { mark as obsolete } from "./obsolete.js"; export { mark } from "./runtime.js";',
    [corePath + 'obsolete.js']: stamp('1.0.9'),
  })]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Core constructor version marker is 1\.0\.9, 1\.1\.0/);
});

test('detects a missing component entry and a missing static dependency', () => {
  const missingComponent = library({ [corePath + 'awc-button.js']: 'import "./missing.js"; export { mark } from "./runtime.js";' });
  delete missingComponent.entries[corePath + 'awc-button-group.js'];
  const { errors } = run([missingComponent]);
  assert.equal(errors.length, 2);
  assert.ok(errors.some(error => error.includes('Core component entry awc-button-group.js is missing')));
  assert.ok(errors.some(error => /Core static dependency .*missing\.js is missing/.test(error)));
});

test('requires the segmented, chip, avatar, badge, divider, loading and progress indicators, ripple, skeleton, and status dot entries and checks the static dependency graph', () => {
  for (const tag of ['awc-segmented-button-set', 'awc-segmented-button', 'awc-chip', 'awc-avatar', 'awc-badge', 'awc-divider', 'awc-loading-indicator', 'awc-meter', 'awc-progress-indicator', 'awc-ripple', 'awc-skeleton', 'awc-status-dot']) {
    const pkg = library();
    delete pkg.entries[corePath + tag + '.js'];
    assert.match(run([pkg]).errors.join('\n'), new RegExp(`Core component entry ${tag}\\.js is missing`));
  }
  const { errors } = run([library({
    [corePath + 'awc-segmented-button.js']: 'import "./segment-support.js"; export { mark } from "./runtime.js";',
  })]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /awc-segmented-button\.js: Core static dependency .*segment-support\.js is missing/);
});

test('dynamic imports and side-effect-only imports cannot supply a Core entry version', () => {
  for (const source of ['export const open = () => import("./runtime.js");', 'import "./runtime.js"; export const old = true;']) {
    const { errors } = run([library({ [corePath + 'awc-text-field.js']: source })]);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /Core constructor version marker is missing/);
  }
});

test('comments and mutable descriptors cannot supply a Core version', () => {
  for (const bad of ['/* ' + stamp('1.1.0') + ' */', stamp('1.1.0').replace('{ value:', '{ writable: true, value:')]) {
    const { errors } = run([library({
      [corePath + 'awc-text-field.js']: 'export * from "./invalid.js";',
      [corePath + 'invalid.js']: bad,
    })]);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /Core constructor version marker is missing/);
  }
});

test('reads the package id and version from the .nuspec, not the file name', () => {
  const identity = nuspecIdentity(pack('whatever.nupkg', { 'X.nuspec': nuspec('AWCUI.Blazor.Ssr', '1.1.0-rc.1') }).entries);
  assert.deepEqual(identity, { id: 'AWCUI.Blazor.Ssr', version: '1.1.0-rc.1' });
  const { errors } = run([pack('AWCUI.Blazor.1.1.0.nupkg', { 'lib/net10.0/Awc.Blazor.dll': dll })]);
  assert.ok(errors.some(error => error.includes('.nuspec has no <id> or <version>')));
});

test('a clean pair of packages passes and reports packages, friends, scripts, and the canary', () => {
  const { errors, report } = run([library(), ssr()]);
  assert.deepEqual(errors, []);
  assert.deepEqual(report.packages, ['AWCUI.Blazor', 'AWCUI.Blazor.Ssr']);
  assert.deepEqual([...report.friends].sort(), ['Awc.Blazor.Testing', 'Awc.Blazor.Tests']);
  // Browser scripts, provider scripts (including four catalog projections), and the Core encoder. Hydrate is byte-verified separately.
  assert.equal(report.scripts, 12);
  assert.equal(report.canary, true);
});

test('AWCUI package IDs require the original Awc assembly identities, not renamed DLLs', () => {
  const { errors, report } = run([library(), ssr()]);
  assert.deepEqual(errors, []);
  assert.deepEqual(report.assemblies, [
    'AWCUI.Blazor:lib/net10.0/Awc.Blazor.dll',
    'AWCUI.Blazor.Ssr:lib/net10.0/Awc.Blazor.Ssr.dll',
  ]);
  for (const [factory, packageId, assembly] of [
    [library, 'AWCUI.Blazor', 'Awc.Blazor'], [ssr, 'AWCUI.Blazor.Ssr', 'Awc.Blazor.Ssr'],
  ]) {
    const pkg = factory();
    const path = `lib/net10.0/${assembly}.dll`;
    const renamed = `lib/net10.0/${packageId}.dll`;
    pkg.entries[renamed] = pkg.entries[path];
    delete pkg.entries[path];
    const failed = run(factory === library ? [pkg, ssr()] : [library(), pkg]).errors;
    assert.ok(failed.some(error => error.includes(`required assembly ${path} is missing`)));
    assert.ok(failed.some(error => error.includes(renamed) && error.includes('a DLL other than')));
    for (const wrongName of [packageId, 'Other']) {
      const original = factory();
      const invalid = run(factory === library ? [original, ssr()] : [library(), original], {
        overrides: { [`${original.file}:${path}`]: { name: wrongName } },
      }).errors;
      assert.ok(invalid.some(error => error.includes(`expected assembly name ${assembly}, found ${wrongName}`)));
    }
  }
});

test('legacy Awc package IDs are rejected even with the preserved assembly names', () => {
  for (const [factory, id, legacy] of [
    [library, 'AWCUI.Blazor', 'Awc.Blazor'], [ssr, 'AWCUI.Blazor.Ssr', 'Awc.Blazor.Ssr'],
  ]) {
    const pkg = factory();
    delete pkg.entries[`${id}.nuspec`];
    pkg.entries[`${legacy}.nuspec`] = strToU8(nuspec(legacy));
    pkg.file = `${legacy}.1.1.0.nupkg`;
    assert.ok(run([pkg]).errors.some(error => error.includes(`unexpected package ${legacy}`)));
  }
});

function libraryWithSurface(surface, version) {
  const pkg = library({}, version);
  return run([pkg], { overrides: { [`${pkg.file}:lib/net10.0/Awc.Blazor.dll`]: surface } }).errors;
}

function historicalWithSurface(surface, version = '1.1.0-dev.catalog.6') {
  return libraryWithSurface({ ...historicalSurface, ...surface }, version);
}

test('admits only the listed experimental components with their own diagnostic', () => {
  for (const diagnostics of [[], [null], ['AWC9999'], ['AWC1110', 'AWC1110']]) {
    assert.match(historicalWithSurface({ experimentalDiagnostics: { ...historicalSurface.experimentalDiagnostics, [fab]: diagnostics } }).join('\n'),
      /MdFab must carry exactly one ExperimentalAttribute with diagnostic AWC1110/);
  }
  assert.match(historicalWithSurface({ experimentalDiagnostics: { ...historicalSurface.experimentalDiagnostics, [fab]: ['AWC1110'], [iconButton]: ['AWC1110'] } }).join('\n'),
    /MdIconButton must carry exactly one ExperimentalAttribute with diagnostic AWC1111/);
  assert.match(historicalWithSurface({ experimentalDiagnostics: { ...historicalSurface.experimentalDiagnostics, [buttonGroup]: ['AWC1112'] } }).join('\n'),
    /MdButtonGroup must carry exactly one ExperimentalAttribute with diagnostic AWC1113/);
  assert.match(historicalWithSurface({ publicComponents: historicalSurface.publicComponents.filter(name => name !== buttonGroup) }).join('\n'),
    /required public Razor component .*MdButtonGroup is missing/);
  for (const [component, diagnostic] of [[segmentedSet, 'AWC1114'], [segment, 'AWC1115'], [chip, 'AWC1116'], [badge, 'AWC1117'], [avatar, 'AWC1118'], [divider, 'AWC1119'], [loadingIndicator, 'AWC1120'], [progressIndicator, 'AWC1121'], [meter, 'AWC1122'], [skeleton, 'AWC1123'], [statusDot, 'AWC1124'], [autocomplete, 'AWC1125'], [search, 'AWC1126'], [otpField, 'AWC1127'], [rating, 'AWC1128'], [numberField, 'AWC1129'], [slider, 'AWC1130'], [switchComponent, 'AWC1131'], [radio, 'AWC1132'], [radioGroup, 'AWC1133'], [multiSelect, 'AWC1134'], [datePicker, 'AWC1135'], [timePicker, 'AWC1136'], [colorPicker, 'AWC1137'], [transferList, 'AWC1138'], [card, 'AWC1140'], [toolbar, 'AWC1141'], [appBar, 'AWC1142'], [accordion, 'AWC1143'], [accordionItem, 'AWC1144'], [list, 'AWC1145'], [listItem, 'AWC1146'], [tabs, 'AWC1147'], [tab, 'AWC1148'], [stepper, 'AWC1157'], [breadcrumbs, 'AWC1155'], [breadcrumbItem, 'AWC1156'], [navigationBar, 'AWC1151'], [navigationTab, 'AWC1152'], [navigationRail, 'AWC1153'], [navigationRailTab, 'AWC1154'], [step, 'AWC1158'], [menu, 'AWC1165'], [menuItem, 'AWC1166'], [menuItemGroup, 'AWC1167'], [subMenuItem, 'AWC1168'], [fabMenu, 'AWC1169'], [fabMenuItem, 'AWC1170'], [snackbar, 'AWC1171'], [sparkline, 'AWC1190'], [tooltip, 'AWC1172']]) {
    assert.match(historicalWithSurface({ experimentalDiagnostics: { ...historicalSurface.experimentalDiagnostics, [component]: [] } }).join('\n'),
      new RegExp(`${component} must carry exactly one ExperimentalAttribute with diagnostic ${diagnostic}`));
    assert.match(historicalWithSurface({ publicComponents: historicalSurface.publicComponents.filter(name => name !== component) }).join('\n'),
      new RegExp(`required public Razor component ${component} is missing`));
  }
  assert.match(historicalWithSurface({ experimentalDiagnostics: {} }, '1.1.0-beta.56').join('\n'),
    /MdFab must carry exactly one ExperimentalAttribute/);
  assert.match(historicalWithSurface({ publicComponents: [...historicalSurface.publicComponents, 'Awc.Blazor.Components.MdRipple'] }).join('\n'),
    /unexpected public Razor component Awc.Blazor.Components.MdRipple/);
  assert.match(historicalWithSurface({ experimentalDiagnostics: { ...historicalSurface.experimentalDiagnostics, [stableComponents[0]]: ['AWC1110'] } }).join('\n'),
    /stable public Razor component .*MdButton carries ExperimentalAttribute/);
  assert.match(historicalWithSurface({ publicComponents: undefined }).join('\n'), /did not report public Razor components/);
});

function currentAssemblyFindings(surface, version) {
  return assemblyFindings('AWCUI.Blazor', 'lib/net10.0/Awc.Blazor.dll', { name: 'Awc.Blazor', ...librarySurface, ...surface }, [], version);
}

test('RC and release catalogs require every exact Md type without Experimental attributes', () => {
  for (const version of ['1.1.0-rc.1', '1.1.0-rc.2', '1.1.0', '1.2.0-beta.1']) {
    assert.deepEqual(currentAssemblyFindings(librarySurface, version), [], version);
    for (const name of librarySurface.publicComponents) {
      const missing = { publicComponents: librarySurface.publicComponents.filter(each => each !== name) };
      assert.ok(currentAssemblyFindings(missing, version).some(error => error.includes(`${name} is missing`)), name);
      for (const markers of [[], [null], ['AWC1110'], ['AWC9999'], ['AWC1110', 'AWC1110']]) {
        assert.ok(currentAssemblyFindings({ experimentalDiagnostics: { [name]: markers } }, version)
          .some(error => error.includes(`${name} carries ExperimentalAttribute`)), name);
      }
    }
    assert.match(currentAssemblyFindings({ publicComponents: [...librarySurface.publicComponents, 'Awc.Blazor.Components.MdRipple'] }, version).join('\n'), /unexpected public Razor component/);
    assert.match(currentAssemblyFindings({ publicComponents: librarySurface.publicComponents.map(name => name.replace('.MdFab', '.MDFab')) }, version).join('\n'), /unexpected public Razor component/);
  }
});

test('historical full catalogs retain their exact Experimental marker contract', () => {
  for (const version of ['1.1.0-beta.57', '1.1.0-dev.catalog.6']) {
    assert.deepEqual(currentAssemblyFindings(historicalSurface, version), []);
    for (const [name, markers] of Object.entries(historicalSurface.experimentalDiagnostics)) {
      assert.ok(currentAssemblyFindings({ ...historicalSurface, experimentalDiagnostics: { ...historicalSurface.experimentalDiagnostics, [name]: [] } }, version)
        .some(error => error.includes(`${name} must carry exactly one ExperimentalAttribute with diagnostic ${markers[0]}`)), name);
    }
  }
});

test('requires the library assembly so the public component surface can be inspected', () => {
  const pkg = library();
  delete pkg.entries['lib/net10.0/Awc.Blazor.dll'];
  assert.match(run([pkg]).errors.join('\n'), /required assembly lib\/net10\.0\/Awc\.Blazor\.dll is missing/);
  assert.match(libraryWithSurface({ name: 'Other' }).join('\n'), /expected assembly name Awc.Blazor, found Other/);
});

test('accepts the exact stable surface of archived 1.1.0 betas through beta.56', () => {
  const stable = { publicComponents: stableComponents, experimentalDiagnostics: {} };
  for (const version of ['1.1.0-beta.9', '1.1.0-beta.55', '1.1.0-beta.56']) {
    assert.deepEqual(libraryWithSurface(stable, version), []);
  }
  for (const version of ['1.1.0-beta.57', '1.1.0', '1.2.0-beta.1']) {
    assert.match(libraryWithSurface(stable, version).join('\n'), /required public Razor component .*MdFab is missing/);
  }
  assert.match(libraryWithSurface({ ...stable, publicComponents: stableComponents.slice(1) }, '1.1.0-beta.56').join('\n'),
    /required public Razor component .*MdButton is missing/);
});

test('the library package declares and carries its README, icon, license and API documentation', () => {
  const missing = library({ 'AWCUI.Blazor.nuspec': nuspec('AWCUI.Blazor') });
  for (const file of ['README.md', 'icon.png', 'lib/net10.0/Awc.Blazor.xml']) delete missing.entries[file];
  const { errors } = run([missing]);
  for (const expected of ['repository metadata', 'MIT license', 'README.md', 'PNG icon', 'API XML']) {
    assert.ok(errors.some(error => error.includes(expected)), expected);
  }
});

test('Core modules are excluded from the script scan and Library scripts are scanned', () => {
  const { errors, report } = run([library({
    'staticwebassets/v/1.1.0/core/awc-text-field.entry.js': hookScript,
    'staticwebassets/v/1.1.0/core/awc-text-field.entry.js.gz': gzipSync(strToU8(hookScript)),
    'staticwebassets/v/1.1.0/awc-bridge.js': cleanScript,
  }), ssr()]);
  assert.deepEqual(errors, []);
  assert.equal(report.scripts, 12);
});

test('SSR assets must be present at their exact private package paths', () => {
  for (const entry of Object.keys(ssrAssets)) {
    const pkg = ssr();
    delete pkg.entries[entry];
    assert.ok(run([library(), pkg]).errors.some(error => error.includes(`${entry} is missing`)), entry);
  }

  const extras = {
    'awc-ssr/extra.mjs': 'export {};',
    'AWC-SSR/worker.mjs': worker,
    'awc-ssr/hydrate/index.mjs.gz': gzipSync(strToU8(hydrate)),
    'staticwebassets/v/1.1.0/core/worker.mjs': worker,
  };
  const { errors } = run([library(), ssr(extras)]);
  for (const entry of Object.keys(extras)) {
    assert.ok(errors.some(error => error.includes(entry) && /unexpected private SSR asset path|public web assets/.test(error)), entry);
  }
  for (const entry of Object.keys(extras).slice(1)) {
    assert.ok(errors.some(error => error.includes(entry) && error.includes('test hook')), entry);
  }
});

test('SSR permissions do not follow filenames into another package or directory', () => {
  const outsideWorker = {
    'other/worker.mjs': worker,
    'awc-ssr/framing.mjs': worker,
    'awc-ssr/renderer-core.mjs': worker,
  };
  const { errors } = run([library({ [workerEntry]: worker, [hydrateEntry]: hydrate }), ssr(outsideWorker)]);
  for (const entry of [workerEntry, hydrateEntry, ...Object.keys(outsideWorker)]) {
    assert.ok(errors.some(error => error.includes(entry) && error.includes('test hook')), entry);
  }
  const forged = pack('AWCUI.Blazor.Ssr.1.1.0.nupkg', { 'Other.nuspec': nuspec('Other'), [workerEntry]: worker, [hydrateEntry]: hydrate });
  assert.ok(run([library(), forged]).errors.some(error => error.includes(hydrateEntry) && error.includes('test hook')));
});

test('SSR hydrate bundle and Core manifest must match pack inputs, even with a replacement hash', () => {
  const tampered = hydrate + '\nexport const probe = location.search;';
  const corrupt = run([library(), ssr({ [hydrateEntry]: tampered })]).errors;
  assert.ok(corrupt.some(error => error.includes('SHA-256 does not match')));
  assert.ok(corrupt.some(error => error.includes('differs from the workspace Core hydrate/index.mjs')));
  const restamped = run([library(), ssr({ [hydrateEntry]: tampered, [hashEntry]: hash(tampered) })]).errors;
  assert.deepEqual(restamped, [`package AWCUI.Blazor.Ssr.1.1.0.nupkg, entry ${hydrateEntry}: differs from the workspace Core hydrate/index.mjs`]);
  assert.ok(run([library(), ssr({ 'awc-ssr/core-package.json': '{}' })]).errors.some(error => error.includes('differs from the workspace Core package.json')));
  assert.ok(run([library(), ssr({ 'awc-ssr/attributes.mjs': 'export {};' })]).errors.some(error => error.includes('differs from the workspace Core ssr/attributes.mjs')));
  assert.ok(run([library(), ssr()], { readCore: () => { throw new Error('missing build input'); } }).errors.some(error =>
    error.includes('cannot verify against workspace Core hydrate/index.mjs')));
});

test('only audited worker member chains receive the Node allowance', () => {
  for (const [probe, finding] of [
    ['process.env.AWC_TEST', 'environment variable: process'],
    ["process['env'].AWC_TEST", 'environment variable: process'],
    ['process.argv', 'environment variable: process'],
    ['import.meta.env', 'environment variable: import.meta'],
    ['process.stdout.constructor', 'environment variable: process'],
    ['location.search', 'query string: location'],
    ['document.cookie', 'global flag: cookie'],
    ['"process.stdout"', 'environment variable: process'],
    ['/* process.stdout */', 'environment variable: process'],
  ]) {
    const { errors } = run([library(), ssr({ [workerEntry]: `${worker}\n${probe};` })]);
    assert.ok(errors.some(error => error.includes(workerEntry) && error.includes(finding)), probe);
  }
});

test('an extra friend assembly names the package, assembly, and friend', () => {
  const key = 'AWCUI.Blazor.1.1.0.nupkg:lib/net10.0/Awc.Blazor.dll';
  const { errors } = run([library(), ssr()], { overrides: { [key]: { name: 'Awc.Blazor', friends: ['Awc.Blazor.Tests', 'Evil.Friend'], references: [], namespaces: [] } } });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /AWCUI\.Blazor\.1\.1\.0\.nupkg/);
  assert.match(errors[0], /lib\/net10\.0\/Awc\.Blazor\.dll/);
  assert.match(errors[0], /Evil\.Friend/);
});

test('the Testing seam leaks by package, assembly, entry, namespace, and reference', () => {
  const seamPackage = run([library(), ssr(), pack('Awc.Blazor.Testing.1.1.0.nupkg', { 'Awc.Blazor.Testing.nuspec': nuspec('Awc.Blazor.Testing'), 'lib/net10.0/Awc.Blazor.Testing.dll': dll })]);
  assert.ok(seamPackage.errors.some(error => /Awc\.Blazor\.Testing\.1\.1\.0\.nupkg.*seam package/.test(error)));

  const seamEntry = run([library({ 'lib/net10.0/Awc.Blazor.Testing.dll': dll }), ssr()]);
  assert.ok(seamEntry.errors.some(error => error.includes('entry lib/net10.0/Awc.Blazor.Testing.dll') && error.includes('seam')));
  assert.ok(seamEntry.errors.some(error => error.includes('a DLL other than the package')));

  const key = 'AWCUI.Blazor.1.1.0.nupkg:lib/net10.0/Awc.Blazor.dll';
  const leaks = run([library(), ssr()], { overrides: { [key]: { name: 'Awc.Blazor.Testing', friends: [], references: ['Awc.Blazor.Testing'], namespaces: ['Awc.Blazor.Testing.Internal'] } } });
  assert.ok(leaks.errors.some(error => error.includes('seam assembly is packed')));
  assert.ok(leaks.errors.some(error => error.includes('references the Awc.Blazor.Testing seam assembly')));
  assert.ok(leaks.errors.some(error => error.includes('type namespace Awc.Blazor.Testing.Internal')));

  const manifest = run([library({ 'AWCUI.Blazor.nuspec': nuspec('AWCUI.Blazor', '1.1.0', '<dependency id="Awc.Blazor.Testing"/>') }), ssr()]);
  assert.ok(manifest.errors.some(error => error.includes('manifest names the Awc.Blazor.Testing seam')));
});

test('a DLL other than the package own is reported', () => {
  const { errors } = run([library({ 'lib/net10.0/Other.dll': dll }), ssr()]);
  assert.ok(errors.some(error => error.includes('lib/net10.0/Other.dll') && error.includes('a DLL other than the package')));
});

test('a shipped script hook names the entry and the finding', () => {
  const { errors } = run([library({ 'staticwebassets/v/1.1.0/awc-bridge.js': hookScript }), ssr()]);
  const error = errors.find(message => message.includes('test hook'));
  assert.ok(error, 'expected a test hook finding');
  assert.match(error, /staticwebassets\/v\/1\.1\.0\/awc-bridge\.js/);
  assert.match(error, /query string/);
});

test('a blind inspector fails with the canary message', () => {
  const { errors, report } = run([library(), ssr()], { self: blind });
  assert.ok(errors.some(error => error.startsWith('inspector cannot see friends or types')));
  assert.equal(report.canary, false);
});

test('an inspector that sees only the friend is still blind', () => {
  const { errors } = run([library(), ssr()], { self: { ...canary, namespaces: [] } });
  assert.ok(errors.some(error => error.startsWith('inspector cannot see friends or types')));
});

test('no packages names the folder and pack:dotnet', () => {
  const { errors } = run([]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /artifacts\/packages/);
  assert.match(errors[0], /pack:dotnet/);
});

test('a missing required package is reported', () => {
  const { errors } = run([ssr()]);
  assert.ok(errors.some(error => error.includes('required package AWCUI.Blazor is missing')));
});

test('an unknown package is reported', () => {
  const { errors } = run([library(), pack('Other.Thing.1.0.0.nupkg', { 'Other.Thing.nuspec': nuspec('Other.Thing', '1.0.0'), 'lib/net10.0/Other.Thing.dll': dll })]);
  assert.ok(errors.some(error => error.includes('unexpected package Other.Thing')));
});

test('zip round trip: entries come back from a real archive', async () => {
  const { unzipSync } = await import('fflate');
  const archive = zipSync(library().entries);
  const { errors } = run([{ file: 'AWCUI.Blazor.1.1.0.nupkg', entries: unzipSync(archive) }]);

  assert.deepEqual(errors, []);
});

test('a non-bridge script gets the text rules only: built-ins pass, location.search fails', () => {
  const plain = 'export const parse = (text) => JSON.parse(text).map((x) => Array.isArray(x) ? x : [x]);\n';
  assert.deepEqual(run([library({ 'staticwebassets/v/1.1.0/other.js': plain }), ssr()]).errors, []);
  const { errors } = run([library({ 'staticwebassets/v/1.1.0/other.js': 'export const q = location.search;\n' }), ssr()]);
  assert.ok(errors.some(error => error.includes('other.js') && error.includes('query string')));
});

test('the bridge entry gets the full rule set: free identifiers fail', () => {
  const source = 'export function createBridge(scope) { return JSON.stringify(scope.customElements); }\n';
  const { errors } = run([library({ 'staticwebassets/v/1.1.0/awc-bridge.js': source }), ssr()]);
  assert.ok(errors.some(error => error.includes('awc-bridge.js') && error.includes('free identifier: JSON')));
});

test('precompressed scripts are scanned after decompression', () => {
  const { errors, report } = run([library({ 'staticwebassets/v/1.1.0/other.js.gz': gzipSync(strToU8(hookScript)) }), ssr()]);
  assert.equal(report.scripts, 13);
  assert.ok(errors.some(error => error.includes('other.js.gz') && error.includes('query string')));
  const bad = run([library({ 'staticwebassets/v/1.1.0/other.js.br': new Uint8Array([1, 2, 3]) }), ssr()]);
  assert.ok(bad.errors.some(error => error.includes('cannot decompress')));
});

test('mismatched and duplicate package versions are reported', () => {
  const mismatch = run([library(), ssr({}, '1.2.0')]);
  assert.ok(mismatch.errors.some(error => error.includes('versions do not match')));
  const stale = run([library({}, '1.0.0'), library(), ssr()]);
  assert.ok(stale.errors.some(error => error.includes('more than one package of AWCUI.Blazor') && error.includes('1.0.0, 1.1.0')));
});

test('friends are per package: the SSR package allows none', () => {
  const key = 'AWCUI.Blazor.Ssr.1.1.0.nupkg:lib/net10.0/Awc.Blazor.Ssr.dll';
  const { errors } = run([library(), ssr()], { overrides: { [key]: { name: 'Awc.Blazor.Ssr', friends: ['Awc.Blazor.Tests'], references: [], namespaces: [] } } });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /AWCUI\.Blazor\.Ssr\.1\.1\.0\.nupkg.*friend Awc\.Blazor\.Tests is not allowed/);
});

test('the canary must also report a known reference and its own name', () => {
  const noReference = run([library(), ssr()], { self: { ...canary, references: [] } });
  assert.ok(noReference.errors.some(error => error.startsWith('inspector cannot see friends or types') && error.includes('references')));
  const wrongName = run([library(), ssr()], { self: { ...canary, name: 'Other' } });
  assert.ok(wrongName.errors.some(error => error.startsWith('inspector cannot see friends or types') && error.includes('assembly name')));
});

// Story 1.10 (AD-10): Awc.Blazor's static web assets are exactly the versioned set.
test('Awc.Blazor must carry the versioned Library script and at least one Core module', () => {
  const bare = pack('AWCUI.Blazor.1.1.0.nupkg', { 'AWCUI.Blazor.nuspec': nuspec('AWCUI.Blazor'), 'lib/net10.0/Awc.Blazor.dll': dll });
  const { errors } = run([bare, ssr()]);
  assert.ok(errors.some(error => error.includes('staticwebassets/v/1.1.0/awc-bridge.js is missing') && error.includes('pnpm --filter @awc-ui/blazor build')));
  assert.ok(errors.some(error => error.includes('no Core module under staticwebassets/v/1.1.0/core/components/') && error.includes('pnpm --filter @awc-ui/core build')));

  // A Core module must sit directly in core/components/ and be a .js file.
  const nested = staticAssetFindings('p', '1.1.0', ['staticwebassets/v/1.1.0/awc-bridge.js', 'staticwebassets/v/1.1.0/core/components/x/md-a.js', 'staticwebassets/v/1.1.0/core/components/md-a.js.map']);
  assert.ok(nested.some(error => error.includes('no Core module')));
  // Story 1.16: the Shell stylesheet is required beside the script; one of another version does not count.
  const unstyled = { ...versionedAssets() };
  delete unstyled['staticwebassets/v/1.1.0/awc-blazor.css'];
  const noStylesheet = run([pack('AWCUI.Blazor.1.1.0.nupkg', { 'AWCUI.Blazor.nuspec': nuspec('AWCUI.Blazor'), 'lib/net10.0/Awc.Blazor.dll': dll, ...unstyled }), ssr()]);
  assert.deepEqual(noStylesheet.errors.filter(error => error.includes('awc-blazor.css')).length, 1);
  assert.ok(noStylesheet.errors.some(error => error.includes('staticwebassets/v/1.1.0/awc-blazor.css is missing') && error.includes('pnpm --filter @awc-ui/blazor build')));
  assert.ok(staticAssetFindings('p', '1.1.0', ['staticwebassets/v/1.1.0/awc-bridge.js', 'staticwebassets/v/1.0.0/awc-blazor.css', 'staticwebassets/v/1.1.0/core/components/md-a.js']).some(error => error.includes('awc-blazor.css is missing')));
  // The bridge of another version does not count.
  assert.ok(staticAssetFindings('p', '1.1.0', ['staticwebassets/v/1.0.0/awc-bridge.js', 'staticwebassets/v/1.1.0/core/components/md-a.js']).some(error => error.includes('awc-bridge.js is missing')));
});

// Story 1.11: every MdHead asset must be packed, each as a file.
test('Awc.Blazor must carry each MdHead asset as a file under v/<version>/', () => {
  const cases = [
    ['awc-early.js', 'pnpm --filter @awc-ui/blazor build'],
    ['awc-appearance-assets.js', 'pnpm --filter @awc-ui/blazor build'],
    ['awc-fonts.css', 'pnpm --filter @awc-ui/blazor build'],
    ['core/md3/md3.css', 'pnpm --filter @awc-ui/core build'],
    ['core/md3/pre-upgrade.css', 'pnpm --filter @awc-ui/core build'],
    ['fonts/material-symbols-outlined.woff2', 'pnpm install'],
    ['fonts/LICENSE-material-symbols.txt', 'pnpm install'],
  ];
  for (const [path, fix] of cases) {
    const pkg = library();
    delete pkg.entries[`staticwebassets/v/1.1.0/${path}`];
    const { errors } = run([pkg, ssr()]);
    assert.equal(errors.length, 1, `${path}: ${errors.join('; ')}`);
    assert.ok(errors[0].includes(`staticwebassets/v/1.1.0/${path} is missing`) && errors[0].includes(fix), errors[0]);
  }

  // The license packed as a folder, as NuGet does when the source has another extension.
  const folder = { ...versionedAssets() };
  delete folder['staticwebassets/v/1.1.0/fonts/LICENSE-material-symbols.txt'];
  folder['staticwebassets/v/1.1.0/fonts/LICENSE-material-symbols.txt/LICENSE'] = 'Apache License\n';
  const { errors } = run([pack('AWCUI.Blazor.1.1.0.nupkg', { 'AWCUI.Blazor.nuspec': nuspec('AWCUI.Blazor'), 'lib/net10.0/Awc.Blazor.dll': dll, ...folder }), ssr()]);
  assert.ok(errors.some(error => error.includes('entry staticwebassets/v/1.1.0/fonts/LICENSE-material-symbols.txt/LICENSE') && error.includes('packed as a folder')), errors.join('; '));
  assert.ok(errors.some(error => error.includes('staticwebassets/v/1.1.0/fonts/LICENSE-material-symbols.txt is missing')));
  // A directory entry of that name is not the file either.
  assert.ok(staticAssetFindings('p', '1.1.0', [...Object.keys(folder).filter(name => !name.includes('LICENSE')), 'staticwebassets/v/1.1.0/fonts/LICENSE-material-symbols.txt/'])
    .some(error => error.includes('fonts/LICENSE-material-symbols.txt is missing')));
});

test('Awc.Blazor static web assets outside v/<version>/ are reported, except the initializer', () => {
  for (const entry of ['staticwebassets/dist/awc-bridge.js', 'staticwebassets/awc-bridge.js', 'staticwebassets/v/1.0.0/awc-bridge.js', 'staticwebassets/v/awc-bridge.js']) {
    const { errors } = run([library({ [entry]: cleanScript }), ssr()]);
    assert.ok(errors.some(error => error.includes(`entry ${entry}: a static web asset outside staticwebassets/v/1.1.0/`)), entry);
  }
  assert.deepEqual(run([library({ [initializerEntry]: 'export function beforeWebStart() {}\n' }), ssr()]).errors, []);
  assert.deepEqual(run([library({ 'staticwebassets/v/1.1.0/awc-bridge.js.gz': gzipSync(strToU8(cleanScript)), 'staticwebassets/v/1.1.0/awc-blazor.css': 'x {}' }), ssr()]).errors, []);
});

test('the version file is never packed', () => {
  for (const entry of ['staticwebassets/v/1.1.0/awc-version.json', 'contentFiles/any/awc-version.json', 'awc-version.json']) {
    const { errors } = run([library({ [entry]: '{}' }), ssr()]);
    assert.ok(errors.some(error => error.includes(`entry ${entry}: the Compatibility-set version file`)), entry);
  }
});

test('the static-asset rule reads the version from the .nuspec and leaves the SSR package alone', () => {
  assert.deepEqual(run([library({}, '1.2.0-rc.1'), ssr({}, '1.2.0-rc.1')]).errors, []);
  const misnamed = pack('AWCUI.Blazor.1.1.0.nupkg', { 'AWCUI.Blazor.nuspec': nuspec('AWCUI.Blazor', '1.2.0'), 'lib/net10.0/Awc.Blazor.dll': dll, ...versionedAssets('1.1.0') });
  assert.ok(run([misnamed, ssr({}, '1.2.0')]).errors.some(error => error.includes('staticwebassets/v/1.2.0/awc-bridge.js is missing')));
  assert.deepEqual(run([library(), ssr()]).errors, []);
});


test('the initializer is required only at the root', () => {
  const names = Object.keys(versionedAssets());
  assert.ok(staticAssetFindings('p', '1.1.0', names.filter(n => n !== initializerEntry)).some(e => e.includes(`${initializerEntry} is missing`)));
  assert.ok(staticAssetFindings('p', '1.1.0', [...names, 'staticwebassets/v/1.1.0/AWCUI.Blazor.lib.module.js']).some(e => e.includes('initializer must occur only')));
});


test('a present initializer without SDK root module registration fails', () => {
  const missing = library(); delete missing.entries[registrationPath];
  const error = 'root initializer SDK registration with JSModule/JSLibraryModule';
  assert.equal(run([missing]).errors.length, 1);
  assert.ok(run([missing]).errors[0].includes(error));
  for (const xml of [
    registration.replace('<SourceId>AWCUI.Blazor', '<SourceId>Awc.Blazor'),
    registration.replace('<BasePath>_content/Awc.Blazor', '<BasePath>_content/AWCUI.Blazor'),
    registration.replace('<AssetTraitName>JSModule</AssetTraitName>', ''),
    registration.replace('JSLibraryModule', 'Other'),
    registration.replace('<RelativePath>AWCUI.Blazor.lib.module.js', '<RelativePath>v/1.1.0/AWCUI.Blazor.lib.module.js'),
    registration.replace('Include="../staticwebassets/AWCUI.Blazor.lib.module.js"', 'Include="../staticwebassets/other.js"'),
    `<Project><!--${registration}--></Project>`,
  ]) assert.ok(run([library({ [registrationPath]: xml })]).errors.some(e => e.includes(error)), xml);
});


test('the SDK root initializer registration must occur exactly once', () => {
  const asset = /<StaticWebAsset\b[\s\S]*?<\/StaticWebAsset>/.exec(registration)[0];
  const duplicate = registration.replace('</ItemGroup>', asset + '</ItemGroup>');
  const { errors } = run([library({ [registrationPath]: duplicate })]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /root initializer SDK registration.*duplicated/);
});

test('candidate SourceLink pins the actual portable PDB documents to the NuGet commit', () => {
  const id = 'AWCUI.Blazor.Ssr';
  const commit = '0'.repeat(40);
  const other = '1'.repeat(40);
  const manifest = sha => ({
    [`${id}.nuspec`]: new TextEncoder().encode(`<package><metadata><repository type="git" commit="${sha}" /></metadata></package>`),
  });
  const raw = sha => `https://raw.githubusercontent.com/awc-ui/core/${sha}/`;
  const source = { name: '/_/src/Worker #1.cs', embedded: false };
  const embedded = { name: 'Generator/Generated.g.cs', embedded: true };
  const record = (mappings, documents = [source, embedded]) => ({ sourceLink: { documents: mappings }, documents });
  const findings = (mappings, documents) => sourceLinkFindings(id, manifest(commit), record(mappings, documents), commit);
  const good = { '/_/*': raw(commit) + '*' };

  assert.deepEqual(findings(good), []);
  assert.match(sourceLinkFindings(id, manifest(other), record(good), commit)[0], /repository metadata/);
  assert.match(sourceLinkFindings(id, manifest(commit), { sourceLink: null }, commit)[0], /lack a valid SourceLink/);
  assert.match(findings(good, [])[0], /lack source documents/);

  const masked = { '/unused/*': raw(commit) + '*', '/_/*': raw(other) + '*' };
  assert.match(findings(masked)[0], /Worker #1\.cs does not resolve/);
  assert.match(findings({ ...good, '/_/src/*': raw(other) + 'src/*' })[0], /does not resolve/);
  assert.match(findings({ ...good, '/_/SRC/worker #1.cs': raw(other) + 'src/Worker%20%231.cs' })[0], /does not resolve/);
  assert.deepEqual(findings({ ...masked, '/_/SRC/worker #1.cs': raw(commit) + 'src/Worker%20%231.cs' }), []);
  assert.match(findings({ '/_/*': 'https://example.test/' + commit + '/*' })[0], /does not resolve/);
  assert.match(findings({ '/_/*': raw(commit) + '*/../../../../other/src/x.cs' })[0], /does not resolve/);
  assert.match(findings({ '/_/*': raw(commit) + '*', '/_*suffix': raw(other) + '*' })[0], /lack a valid SourceLink/);
  assert.match(findings({ '/_/src/*': raw(commit) + '*', '/_/SRC/*': raw(other) + '*' })[0], /lack a valid SourceLink/);
  assert.deepEqual(findings({ 'C:\\repo\\*': raw(commit) + '*' }, [{ name: 'c:\\REPO\\src\\Worker.cs', embedded: false }]), []);

  assert.match(findings(good, [source, { ...embedded, embedded: false }])[0], /has no SourceLink mapping or embedded source/);
  assert.match(findings({ ...good, 'Generator/*': raw(other) + '*' })[0], /Generated\.g\.cs does not resolve/);
  assert.match(findings(good, [embedded])[0], /no portable PDB source document links/);
});


test('SourceLink requires exactly one URL wildcard for a wildcard path, and none for an exact path', () => {
  const id = 'AWCUI.Blazor.Ssr';
  const commit = '0'.repeat(40);
  const raw = `https://raw.githubusercontent.com/awc-ui/core/${commit}/`;
  const entries = {
    [`${id}.nuspec`]: new TextEncoder().encode(`<package><metadata><repository type="git" commit="${commit}" /></metadata></package>`),
  };
  const documents = [{ name: '/_/src/Worker.cs', embedded: false }];
  const findings = mappings => sourceLinkFindings(id, entries, { sourceLink: { documents: mappings }, documents }, commit);

  assert.deepEqual(findings({ '/_/*': raw + '*' }), []);
  assert.deepEqual(findings({ '/_/src/Worker.cs': raw + 'src/Worker.cs' }), []);
  for (const mappings of [
    { '/_/*': raw + '**' },
    { '/_/*': raw + '*/*' },
    { '/_/*': raw + 'src/Worker.cs' },
    { '/_/src/Worker.cs': raw + '*' },
    { '/_/*/*': raw + '*' },
    { '/_/*': raw + '*', '/unused/*': raw + '*/*' },
  ]) {
    assert.deepEqual(findings(mappings), [
      `${id}: portable symbols lack a valid SourceLink document map for ${commit}`,
    ], JSON.stringify(mappings));
  }
});

const catalogChildrenEntry = 'awc-ssr/catalog-children.mjs';
const actualCatalogChildren = readFileSync(new URL('../../src/Awc.Blazor.Ssr/node/catalog-children.mjs', import.meta.url), 'utf8');

test('actual SSR catalog route comparisons are not browser query test hooks', () => {
  assert.match(actualCatalogChildren, /function initialNavigationRoute\(tabs, activeIndex, \{ page, base \}\)/);
  assert.deepEqual(run([library(), ssr({ [catalogChildrenEntry]: actualCatalogChildren })]).errors, []);
});

test('SSR route allowance stays within the exact package entry and reviewed URL comparison shapes', () => {
  for (const source of [
    actualCatalogChildren.replace('function initialNavigationRoute(', 'function unrelatedRoute('),
    actualCatalogChildren.replace('{ page, base })', '{ page, base, extra })'),
    actualCatalogChildren.replace('new URL(raw, base)', 'new URL(raw, page)'),
    actualCatalogChildren.replace('tab.props.href.trim()', 'tab.props.testFlag.trim()'),
    actualCatalogChildren.replace('url.search !== page.search', 'url.search === page.search'),
    actualCatalogChildren.replace('url.search !== page.search', 'url.search !== other.search'),
    actualCatalogChildren.replace('url.hash !== page.hash', 'url.hash !== page.hash.testFlag'),
    actualCatalogChildren.replace('Number(Boolean(url.search))', 'probe(url.search)'),
    actualCatalogChildren.replace('const specificity =', 'const unexpected ='),
    actualCatalogChildren.replace('const specificity =', 'const probe = url.search; const specificity ='),
    actualCatalogChildren.replace('const specificity =', 'if (url.hash.includes("awcTest")) return -1; const specificity ='),
    actualCatalogChildren.replace('const specificity =', '/* page.search */ const specificity ='),
    actualCatalogChildren.replace('const specificity =', 'const comment = "url.hash"; const specificity ='),
    actualCatalogChildren + '\nfunction injected(url, page) { return url.search && url.search !== page.search; }',
  ]) {
    assert.ok(run([library(), ssr({ [catalogChildrenEntry]: source })]).errors.some(error =>
      error.includes(catalogChildrenEntry) && error.includes('query string:')), source);
  }
  for (const entry of ['awc-ssr/framing.mjs', 'other/catalog-children.mjs', catalogChildrenEntry + '.gz']) {
    const source = entry.endsWith('.gz') ? gzipSync(strToU8(actualCatalogChildren)) : actualCatalogChildren;
    assert.ok(run([library(), ssr({ [entry]: source })]).errors.some(error =>
      error.includes(entry) && error.includes('query string:')), entry);
  }
  assert.ok(run([library({ [catalogChildrenEntry]: actualCatalogChildren }), ssr()]).errors.some(error =>
    error.includes(catalogChildrenEntry) && error.includes('query string:')));
});

test('SSR route exemptions leave real browser hooks, environment reads and comments visible', () => {
  for (const [probe, finding] of [
    ['location.search', 'query string: location'],
    ['page.location.hash', 'query string: location'],
    ['new URLSearchParams(page.search).get("awcTest")', 'query string: URLSearchParams'],
    ['process.env.AWC_TEST', 'environment variable: process'],
    ['import.meta.env.AWC_TEST', 'environment variable: import.meta'],
    ['document.cookie', 'global flag: cookie'],
    ['/* location.search */', 'query string: location'],
    ['/* process.env.AWC_TEST */', 'environment variable: process'],
  ]) {
    const source = actualCatalogChildren.replace('const specificity =', `${probe}; const specificity =`);
    assert.ok(run([library(), ssr({ [catalogChildrenEntry]: source })]).errors.some(error =>
      error.includes(catalogChildrenEntry) && error.includes(finding)), probe);
  }
});
