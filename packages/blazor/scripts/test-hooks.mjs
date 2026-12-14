import ts from 'typescript';

// The single definition of a shipped-script test hook (FR-5), moved verbatim from
// tests/client/no-test-hooks.test.mjs so the package-content check and the
// bridge build test apply the same rules. Workstream b owns the allowlists.
const forbiddenText = [
  ['query string', /\blocation\b|\bURLSearchParams\b|\.search\b|\.hash\b|\bdocument\s*\.\s*URL\b|\bdocumentURI\b|\bblazorDelay\b/g],
  ['environment variable', /\bprocess\b|\bimport\s*\.\s*meta\b|\bDeno\b|\bBun\b|\bNODE_ENV\b/g],
  ['global flag', /\blocalStorage\b|\bsessionStorage\b|\bcookie\b|\bdocumentElement\b|\bdataset\b|\bnavigator\b|\bdefaultView\b|\bReflect\b/g],
];
// Free identifiers the bundle may use: ES built-ins only. DOM globals would
// pass strict `tsc` (the DOM lib declares them), so they must come via scope.
const builtIns = new Set(['undefined', 'globalThis', 'Object', 'Number', 'Boolean', 'Set', 'Map', 'WeakMap', 'Promise', 'Error', 'TypeError']);
const globalNames = new Set(['globalThis', 'window', 'self', 'top', 'parent', 'frames']);
// Every member chain the bridge reads from its scope (createBridge's parameter).
const scopeChains = new Set([
  'customElements', 'customElements.get', 'customElements.define', 'HTMLElement', 'CustomEvent', 'queueMicrotask',
  'document.querySelectorAll', 'document.createElement', 'document.activeElement', 'document.addEventListener',
]);
// Every attribute name and selector the bridge passes as a literal.
const attributeMethods = new Set(['getAttribute', 'hasAttribute', 'setAttribute', 'removeAttribute', 'querySelector', 'querySelectorAll']);
const attributeLiterals = new Set([
  'data-bridge-id', 'data-kind', 'data-consumer-class', 'data-bridge-error', 'value', 'checked', 'indeterminate',
  'shadowrootmode', 'shadowrootdelegatesfocus', 'awc-blazor-host[data-bridge-id]',
]);

// The production channel's audited browser surface. Keep the prototype rules
// above intact for its separately built artifact and the existing guard fixtures.
const libraryBuiltIns = new Set(['Symbol', 'Array', 'String', 'JSON', 'RangeError', 'AbortController', 'WeakSet', 'BigInt', 'Date', 'Math', 'encodeURIComponent']);
const libraryScopeChains = new Set([
  'Blazor', 'DotNet', 'Blob', 'MouseEvent', 'CustomEvent', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'ShadowRoot', 'MutationObserver', 'URL', 'queueMicrotask', 'console', 'console.error', 'setTimeout', 'clearTimeout',
  'customElements.get', 'customElements.define', 'customElements.whenDefined',
  'document', 'document.activeElement', 'document.addEventListener', 'document.removeEventListener', 'document.baseURI', 'document.createElement',
  'document.querySelector', 'document.querySelectorAll', 'history.go', 'performance.now',
  'HTMLButtonElement', 'HTMLFormElement', 'HTMLFormElement.prototype.requestSubmit', 'SubmitEvent', 'addEventListener', 'removeEventListener',
]);
const libraryScopeCalls = new Set(['readCompatibility', 'installOwnership', 'logUnexpected', 'loadCoreDefinition',
  'versionedAssetUrl', 'releaseCoreRegistrationGuard', 'compatibleOwnership', 'createOwnershipReporter', 'conflict', 'listenToTextField',
  'waitForReadoutHandoff', 'textFieldDraftCapture', 'libraryStartupState', 'markLibraryStartupRegistered',
  'persistStartupDrafts', 'persistUnacknowledgedText', 'recoverStartupDraft', 'sessionDraftStorage', 'pendingRecovery', 'writeCandidates', 'waitForCoreSlow',
  'submitFlush', 'createSubmitFlush', 'createSubmitReplay', 'attachDiscreteSubmit', 'restoreStepperPanelFocus']);
const libraryAttributes = new Set([
  'data-awc-catalog-pending', 'data-awc-catalog-unrendered', 'data-awc-catalog-status',
  'data-awc-child-key', 'data-awc-radio-group-name', 'data-awc-stepper-panel',
  'data-awc-overlay-text', 'data-awc-overlay-action',
  ':scope > p[data-awc-overlay-text]', ':scope > button[data-awc-overlay-action]',
  'input[part~="cell"]', 'input[part~="input"]', 'input[part~="input"],textarea[part~="input"]',
  'meta[name="awc-config"]', 'meta[name="awc-compat"]', 'content',
  'data-awc-id', 'data-awc-kind', 'data-awc-mode', 'data-awc-ready', 'data-awc-attach', 'data-awc-restore', 'data-awc-startup-slow', 'name', 'id',
  'slot', 'aria-busy', 'meta[name="awc-strings"]', 'role', 'input,textarea', '[part="label"]', '[part="target"]',
  'aria-checked', 'aria-disabled', 'aria-haspopup', 'tabindex', 'href',
  'data-awc-motion-ready', 'data-awc-browser-early', 'label', 'data-awc-browser-pending', 'data-awc-browser-placeholder', 'data-awc-placeholder-variant',
  'data-awc-placeholder-density', 'data-awc-placeholder-support', 'data-awc-placeholder-floating', 'value', 'aria-hidden',
  'awc-shell[data-awc-draft-claim]', 'awc-shell[data-awc-draft-key] > awc-text-field',
  'data-awc-checkbox-label', 'full-width', 'density', 'data-awc-placeholder-mark', 'aria-label', 'aria-labelledby',
  ':scope > label[data-awc-checkbox-label]', ":scope > [data-awc-browser-placeholder='awc-checkbox']",
  ':scope > [data-awc-browser-placeholder="awc-button"]', ':scope > [data-awc-button-text]',
  'data-awc-button-text', 'data-awc-placeholder-icon', '[part="anchor"]', 'download',
  'awc-shell > awc-text-field', 'awc-text-field', ':scope > [data-awc-browser-placeholder="awc-select"]', 'input[part~=input],textarea[part~=input]',
  ':scope > awc-text-field', 'form', 'data-awc-submit-pending', 'data-awc-submit-waiting', 'data-awc-submit-retry', 'data-awc-edit-unresolved',
  'data-awc-edit-retry', 'data-awc-edit-too-large',
  'data-awc-app-bar-icon-pending', 'data-awc-radio-group-id', 'div[data-awc-radio-group-id]', 'data-awc-radio-failed', 'data-awc-radio-ready',
  'value-missing-label', 'checked', 'aria-sort', 'row-count', 'row-offset',
  'input[part="input"]', 'input[part="cell"]',
  'data-awc-accordion-headline', 'data-awc-accordion-panel',
  ':is(input,textarea)[part~="input"]', 'awc-text-field[part~="field"]', 'a[part~="anchor"]', '[part~="supporting-text"]', 'button[part~="leading"]', 'button[part="remove"]',
]);

// Enhanced adoption reads shadow template attributes. Component handoff reads Core accessibility metadata.
const libraryDomReads = new Map([
  ['hasAttribute', new Set(['shadowrootmode', 'shadowrootdelegatesfocus', 'inert', 'disabled', 'data-awc-overlay-covered', 'active', 'data-awc-date-draft', 'data-awc-catalog-readable'])],
  ['getAttribute', new Set(['inert', 'aria-current', 'shadowrootmode', 'sty-id', 'aria-orientation', 'aria-live', 'aria-valuenow', 'aria-valuemax', 'aria-controls', 'data-awc-number-draft', 'data-awc-date-draft', 'data-index', 'data-id'])],
  ['querySelectorAll', new Set(['template[shadowrootmode="open"]', 'input[type="range"]', 'awc-table-body > awc-table-row', 'awc-menu-item,awc-menu-item-group,awc-sub-menu-item,awc-menu'])],
  ['querySelector', new Set(['awc-icon-button', '[part="next-button"]', '[part="prev-button"]', '[part="inner"]', '[part="overflow-button"]', '[aria-current="page"]', 'a[part="link"]', 'style[sty-id]', '[part="items"]', '[part="preview"]', '[part="popup"]', '[role="table"]', '[role="treegrid"]', '[role="tree"]', '[part="empty"]', '[part="canvas"] canvas', '.md-snackbar__announcement', '[part="actions"] awc-button', '[part="close"] awc-icon-button', '[part="message"]', ':scope > awc-menu[slot="submenu"]', '[part="controls"]', '[part="subtitle"]', '[part="leading-icon"]', 'slot:not([name])', 'button[aria-expanded]', 'awc-text-field[part="field"]'])],
]);
const adoptionInstanceTypes = new Set(['HTMLTemplateElement', 'Element', 'DOMException']);
const adoptionScopeForwarders = new Set(['openTemplate', 'materialize']);

function enclosingFunction(node) {
  while (node && !ts.isFunctionDeclaration(node)) node = node.parent;
  return node;
}

function literalDomCall(node, receiver, method, value) {
  return node && ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
    ts.isIdentifier(node.expression.expression) && node.expression.expression.text === receiver &&
    node.expression.name.text === method && node.arguments.length === 1 &&
    ts.isStringLiteralLike(node.arguments[0]) && node.arguments[0].text === value;
}

function isDeclarationName(node) {
  const { parent } = node;
  return parent.name === node && (ts.isVariableDeclaration(parent) || ts.isParameter(parent) || ts.isBindingElement(parent) ||
    ts.isFunctionDeclaration(parent) || ts.isFunctionExpression(parent) || ts.isClassDeclaration(parent) ||
    ts.isClassExpression(parent) || ts.isImportClause(parent) || ts.isImportSpecifier(parent) || ts.isNamespaceImport(parent));
}

function isReference(node) {
  const { parent } = node;
  if (isDeclarationName(node) || ts.isMetaProperty(parent) || ts.isLabeledStatement(parent) || ts.isBreakOrContinueStatement(parent)) return false;
  if (parent.name === node && (ts.isPropertyAccessExpression(parent) || ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) ||
    ts.isPropertyDeclaration(parent) || ts.isGetAccessorDeclaration(parent) || ts.isSetAccessorDeclaration(parent))) return false;
  if (ts.isBindingElement(parent) && parent.propertyName === node) return false;
  if (ts.isExportSpecifier(parent) && parent.name === node && parent.propertyName) return false;
  return true;
}

// The whole member chain that starts at `node`: `a.b?.c` is ['b', 'c'].
function chainOf(node) {
  const names = [];
  let outer = node;
  while (ts.isPropertyAccessExpression(outer.parent) && outer.parent.expression === outer) {
    names.push(outer.parent.name.text);
    outer = outer.parent;
  }
  const computed = ts.isElementAccessExpression(outer.parent) && outer.parent.expression === outer;
  return { names, outer, computed };
}

// The text-pattern rules alone (query string, environment variable, global flag).
// They apply to every Library-authored script; the bridge rules below
// (entry point, scope chains, free identifiers) apply to the bridge entry only.
export function findTextHooks(source) {
  const findings = [];
  // The one storage read is an audited part of reload recovery. Leave all
  // other browser storage references subject to the normal test-hook check.
  const storageAdapter = /\bfunction\s+sessionDraftStorage\s*\(([$\w]+)\)\s*\{\s*try\s*\{\s*return\s+\1\.sessionStorage\s*;?\s*\}\s*catch\s*\{\s*return\s*;?\s*\}\s*\}/.exec(source);
  // The Core ARIA observer and its Library adapter use the element's realm.
  const observerReads = [...source.matchAll(/\bconst\s+Observer\s*=\s*host\.ownerDocument\.defaultView\?\.MutationObserver\s*;/g)];
  // The shared overlay uses the owning DOM realm's element type and timer APIs.
  const overlayRealm = [
    /\bconst\s+view\s*=\s*document\.defaultView\s*;\s*return\s+view\s*&&\s*(active\d*)\s+instanceof\s+view\.HTMLElement\s*\?\s*\1\s*:\s*null\s*(?:;|(?=\}))/g,
    /\bconst\s+view\s*=\s*document\.defaultView\s*;\s*const\s+seen\s*=\s*new\s+WeakSet(?:\(\))?\s*;/g,
    /\bfunction\s+bindShellOverlay\s*\(host,\s*hooks\)\s*\{\s*const\s+view\s*=\s*host\.ownerDocument\.defaultView\s*;/g,
  ].flatMap(pattern => [...source.matchAll(pattern)]);
  const overlayFocus = [...source.matchAll(/\b(active\d*)\s*===\s*document\.body\s*\|\|\s*\1\s*===\s*document\.documentElement\s*\|\|\s*inside\(\1,\s*host\)/g)];
  // Catalog startup uses the owning realm only for its fixed private registry
  // and a native event constructor. Arbitrary defaultView reads remain forbidden.
  const catalogKey = /\b(?:var|const)\s+key\s*=\s*Symbol\.for\(["']awc\.blazor\.catalog-startup\.v1["']\)/.test(source);
  const catalogRealm = [
    ...(catalogKey ? [...source.matchAll(/\bfunction\s+installed\(host\)\s*\{\s*return\s+host\.ownerDocument\.defaultView\?\.\[key\]\s*;?\s*\}/g)] : []),
    ...source.matchAll(/\bconst\s+Event\s*=\s*host\.ownerDocument\.defaultView\.CustomEvent\s*;/g),
  ];
  // The native radio group leases its Shell in that Shell's owning realm.
  const radioRealm = [...source.matchAll(/\bfunction\s+createRadioGroupPeer\s*\(shell,\s*options\)\s*\{\s*const\s+scope\s*=\s*shell\.ownerDocument\.defaultView\s*;/g)];
  // The router reads the document URL through one audited helper.
  const navigationPageRead = /\bfunction\s+currentNavigationPage\s*\(document\)\s*\{\s*return\s+document\.URL\s*;?\s*\}/.exec(source);
  for (const [kind, pattern] of forbiddenText) {
    for (const match of source.matchAll(pattern)) {
      const isStorageAdapter = match[0] === 'sessionStorage' && storageAdapter &&
        match.index >= storageAdapter.index && match.index < storageAdapter.index + storageAdapter[0].length;
      const isRealmObserver = match[0] === 'defaultView' && observerReads.some(read =>
        match.index >= read.index && match.index < read.index + read[0].length);
      const isOverlayRead = (match[0] === 'defaultView' ? [...overlayRealm, ...catalogRealm, ...radioRealm] :
        match[0] === 'documentElement' ? overlayFocus : []).some(read =>
        match.index >= read.index && match.index < read.index + read[0].length);
      const isNavigationPage = match[0] === 'document.URL' && navigationPageRead &&
        match.index >= navigationPageRead.index && match.index < navigationPageRead.index + navigationPageRead[0].length;
      if (!isStorageAdapter && !isRealmObserver && !isOverlayRead && !isNavigationPage) findings.push(`${kind}: ${match[0]}`);
    }
  }
  return findings;
}

export function findTestHooks(source) {
  const findings = findTextHooks(source);
  const file = ts.createSourceFile('awc-bridge.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const library = file.statements.some(node => ts.isFunctionDeclaration(node) && node.name?.text === 'createLibrary');
  const hasFixedSymbol = (name, key) => file.statements.some(node => ts.isVariableStatement(node) &&
    node.declarationList.declarations.some(declaration => declaration.name.getText(file) === name &&
      declaration.initializer && ts.isCallExpression(declaration.initializer) &&
      declaration.initializer.expression.getText(file) === 'Symbol.for' &&
      declaration.initializer.arguments.length === 1 && ts.isStringLiteralLike(declaration.initializer.arguments[0]) &&
      declaration.initializer.arguments[0].text === key));
  const submitFeature = hasFixedSymbol('featureKey', 'awc.blazor.submit-flush.v1');
  const startupRegistry = hasFixedSymbol('startupDefinitionsKey', 'awc.blazor.startup-core-definitions.v1');
  const catalogRegistry = hasFixedSymbol('key', 'awc.blazor.catalog-startup.v1');
  const catalogOwnedInert = file.statements.some(node => ts.isVariableStatement(node) &&
    node.declarationList.declarations.some(declaration => declaration.name.getText(file) === 'catalogInert' &&
      declaration.initializer && ts.isStringLiteralLike(declaration.initializer) && declaration.initializer.text === 'awc-catalog'));
  function removesOwnedCatalogInert(node) {
    if (!library || !catalogRegistry || !catalogOwnedInert || !literalDomCall(node, 'host', 'removeAttribute', 'inert')) return false;
    const fn = enclosingFunction(node);
    if (fn?.name?.text !== 'prepareCatalogStartup') return false;
    const readable = fn.body?.statements.some(statement => ts.isVariableStatement(statement) &&
      statement.declarationList.declarations.some(declaration => declaration.name.getText(file) === 'readable' &&
        literalDomCall(declaration.initializer, 'host', 'hasAttribute', 'data-awc-catalog-readable')));
    const block = node.parent.parent, branch = block?.parent;
    if (!readable || !ts.isExpressionStatement(node.parent) || !ts.isBlock(block) ||
        !ts.isIfStatement(branch) || branch.thenStatement !== block) return false;
    const condition = branch.expression;
    if (!ts.isBinaryExpression(condition) || condition.operatorToken.kind !== ts.SyntaxKind.AmpersandAmpersandToken ||
        !ts.isIdentifier(condition.left) || condition.left.text !== 'readable') return false;
    const token = condition.right;
    return ts.isBinaryExpression(token) && token.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken &&
      literalDomCall(token.left, 'host', 'getAttribute', 'inert') && ts.isIdentifier(token.right) && token.right.text === 'catalogInert';
  }
  const catalogCalls = new Set(['state', 'prepareCatalogStartup', 'readCatalogDraft', 'forgetCatalogDraft', 'completeCatalogStartup']);
  const declared = new Set();
  const references = [];
  let scopeName = library ? 'scope' : null;
  const visit = (node) => {
    if (!library && ts.isFunctionDeclaration(node) && node.name?.text === 'createBridge' && node.parameters[0] &&
        ts.isIdentifier(node.parameters[0].name)) scopeName = node.parameters[0].name.text;
    if (ts.isIdentifier(node)) {
      if (isDeclarationName(node)) declared.add(node.text);
      else if (isReference(node)) references.push(node);
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const method = ts.isPropertyAccessExpression(callee) ? callee.name.text : ts.isIdentifier(callee) ? callee.text : null;
      const [first] = node.arguments;
      if (attributeMethods.has(method) && first && ts.isStringLiteralLike(first) && !(library ? libraryAttributes : attributeLiterals).has(first.text)) {
        const libraryRead = library && ts.isPropertyAccessExpression(callee) && node.arguments.length === 1 &&
          libraryDomReads.get(method)?.has(first.text);
        const radioGuard = library && method === 'setAttribute' && first.text === 'inert' &&
          node.arguments.length === 2 && ts.isStringLiteralLike(node.arguments[1]) &&
          node.arguments[1].text === 'awc-catalog';
        if (!libraryRead && !radioGuard && !removesOwnedCatalogInert(node)) findings.push(`global flag: ${node.getText(file)}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  // The scope check keys on the parameter's actual (possibly renamed) name.
  if (!scopeName) findings.push('entry point: no createBridge(scope) parameter, so scope reads cannot be checked');

  for (const node of references) {
    const { names, outer, computed } = chainOf(node);
    if (node.text === scopeName) {
      // The prototype allows bare `scope` as the per-scope cache key.
      const call = outer.parent;
      const enclosing = enclosingFunction(call);
      // Cleanup was extracted from completion so watchdog recovery can retire
      // the same pending state. Admit only these two exact host/scope forwards.
      const catalogRetirement = catalogRegistry && ts.isCallExpression(call) &&
        ts.isIdentifier(call.expression) && call.expression.text === 'retirePending' && call.arguments.length === 2 &&
        call.arguments[0] === outer && ts.isIdentifier(call.arguments[1]) && call.arguments[1].text === 'host' &&
        ['prepareCatalogStartup', 'completeCatalogStartup'].includes(enclosing?.name?.text);
      const cacheKey = !names.length && ts.isCallExpression(call) && call.arguments[0] === outer &&
        ts.isPropertyAccessExpression(call.expression) && call.expression.expression.getText(file) === 'instances' &&
        ['has', 'get', 'set'].includes(call.expression.name.text);
      const startupLookup = startupRegistry && ts.isCallExpression(call) && call.arguments[0] === outer &&
        ((call.expression.getText(file) === 'startupDefinitions' && call.arguments.length === 2) ||
          (call.expression.getText(file) === 'Object.defineProperty' && call.arguments.length === 3 &&
            call.arguments[1].getText(file) === 'startupDefinitionsKey'));
      const libraryArgument = library && !names.length && (startupLookup || catalogRetirement || ts.isShorthandPropertyAssignment(call) ||
        (ts.isPropertyAssignment(call) && call.name.getText(file) === 'window') ||
        (ts.isVariableDeclaration(call) && ['globals', 'target'].includes(call.name.getText(file))) ||
        (ts.isBinaryExpression(call) && call.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken &&
          ts.isVoidExpression(call.right)) ||
        (ts.isCallExpression(call) && call.arguments[0] === outer && (
          libraryScopeCalls.has(call.expression.getText(file)) ||
          (catalogRegistry && catalogCalls.has(call.expression.getText(file))) ||
          (catalogRegistry && call.expression.getText(file) === 'Object.defineProperty' && call.arguments.length === 3 && call.arguments[1].getText(file) === 'key') ||
          (ts.isIdentifier(call.expression) && call.expression.text === 'createDiscreteEditRecovery' && call.arguments.length === 5) ||
          (ts.isIdentifier(call.expression) && call.expression.text === 'prepareUnacknowledgedText' && call.arguments.length === 3) ||
          (call.expression.getText(file) === 'Object.defineProperty' && call.arguments[1] &&
            ['coreRequestsKey', 'conflictKey', 'ownershipKey', 'stateKey', 'draftCaptureKey', 'draftRecoveryKey', 'startupWatchdogKey', 'featureKey'].includes(call.arguments[1].getText(file))))));
      const storageAccess = names.join('.') === 'sessionStorage' && ts.isReturnStatement(call) &&
        ts.isBlock(call.parent) && ts.isTryStatement(call.parent.parent) &&
        ts.isBlock(call.parent.parent.parent) && ts.isFunctionDeclaration(call.parent.parent.parent.parent) &&
        call.parent.parent.parent.parent.name?.text === 'sessionDraftStorage';
      const adoptionTypeCheck = names.length === 1 && adoptionInstanceTypes.has(names[0]) &&
        ts.isBinaryExpression(call) && call.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword && call.right === outer;
      const adoptionArgument = !names.length && ts.isCallExpression(call) && ts.isIdentifier(call.expression) &&
        ((call.expression.text === 'observeEnhancedAdoption' && call.arguments.length === 4 && call.arguments[0] === outer) ||
          (adoptionScopeForwarders.has(call.expression.text) && call.arguments.length === 2 && call.arguments[1] === outer));
      const submitLookup = library && submitFeature && computed && !names.length &&
        ts.isElementAccessExpression(call) && ts.isIdentifier(call.argumentExpression) &&
        call.argumentExpression.text === 'featureKey' && ts.isReturnStatement(call.parent) &&
        ts.isBlock(call.parent.parent) && ts.isFunctionDeclaration(call.parent.parent.parent) &&
        call.parent.parent.parent.name?.text === 'submitFlush';
      const catalogLookup = library && catalogRegistry && computed && !names.length &&
        ts.isElementAccessExpression(call) && call.argumentExpression.getText(file) === 'key' &&
        (['readCatalogDraft', 'forgetCatalogDraft', 'completeCatalogStartup'].includes(enclosing?.name?.text) ||
          (enclosing?.name?.text === 'retirePending' && ts.isVariableDeclaration(call.parent) &&
            call.parent.initializer === call && call.parent.name.getText(file) === 'startup'));
      const radioRealmGuard = library && !names.length && !computed &&
        ts.isPrefixUnaryExpression(call) && call.operator === ts.SyntaxKind.ExclamationToken &&
        enclosing?.name?.text === 'createRadioGroupPeer' && enclosing.parameters[0]?.name.getText(file) === 'shell' &&
        enclosing.body.statements.some(statement => ts.isVariableStatement(statement) &&
          statement.declarationList.declarations.some(declaration => declaration.name.getText(file) === scopeName &&
            declaration.initializer?.getText(file) === 'shell.ownerDocument.defaultView'));
      const allowed = library ? libraryScopeChains.has(names.join('.')) || libraryArgument || storageAccess ||
        adoptionTypeCheck || adoptionArgument || radioRealmGuard
        : cacheKey || scopeChains.has(names.join('.'));
      if (!submitLookup && !catalogLookup && (computed || !allowed)) findings.push(`global flag: ${outer.getText(file)}`);
    } else if (globalNames.has(node.text) && !declared.has(node.text)) {
      // The only global chain is the exact entry-point call createBridge(globalThis.window).
      const call = outer.parent;
      const entryPoint = node.text === 'globalThis' && names.join('.') === 'window' && ts.isCallExpression(call) &&
        call.expression.getText(file) === 'createBridge' && call.arguments.length === 1 && call.arguments[0] === outer;
      const libraryGlobal = library && node.text === 'globalThis' && !computed &&
        (names.join('.') === 'console' || (!names.length && ts.isVariableDeclaration(call) &&
          call.initializer === outer && ts.isIdentifier(call.name) && call.name.text === scopeName));
      if (!(library ? libraryGlobal : entryPoint)) findings.push(`global flag: ${outer.getText(file)}`);
    }
    if (!declared.has(node.text) && !(builtIns.has(node.text) || (library && libraryBuiltIns.has(node.text)))) findings.push(`free identifier: ${node.text}`);
  }
  return findings;
}
