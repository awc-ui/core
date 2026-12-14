// Package-content check (AD-2, FR-5, FR-54): runs at the end of `pack:dotnet`
// and judges every packed `.nupkg` for the Library's seam rules:
//   - only the known packages, each with only its own assembly;
//   - no friend assembly beyond the Library's own test assemblies;
//   - nothing of `Awc.Blazor.Testing` in any package, assembly, or entry;
//   - no test hook in any Library-authored script;
//   - Awc.Blazor's static web assets are the versioned set (Story 1.10, AD-10).
// Node applies the rules. A C# inspector (scripts/PackageInspector) reads the
// assemblies, and its own assembly is a canary that must be flagged, so an
// inspector that reads nothing cannot pass vacuously.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { unzipSync } from 'fflate';
import { JSDOM } from 'jsdom';
import ts from 'typescript';
import { findTestHooks, findTextHooks } from './test-hooks.mjs';

export const packageAssemblies = Object.freeze({ 'AWCUI.Blazor': 'Awc.Blazor', 'AWCUI.Blazor.Ssr': 'Awc.Blazor.Ssr' });
export const allowedPackages = Object.keys(packageAssemblies);
export const requiredPackages = ['AWCUI.Blazor'];
// Friend assemblies allowed per package; a package not listed may have none.
export const allowedFriends = { 'AWCUI.Blazor': ['Awc.Blazor.Tests', 'Awc.Blazor.Testing'], 'AWCUI.Blazor.Ssr': [] };
export const canaryName = 'Awc.Blazor.PackageInspector';
export const canaryReference = 'System.Runtime';
export const canaryFriend = 'Awc.Blazor.PackageInspector.Canary';
export const canaryNamespace = 'Awc.Blazor.Testing.Canary';

const seamName = 'Awc.Blazor.Testing';
const seamNamespace = /^Awc\.Blazor\.Testing(\.|$)/;
// Plain and precompressed (.gz, .br) script entries.
const scriptEntry = /\.(?:js|mjs|cjs)(?:\.(?:gz|br))?$/i;
// The bridge entry alone gets the bridge rule set (entry point, scope chains,
// free identifiers); every other Library script gets the text-pattern rules.
const bridgeEntry = /(?:^|\/)v\/[^/]+\/awc-bridge\.(?:js|mjs)$/i;
// Core's own modules ship under staticwebassets/v/<version>/core/** (Story 1.10).
// Core's build and tests check them; this check covers Library-authored scripts.
const coreModule = /^staticwebassets\/v\/[^/]+\/core\//i;
const decoder = new TextDecoder();

const ssrPackage = 'AWCUI.Blazor.Ssr';
const ssrWorker = 'awc-ssr/worker.mjs';
const ssrHydrate = 'awc-ssr/hydrate/index.mjs';
const ssrCoreEncoder = 'awc-ssr/attributes.mjs';
const ssrCatalogChildren = 'awc-ssr/catalog-children.mjs';
const ssrStamp = 'awc-ssr/hydrate.sha256';
const ssrCoreManifest = 'awc-ssr/core-package.json';
const ssrTargets = 'buildTransitive/AWCUI.Blazor.Ssr.targets';
const ssrPrivateEntries = new Set([
  ssrWorker, 'awc-ssr/framing.mjs', 'awc-ssr/renderer-core.mjs', ssrHydrate, ssrCoreEncoder, ssrStamp, ssrCoreManifest,
  'awc-ssr/catalog-renderer.mjs', 'awc-ssr/catalog-children.mjs', 'awc-ssr/catalog-data.mjs', 'awc-ssr/catalog-table.mjs', 'awc-ssr/catalog-metadata.generated.json',
]);
const workerNodeReads = new Map([
  ['import.meta.url', 'import.meta'],
  ['process.versions.node', 'process'],
  ['process.stdin', 'process'],
  ['process.stdin.destroy', 'process'],
  ['process.stdout', 'process'],
  ['process.stderr', 'process'],
  ['process.stderr.write', 'process'],
  ['process.exitCode', 'process'],
]);

// Story 1.10 (AD-10): Awc.Blazor serves everything from staticwebassets/v/<version>/ except
// the JS initializer, which Story 1.12 places at the root. The version file is embedded in
// the assembly, never packed.
export const libraryPackage = 'AWCUI.Blazor';
export const initializerEntry = 'staticwebassets/AWCUI.Blazor.lib.module.js';
const libraryAssembly = packageAssemblies[libraryPackage];
// Historical IDs also define the exact promoted catalog; do not broaden this allowlist.
const experimentalComponents = new Map([
  ['Awc.Blazor.Components.MdFab', 'AWC1110'],
  ['Awc.Blazor.Components.MdBadge', 'AWC1117'],
  ['Awc.Blazor.Components.MdAvatar', 'AWC1118'],
  ['Awc.Blazor.Components.MdDivider', 'AWC1119'],
  ['Awc.Blazor.Components.MdLoadingIndicator', 'AWC1120'],
  ['Awc.Blazor.Components.MdProgressIndicator', 'AWC1121'],
  ['Awc.Blazor.Components.MdMeter', 'AWC1122'],
  ['Awc.Blazor.Components.MdSkeleton', 'AWC1123'],
  ['Awc.Blazor.Components.MdStatusDot', 'AWC1124'],
  ['Awc.Blazor.Components.MdAutocomplete', 'AWC1125'],
  ['Awc.Blazor.Components.MdSearch', 'AWC1126'],
  ['Awc.Blazor.Components.MdOtpField', 'AWC1127'],
  ['Awc.Blazor.Components.MdRating`1', 'AWC1128'],
  ['Awc.Blazor.Components.MdNumberField`1', 'AWC1129'],
  ['Awc.Blazor.Components.MdSlider`1', 'AWC1130'],
  ['Awc.Blazor.Components.MdSwitch', 'AWC1131'],
  ['Awc.Blazor.Components.MdRadio', 'AWC1132'],
  ['Awc.Blazor.Components.MdRadioGroup', 'AWC1133'],
  ['Awc.Blazor.Components.MdMultiSelect', 'AWC1134'],
  ['Awc.Blazor.Components.MdDatePicker', 'AWC1135'],
  ['Awc.Blazor.Components.MdTimePicker', 'AWC1136'],
  ['Awc.Blazor.Components.MdColorPicker', 'AWC1137'],
  ['Awc.Blazor.Components.MdTransferList', 'AWC1138'],
  ['Awc.Blazor.Components.MdCard', 'AWC1140'],
  ['Awc.Blazor.Components.MdToolbar', 'AWC1141'],
  ['Awc.Blazor.Components.MdAppBar', 'AWC1142'],
  ['Awc.Blazor.Components.MdAccordion', 'AWC1143'],
  ['Awc.Blazor.Components.MdAccordionItem', 'AWC1144'],
  ['Awc.Blazor.Components.MdList', 'AWC1145'],
  ['Awc.Blazor.Components.MdListItem', 'AWC1146'],
  ['Awc.Blazor.Components.MdTabs', 'AWC1147'],
  ['Awc.Blazor.Components.MdTab', 'AWC1148'],
  ['Awc.Blazor.Components.MdBreadcrumbs', 'AWC1155'],
  ['Awc.Blazor.Components.MdBreadcrumbItem', 'AWC1156'],
  ['Awc.Blazor.Components.MdNavigationBar', 'AWC1151'],
  ['Awc.Blazor.Components.MdNavigationTab', 'AWC1152'],
  ['Awc.Blazor.Components.MdNavigationRail', 'AWC1153'],
  ['Awc.Blazor.Components.MdNavigationRailTab', 'AWC1154'],
  ['Awc.Blazor.Components.MdStepper', 'AWC1157'],
  ['Awc.Blazor.Components.MdMenu', 'AWC1165'],
  ['Awc.Blazor.Components.MdMenuItem', 'AWC1166'],
  ['Awc.Blazor.Components.MdMenuItemGroup', 'AWC1167'],
  ['Awc.Blazor.Components.MdSubMenuItem', 'AWC1168'],
  ['Awc.Blazor.Components.MdFabMenu', 'AWC1169'],
  ['Awc.Blazor.Components.MdFabMenuItem', 'AWC1170'],
  ['Awc.Blazor.Components.MdTable', 'AWC1176'],
  ['Awc.Blazor.Components.MdTableHead', 'AWC1177'],
  ['Awc.Blazor.Components.MdTableBody', 'AWC1178'],
  ['Awc.Blazor.Components.MdTableFoot', 'AWC1179'],
  ['Awc.Blazor.Components.MdTableRow', 'AWC1180'],
  ['Awc.Blazor.Components.MdTableCell', 'AWC1181'],
  ['Awc.Blazor.Components.MdTableContainer', 'AWC1182'],
  ['Awc.Blazor.Components.MdTableSortLabel', 'AWC1183'],
  ['Awc.Blazor.Components.MdTableExpandToggle', 'AWC1184'],
  ['Awc.Blazor.Components.MdTablePagination', 'AWC1185'],
  ['Awc.Blazor.Components.MdTableToolbar', 'AWC1186'],
  ['Awc.Blazor.Components.MdDialog', 'AWC1161'],
  ['Awc.Blazor.Components.MdBottomSheet', 'AWC1162'],
  ['Awc.Blazor.Components.MdSideSheet', 'AWC1163'],
  ['Awc.Blazor.Components.MdSnackbar', 'AWC1171'],
  ['Awc.Blazor.Components.MdTabPanel', 'AWC1187'],
  ['Awc.Blazor.Components.MdTabPanels', 'AWC1188'],
  ['Awc.Blazor.Components.MdOrganizationChart', 'AWC1195'],
  ['Awc.Blazor.Components.MdSparkline', 'AWC1190'],
  ['Awc.Blazor.Components.MdAreaChart', 'AWC1191'],
  ['Awc.Blazor.Components.MdBarChart', 'AWC1192'],
  ['Awc.Blazor.Components.MdLineChart', 'AWC1193'],
  ['Awc.Blazor.Components.MdPieChart', 'AWC1194'],
  ['Awc.Blazor.Components.MdTooltip', 'AWC1172'],
  ['Awc.Blazor.Components.MdStep', 'AWC1158'],
  ['Awc.Blazor.Components.MdChip', 'AWC1116'],
  ['Awc.Blazor.Components.MdIconButton', 'AWC1111'],
  ['Awc.Blazor.Components.MdSplitButton', 'AWC1112'],
  ['Awc.Blazor.Components.MdButtonGroup', 'AWC1113'],
  ['Awc.Blazor.Components.MdSegmentedButtonSet', 'AWC1114'],
  ['Awc.Blazor.Components.MdSegmentedButton', 'AWC1115'],
]);
const stableComponents = new Set(['MdButton', 'MdCheckbox', 'MdHead', 'MdSelectOption', 'MdSelect`1', 'MdTextField']
  .map(name => 'Awc.Blazor.Components.' + name));

// Story 1.11: every file MdHead links, the icon font its font sheet loads, and the font's license,
// each a file under v/<version>/, with the fix for its absence.
const libraryFix = 'build the Library script (pnpm --filter @awc-ui/blazor build)';
const coreFix = 'build Core (pnpm --filter @awc-ui/core build)';
const fontFix = 'install the workspace (pnpm install)';
export const headAssets = [
  ['awc-early.js', libraryFix],
  ['awc-appearance-assets.js', libraryFix],
  ['awc-fonts.css', libraryFix],
  ['core/md3/md3.css', coreFix],
  ['core/md3/pre-upgrade.css', coreFix],
  ['fonts/material-symbols-outlined.woff2', fontFix],
  ['fonts/LICENSE-material-symbols.txt', fontFix],
];
export const fontLicense = 'fonts/LICENSE-material-symbols.txt';

/** The findings for one Awc.Blazor package's static web assets. */
export function staticAssetFindings(file, version, names) {
  const findings = [];
  const versioned = `staticwebassets/v/${version}/`;
  if (!names.includes(initializerEntry)) findings.push(`package ${file}: ${initializerEntry} is missing; ${libraryFix} and pack again`);
  for (const name of names) {
    if (name !== initializerEntry && /\/(?:AWCUI|Awc)\.Blazor\.lib\.module\.js$/.test(name)) findings.push(`package ${file}: initializer must occur only at ${initializerEntry}, found ${name}`);
  }
  const files = names.filter(name => !name.endsWith('/'));
  if (!files.includes(`${versioned}awc-bridge.js`)) {
    findings.push(`package ${file}: ${versioned}awc-bridge.js is missing; build the Library script (pnpm --filter @awc-ui/blazor build) and pack again`);
  }
  // Story 1.16: the Shell stylesheet ships beside the script.
  if (!files.includes(`${versioned}awc-blazor.css`)) {
    findings.push(`package ${file}: ${versioned}awc-blazor.css is missing; build the Library script (pnpm --filter @awc-ui/blazor build) and pack again`);
  }
  if (!files.some(name => name.startsWith(`${versioned}core/components/`) && /^[^/]+\.js$/.test(name.slice(`${versioned}core/components/`.length)))) {
    findings.push(`package ${file}: no Core module under ${versioned}core/components/; build Core (pnpm --filter @awc-ui/core build) and pack again`);
  }
  for (const [path, fix] of headAssets) {
    if (!files.includes(`${versioned}${path}`)) findings.push(`package ${file}: ${versioned}${path} is missing; ${fix} and pack again`);
  }
  for (const name of files) {
    // NuGet packs a source whose extension differs from its package path's as a folder of that name.
    if (name.startsWith(`${versioned}${fontLicense}/`)) {
      findings.push(`package ${file}, entry ${name}: the icon font's license is packed as a folder; it must be the file ${versioned}${fontLicense}`);
    }
  }
  for (const name of files) {
    if (name.startsWith('staticwebassets/') && !name.startsWith(versioned) && name !== initializerEntry) {
      findings.push(`package ${file}, entry ${name}: a static web asset outside ${versioned} (only ${initializerEntry} may sit outside it)`);
    }
    if (/(?:^|\/)awc-version\.json$/i.test(name)) {
      findings.push(`package ${file}, entry ${name}: the Compatibility-set version file is embedded in the assembly and must not be packed`);
    }
  }
  return findings;
}

// File presence alone does not make the SDK discover a JS initializer.
function hasInitializerRegistration(entries) {
  const bytes = entries['build/Microsoft.AspNetCore.StaticWebAssets.props'];
  if (!bytes) return false;
  let dom;
  try {
    dom = new JSDOM(decoder.decode(bytes), { contentType: 'application/xml' });
    return [...dom.window.document.getElementsByTagName('StaticWebAsset')].filter(asset => {
      const member = name => [...asset.children].find(child => child.localName === name)?.textContent.trim();
      return /staticwebassets\/AWCUI\.Blazor\.lib\.module\.js(?:['")]|$)/.test((asset.getAttribute('Include') ?? '').replaceAll('\\', '/')) &&
        member('SourceId') === libraryPackage && member('BasePath') === '_content/Awc.Blazor' &&
        member('RelativePath') === 'AWCUI.Blazor.lib.module.js' &&
        member('AssetTraitName') === 'JSModule' && member('AssetTraitValue') === 'JSLibraryModule';
    }).length === 1;
  } catch { return false; }
  finally { dom?.window.close(); }
}

function libraryMetadataFindings(file, entries) {
  const errors = [];
  const where = `package ${file}`;
  const manifest = entries[`${libraryPackage}.nuspec`];
  const nuspec = manifest ? decoder.decode(manifest) : '';
  if (!/<license type="expression">MIT<\/license>/.test(nuspec)) errors.push(`${where}: missing MIT license expression`);
  if (!/<repository[^>]+type="git"[^>]+url="https:\/\/github\.com\/awc-ui\/core(?:\.git)?"[^>]*\/>/.test(nuspec)) {
    errors.push(`${where}: missing AWC UI Git repository metadata`);
  }
  if (!/<readme>README\.md<\/readme>/.test(nuspec) || !entries['README.md']?.length) {
    errors.push(`${where}: missing package README.md`);
  }
  const icon = entries['icon.png'];
  const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!/<icon>icon\.png<\/icon>/.test(nuspec) || !icon || !pngSignature.every((byte, index) => icon[index] === byte)) {
    errors.push(`${where}: missing package PNG icon`);
  }
  const xml = entries['lib/net10.0/Awc.Blazor.xml'];
  if (!xml || !decoder.decode(xml).includes('<member name="T:Awc.Blazor.Components.MdTextField">')) {
    errors.push(`${where}: missing API XML documentation for MdTextField`);
  }
  return errors;
}

// The package identity comes from the .nuspec, not from the file name.
export function nuspecIdentity(entries) {
  const name = Object.keys(entries).find(entry => /^[^/]+\.nuspec$/i.test(entry));
  if (!name) return { id: null, version: null };
  const text = decoder.decode(entries[name]);
  const id = /<id>\s*([^<]+?)\s*<\/id>/i.exec(text)?.[1] ?? null;
  const version = /<version>\s*([^<]+?)\s*<\/version>/i.exec(text)?.[1] ?? null;
  return { id, version };
}

function scriptText(entry, bytes) {
  if (/\.gz$/i.test(entry)) return decoder.decode(gunzipSync(bytes));
  if (/\.br$/i.test(entry)) return decoder.decode(brotliDecompressSync(bytes));
  return decoder.decode(bytes);
}

// Blank only the reserved tokens in these exact worker member chains. The rest
// of the worker, including comments, strings, and other Node access, keeps the text rules.
function ssrWorkerHookFindings(source) {
  const file = ts.createSourceFile(ssrWorker, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const exempt = [];
  const visit = node => {
    if (ts.isPropertyAccessExpression(node)) {
      const parent = node.parent;
      const continues = (ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) && parent.expression === node;
      const token = continues ? undefined : workerNodeReads.get(node.getText(file));
      if (token) exempt.push([node.getStart(file), token.length]);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);

  let scan = '';
  let end = 0;
  for (const [start, length] of exempt) {
    scan += source.slice(end, start) + ' '.repeat(length);
    end = start + length;
  }
  return findTextHooks(scan + source.slice(end));
}

// Only the validated navigation URLs' optional query/fragment comparison and
// specificity score are exempt. Blank property names, never surrounding source:
// comments, strings, unrelated chains and all other hooks remain inspectable.
function ssrCatalogHookFindings(source) {
  const file = ts.createSourceFile(ssrCatalogChildren, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const compact = node => node?.getText(file).replace(/\s+/g, '');
  const exempt = [];
  function maskMembers(node) {
    if (ts.isPropertyAccessExpression(node) && ['search', 'hash'].includes(node.name.text)) {
      exempt.push([node.name.getStart(file), node.name.getWidth(file)]);
    }
    ts.forEachChild(node, maskMembers);
  }
  function comparison(node) {
    if (!ts.isBinaryExpression(node)) return;
    if (['url.search&&url.search!==page.search', 'url.hash&&url.hash!==page.hash'].includes(compact(node))) maskMembers(node);
    else if (node.operatorToken.kind === ts.SyntaxKind.BarBarToken) {
      comparison(node.left);
      comparison(node.right);
    }
  }
  for (const fn of file.statements) {
    if (!ts.isFunctionDeclaration(fn) || fn.name?.text !== 'initialNavigationRoute' ||
        fn.parameters.map(compact).join('|') !== 'tabs|activeIndex|{page,base}' || !fn.body) continue;
    for (const loop of fn.body.statements) {
      if (!ts.isForOfStatement(loop) || loop.awaitModifier || compact(loop.initializer) !== 'const[index,tab]' ||
          compact(loop.expression) !== 'tabs.entries()' || !ts.isBlock(loop.statement)) continue;
      const statements = loop.statement.statements;
      const declarations = statements.filter(ts.isVariableStatement).flatMap(statement => [...statement.declarationList.declarations]);
      const raw = declarations.some(declaration => compact(declaration.name) === 'raw' && compact(declaration.initializer) === 'tab.props.href.trim()');
      const url = declarations.some(declaration => compact(declaration.name) === 'url' && !declaration.initializer);
      const constructed = statements.some(statement => ts.isTryStatement(statement) && statement.tryBlock.statements.length === 1 &&
        ts.isExpressionStatement(statement.tryBlock.statements[0]) && compact(statement.tryBlock.statements[0].expression) === 'url=newURL(raw,base)');
      if (!raw || !url || !constructed) continue;
      for (const statement of statements) {
        if (ts.isIfStatement(statement) && ts.isContinueStatement(statement.thenStatement)) comparison(statement.expression);
        if (ts.isVariableStatement(statement)) {
          for (const declaration of statement.declarationList.declarations) {
            if (compact(declaration.name) === 'specificity' &&
                compact(declaration.initializer) === 'Number(Boolean(url.search))+Number(Boolean(url.hash))') maskMembers(declaration.initializer);
          }
        }
      }
    }
  }
  let scan = source;
  for (const [start, length] of exempt) scan = scan.slice(0, start) + ' '.repeat(length) + scan.slice(start + length);
  return findTextHooks(scan);
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const readWorkspaceCoreAsset = path => readFileSync(new URL(`../node_modules/@awc-ui/core/${path}`, import.meta.url));

function ssrAssetFindings(file, entries, readCoreAsset) {
  const findings = [];
  for (const entry of [...ssrPrivateEntries, ssrTargets]) {
    if (!entries[entry]?.length) findings.push(`package ${file}: required SSR asset ${entry} is missing or empty`);
  }
  if (entries[ssrHydrate]?.length && entries[ssrStamp]?.length &&
      decoder.decode(entries[ssrStamp]).trim().toLowerCase() !== sha256(entries[ssrHydrate])) {
    findings.push(`package ${file}, entry ${ssrStamp}: SHA-256 does not match ${ssrHydrate}`);
  }
  // The archive can supply its own hash, so compare to the independent pack input too.
  const coreInputs = [
    [ssrHydrate, 'hydrate/index.mjs'], [ssrCoreManifest, 'package.json'], [ssrCoreEncoder, 'ssr/attributes.mjs'],
  ];
  for (const [entry, path] of coreInputs) {
    if (!entries[entry]?.length) continue;
    try {
      if (!Buffer.from(entries[entry]).equals(readCoreAsset(path))) {
        findings.push(`package ${file}, entry ${entry}: differs from the workspace Core ${path}`);
      }
    } catch (error) {
      findings.push(`package ${file}, entry ${entry}: cannot verify against workspace Core ${path} (${error.message})`);
    }
  }
  return findings;
}

// The archived 1.1.0 beta line shipped the stable component set through beta.56.
function allowsArchivedComponentSet(version) {
  const match = /^1\.1\.0-beta\.([1-9]\d*)$/.exec(version ?? '');
  return match !== null && Number(match[1]) <= 56;
}

// Preserve pre-promotion beta and dev.catalog package evidence, including .6.
// RC candidates and releases require the same exact catalog without Experimental.
function usesExperimentalCatalog(version) {
  return /^1\.1\.0-(?:beta\.[1-9]\d*|dev\.catalog\.[1-9]\d*)$/.test(version ?? '');
}

// The findings the rules raise for one inspected assembly of one package.
export function assemblyFindings(packageName, entry, assembly, friends = allowedFriends[packageName] ?? [], version) {
  const findings = [];
  const where = `package ${packageName}, assembly ${entry}`;
  if (assembly.error) return [`${where}: the inspector could not read it (${assembly.error})`];
  for (const friend of assembly.friends ?? []) {
    if (!friends.includes(friend)) findings.push(`${where}: InternalsVisibleTo friend ${friend} is not allowed`);
  }
  if (assembly.name === seamName) findings.push(`${where}: the ${seamName} seam assembly is packed`);
  for (const reference of assembly.references ?? []) {
    if (reference === seamName) findings.push(`${where}: references the ${seamName} seam assembly`);
  }
  for (const namespace of assembly.namespaces ?? []) {
    if (seamNamespace.test(namespace)) findings.push(`${where}: type namespace ${namespace} belongs to the ${seamName} seam`);
  }
  if (assembly.name === libraryAssembly) {
    if (!Array.isArray(assembly.publicComponents)) {
      findings.push(`${where}: the inspector did not report public Razor components`);
      return findings;
    }
    const actual = new Set(assembly.publicComponents);
    const diagnostics = assembly.experimentalDiagnostics ?? {};
    for (const name of stableComponents) {
      if (!actual.has(name)) findings.push(`${where}: required public Razor component ${name} is missing`);
      if (Object.hasOwn(diagnostics, name)) findings.push(`${where}: stable public Razor component ${name} carries ExperimentalAttribute`);
    }
    for (const [name, diagnostic] of experimentalComponents) {
      if (!actual.has(name)) {
        if (!allowsArchivedComponentSet(version)) findings.push(`${where}: required public Razor component ${name} is missing`);
        continue;
      }
      if (usesExperimentalCatalog(version)) {
        const markers = diagnostics[name];
        if (!Array.isArray(markers) || markers.length !== 1 || markers[0] !== diagnostic) {
          findings.push(`${where}: ${name} must carry exactly one ExperimentalAttribute with diagnostic ${diagnostic}`);
        }
      } else if (Object.hasOwn(diagnostics, name)) {
        findings.push(`${where}: supported public Razor component ${name} carries ExperimentalAttribute`);
      }
    }
    for (const name of actual) {
      if (!experimentalComponents.has(name) && !stableComponents.has(name)) {
        findings.push(`${where}: unexpected public Razor component ${name}`);
      }
    }
  }
  return findings;
}

const requiredCoreEntries = ['awc-button', 'awc-checkbox', 'awc-select', 'awc-select-option', 'awc-text-field'];
const coreDefinitionKey = '@awc-ui/core:definition-version:v1';

function isMember(node, owner, member) {
  return ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) &&
    node.expression.text === owner && node.name.text === member;
}

function definitionVersionMarkers(source) {
  const markers = [];
  function visit(node) {
    if (ts.isCallExpression(node) && isMember(node.expression, 'Object', 'defineProperty') && node.arguments.length === 3) {
      const [, symbol, descriptor] = node.arguments;
      if (ts.isCallExpression(symbol) && isMember(symbol.expression, 'Symbol', 'for') &&
          symbol.arguments.length === 1 && ts.isStringLiteral(symbol.arguments[0]) &&
          symbol.arguments[0].text === coreDefinitionKey && ts.isObjectLiteralExpression(descriptor) &&
          descriptor.properties.length === 1) {
        const [property] = descriptor.properties;
        if (ts.isPropertyAssignment(property) &&
            (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) && property.name.text === 'value' &&
            ts.isStringLiteral(property.initializer)) {
          markers.push(property.initializer.text);
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return markers;
}

// Browser tests verify actual registrations. The archive check detects stale
// Core outputs without importing the browser modules into the build process.
function coreDefinitionFindings(file, version, entries) {
  const directory = `staticwebassets/v/${version}/core/components/`;
  const chunks = new Map();
  for (const [path, bytes] of Object.entries(entries)) {
    if (!path.startsWith(directory) || !path.endsWith('.js')) continue;
    const source = ts.createSourceFile(path, decoder.decode(bytes), ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
    const imports = source.statements.flatMap(statement => {
      if (!(ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement))) return [];
      const specifier = statement.moduleSpecifier;
      if (!specifier || !ts.isStringLiteral(specifier) || !/^\.\.?\//.test(specifier.text)) return [];
      return [{
        dependency: posix.join(posix.dirname(path), specifier.text),
        binding: ts.isExportDeclaration(statement) || !!statement.importClause,
      }];
    });
    chunks.set(path, { imports, markers: definitionVersionMarkers(source) });
  }

  const findings = [];
  const required = allowsArchivedComponentSet(version)
    ? requiredCoreEntries
    : [...requiredCoreEntries, 'awc-fab', 'awc-icon-button', 'awc-split-button', 'awc-button-group',
      'awc-segmented-button-set', 'awc-segmented-button', 'awc-chip', 'awc-avatar', 'awc-badge', 'awc-divider', 'awc-loading-indicator', 'awc-meter', 'awc-progress-indicator', 'awc-ripple', 'awc-skeleton', 'awc-status-dot', 'awc-autocomplete', 'awc-search', 'awc-otp-field', 'awc-rating', 'awc-number-field', 'awc-slider', 'awc-switch', 'awc-multi-select', 'awc-date-picker', 'awc-radio', 'awc-time-picker', 'awc-color-picker', 'awc-transfer-list', 'awc-card', 'awc-toolbar', 'awc-app-bar', 'awc-accordion', 'awc-accordion-item', 'awc-list', 'awc-list-item', 'awc-tabs', 'awc-tab', 'awc-stepper', 'awc-breadcrumbs', 'awc-breadcrumb-item', 'awc-navigation-bar', 'awc-navigation-tab', 'awc-navigation-rail', 'awc-navigation-rail-tab', 'awc-menu', 'awc-menu-item', 'awc-menu-item-group', 'awc-sub-menu-item', 'awc-fab-menu', 'awc-fab-menu-item', 'awc-snackbar', 'awc-sparkline', 'awc-tooltip', 'awc-step', 'awc-table', 'awc-table-head', 'awc-table-body', 'awc-table-foot', 'awc-table-row', 'awc-table-cell', 'awc-table-container', 'awc-table-sort-label', 'awc-table-expand-toggle', 'awc-table-pagination', 'awc-table-toolbar', 'awc-dialog', 'awc-bottom-sheet', 'awc-side-sheet', 'awc-area-chart', 'awc-bar-chart', 'awc-line-chart', 'awc-pie-chart', 'awc-tab-panel', 'awc-tab-panels', 'awc-organization-chart'];
  for (const tag of required) {
    if (!chunks.has(`${directory}${tag}.js`)) {
      findings.push(`package ${file}: Core component entry ${tag}.js is missing; ${coreFix} and pack again`);
    }
  }
  for (const [path, { imports }] of chunks) {
    for (const { dependency } of imports) {
      if (!chunks.has(dependency)) {
        findings.push(`package ${file}, entry ${path}: Core static dependency ${dependency} is missing; ${coreFix} and pack again`);
      }
    }
  }
  for (const entry of chunks.keys()) {
    if (!/^awc-[\w-]+\.js$/.test(entry.slice(directory.length))) continue;
    const visited = new Set();
    const pending = [entry];
    const versions = new Set();
    while (pending.length > 0) {
      const path = pending.pop();
      if (visited.has(path)) continue;
      visited.add(path);
      const chunk = chunks.get(path);
      if (!chunk) continue;
      for (const { dependency, binding } of chunk.imports) {
        if (binding) pending.push(dependency);
      }
      for (const marker of chunk.markers) versions.add(marker);
    }

    if (versions.size !== 1 || !versions.has(version)) {
      const actual = versions.size ? [...versions].sort().join(', ') : 'missing';
      findings.push(`package ${file}, entry ${entry}: Core constructor version marker is ${actual}, expected ${version}; ${coreFix} and pack again`);
    }
  }
  return findings;
}

// The inspector must flag both canary declarations with the very rules used on
// the packages, or it cannot see friends or types.
export function canaryFindings(canary) {
  // The canary is judged with no friend allowed, by the same rules as packages.
  const findings = assemblyFindings('inspector', 'canary', canary ?? {}, []);
  const missing = [];
  if (!findings.some(finding => finding.includes(`friend ${canaryFriend}`))) missing.push('friends');
  if (!findings.some(finding => finding.includes(`namespace ${canaryNamespace}`))) missing.push('types');
  if (!(canary?.references ?? []).includes(canaryReference)) missing.push(`references (${canaryReference})`);
  if (canary?.name !== canaryName) missing.push(`assembly name (${canaryName})`);
  return { sees: missing.length === 0, findings, missing };
}

/**
 * @param {{
 *   packages: { file: string, entries: Record<string, Uint8Array> }[],
 *   inspect: (assemblies: { file: string, entry: string, bytes: Uint8Array }[]) => object[],
 *   inspectSelf: () => object,
 *   folder?: string,
 *   readCoreAsset?: (path: string) => Uint8Array,
 * }} input
 */
export function checkPackages({ packages, inspect, inspectSelf, folder = 'the output folder', readCoreAsset = readWorkspaceCoreAsset }) {
  const errors = [];
  const report = { packages: [], assemblies: [], friends: new Set(), scripts: 0, canary: false };
  if (packages.length === 0) {
    return { errors: [`no packages in ${folder}; run pack:dotnet first`], report };
  }

  const canary = canaryFindings(inspectSelf());
  report.canary = canary.sees;
  if (!canary.sees) errors.push(`inspector cannot see friends or types: the canary assembly was not read correctly (missing: ${canary.missing.join(', ')})`);

  const identities = packages.map(({ file, entries }) => ({ file, entries, ...nuspecIdentity(entries) }));
  for (const { file, id, version } of identities) {
    if (!id || !version) errors.push(`package ${file}: the .nuspec has no <id> or <version>`);
  }
  const ids = identities.map(({ id }) => id);
  for (const required of requiredPackages) {
    if (!ids.includes(required)) errors.push(`required package ${required} is missing from ${folder}`);
  }
  for (const id of new Set(ids.filter(Boolean))) {
    const versions = identities.filter(each => each.id === id).map(each => each.version);
    if (versions.length > 1) errors.push(`more than one package of ${id} in ${folder} (versions ${versions.join(', ')}); remove stale packages`);
  }
  const versions = [...new Set(identities.filter(each => allowedPackages.includes(each.id)).map(each => each.version))];
  if (versions.length > 1) errors.push(`${allowedPackages.join(' and ')} versions do not match (${versions.join(', ')})`);

  const queue = [];
  for (const { file, entries, id: nuspecId, version } of identities) {
    const id = nuspecId ?? file;
    report.packages.push(id);
    const assemblyName = Object.hasOwn(packageAssemblies, id) ? packageAssemblies[id] : undefined;
    const assemblyEntry = assemblyName && `lib/net10.0/${assemblyName}.dll`;
    if (assemblyEntry && !Object.hasOwn(entries, assemblyEntry)) {
      errors.push(`package ${file}: required assembly ${assemblyEntry} is missing`);
    }
    if (id === libraryPackage && version) {
      errors.push(...staticAssetFindings(file, version, Object.keys(entries)));
      errors.push(...coreDefinitionFindings(file, version, entries));
      errors.push(...libraryMetadataFindings(file, entries));
    }
    if (id === libraryPackage && !hasInitializerRegistration(entries)) errors.push(`package ${file}: root initializer SDK registration with JSModule/JSLibraryModule is missing, duplicated, or invalid; ${libraryFix} and pack again`);
    if (nuspecId === ssrPackage) errors.push(...ssrAssetFindings(file, entries, readCoreAsset));
    if (id === seamName || id.startsWith(`${seamName}.`)) errors.push(`package ${file}: the ${seamName} seam package must not be packed`);
    else if (!allowedPackages.includes(id)) errors.push(`package ${file}: unexpected package ${id}`);

    for (const [entry, bytes] of Object.entries(entries)) {
      if (entry.endsWith('/')) continue;
      const path = entry.replaceAll('\\', '/');
      if (/(?:^|\/)awc-ssr(?:\/|$)/i.test(path) && !(nuspecId === ssrPackage && ssrPrivateEntries.has(entry))) {
        errors.push(`package ${file}, entry ${entry}: unexpected private SSR asset path`);
      }
      if (nuspecId === ssrPackage && /^(?:staticwebassets|wwwroot)\//i.test(path)) {
        errors.push(`package ${file}, entry ${entry}: the SSR package must not ship public web assets`);
      }
      if (entry.toLowerCase().includes(seamName.toLowerCase())) {
        errors.push(`package ${file}, entry ${entry}: names the ${seamName} seam`);
      }
      if (/\.nuspec$/i.test(entry) && decoder.decode(bytes).toLowerCase().includes(seamName.toLowerCase())) {
        errors.push(`package ${file}, entry ${entry}: the manifest names the ${seamName} seam`);
      }
      if (/\.dll$/i.test(entry)) {
        if (entry !== assemblyEntry) errors.push(`package ${file}, entry ${entry}: a DLL other than the package's own ${assemblyEntry ?? '(no assembly allowed)'}`);
        queue.push({ file, entry, bytes });
      } else if (scriptEntry.test(entry)) {
        const uncompressed = entry.replace(/\.(?:gz|br)$/i, '');
        if (nuspecId === libraryPackage && coreModule.test(uncompressed)) continue;
        if (nuspecId === ssrPackage && entry === ssrHydrate) continue; // Verified byte-for-byte above.
        report.scripts++;
        let text;
        try {
          text = scriptText(entry, bytes);
        } catch (error) {
          errors.push(`package ${file}, entry ${entry}: cannot decompress the script (${error.message})`);
          continue;
        }
        const rules = nuspecId === ssrPackage && entry === ssrWorker
          ? ssrWorkerHookFindings
          : nuspecId === ssrPackage && entry === ssrCatalogChildren ? ssrCatalogHookFindings
          : bridgeEntry.test(uncompressed) ? findTestHooks : findTextHooks;
        for (const finding of rules(text)) {
          errors.push(`package ${file}, entry ${entry}: test hook in shipped script (${finding})`);
        }
      }
    }
  }

  if (queue.length > 0) {
    const inspected = inspect(queue);
    queue.forEach(({ file, entry }, index) => {
      const assembly = inspected[index] ?? { error: 'no inspector result' };
      const identity = identities.find(each => each.file === file);
      const id = identity?.id ?? file;
      report.assemblies.push(`${id}:${entry}`);
      for (const friend of assembly.friends ?? []) report.friends.add(friend);
      const expectedName = Object.hasOwn(packageAssemblies, id) ? packageAssemblies[id] : undefined;
      if (expectedName && !assembly.error && assembly.name !== expectedName) {
        errors.push(`package ${file}, assembly ${entry}: expected assembly name ${expectedName}, found ${assembly.name}`);
      }
      errors.push(...assemblyFindings(file, entry, assembly, allowedFriends[id] ?? [], identity?.version));
    });
  }
  return { errors, report };
}

function dotnetBin() {
  return process.env.AWC_DOTNET_BIN || 'dotnet';
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options });
  if (result.error) throw new Error(`${command}: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} exited ${result.status}\n${result.stdout ?? ''}${result.stderr ?? ''}`);
  return result.stdout;
}

function realInspector() {
  const project = fileURLToPath(new URL('./PackageInspector/Awc.Blazor.PackageInspector.csproj', import.meta.url));
  const dll = fileURLToPath(new URL('./PackageInspector/bin/Release/net10.0/Awc.Blazor.PackageInspector.dll', import.meta.url));
  let built = false;
  const ensure = () => {
    if (built) return;
    // MSBuild writes its errors to stdout; `run` captures both streams and puts them in the thrown error.
    run(dotnetBin(), ['build', project, '--configuration', 'Release', '--nologo', '--verbosity', 'quiet']);
    built = true;
  };
  return {
    inspectSelf() {
      ensure();
      return JSON.parse(run(dotnetBin(), [dll, '--self']))[0];
    },
    inspect(assemblies) {
      ensure();
      const directory = mkdtempSync(join(tmpdir(), 'awc-package-inspect-'));
      try {
        const paths = assemblies.map(({ bytes, symbol }, index) => {
          const path = join(directory, `${index}.${symbol ? 'pdb' : 'dll'}`);
          writeFileSync(path, bytes);
          return path;
        });
        return JSON.parse(run(dotnetBin(), [dll, ...paths]));
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    },
  };
}

function readSourceLinkMappings(documents) {
  if (!documents || typeof documents !== 'object' || Array.isArray(documents)) return null;
  const patterns = new Set();
  const mappings = [];
  for (const [path, url] of Object.entries(documents)) {
    const wildcard = path.indexOf('*');
    const prefix = wildcard < 0 ? path : path.slice(0, wildcard);
    const key = prefix.toLowerCase();
    const urlWildcard = typeof url === 'string' ? url.indexOf('*') : -1;
    if (!path || typeof url !== 'string' || !url || (wildcard >= 0 && wildcard !== path.length - 1) ||
        (wildcard >= 0) !== (urlWildcard >= 0) || url.indexOf('*', urlWildcard + 1) >= 0 ||
        patterns.has(path.toLowerCase())) return null;
    patterns.add(path.toLowerCase());
    mappings.push({ key, prefixLength: prefix.length, exact: wildcard < 0, url });
  }
  // SourceLink matches case-insensitively. An exact match beats a wildcard
  // with the same base, and a longer prefix beats a broader wildcard.
  return mappings.sort((a, b) => b.prefixLength - a.prefixLength || Number(b.exact) - Number(a.exact));
}

export function sourceLinkFindings(packageId, entries, record, commit) {
  const manifest = entries[`${packageId}.nuspec`];
  const repository = manifest && /<repository\b[^>]*\bcommit="([^"]+)"/.exec(decoder.decode(manifest))?.[1];
  const errors = [];
  if (repository !== commit) errors.push(`${packageId}: repository metadata does not match ${commit}`);
  const mappings = readSourceLinkMappings(record?.sourceLink?.documents);
  if (!mappings?.length) {
    errors.push(`${packageId}: portable symbols lack a valid SourceLink document map for ${commit}`);
    return errors;
  }
  if (!Array.isArray(record.documents) || !record.documents.length) {
    errors.push(`${packageId}: portable symbols lack source documents`);
    return errors;
  }

  const expectedPath = `/awc-ui/core/${commit}/`;
  let linked = 0;
  for (const { name, embedded } of record.documents) {
    if (typeof name !== 'string' || !name || name.includes('*') || typeof embedded !== 'boolean') {
      errors.push(`${packageId}: invalid portable PDB source document`);
      continue;
    }

    const key = name.toLowerCase();
    const mapping = mappings.find(item => item.exact ? key === item.key : key.startsWith(item.key));
    if (!mapping) {
      // Generated files and other sources carried in the PDB can be debugged there.
      // Filenames alone do not exempt an unembedded document from SourceLink.
      if (!embedded) errors.push(`${packageId}: portable PDB document ${name} has no SourceLink mapping or embedded source`);
      continue;
    }

    // readSourceLinkMappings rejects multiple URL wildcards and requires one
    // for a wildcard path, so this single replacement resolves the whole pattern.
    const resolved = mapping.exact ? mapping.url : mapping.url.replace('*', () =>
      name.slice(mapping.prefixLength).split(/[\\/]/).map(segment => encodeURIComponent(segment)).join('/'));
    const url = URL.canParse(resolved) ? new URL(resolved) : null;
    if (url?.origin !== 'https://raw.githubusercontent.com' || url.username || url.password ||
        !url.pathname.startsWith(expectedPath) || url.pathname.length === expectedPath.length || /%2f|%5c/i.test(url.pathname)) {
      errors.push(`${packageId}: SourceLink for portable PDB document ${name} does not resolve to ${commit}`);
    } else {
      linked++;
    }
  }

  if (linked === 0) errors.push(`${packageId}: no portable PDB source document links to ${commit}`);
  return errors;
}

function main(argv) {
  const commit = process.env.AWC_BLAZOR_PACKAGE_COMMIT;
  if (commit && !/^[a-f0-9]{40}$/.test(commit)) throw new Error('AWC_BLAZOR_PACKAGE_COMMIT must be a Git commit SHA.');
  const folder = resolve(argv[0] ?? 'artifacts/packages');
  const files = existsSync(folder) ? readdirSync(folder).filter(name => /\.nupkg$/i.test(name)).sort() : [];
  const packages = files.map(file => ({ file, entries: unzipSync(new Uint8Array(readFileSync(join(folder, file)))) }));
  const { inspect, inspectSelf } = realInspector();
  const { errors, report } = checkPackages({ packages, inspect, inspectSelf, folder: `${folder} (${basename(folder)})` });
  const symbolChecks = [];
  for (const { entries } of packages) {
    const { id, version } = nuspecIdentity(entries);
    if (![libraryPackage, ssrPackage].includes(id) || !version) continue;
    const symbolFile = join(folder, `${id}.${version}.snupkg`);
    const symbols = existsSync(symbolFile) ? unzipSync(new Uint8Array(readFileSync(symbolFile))) : {};
    const pdb = symbols[`lib/net10.0/${packageAssemblies[id]}.pdb`];
    if (!pdb || decoder.decode(pdb.subarray(0, 4)) !== 'BSJB') errors.push(`missing portable symbols at ${symbolFile}`);
    else if (commit) symbolChecks.push({ id, entries, bytes: pdb, symbol: true });
  }
  if (symbolChecks.length) {
    const records = inspect(symbolChecks);
    for (const [index, { id, entries }] of symbolChecks.entries()) {
      errors.push(...sourceLinkFindings(id, entries, records[index], commit));
    }
  }
  if (errors.length > 0) {
    console.error(`Package content check failed (${errors.length}):`);
    for (const error of errors) console.error(`  - ${error}`);
    return 1;
  }
  console.log('Package content check passed.');
  console.log(`  packages: ${report.packages.join(', ')}`);
  console.log(`  assemblies: ${report.assemblies.join(', ')}`);
  console.log(`  friends: ${[...report.friends].sort().join(', ') || 'none'}`);
  console.log(`  scripts scanned: ${report.scripts}`);
  console.log(`  canary detected: ${report.canary ? 'yes' : 'no'}`);
  return 0;
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`Package content check failed: ${error.message}`);
    process.exitCode = 1;
  }
}
