import { memberDocumentation } from './documentation.js';
import { nativeApiExample } from './native-api-examples.js';
import { usageSnippet } from './usage-snippets.js';
import { recipeFor } from './recipes.js';

const languages = { html: 'html', react: 'tsx', angular: 'typescript', vue: 'vue', svelte: 'svelte', swift: 'swift', android: 'kotlin' };
const collections = { event: 'events', slot: 'slots', method: 'methods', cssPart: 'cssParts' };
const text = value => typeof value === 'string' ? value : value?.text || '';
const pascal = value => value.replace(/^awc-/, 'md-').split('-').map(part => part[0].toUpperCase() + part.slice(1)).join('');
const indent = (value, spaces = 2) => value.split('\n').map(line => ' '.repeat(spaces) + line).join('\n');
const literal = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const html = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const templateLiteral = value => value.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
const result = (title, description, code, language, notes = [], status = 'supported') => ({ title, description, code, language, status, notes });
const unknown = (description, framework) => result('Example unavailable', description, null, languages[framework] || 'text', [], 'unknown');

/** Plain display data; source metadata is never evaluated as JavaScript. */
export function apiExample(component = {}, kind, member, framework = 'html') {
  framework = ({ web: 'html', ios: 'swift' })[framework] || framework;
  if (!Object.hasOwn(languages, framework) || !Object.hasOwn(collections, kind)) return unknown('No example is available for this API or framework.', framework);
  if (framework === 'swift' || framework === 'android') return nativeApiExample(component, kind, member, framework);
  const tag = component.tag || component.tagName;
  if (!/^awc-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tag || '')) return unknown('A valid component tag is required.', framework);
  const doc = memberDocumentation(component, kind, member, 'web');
  const name = doc.name;
  if (kind === 'slot' ? !/^[a-z0-9-]*$/.test(name) : !/^[A-Za-z][A-Za-z0-9_-]*$/.test(name)) return unknown('This member name cannot be safely represented in an example.', framework);
  if (kind === 'cssPart') return partExample(tag, doc, framework);
  if (kind === 'slot') return slotExample(tag, doc, framework);
  if (!/^[A-Za-z][A-Za-z0-9]*$/.test(name)) return unknown('This member requires a custom binding; no verified example is available.', framework);
  if (kind === 'event') return eventExample(component, tag, doc, framework);
  return methodExample(component, tag, doc, framework);
}

// Prerequisites come from the source implementations: the focused API must
// have a visible control/data path that can actually exercise its behavior.
function apiRecipe(tag, kind, member) {
  const source = recipeFor(tag);
  const recipe = { ...source, props: { ...source.props } };
  const props = recipe.props;
  if (tag === 'awc-segmented-button' && member === 'mdSegmentClick') {
    recipe.html = '<awc-segmented-button></awc-segmented-button>';
    Object.assign(props, { label: 'Week', value: 'week', segmentMultiselect: true });
  }
  if (tag === 'awc-button' && member === 'mdChange') props.toggle = true;
  if (tag === 'awc-card') {
    if (member === 'mdClick') props.interactive = true;
    if (member.startsWith('mdDrag')) props.dragEnabled = true;
  }
  if (tag === 'awc-avatar') {
    if (member === 'mdLoad') props.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="64" height="64"%3E%3Crect width="64" height="64" fill="%236750a4"/%3E%3C/svg%3E';
    if (member === 'mdError') props.src = 'data:image/png;base64,broken-image';
  }
  if (tag === 'awc-chip' && member === 'mdRemove') Object.assign(props, { variant: 'input', removable: true });
  if (tag === 'awc-app-bar' && member.startsWith('mdSearch')) props.variant = 'search';
  if (tag === 'awc-breadcrumbs') Object.assign(props, { maxItems: 2, itemsBeforeCollapse: 1, itemsAfterCollapse: 1 });
  if (tag === 'awc-accordion' && /Reorder|Drag/.test(member)) props.reorderable = true;
  if (tag === 'awc-accordion-item' && member === 'mdItemRequestReorder') recipe.html = recipe.html.replace('<awc-accordion>', '<awc-accordion reorderable>');
  if (tag === 'awc-list' && member === 'mdReorder') props.reorderable = true;
  if (tag === 'awc-list-item') {
    if (member === 'mdItemRequestReorder') recipe.html = recipe.html.replace('<awc-list ', '<awc-list reorderable ');
    if (['mdExpand', 'toggle', 'expand', 'collapse'].includes(member)) {
      props.expandable = true;
      recipe.html = recipe.html.replace(/(<awc-list-item[^>]*>)/, '$1<p slot="expanded-content">Shared components, tokens, and documentation.</p>');
    }
  }
  if (tag === 'awc-text-field') {
    if (member === 'mdSearch') props.debounce = 250;
    if (member === 'mdClear') props.clearable = 'internal';
    if (member === 'mdPasswordToggle') Object.assign(props, { type: 'password', passwordToggle: 'internal' });
    if (member === 'mdSpeechResult') props.speechToText = 'external';
  }
  if (tag === 'awc-multi-select' && member === 'mdClear') props.clearable = true;
  if (tag === 'awc-side-sheet' && member === 'mdBack') props.showBack = true;
  if (tag === 'awc-navigation-rail-tab' && member === 'mdSubmenuToggle') recipe.html = recipe.html.replace(/(<awc-navigation-rail-tab[^>]*>)/, '$1<awc-menu slot="submenu"><awc-menu-item headline="Recent workspaces"></awc-menu-item><awc-menu-item headline="All workspaces"></awc-menu-item></awc-menu>');
  if (tag === 'awc-search') {
    if (member === 'mdClear' || member === 'mdTrailingIconClick') props.value = 'Design';
    if (member === 'mdVoice' || member === 'startVoice' || member === 'stopVoice') props.voiceSearch = true;
  }
  if (/^awc-(?:area|line|bar)-chart$/.test(tag) && ['mdZoom', 'setZoom', 'resetZoom'].includes(member)) props.zoom = 'both';
  if (/^awc-(?:area|line)-chart$/.test(tag) && member === 'mdMarkerClick') props.showMarks = true;
  if (tag === 'awc-line-chart' && member === 'mdAreaClick') props.area = true;
  if (tag === 'awc-table-pagination' && member === 'mdPageChange') props.rowsPerPage = 1;
  if (tag === 'awc-table' && ['pinColumn', 'setColumnVisibility', 'mdPinChange', 'mdColumnVisibilityChange'].includes(member)) props.columnTemplate = '250px 190px 160px';
  if (kind === 'method') {
    if (tag === 'awc-select' || tag === 'awc-multi-select') {
      if (member === 'setQuery') { props.filterable = true; props.open = true; }
    }
    if (member === 'close' || member === 'hide' || member === 'closeMenu' || member === 'whenClosed') props.open = true;
    if (member === 'collapse' && ['awc-list-item', 'awc-navigation-rail'].includes(tag)) props.expanded = true;
    if (member === 'prev' && tag === 'awc-stepper') props.active = 1;
  }
  return recipe;
}

function eventExample(component, tag, doc, framework) {
  const detail = text(doc.detail) || text(doc.payload?.detail) || doc.type;
  const empty = /^(?:CustomEvent<)?(?:void|undefined|never)>?$/.test(detail.trim());
  const recipe = apiRecipe(tag, 'event', doc.name);
  const properties = recipe.props;
  // These notifications have no built-in UI trigger: expose their public
  // mutator beside the handler so the example can emit the selected event.
  const triggerMethod = tag === 'awc-table' ? ({ mdPinChange: 'pinColumn', mdColumnVisibilityChange: 'setColumnVisibility' })[doc.name] : null;
  let focusMethod = triggerMethod ? { name: triggerMethod, arguments: methodArguments[triggerMethod] } : undefined;
  if (tag === 'awc-progress-indicator' && doc.name === 'mdComplete') focusMethod = { name: 'complete', arguments: [], action: 'set-property', value: true };
  if (tag === 'awc-select-option' && doc.name === 'mdSelectOptionChange') focusMethod = { name: 'label', arguments: [], action: 'set-property', value: 'Updated team name' };
  const code = usageSnippet({ ...component, tag, events: [{ name: doc.name }] }, properties, framework, { html: recipe.html, focusEvent: doc, focusMethod });
  const notes = ['Load @awc-ui/core/css/tokens.css once in your application entry.'];
  if (tag === 'awc-button' && doc.name === 'mdChange') notes.push('Enable toggle on the button to emit mdChange when selection changes.');
  if (doc.name === 'mdChange' && ['awc-button', 'awc-switch', 'awc-autocomplete', 'awc-color-picker', 'awc-number-field', 'awc-slider'].includes(tag)) {
    const veto = tag === 'awc-button' ? ' Use mdClick to veto the activation beforehand.' : tag === 'awc-switch' ? ' Use mdInput to veto the toggle beforehand.' : '';
    notes.push(`This notification observes a committed change. Calling preventDefault() here does not undo that change.${veto}`);
  }
  if (tag === 'awc-button-group' && doc.name === 'mdSelectionChange') notes.push('Selection is stored on child buttons. This event observes committed selection; preventDefault() cannot undo it. values, added and removed use child values, so use unique values to identify individual children.');
  if (tag === 'awc-split-button' && doc.name === 'mdTrailingClick') notes.push('trailingChecked changes before this event. detail contains checked; preventDefault cannot undo the committed state. Opening a menu is an explicit application action, not built-in behavior.');
  if (tag === 'awc-split-button' && doc.name === 'mdLeadingClick') notes.push('The leading action has no detail payload and does not toggle trailingChecked.');
  if (tag === 'awc-icon-button' && doc.name === 'mdClick') notes.push('mdClick observes the committed selected state. Navigation and toggle occur before this event; preventDefault() cannot undo those effects. Its detail contains selected only.');
  if (tag === 'awc-segmented-button' && doc.name === 'mdSegmentClick') notes.push('This standalone segment only proposes { value, selected }; it does not assign selected itself. Commit the proposal explicitly in application state if desired. Inside a set, the parent commits selection by child identity, stops propagation and emits mdChange; preventDefault does not veto that commit.');
  if (tag === 'awc-segmented-button-set' && doc.name === 'mdChange') notes.push('The set has already committed selection on its child segments. detail is an ordered string array; duplicate and empty values are valid and cannot identify individual child instances.');
  if (framework === 'svelte') notes.push('Uses Svelte 5 event properties; event names are case-sensitive.');
  if (tag === 'awc-card' && doc.name.startsWith('mdDrag')) notes.push('Drag the card surface with the primary pointer; movement past the threshold starts the drag sequence.');
  if (tag === 'awc-text-field' && doc.name === 'mdSpeechResult') notes.push('External speech mode reports the microphone control state; connect your speech-recognition service in this handler.');
  if (tag === 'awc-search' && doc.name === 'mdVoice') notes.push('Voice input requires a browser with speech recognition and microphone permission.');
  if (tag === 'awc-avatar' && doc.name === 'mdError') notes.push('The deliberately invalid image exercises the error handler and the initials fallback.');
  if (tag === 'awc-progress-indicator' && doc.name === 'mdComplete') notes.push('Set complete after mounting to start the completion animation; reaching value 100 alone does not emit mdComplete.');
  return result(`Handle ${doc.name}`, empty ? `Handle ${doc.name}; this event does not carry a detail payload.` : `Bind ${doc.name} and read its event.detail payload in this handler.`, code, languages[framework], notes);
}

const methodArguments = {
  loadOptions: [[{ value: 'design', label: 'Design systems' }, { value: 'mobile', label: 'Mobile apps' }]],
  getLabels: [['design']], setQuery: ['design'], setCustomValidity: ['Please review this value.'],
  setMenuIcon: ['close'], setZoom: [0, 4], stepUp: [2], stepDown: [2],
  setComboboxElement: [null], setVirtualProvider: [null],
  setSort: ['platform', 'asc'], pinColumn: [0, 'start'], setColumnVisibility: [0, false],
  setRowsPerPage: [1], goToPage: [0], drill: [0, 'down'],
};
const methodArgumentTags = {
  loadOptions: ['awc-select', 'awc-multi-select', 'awc-autocomplete'],
  getLabels: ['awc-select', 'awc-multi-select', 'awc-autocomplete'],
  setQuery: ['awc-select', 'awc-multi-select'],
  setCustomValidity: ['awc-autocomplete', 'awc-checkbox', 'awc-date-picker', 'awc-multi-select', 'awc-number-field', 'awc-otp-field', 'awc-radio', 'awc-select', 'awc-switch', 'awc-text-field'],
  setMenuIcon: ['awc-fab'], setZoom: ['awc-area-chart', 'awc-bar-chart', 'awc-line-chart'],
  stepUp: ['awc-number-field'], stepDown: ['awc-number-field'],
  setComboboxElement: ['awc-menu'], setVirtualProvider: ['awc-menu'],
  setSort: ['awc-table'], pinColumn: ['awc-table'], setColumnVisibility: ['awc-table'],
  setRowsPerPage: ['awc-table-pagination'], goToPage: ['awc-table-pagination'],
  drill: ['awc-bar-chart', 'awc-pie-chart'],
};
const unsupportedParameter = Symbol('application-specific parameter');
function parameterValue(parameter) {
  const type = text(parameter.type).trim();
  if (type === 'number') return 0;
  if (type === 'boolean') return true;
  if (type === 'string') return 'Example';
  if (/^(?:readonly\s+)?string\[\]$/.test(type)) return ['example'];
  if (/^(?:readonly\s+)?number\[\]$/.test(type)) return [0];
  if (/^['"]([^'"\\]*)['"](?:\s*\||$)/.test(type)) return type.match(/^['"]([^'"\\]*)['"]/)[1];
  if (/(?:^|\|)\s*null\s*(?:\||$)/.test(type)) return null;
  return unsupportedParameter;
}
/** JSON arguments for live method controls. Null means the application must supply them. */
export function methodExampleArguments(component = {}, method) {
  const tag = component.tag || component.tagName;
  const name = typeof method === 'string' ? method : method?.name;
  if (!/^awc-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tag || '') || !/^[A-Za-z][A-Za-z0-9]*$/.test(name || '')) return null;
  const declarations = component.methods ?? component.members?.filter(member => member.kind === 'method') ?? [];
  if (typeof method === 'string' && !declarations.some(item => (typeof item === 'string' ? item : item.name) === name)) return null;
  const doc = memberDocumentation(component, 'method', method, 'web');
  if (Object.hasOwn(methodArguments, doc.name) && methodArgumentTags[doc.name]?.includes(tag)) return JSON.parse(JSON.stringify(methodArguments[doc.name]));
  if (doc.name === 'setFocus' && tag === 'awc-list-item') return [{ preventScroll: true }];
  if (doc.name === 'show' && tag === 'awc-menu') return [{ autoFocus: true }];
  const parameters = doc.parameters ?? doc.params ?? [];
  if (!Array.isArray(parameters)) return null;
  const values = [];
  for (const parameter of parameters) {
    if (parameter.optional || parameter.default !== undefined) break;
    const value = parameterValue(parameter);
    if (value === unsupportedParameter) return null;
    values.push(value);
  }
  return values;
}

function methodExample(component, tag, doc, framework) {
  const argumentValues = methodExampleArguments(component, doc);
  if (argumentValues === null) return unknown('This method needs an application-specific argument. Construct it from the parameter type shown above before calling the method.', framework);
  const args = argumentValues.map(literal).join(', ');
  const recipe = apiRecipe(tag, 'method', doc.name);
  const code = usageSnippet({ ...component, tag, events: [] }, recipe.props, framework, { html: recipe.html, focusMethod: { ...doc, arguments: argumentValues } });
  const notes = ['Run in the browser after the element is mounted. Registration is awaited; the public method returns a promise.'];
  if (framework === 'vue') notes.push('The Vue ref is a wrapper instance; $el is the underlying custom element.');
  if (framework === 'angular') notes.push('The Angular wrapper proxies this method to the underlying custom element.');
  if (['setZoom', 'setSort', 'pinColumn', 'setColumnVisibility', 'selectItem', 'selectTab', 'focusTab', 'goTo', 'goToPage'].includes(doc.name)) notes.push('Indices and column keys refer to the populated sample above; use values present in your own data.');
  if (tag === 'awc-table' && ['pinColumn', 'setColumnVisibility'].includes(doc.name)) notes.push('Before using Try in the Laboratory, set columnTemplate to explicit tracks such as 250px 190px 160px. These methods require one cell per column, no repeat() template and no colspan cells. A CSS column-template style alone does not satisfy this requirement. The copied example supplies the required property.');
  if (tag === 'awc-fab' && doc.name === 'setMenuIcon') notes.push('Pass null or an empty string to restore authored icon/slot content. The promise resolves after applying temporary state, without waiting for the icon animation.');
  if (doc.name === 'drill') notes.push('This arms the next data change. After awaiting drill(), assign the next data (pie) or series and xAxis (bar) to animate the transition.');
  if (doc.name === 'getLabels' || doc.name === 'setQuery') notes.push('This sample supplies options up front; use values present in your own option data.');
  if (doc.name === 'setCustomValidity') notes.push('Pass an empty string to clear the custom validation error.');
  if (doc.name === 'setComboboxElement' || doc.name === 'setVirtualProvider') notes.push('Passing null clears the existing integration. Supply your element or provider to attach one.');
  if (doc.name === 'whenClosed') notes.push('Call after showing the overlay; the promise resolves when its current close lifecycle finishes.');
  if (doc.name === 'moveSelectedRight' || doc.name === 'moveSelectedLeft') notes.push('Select one or more items on the corresponding side before running the move method.');
  if (doc.name === 'startVoice' || doc.name === 'stopVoice') notes.push('Voice input requires browser speech-recognition support and microphone permission. Start recognition before stopping it.');
  return result(`Call ${doc.name}()`, `Get the mounted component reference and await ${doc.name}(${args}).`, code, languages[framework], notes);
}

// Representative structural children are essential: a span cannot substitute
// for an option, table row, navigation tab, or another required child component.
const defaultContent = {
  'awc-accordion': '<awc-accordion-item headline="Details"><p>Account settings</p></awc-accordion-item>',
  'awc-breadcrumbs': '<awc-breadcrumb-item href="/">Home</awc-breadcrumb-item>',
  'awc-button-group': '<awc-button value="day" selected>Day</awc-button><awc-button value="week">Week</awc-button><awc-button value="month">Month</awc-button>',
  'awc-fab-menu': '<awc-fab-menu-item icon="edit">Edit</awc-fab-menu-item>',
  'awc-list': '<awc-list-item headline="Design systems"></awc-list-item>',
  'awc-menu': '<awc-menu-item headline="Save"></awc-menu-item>',
  'awc-menu-item-group': '<awc-menu-item headline="Save"></awc-menu-item>',
  'awc-navigation-bar': '<awc-navigation-tab label="Home" icon="home"></awc-navigation-tab>',
  'awc-navigation-rail': '<awc-navigation-rail-tab label="Home" icon="home"></awc-navigation-rail-tab>',
  'awc-segmented-button-set': '<awc-segmented-button value="day" label="Day"></awc-segmented-button>',
  'awc-select': '<awc-select-option value="design" label="Design systems"></awc-select-option>',
  'awc-multi-select': '<awc-select-option value="design" label="Design systems"></awc-select-option>',
  'awc-stepper': '<awc-step label="Details"><p>Account settings</p></awc-step>',
  'awc-tabs': '<awc-tab label="Overview"></awc-tab>',
  'awc-tab-panels': '<awc-tab-panel><p>Overview content</p></awc-tab-panel>',
  'awc-table': '<awc-table-body><awc-table-row><awc-table-cell>Alex</awc-table-cell></awc-table-row></awc-table-body>',
  'awc-table-container': '<awc-table><awc-table-body><awc-table-row><awc-table-cell>Alex</awc-table-cell></awc-table-row></awc-table-body></awc-table>',
  'awc-table-body': '<awc-table-row><awc-table-cell>Alex</awc-table-cell></awc-table-row>',
  'awc-table-head': '<awc-table-row><awc-table-cell>Name</awc-table-cell></awc-table-row>',
  'awc-table-foot': '<awc-table-row><awc-table-cell>Total</awc-table-cell></awc-table-row>',
  'awc-table-row': '<awc-table-cell>Alex</awc-table-cell>',
  'awc-tooltip': '<button type="button">Help</button>',
  'awc-toolbar': '<awc-icon-button icon="edit" aria-label="Edit"></awc-icon-button>',
};
function slotContent(tag, slot) {
  if (!slot) return defaultContent[tag] || (tag === 'awc-button' ? 'Continue' : '<span>Custom content</span>');
  const attr = ` slot="${html(slot)}"`;
  if (/icon|^selected$/.test(slot)) return `<svg${attr} width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2"></path></svg>`;
  if (/loader|loading/.test(slot)) return `<span${attr} role="status">Loading…</span>`;
  if (slot === 'submenu') return `<awc-menu${attr}><awc-menu-item headline="Export"></awc-menu-item></awc-menu>`;
  if (slot === 'head' && tag === 'awc-table') return `<awc-table-head${attr}><awc-table-row><awc-table-cell>Name</awc-table-cell></awc-table-row></awc-table-head>`;
  if (slot === 'fab') return `<awc-fab${attr} icon="add" aria-label="Add"></awc-fab>`;
  if (slot === 'chips') return `<awc-chip${attr} label="Design"></awc-chip>`;
  if (/actions?$|^close$|^back$|^trigger$/.test(slot)) return `<button${attr} type="button">${slot === 'close' ? 'Close' : slot === 'back' ? 'Back' : slot === 'trigger' ? 'Open' : 'Save'}</button>`;
  const labels = { headline: 'Account settings', header: 'Overview', subhead: 'More information', subtitle: 'Manage your workspace', 'supporting-text': 'Choose your preferences', empty: 'No items available', separator: '–', center: 'Total: 100', content: 'Additional details', results: 'Search results', footer: 'Last updated today' };
  return `<span${attr}>${html(labels[slot] || 'Custom content')}</span>`;
}
function slotExample(tag, doc, framework) {
  if (tag === 'awc-split-button' && !doc.name) {
    const component = { tag, properties: ['label', 'icon'].map(name => ({ name })), slots: [{ name: '' }], events: [] };
    const code = usageSnippet(component, { label: 'Create', icon: 'add' }, framework, { html: '<awc-split-button></awc-split-button>', slots: { '': ' project' } });
    return result('Add leading content', 'Add authored default-slot content after the leading label.', code, languages[framework], [
      'The slot is additive: label remains visible before this content. An empty slot does not remove label.',
      'The trailing button is independent. Default content does not replace its icon or create a menu.',
    ]);
  }
  if (tag === 'awc-badge' && doc.name === 'icon') {
    const source = recipeFor(tag);
    const code = usageSnippet({ tag, properties: ['variant', 'value', 'icon'].map(name => ({ name })), slots: [{ name: 'icon' }], events: [] },
      { ...source.props, variant: 'large', icon: 'notifications' }, framework,
      { html: source.html, slots: { icon: { kind: 'symbol', value: 'priority_high' } } });
    return result('Fill the icon slot', 'Supply a Material Symbol inside the large badge on its actual parent.', code, languages[framework], [
      'Load @awc-ui/core/css/tokens.css once in your application entry.',
      'The icon slot appears only in the large variant. Authored content replaces the icon-property fallback; an empty supplied element still suppresses that fallback.',
      'The parent remains 48 × 48. shape changes the badge anchor geometry, not the badge corner radius.',
    ]);
  }
  if (tag === 'awc-icon-button') {
    const component = { tag, properties: ['toggle', 'selected'].map(name => ({ name })), events: [], slots: ['', 'selected'].map(name => ({ name })) };
    const code = usageSnippet(component, doc.name === 'selected' ? { toggle: true, selected: true } : {}, framework, {
      html: '<awc-icon-button aria-label="Save to favorites"></awc-icon-button>',
      slots: { [doc.name]: { kind: 'symbol', value: doc.name === 'selected' ? 'favorite' : 'favorite_border' } },
    });
    return result(doc.name ? 'Fill the selected slot' : 'Fill the default icon slot',
      'Supply a Material Symbol with the icon button’s size and color.', code, languages[framework], [
        'Load @awc-ui/core/css/tokens.css once in your application entry.',
        'Provide an accessible action name through aria-label.',
        doc.name ? 'Enable toggle and selected to display the selected slot.' : 'Default content replaces the icon-property fallback. Badge adornments do not suppress it.',
      ]);
  }
  if (tag === 'awc-fab' && doc.name === 'icon') {
    const code = usageSnippet({ tag, properties: [{ name: 'label' }, { name: 'icon' }], slots: [{ name: 'icon' }], events: [] }, { label: 'Create', icon: 'add' }, framework, { html: '<awc-fab></awc-fab>', slots: { icon: { kind: 'symbol', value: 'edit' } } });
    return result('Fill the icon slot', 'Replace the authored icon fallback with a Material Symbol.', code, languages[framework], ['Temporary setMenuIcon presentation hides this slot without deleting it. Clearing that override restores authored content.']);
  }
  if (tag === 'awc-button') {
    const value = doc.name === 'loader' ? { kind: 'progress' }
      : { kind: 'symbol', value: doc.name === 'trailing-icon' ? 'arrow_forward' : 'favorite' };
    const component = { tag, properties: [{ name: 'loading' }], events: [],
      slots: ['', 'leading-icon', 'trailing-icon', 'loader'].map(name => ({ name })) };
    const code = usageSnippet(component, doc.name === 'loader' ? { loading: true } : {}, framework, {
      html: `<awc-button>${doc.name === 'loader' ? 'Saving' : 'Continue'}</awc-button>`,
      ...(doc.name ? { slots: { [doc.name]: value } } : {}),
    });
    return result(doc.name ? `Fill the ${doc.name} slot` : 'Fill the default slot',
      doc.name ? `Supply ${doc.name} content directly on the button. It replaces the corresponding fallback.` : 'Supply the visible action label as default content.',
      code, languages[framework], [
        'Load @awc-ui/core/css/tokens.css once in your application entry.',
        doc.name === 'loader' ? 'Enable loading to display the supplied circular progress indicator. Its own minimum size is 24.' : doc.name ? 'The bundled Material Symbol uses the button’s icon size and color. Supplied content replaces the icon property fallback.' : 'Use a short action label.',
      ]);
  }
  const source = `<${tag}>\n${indent(slotContent(tag, doc.name))}\n</${tag}>`;
  const tags = [...new Set([...source.matchAll(/<(awc-[a-z0-9-]+)/g)].map(match => match[1]))];
  const names = tags.map(pascal);
  const markup = ['react', 'vue'].includes(framework) ? source.replace(/(<\/?)(awc-[a-z0-9-]+)/g, (_, prefix, value) => prefix + pascal(value)).replace(framework === 'react' ? /stroke-width=/g : /$^/g, 'strokeWidth=') : source;
  let code;
  if (framework === 'html') code = `${markup}\n\n<script type="module">\n${tags.map(value => `import "@awc-ui/core/components/${value}";`).join('\n')}\n</script>`;
  else if (framework === 'react') code = `"use client";\nimport { ${names.join(', ')} } from "@awc-ui/react";\n\nexport function SlotExample() {\n  return (\n${indent(markup, 4)}\n  );\n}`;
  else if (framework === 'vue') code = `<script setup lang="ts">\nimport { ${names.join(', ')} } from "@awc-ui/vue";\n</script>\n\n<template>\n${indent(markup)}\n</template>`;
  else if (framework === 'svelte') code = `<script lang="ts">\n  import type {} from "@awc-ui/svelte";\n${indent(tags.map(value => `import "@awc-ui/core/components/${value}";`).join('\n'))}\n</script>\n\n${markup}`;
  else code = `import { Component } from "@angular/core";\nimport { ${names.join(', ')} } from "@awc-ui/angular";\n\n@Component({\n  selector: "app-slot-example",\n  standalone: true,\n  imports: [${names.join(', ')}],\n  template: \`\n${indent(templateLiteral(markup), 4)}\n  \`,\n})\nexport class SlotExample {}`;
  const notes = ['Load @awc-ui/core/css/tokens.css once in your application entry.'];
  if (framework === 'vue') notes.push('Use the native slot attribute on children; these wrappers project their default Vue slot into the custom element.');
  if (doc.name) notes.push('Keep the slot attribute on a direct child of the custom element. Conditional slots appear only in the relevant component state.');
  if (['awc-table-row', 'awc-table-body', 'awc-table-head', 'awc-table-foot', 'awc-table-cell', 'awc-tab-panel', 'awc-select-option', 'awc-step', 'awc-navigation-tab', 'awc-navigation-rail-tab', 'awc-breadcrumb-item', 'awc-fab-menu-item', 'awc-segmented-button'].includes(tag)) notes.push('Place this component inside the parent composition shown in the main Usage example.');
  return result(doc.name ? `Fill the ${doc.name} slot` : 'Fill the default slot', doc.name ? `Insert this direct child with slot="${doc.name}" to provide content at the named insertion point.` : 'Place children between the component tags without a slot attribute.', code, languages[framework], notes);
}

function partExample(tag, doc, framework) {
  const selector = `${tag}::part(${doc.name})`;
  let declarations = 'outline: 2px solid #6750a4;\noutline-offset: 2px;';
  let purpose = `Add an outline to the exposed ${doc.name} part`;
  const notes = ['The part must be rendered for the style to be visible. ::part() targets the exposed shadow element directly.'];
  if (tag === 'awc-meter' && ['track', 'indicator', 'label', 'value', 'circular'].includes(doc.name)) {
    declarations = { track: 'background-color: #d0e8e580;', indicator: 'background-color: #006a6a;', label: 'color: #4f378b;', value: 'color: #006a6a;', circular: 'width: 72px;\nheight: 72px;' }[doc.name];
    purpose = `Customize the ${doc.name} visual`;
    notes.push('The track and indicator examples above style the linear variant. For circular SVG paths, use stroke instead of background-color, or set the shared --md-meter-track-color and --md-meter-indicator-color hooks on the host.');
    notes.push('Enable show-label/show-value to render the text parts. The circular box exists only for variant="circular"; prefer --md-meter-size on the host when changing the box and its SVG geometry together.');
  } else if (tag === 'awc-divider' && doc.name === 'divider') {
    declarations = 'background-color: #006a6a;';
    purpose = 'Change the painted divider line color';
    notes.push('This part is the inner painted line, not the host. Set --md-divider-thickness on awc-divider to change thickness. The inset flags activate the signed --md-divider-inset-start and --md-divider-inset-end margins; insetEnd takes precedence when multiple flags are true.');
  } else if (tag === 'awc-loading-indicator' && doc.name === 'shape') {
    declarations = 'width: 20px;\nheight: 30px;\nbackground-color: #6750a4;';
    purpose = 'Set the actual morphing shape box and fill';
    notes.push('The shape keeps its source animation. The host still controls clipping; an oversized shape can shrink horizontally in its flex row.');
  } else if (/^(?:label|headline|heading|title|subtitle|supporting-text|overline|text|message|caption|name|value-label|description)$/.test(doc.name)) {
    declarations = 'color: #4f378b;\nfont-weight: 600;';
    purpose = `Change the ${doc.name} text color and weight`;
  } else if (/^(?:icon|leading-icon|trailing-icon|selected-icon|unselected-icon|close-icon|trigger-icon|expand-button-icon)$/.test(doc.name)) {
    declarations = 'color: #4f378b;\nfont-size: 20px;\nwidth: 20px;\nheight: 20px;';
    purpose = `Set the ${doc.name} color and dimensions`;
    if (tag === 'awc-button') notes.push(`Set ${doc.name === 'trailing-icon' ? 'trailingIcon' : 'icon'} to a Material Symbols name to render this fallback part. A custom slotted icon is styled on the slotted element instead.`);
  } else if (/^(?:container|surface|panel|button|field|menu-surface|popover|popup)$/.test(doc.name)) {
    declarations = 'border-radius: 12px;\nbackground-color: #f7f2fa;\ncolor: #1d192b;';
    purpose = `Customize the ${doc.name} surface color and corners`;
  } else if (tag === 'awc-button' && doc.name === 'loading') {
    // This part is a span containing another shadow component. Its public
    // loading-indicator properties cross that second shadow boundary.
    declarations = '--md-loading-indicator-size: 20px;\n--md-loading-indicator-shape-size: 20px;\n--md-loading-indicator-color: #6750a4;\ncolor: #6750a4;';
    purpose = 'Set the loading indicator size and color through its public CSS properties';
    notes.push('Set loading on awc-button to render this part. These public properties reach the nested loading indicator; width on the wrapper alone would not resize it.');
  } else if (doc.name === 'state-layer') {
    declarations = 'background-color: #6750a4;';
    purpose = 'Change the interaction state-layer color';
    notes.push('Hover, focus, or press the enabled component to reveal its state layer. Keep the component’s own opacity and interaction behavior.');
  } else if (tag === 'awc-button' && doc.name === 'anchor') {
    declarations = 'text-decoration: underline;\ntext-underline-offset: 0.2em;';
    purpose = 'Underline the internal link text';
  }
  const rule = `${selector} {\n${indent(declarations)}\n}`;
  let code = rule, language = 'css';
  if (framework === 'react') { code = `/* component-parts.css — import this file from your component or app entry. */\n${rule}`; notes.push('Add import "./component-parts.css"; to your React file. In a CSS module, wrap the selector with :global(...).'); }
  else if (framework === 'angular') { code = `/* src/styles.css — application-wide stylesheet */\n${rule}`; notes.push('Use the application stylesheet so Angular view encapsulation does not rewrite the part selector.'); }
  else if (framework === 'vue') { code = `<style>\n${rule}\n</style>`; language = 'vue'; notes.push('Use this unscoped style block, or put the rule in your global stylesheet.'); }
  else if (framework === 'svelte') { code = `<style>\n${indent(rule.replace(selector, `:global(${selector})`))}\n</style>`; language = 'svelte'; notes.push(':global(...) keeps Svelte from adding its component scope to the shadow part selector.'); }
  else notes.push('Put this rule in a stylesheet loaded by the page, or inside a <style> block.');
  if (tag === 'awc-button' && doc.name === 'anchor') notes.push('Set a valid href on awc-button to render its anchor part.');
  if (tag === 'awc-badge') notes.push(doc.name === 'icon'
    ? 'Use variant="large" and a nonempty icon property to render the fallback icon part. Custom slotted content is styled on its own element.'
    : 'Use variant="large" and a nonempty value to render the label part.');
  return result(`Style ::part(${doc.name})`, `${purpose} of ${tag}. Adjust these declarations to match your design.`, code, language, notes);
}
