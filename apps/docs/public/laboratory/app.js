import { chartPages, chartPropertyOrder, chartRecipe, renderChartPicker } from './chart-navigation.js';
import { setInputState } from './input-state.js';
import { setNavigationState } from './navigation-state.js';
import { updateSplitButtonChecked } from './split-button-state.js';
import { defaultSegmentedContext, segmentedParentProperties, SEGMENTED_PARENT_PROPERTIES, updateSegmentedSelection } from './segmented-context.js';
import { setFabMenuOpen } from './fab-menu-state.js';
import { setOverlayOpen } from './communication-state.js';
import { setContainmentState } from './containment-state.js';
import { updateButtonGroupSelection } from './button-group-state.js';
import { recipeButtonGroupChildren, recipeContextAttributes, recipePropertyValues } from './usage-snippets.js';
import { encodeLiteralChoice, literalChoiceLabel, portabilityFindings } from './contracts.js';
import { recipeFor, categoryFor, displayName } from './recipes.js';
import { mergeComponentDocumentation, memberDocumentation } from './documentation.js';
import { createApiReferenceUI } from './api-reference.js';
import { createDocumentationUI } from './documentation-ui.js';
import { propertyEditor, parsePropertyInput } from './property-controls.js';
import { CHART_SERIES_TAGS, renderChartSeriesEditor, bindChartSeriesEditor } from './chart-series-editor.js';
import { CHART_DATA_TAGS, renderChartDataEditor, bindChartDataEditor } from './chart-data-editor.js';
import { createStudioUI, createCoverageUI } from './studio-ui.js';
import { createAIInstructionsUI } from './ai-instructions-ui.js';
import { createComponentNavigation, filterDocumentationNavigation } from './component-navigation-ui.js';
import { initializePreviewFrame, mountPreviewFrame } from './preview-frame.js';
import { updateWebPreviewSize } from './canvas-tools.js';
import { storybookStoryUrl } from './storybook-links.js';
import { setButtonSelection } from './button-configuration.js';
import { COMPONENT_APPEARANCES, componentAppearance, withComposedWebAppearance } from './component-appearance.js';

const $ = selector => document.querySelector(selector);
const state = { components: [], selected: null, platform: 'web', docSection: 'usage', propertiesSection: 'properties', propertiesScroll: {}, snippetLanguage: 'html', props: {}, events: [], catalog: null, ready: false, target: null };
const documentationUI = createDocumentationUI({ getState: () => state, notify: toast, afterInteraction: syncReferenceState, onPreviewContextChange: () => { renderPreview(); renderProperties(); }, watchEvents: () => { selectStudioSection('events'); $('.inspector-panel').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
const studioUI = createStudioUI({ getState: () => state, notify: toast, onLayoutChange: () => {} });
const coverageUI = createCoverageUI({ getState: () => state, notify: toast });
const aiInstructionsUI = createAIInstructionsUI({ getState: () => state, notify: toast });
const componentNavigation = createComponentNavigation({ container: $('#component-list'), onSelect: tag => { location.hash = tag; } });
const documentationRequests = new Map();
const docSections = ['usage', 'reference', 'coverage', 'events', 'ai'];
const apiUI = createApiReferenceUI({ root: $('#api-reference-panel'), getReference: componentReference });
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const text = (selector, value) => { if ($(selector)) $(selector).textContent = String(value ?? ''); };

function parseDefault(value) {
  if (value === undefined || value === 'undefined') return undefined;
  if (value === 'null') return null;
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))) return value.slice(1, -1);
  try { return JSON.parse(value); } catch { return undefined; }
}
function normalizeManifest(manifest) {
  return withComposedWebAppearance(manifest.modules.flatMap(module => module.declarations || []).filter(component => component.tagName).map(component => {
    const normalized = mergeComponentDocumentation(component);
    return { ...normalized, category: categoryFor(normalized.tag), description: normalized.description || normalized.summary || '',
      properties: normalized.properties.map(normalizeProperty), events: normalized.events.map(event => ({ ...event, detail: event.detail || event.type?.text || '' })), diagnostics: [], support: {} };
  }));
}
function normalizeProperty(prop) {
  const type = typeof prop.type === 'object' ? prop.type.text : prop.type || 'unknown';
  return { ...prop, type, defaultValue: Object.hasOwn(prop, 'defaultValue') ? prop.defaultValue : parseDefault(prop.default), options: prop.options || Array.from(type.matchAll(/'([^']*)'/g), match => match[1]) };
}
function componentReference(tag) {
  if (!documentationRequests.has(tag)) {
    const request = getJSON(`/laboratory/repo/apps/docs/src/data/components/${tag.replace(/^awc-/, '')}.json`)
      .catch(error => { documentationRequests.delete(tag); throw error; });
    documentationRequests.set(tag, request);
  }
  return documentationRequests.get(tag);
}
async function loadComponentDocumentation(component) {
  if (component.documentationLoaded) return;
  try {
    const reference = await componentReference(component.tag);
    Object.assign(component, mergeComponentDocumentation(component, {}, reference), { documentationLoaded: true });
  } catch { documentationRequests.delete(component.tag); }
}
async function showComponentProperties(component) {
  // Enrich the manifest in parallel with the preview. Commit the panels once,
  // and don't let a slow reference request block the controls indefinitely.
  const generation = state.previewGeneration;
  const panels = [$('#props-controls'), $('#css-controls'), $('#usage-docs')];
  for (const panel of panels) panel.inert = true;
  function show() {
    if (generation !== state.previewGeneration) return;
    for (const panel of panels) panel.inert = false;
    renderProperties();
  }
  const fallback = setTimeout(show, 500);
  await loadComponentDocumentation(component);
  clearTimeout(fallback);
  if (generation !== state.previewGeneration) return;
  if (panels[0].inert) show();
  else if (component.documentationLoaded) {
    // The fallback already exposed the editable controls. Reconcile only the
    // supplementary examples (such as typed event payloads) in place.
    documentationUI.renderUsage({ frameworkOnly: true });
  }
}
async function getJSON(url) { const response = await fetch(url); if (!response.ok) throw new Error(`${response.status} ${url}`); return response.json(); }

async function init() {
  try {

    const [manifestResult, catalogResult, runtimeResult, tokensResult, navigationResult] = await Promise.allSettled([
      getJSON('/laboratory/repo/packages/core/custom-elements.json'), getJSON('/laboratory/repo/packages/native-compiler/generated/catalog.json'), import('/awc-runtime/md3/md3.esm.js'), getJSON('/laboratory/repo/packages/native-compiler/generated/tokens.json'),
      getJSON('/laboratory/data/navigation.json'),
    ]);
    if (manifestResult.status !== 'fulfilled') throw new Error('Unable to read the AWC component manifest. Start the server from the repository checkout.');
    if (navigationResult.status !== 'fulfilled') throw new Error('Unable to read the Astro Docs component navigation.');
    state.navigation = navigationResult.value;
    const documented = new Map(state.navigation.groups.flatMap(group => group.items.map(item => [item.tag, { ...item, category: group.title }])));
    const contracts = normalizeManifest(manifestResult.value);
    state.catalog = catalogResult.status === 'fulfilled' ? catalogResult.value : null;
    state.tokens = tokensResult.status === 'fulfilled' ? tokensResult.value : null;
    studioUI.init();
    const generated = new Map((state.catalog?.components || []).map(component => [component.tag, component]));
    state.components = contracts.map(component => {
      const output = generated.get(component.tag);
      // The served manifest defines the loaded web API. Keep native adapter
      // metadata without mixing checkout-only properties/defaults into npm code.
      const merged = { ...output, ...component, diagnostics: output?.diagnostics || [], support: output?.support || {} };
      return { ...merged, category: documented.get(component.tag)?.category || categoryFor(component.tag), navigationTitle: documented.get(component.tag)?.title, properties: merged.properties.map(normalizeProperty) };
    });
    state.ready = runtimeResult.status === 'fulfilled';
    text('#component-count', state.navigation.total);
    text('#pipeline-state', state.catalog ? `${generated.size} contracts · ${state.components.reduce((count, component) => count + portabilityFindings(component).total, 0)} findings` : 'Run native:build to inspect output');
    const hashTag = location.hash.slice(1);
    // Legacy preview URLs now select the corresponding code tab only.
    const url = new URL(location.href);
    const legacy = url.searchParams.get('platform');
    const language = ['ios', 'swiftui', 'android'].includes(legacy) ? legacy : url.searchParams.get('technology');
    const framework = ['ios', 'swiftui'].includes(language) ? 'swift' : language;
    if (framework) documentationUI.setFramework(framework);
    if (url.searchParams.has('platform')) {
      url.searchParams.delete('platform');
      if (state.snippetLanguage !== 'html') url.searchParams.set('technology', framework === 'swift' ? 'swiftui' : framework);
      history.replaceState(history.state, '', url);
    }
    selectComponent(hasComponentPage(hashTag) ? hashTag : 'awc-button');
    bindEvents();
    if (url.searchParams.get('tab') === 'coverage') selectStudioSection('coverage');
  } catch (error) {
    $('#component-list').innerHTML = `<p class="load-error">${escape(error.message)}</p>`;
    $('#preview-content').innerHTML = `<p class="load-error">${escape(error.message)}</p>`;
  }
}

function bindEvents() {
  $('#search').addEventListener('mdInput', renderNavigation);
  window.addEventListener('hashchange', () => { const tag = location.hash.slice(1); if (hasComponentPage(tag)) { selectComponent(tag); } });
  $('#reset').addEventListener('click', () => { selectComponent(state.pageId); toast('Component reset'); });
  $('#studio-doc-tabs').addEventListener('mdTabChange', event => { if (event.target === $('#studio-doc-tabs')) selectStudioSection(docSections[event.detail.index]); });
  $('#properties-tabs').addEventListener('mdTabChange', event => { if (event.target === $('#properties-tabs')) selectPropertiesSection(['properties', 'css'][event.detail.index]); });
  document.addEventListener('keydown', event => { if (event.key === '/' && !event.composedPath().some(element => ['INPUT', 'TEXTAREA', 'SELECT', 'AWC-TEXT-FIELD', 'AWC-SELECT'].includes(element?.tagName))) { event.preventDefault(); $('#search').setFocus(); } });
}
async function toast(message) {
  const generation = state.toastGeneration = (state.toastGeneration || 0) + 1;
  await customElements.whenDefined('awc-snackbar');
  if (generation !== state.toastGeneration) return;
  const snackbar = $('#toast');
  // show() only changes open; close first so repeated messages restart the
  // snackbar's own dismiss timer, without a second timer in the Studio.
  await snackbar.hide();
  if (generation !== state.toastGeneration) return;
  snackbar.message = String(message ?? '');
  await snackbar.show();
}
function renderNavigation() {
  const query = ($('#search').value || '').trim().toLowerCase();
  const groups = filterDocumentationNavigation(state.navigation, state.components, query);
  componentNavigation.render(groups, state.selected?.tag);
}
function hasComponentPage(id) {
  const tag = chartPages.get(id)?.tag || id;
  return state.components.some(component => component.tag === tag);
}
function selectComponent(pageId) {
  const page = chartPages.get(pageId);
  const tag = page?.tag || pageId;
  const component = state.components.find(item => item.tag === tag); if (!component) return;
  const previous = state.chartRecipe;
  if (page || (previous && state.selected?.tag === tag)) selectPropertiesSection('properties');
  renderChartPicker($('#chart-variation'), tag, pageId, id => {
    if (id !== state.pageId) { location.hash = id; }
  });
  state.pageId = pageId;
  state.chartRecipe = page ? chartRecipe(page) : undefined;
  state.selected = component; state.events = []; state.props = {}; state.editedTag = tag; state.editedProps = {};
  state.buttonGroupChildren = recipeButtonGroupChildren(component); state.buttonGroupSelection = state.buttonGroupChildren.map(child => child.selected);
  state.segmentedContext = tag === 'awc-segmented-button' ? defaultSegmentedContext() : undefined;
  state.segmentedStandaloneProperties = undefined; state.segmentedSetSelection = undefined;
  state.meterThemeTokens = {};
  state.docSlotValues = {}; state.docCssValues = {}; state.buttonAppearance = {}; state.propertiesScroll = {}; $('#props-search').value = ''; $('#properties-panel').scrollTop = 0;
  for (const profile of Object.values(COMPONENT_APPEARANCES)) state[profile.key] = {};
  for (const prop of component.properties || []) { if (prop.defaultValue !== undefined) state.props[prop.name] = structuredClone(prop.defaultValue); }
  Object.assign(state.props, recipePropertyValues(component, state.chartRecipe), recipeContextAttributes(component));
  if (state.segmentedContext) Object.assign(state.props, segmentedParentProperties(state.segmentedContext));
  text('#category-label', component.category); text('#tag-label', tag); text('#component-title', component.navigationTitle || displayName(tag)); text('#component-description', component.description);
  const storyLink = $('#canvas-storybook-link');
  if (storyLink) {
    const href = storybookStoryUrl(pageId);
    storyLink.href = href;
    storyLink.hidden = !href;
    storyLink.title = `Open ${displayName(tag)}${page?.storyId ? ' · ' + page.title : ''} in Storybook`;
    storyLink.setAttribute('aria-label', storyLink.title + ' (opens in a new tab)');
  }
  text('#props-count', component.properties.length); text('#findings-count', portabilityFindings(component).total); text('#event-count', '0');
  renderNavigation(); renderPreview(); void showComponentProperties(component); renderEvents(); if (state.docSection === 'coverage') void coverageUI.load();
  if (state.docSection === 'reference') void apiUI.show(tag, state.components);
  if (state.docSection === 'ai') void aiInstructionsUI.load();
}
function renderPreview() {
  state.previewCleanup?.(); state.previewCleanup = null;
  state.previewObserver?.disconnect(); state.previewDocument = null;
  const generation = state.previewGeneration = (state.previewGeneration || 0) + 1;
  const root = $('#preview-content'); state.target = null;
  text('.props-hint', state.chartRecipe ? state.chartRecipe.note + ' settings appear first. Edits update the chart and code.'
    : 'Explore every property. Changes update the component and usage code.');
  if (!state.ready) { root.innerHTML = '<div class="load-error">Web runtime unavailable. Build <code>@awc-ui/core</code> and reload.</div>'; return; }
  const recipe = state.chartRecipe || recipeFor(state.selected.tag, state.segmentedContext), tag = state.selected.tag;
  const frame = document.createElement('iframe'); frame.id = 'component-frame'; frame.title = `${displayName(tag)} interactive component preview`;
  frame.srcdoc = "<!doctype html><html lang=\"en\"><head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><link rel=\"stylesheet\" href=\"/awc-runtime/md3/md3.css\"><link rel=\"stylesheet\" href=\"/laboratory/styles.css\"><link rel=\"stylesheet\" href=\"/laboratory/studio.css\"><link rel=\"stylesheet\" href=\"/laboratory/canvas-tools.css\"><script type=\"module\" src=\"/awc-runtime/md3/md3.esm.js\"></script></head><body class=\"component-canvas\"><div id=\"preview-content\"></div></body></html>\n";
  initializePreviewFrame(frame, {
    tag,
    isCurrent: () => generation === state.previewGeneration && state.platform === 'web',
    onDocument: doc => {
      state.previewDocument = doc;
      studioUI.applyPreviewTheme(); studioUI.applyCanvas();
    },
    onReady: doc => {
      const canvas = doc.querySelector('#preview-content');
      canvas.innerHTML = `<div class="demo ${recipe.mode}">${recipe.html}</div>`;
      state.target = canvas.querySelector(tag);
      if (state.target) {
        for (const [name, value] of Object.entries(recipePropertyValues(state.selected, recipe))) state.target[name] = value;
        for (const [name, value] of Object.entries(state.editedProps || {})) { state.target[name] = value; if (value === undefined) delete state.props[name]; else state.props[name] = value; }
      }
      state.previewCleanup = recipe.setup?.(canvas); documentationUI.applyOverrides();
      for (const name of new Set(['click', ...(tag === 'awc-segmented-button' ? ['mdChange'] : []), ...(state.selected.events || []).map(event => event.name), ...(recipe.events || [])])) canvas.addEventListener(name, recordEvent);
      canvas.addEventListener('click', event => { if (event.composedPath().some(element => element?.tagName === 'A')) event.preventDefault(); });
    },
    onVisible: doc => {
      root.querySelector('iframe[aria-hidden="true"]')?.remove();
      const canvas = doc.querySelector('#preview-content');
      const resizePreview = () => updateWebPreviewSize({ tag, canvas, frame, applyCanvas: () => studioUI.applyCanvas() });
      state.previewObserver = new ResizeObserver(resizePreview);
      state.previewObserver.observe(canvas.querySelector('.demo'));
      resizePreview();
    },
    onError: error => {
      state.previewObserver?.disconnect(); state.previewObserver = null;
      state.previewDocument = null; state.target = null;
      root.innerHTML = `<p class="load-error">${escape(error.message)}</p>`;
      studioUI.applyCanvas();
    },
  });
  mountPreviewFrame(root, frame);
  studioUI.applyCanvas();
  text('#preview-caption', 'AWC web component · live browser rendering'); text('#recipe-status', recipe.note);
}

let disposeChartSeriesEditor = () => {};
let disposeChartDataEditor = () => {};
function renderProperties() {
  const seriesDetails = new Map([...$('#props-controls').querySelectorAll('[data-series-details]')].map(item => [item.dataset.seriesDetails, item.open]));
  const dataDetails = new Map([...$('#props-controls').querySelectorAll('[data-chart-data-details]')].map(item => [item.dataset.chartDataDetails, item.open]));
  disposeChartSeriesEditor();
  disposeChartDataEditor();
  $('#properties-tabpanel').hidden = state.propertiesSection !== 'properties';
  $('#css-variables-tabpanel').hidden = state.propertiesSection !== 'css';
  const active = document.activeElement;
  const focusedId = active?.closest('#props-controls') ? active.id : null;
  const draft = focusedId && (active.dataset.prop || active.dataset.seriesField || active.dataset.chartDataField) ? { value: active.value, checked: active.selected, invalid: active.getAttribute('aria-invalid'), error: document.getElementById(`${focusedId}-error`)?.textContent } : null;
  const innerInput = active?.shadowRoot?.querySelector('input,textarea');
  const selection = innerInput && ['text', 'search', 'textarea'].includes(innerInput.type) ? [innerInput.selectionStart, innerInput.selectionEnd] : null;
  const scrollTop = $('#properties-panel').scrollTop;
  documentationUI.beginRender();
  const fields = state.selected.properties || [];
  text('#props-count', fields.length);
  const preferred = ['label', 'headline', 'variant', 'size', 'shape', 'value', 'selected', 'checked', 'disabled', 'loading', 'icon', 'supportingText', 'options', 'series', 'data', 'nodes'];
  if (state.chartRecipe) preferred.unshift(...chartPropertyOrder(state.chartRecipe.props));
  const sorted = [...fields].sort((a, b) => { const ai = preferred.indexOf(a.name), bi = preferred.indexOf(b.name); return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi); });
  const editors = new Map();
  $('#props-controls').innerHTML = documentationUI.textControl() + (sorted.map(prop => {
    const value = state.props[prop.name], id = `prop-${prop.name}`, type = prop.type || '';
    if (prop.name === 'series' && CHART_SERIES_TAGS.includes(state.selected.tag)) return renderChartSeriesEditor(state.selected.tag, value);
    if (prop.name === 'data' && CHART_DATA_TAGS.includes(state.selected.tag)) return renderChartDataEditor(state.selected.tag, state.props);
    if (prop.name === 'labels' && state.selected.tag === 'awc-sparkline' && (!Array.isArray(value) || value.length <= (state.props.data?.length || 0))) return '';
    const parentOwned = state.selected.tag === 'awc-segmented-button' && state.segmentedContext?.mode === 'set' && SEGMENTED_PARENT_PROPERTIES.includes(prop.name);
    const editor = parentOwned ? { kind: 'readonly', note: 'Managed by the containing set. Use Preview composition to change the set, or choose Standalone to edit this property.' } : propertyEditor(state.selected, prop, value); editors.set(prop.name, editor);
    const doc = memberDocumentation(state.selected, 'property', prop, state.platform);
    const unsupported = doc.support.status === 'unsupported';
    const attrs = `id="${id}" data-prop="${escape(prop.name)}" aria-label="${escape(prop.name)}" aria-describedby="${id}-error${editor.note || unsupported ? ` ${id}-note` : ''}" ${unsupported ? 'disabled' : ''}`;
    const label = editor.kind === 'readonly' ? `<span class="prop-label"><code>${escape(prop.name)}</code></span>` : `<label class="prop-label" for="${id}"><code>${escape(prop.name)}</code></label>`;
    const header = `<div class="prop-heading">${label}${documentationUI.infoButton('property', prop)}${editor.kind === 'boolean' ? `<awc-switch ${attrs} density="-3" ${value ? 'selected' : ''}></awc-switch>` : `<span class="prop-type" title="${escape(type)}">${escape(type)}</span>`}</div>`;
    let input;
    if (editor.kind === 'boolean') input = '';
    else if (editor.kind === 'readonly') input = `<code class="prop-signature" id="${id}">${escape(parentOwned ? String(value) : type)}</code>`;
    else if (editor.kind === 'literal') {
      const isSet = editor.choices.some(option => Object.is(option, value));
      input = `<awc-select ${attrs} variant="outlined" density="-3" data-literal="true" value="${escape(isSet ? encodeLiteralChoice(value) : '')}">${editor.optional || !isSet ? `<awc-select-option value="" ${editor.optional ? '' : 'disabled'}>Unset</awc-select-option>` : ''}${editor.choices.map(option => `<awc-select-option value="${escape(encodeLiteralChoice(option))}">${escape(literalChoiceLabel(option, editor.choices))}</awc-select-option>`).join('')}</awc-select>`;
    }
    else if (editor.kind === 'json') input = `<awc-text-field ${attrs} variant="outlined" density="-3" multiline="fixed" rows="4" data-json="true" value="${escape(value === undefined ? '' : JSON.stringify(value, null, 2))}" placeholder="JSON value"></awc-text-field>`;
    else input = `<awc-text-field ${attrs} variant="outlined" density="-3" type="${editor.kind === 'number' ? 'number' : 'text'}" value="${escape(value ?? '')}" placeholder="${escape(prop.default ?? '')}"></awc-text-field>`;
    const note = unsupported ? 'Not available in this native adapter. Try it in the Web reference.' : editor.note;
    const unset = editor.optional && ['text', 'boolean'].includes(editor.kind) ? `<awc-button variant="text" size="xs" class="prop-unset" data-unset-prop="${escape(prop.name)}" aria-label="Unset ${escape(prop.name)}" ${unsupported ? 'disabled' : ''}>${value === undefined ? 'Unset · using default' : 'Unset'}</awc-button>` : '';
    return `<div class="prop-control ${editor.kind}" data-search="${escape(`${prop.name} ${type} ${doc.description}`.toLowerCase())}">${header}${input}${note ? `<p class="prop-note" id="${id}-note">${escape(note)}</p>` : ''}${unset}<span class="prop-error" id="${id}-error" role="status" hidden></span></div>`;
  }).join('') || '<p class="prop-note">This structural component has no public properties. Explore it through its parent composition.</p>') + documentationUI.configurationControls();
  documentationUI.bindTextControl();
  const applyValue = (name, value, batch = false) => {
    if (value === undefined) delete state.props[name]; else state.props[name] = value;
    if (state.editedTag !== state.selected.tag) { state.editedTag = state.selected.tag; state.editedProps = {}; }
    state.editedProps[name] = value;
    if (state.selected.tag === 'awc-segmented-button' && state.segmentedContext?.mode === 'set' && name === 'selected') {
      state.segmentedContext = { ...state.segmentedContext, selection: [value === true, ...state.segmentedContext.selection.slice(1)] };
      documentationUI.syncSegmentedSelection();
    }
    if (state.target) state.target[name] = value;
    const unset = [...$('#props-controls').querySelectorAll('[data-unset-prop]')].find(button => button.dataset.unsetProp === name);
    if (unset) unset.textContent = value === undefined ? 'Unset · using default' : 'Unset';
    if (componentAppearance(state.selected.tag) && state.target) documentationUI.applyOverrides();
    if (!batch) documentationUI.updateSnippet();
  };
  $('#props-controls').querySelectorAll('[data-unset-prop]').forEach(button => button.addEventListener('click', () => {
    const name = button.dataset.unsetProp, input = document.getElementById(`prop-${name}`);
    if (input.tagName === 'AWC-SWITCH') input.selected = false; else input.value = '';
    applyValue(name, undefined);
  }));
  $('#props-controls').querySelectorAll('[data-prop]').forEach(input => input.addEventListener(['AWC-SWITCH', 'AWC-SELECT'].includes(input.tagName) ? 'mdChange' : 'mdInput', event => {
    if (event.target !== input) return;
    let value;
    const error = document.getElementById(`${input.id}-error`);
    try {
      if (input.shadowRoot?.querySelector('input')?.validity.badInput) throw new Error('Enter a finite number.');
      value = parsePropertyInput(editors.get(input.dataset.prop), input.value, input.selected);
      input.removeAttribute('aria-invalid'); error.hidden = true;
    } catch (issue) { input.setAttribute('aria-invalid', 'true'); error.hidden = false; error.textContent = issue.message; return; }
    applyValue(input.dataset.prop, value);
  }));
  $('#props-controls').querySelectorAll('[data-series-details]').forEach(item => { item.open = seriesDetails.get(item.dataset.seriesDetails) || false; });
  disposeChartSeriesEditor = bindChartSeriesEditor($('#props-controls'), { getSeries: () => state.props.series, onChange: series => applyValue('series', series), onStructureChange: renderProperties, searchInput: $('#props-search') });
  $('#props-controls').querySelectorAll('[data-chart-data-details]').forEach(item => { item.open = dataDetails.get(item.dataset.chartDataDetails) || false; });
  disposeChartDataEditor = bindChartDataEditor($('#props-controls'), { tag: state.selected.tag, getProps: () => state.props, onChange: patch => {
    for (const [name,value] of Object.entries(patch)) applyValue(name,value,true);
    documentationUI.updateSnippet();
  }, onStructureChange: renderProperties, searchInput: $('#props-search') });
  documentationUI.renderUsage(); documentationUI.filterProperties();
  $('#properties-tab').setAttribute('aria-label', `Properties, ${fields.length} declarations`);
  $('#css-variables-tab').setAttribute('aria-label', `Styles, ${$('#css-variables-count').textContent} declarations`);
  $('#properties-panel').scrollTop = scrollTop;
  const replacement = focusedId && document.getElementById(focusedId);
  if (replacement && !replacement.disabled) {
    if (draft && (replacement.dataset.prop || replacement.dataset.seriesField || replacement.dataset.chartDataField)) {
      if (replacement.tagName === 'AWC-SWITCH') replacement.selected = draft.checked; else replacement.value = draft.value;
      if (draft.invalid === 'true') { replacement.setAttribute('aria-invalid', 'true'); const error = document.getElementById(`${focusedId}-error`); error.textContent = draft.error; error.hidden = false; }
    }
    if (replacement.setFocus) void replacement.setFocus().then(async () => { const inner = await replacement.getInputElement?.(); if (selection && inner?.setSelectionRange) inner.setSelectionRange(...selection); });
    else if (replacement.focusTrigger) void replacement.focusTrigger();
    else replacement.focus({ preventScroll: true });
  }
}
function selectPropertiesSection(section) {
  if (!['properties', 'css'].includes(section) || section === state.propertiesSection) return;
  const panel = $('#properties-panel');
  state.propertiesScroll[state.propertiesSection] = panel.scrollTop;
  state.propertiesSection = section;
  for (const tooltip of $('.props-panel').querySelectorAll('awc-tooltip[open]')) tooltip.open = false;
  $('#properties-tabs').activeTabIndex = section === 'css' ? 1 : 0;
  $('#properties-tabpanel').hidden = section !== 'properties';
  $('#css-variables-tabpanel').hidden = section !== 'css';
  panel.scrollTop = state.propertiesScroll[section] || 0;
}
function syncReferenceState() {
  if (!state.target) return;
  const navigationChanges = [...setNavigationState(state, state.target), ...setInputState(state, state.target)];
  setContainmentState(state, { selected: state.target.selected, expanded: state.target.expanded });
  if (state.selected?.tag === 'awc-split-button') updateSplitButtonChecked(state, state.target.trailingChecked);
  if (state.selected?.tag === 'awc-fab-menu') setFabMenuOpen(state, state.target.open);
  if (state.selected?.tag === 'awc-button-group' && updateButtonGroupSelection(state, [...state.target.querySelectorAll('awc-button,awc-icon-button')].map(child => child.selected === true))) documentationUI.syncGroupSelection();
  if (state.selected?.tag === 'awc-segmented-button' && state.segmentedContext?.mode === 'set') {
    const set = state.target.closest('awc-segmented-button-set');
    if (set && updateSegmentedSelection(state, [...set.querySelectorAll('awc-segmented-button')].map(child => child.selected === true))) documentationUI.syncSegmentedSelection();
  }
  for (const name of ['value', 'checked', 'selected', 'trailingChecked', 'expanded', 'open', 'activeTabIndex', 'activeIndex', ...navigationChanges, ...(state.selected?.tag === 'awc-table' ? ['sortBy', 'sortOrder', 'rowOffset', 'rowCount'] : []), ...(state.selected?.tag === 'awc-organization-chart' ? ['selectedIds'] : [])]) {
    const input = document.getElementById(`prop-${name}`);
    if (!input || input === document.activeElement || state.target[name] === undefined) continue;
    const value = state.target[name];
    state.props[name] = value;
    if (['awc-table', 'awc-organization-chart'].includes(state.selected?.tag)) state.editedProps[name] = structuredClone(value);
    if (name === 'selected') setButtonSelection(state, value);
    if (input.dataset.literal) input.value = encodeLiteralChoice(value);
    else if (input.tagName === 'AWC-SWITCH') input.selected = Boolean(value);
    else if (input.dataset.json) input.value = JSON.stringify(value, null, 2);
    else input.value = value ?? '';
  }
  documentationUI.updateSnippet();
}
function recordEvent(event) {
  if (state.platform !== 'web' || event.currentTarget.ownerDocument !== state.previewDocument) return;
  if (event.target === state.target && ['mdOpen', 'mdClose'].includes(event.type)) {
    if (setOverlayOpen(state, event.type === 'mdOpen')) {
      const input = $('#prop-open');
      if (input) input.selected = state.props.open;
    }
  }
  requestAnimationFrame(syncReferenceState);
  let detail = event.detail;
  if (detail && typeof detail === 'object') { try { detail = JSON.parse(JSON.stringify(detail, (_, value) => value?.nodeType === 1 ? `<${value.tagName.toLowerCase()}>` : value)); } catch { detail = '[Non-serializable event detail]'; } }
  state.events.unshift({ name: event.type, time: new Date().toLocaleTimeString('en-GB'), detail: detail === undefined ? null : detail, origin: 'Web reference' });
  state.events = state.events.slice(0, 100); text('#event-count', state.events.length); if (state.docSection === 'events') renderEvents();
}
function selectStudioSection(section) {
  if (!docSections.includes(section)) return;
  state.docSection = section;
  const url = new URL(location.href);
  if (section === 'coverage' || url.searchParams.get('tab') === 'coverage') {
    if (section === 'coverage') url.searchParams.set('tab', 'coverage');
    else url.searchParams.delete('tab');
    history.replaceState(history.state, '', url);
  }
  $('#studio-doc-tabs').activeTabIndex = docSections.indexOf(section);
  $('#api-reference-panel').hidden = section !== 'reference';
  $('#usage-docs').hidden = section !== 'usage'; $('#coverage-panel').hidden = section !== 'coverage';
  $('.inspector-panel').hidden = section !== 'events';
  $('#ai-instructions-panel').hidden = section !== 'ai';
  if (section === 'reference') void apiUI.show(state.selected.tag, state.components);
  else if (section === 'coverage') void coverageUI.load();
  else if (section === 'events') renderEvents();
  else if (section === 'ai') void aiInstructionsUI.load();
}
function renderEvents() {
  const root = $('#inspector-content');
  root.innerHTML = `<div class="event-toolbar"><span>Component events · latest 100</span><awc-button id="clear-events" variant="text" size="xs">Clear</awc-button></div>${state.events.length ? `<div class="event-log">${state.events.map(event => `<div class="event-row"><time>${event.time}</time><div><code>${escape(event.name)}</code><small class="event-origin">${escape(event.origin || 'Web reference')}</small></div><pre>${escape(JSON.stringify(event.detail))}</pre></div>`).join('')}</div>` : '<p class="empty-state">Interact with the Web preview to see emitted events.</p>'}`;
  $('#clear-events').addEventListener('mdClick', () => { state.events = []; text('#event-count', '0'); renderEvents(); });
}
void init();
