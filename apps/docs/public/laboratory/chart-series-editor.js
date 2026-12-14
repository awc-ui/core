// One control per public awc-chart-series prop. The editor adapts these fields to
// the published series[] API so the same state works with npm 1.1.0 and native.
export const CHART_SERIES_TAGS = Object.freeze(['awc-area-chart', 'awc-bar-chart', 'awc-line-chart']);
const field = (name, kind, note = '', extra = {}) => Object.freeze({ name, key: name, kind, note, ...extra });
export const CHART_SERIES_FIELDS = Object.freeze([
  field('label', 'text', 'Name in the legend and tooltip.'),
  field('data', 'array', 'An array of values. Use null for gaps; Line Chart also accepts x/y points.', { required: true }),
  field('color', 'text', 'Theme role, such as primary or tertiary, or a CSS color.'),
  field('seriesHidden', 'boolean', 'Hide this series while keeping it in the legend.', { key: 'hidden' }),
  field('seriesId', 'text', 'Series identifier included in chart events.', { key: 'id' }),
  field('stroke', 'boolean', 'Draw the series line. Applies to Line and Area.'),
  field('fill', 'boolean', 'Fill this series. Applies to Area.'),
  field('range', 'array', 'Area range data. When set, this replaces the data values for this band.'),
  field('stack', 'text', 'Stack group for this series; the chart stack prop chooses the strategy.'),
  field('curve', 'choice', 'Per-series curve for Line and Area.', { choices: ['linear', 'smooth', 'monotone', 'step', 'step-before', 'step-middle'] }),
  field('dash', 'choice', 'Line stroke style.', { choices: ['solid', 'dashed', 'dotted'] }),
  field('connectNulls', 'boolean', 'Bridge gaps for this series. Applies to Line and Area.'),
  field('showMarks', 'boolean', 'Show data-point markers for this series.'),
  field('symbol', 'text', 'Marker shape, emoji or short text.'),
  field('pointSymbols', 'object', 'Marker overrides keyed by data index.'),
  field('pointColors', 'object', 'Bar colors keyed by data index.'),
  field('pointWidths', 'object', 'Bar width weights keyed by data index.'),
  field('overlay', 'boolean', 'Center this Bar series over its category instead of placing it beside others.'),
  field('widthRatio', 'number', 'Width of an overlay bar relative to its category.'),
  field('yAxisIndex', 'number', 'Index of the y axis used by this series.'),
  field('dashAfter', 'number', 'Draw a dotted forecast after this data index.'),
  field('hollow', 'boolean', 'Use ring markers.'),
  field('lineWidth', 'number', 'Per-series stroke width for Line and Area.'),
  field('markSize', 'number', 'Per-series marker radius.'),
]);
const byName = new Map(CHART_SERIES_FIELDS.map(item => [item.name, item]));
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = value => typeof value === 'number' ? Number.isFinite(value) : Array.isArray(value) ? value.every(finite) : record(value) ? Object.values(value).every(finite) : true;

export function parseChartSeriesField(name, raw) {
  const spec = byName.get(name);
  if (!spec) throw new Error('Unknown series property.');
  const text = String(raw ?? ''), value = text.trim();
  if (spec.kind === 'text') return text;
  if (!value && !spec.required) return undefined;
  if (spec.kind === 'boolean') {
    if (value === 'true') return true;
    if (value === 'false') return false;
    throw new Error('Choose Default, On or Off.');
  }
  if (spec.kind === 'choice') {
    if (spec.choices.includes(value)) return value;
    throw new Error('Choose one of the listed values.');
  }
  if (spec.kind === 'number') {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value))) throw new Error('Enter a finite number.');
    return Number(value);
  }
  let parsed;
  try { parsed = JSON.parse(value); } catch { throw new Error(spec.kind === 'array' ? 'Enter an array, for example [18, 28, null, 42].' : 'Enter an object keyed by data index.'); }
  if (spec.kind === 'array' ? !Array.isArray(parsed) : !record(parsed)) throw new Error(`Enter a JSON ${spec.kind === 'array' ? 'array' : 'object'}.`);
  if (!finite(parsed)) throw new Error('All numbers must be finite.');
  return parsed;
}

export function updateChartSeriesField(series, index, name, value) {
  const spec = byName.get(name);
  if (!spec || !Array.isArray(series) || !Number.isInteger(index) || !record(series[index])) throw new Error('Choose an existing series property.');
  const next = { ...series[index] };
  if (value === undefined) delete next[spec.key]; else next[spec.key] = value;
  return series.map((item, i) => i === index ? next : item);
}

export function changeChartSeries(series, action, index) {
  const next = Array.isArray(series) ? [...series] : [];
  if (action === 'add') { next.push({ label: `Series ${next.length + 1}`, data: [] }); return next; }
  if (!Number.isInteger(index) || index < 0 || index >= next.length) throw new Error('Choose an existing series.');
  if (action === 'remove') next.splice(index, 1);
  else if (action === 'up' || action === 'down') {
    const target = index + (action === 'up' ? -1 : 1);
    if (target >= 0 && target < next.length) [next[index], next[target]] = [next[target], next[index]];
  } else throw new Error('Unknown series action.');
  return next;
}

function renderField(spec, value, index) {
  const id = `prop-series-${index}-${spec.name}`;
  const attrs = `id="${id}" data-series-field="${spec.name}" data-series-index="${index}" aria-label="Series ${index + 1} ${spec.name}" aria-describedby="${id}-note ${id}-error"`;
  let control;
  if (spec.kind === 'choice' || spec.kind === 'boolean') {
    const choices = spec.kind === 'boolean' ? [['true', 'On'], ['false', 'Off']] : spec.choices.map(item => [item, item]);
    control = `<awc-select ${attrs} variant="outlined" density="-3" value="${escape(value === undefined ? '' : String(value))}"><awc-select-option value="">Default</awc-select-option>${choices.map(([key, label]) => `<awc-select-option value="${key}">${label}</awc-select-option>`).join('')}</awc-select>`;
  } else {
    const structured = ['array', 'object'].includes(spec.kind);
    const shown = value === undefined ? '' : structured ? JSON.stringify(value, null, 2) : value;
    control = `<awc-text-field ${attrs} variant="outlined" density="-3" ${structured ? 'multiline="fixed" rows="3"' : `type="${spec.kind === 'number' ? 'number' : 'text'}"`} value="${escape(shown)}" placeholder="${structured ? spec.kind === 'array' ? '[18, 28, 42]' : '{&quot;0&quot;: &quot;primary&quot;}' : 'Default'}"></awc-text-field>`;
  }
  return `<div class="chart-series-field"><div class="prop-heading"><label class="prop-label" for="${id}"><code>${spec.name}</code></label>${!spec.required && spec.kind === 'text' ? `<awc-button variant="text" size="xs" data-series-unset="${spec.name}" data-series-index="${index}" aria-label="Unset Series ${index + 1} ${spec.name}">Unset</awc-button>` : ''}</div>${control}<p class="prop-note" id="${id}-note">${escape(spec.note)}</p><span class="prop-error" role="status" id="${id}-error" hidden></span></div>`;
}

export function renderChartSeriesEditor(tag, series) {
  if (!CHART_SERIES_TAGS.includes(tag)) return '';
  const list = Array.isArray(series) ? series : [];
  const search = `series ${CHART_SERIES_FIELDS.map(item => `${item.name} ${item.key} ${item.note}`).join(' ')}`.toLowerCase();
  return `<section class="prop-control chart-series-editor" data-search="${escape(search)}" aria-label="Chart series"><div class="chart-series-toolbar"><strong>Series <span class="chart-series-count">${list.length}</span></strong><awc-button variant="tonal" size="xs" data-series-action="add">Add series</awc-button></div><p class="prop-note">Configure each series separately. Changes update the chart and usage code.</p>${list.length ? list.map((item, index) => `<section class="chart-series-card" aria-label="Series ${index + 1}"><header><h4>Series ${index + 1}</h4><div class="chart-series-actions"><awc-button variant="text" size="xs" data-series-action="up" data-series-index="${index}" aria-label="Move series ${index + 1} up" ${index === 0 ? 'disabled' : ''}>↑</awc-button><awc-button variant="text" size="xs" data-series-action="down" data-series-index="${index}" aria-label="Move series ${index + 1} down" ${index === list.length - 1 ? 'disabled' : ''}>↓</awc-button><awc-button variant="text" size="xs" data-series-action="remove" data-series-index="${index}" aria-label="Remove series ${index + 1}">Remove</awc-button></div></header>${record(item) ? CHART_SERIES_FIELDS.slice(0, 4).map(spec => renderField(spec, item[spec.key], index)).join('') + `<details data-series-details="${index}"><summary>More series properties</summary>${CHART_SERIES_FIELDS.slice(4).map(spec => renderField(spec, item[spec.key], index)).join('')}</details>` : '<p class="prop-note">This entry is not a series object. Remove it to add a new series.</p>'}</section>`).join('') : '<p class="prop-note chart-series-empty">No series yet. Add a series to start plotting data.</p>'}</section>`;
}

export function bindChartSeriesEditor(root, { getSeries, onChange, onStructureChange, searchInput }) {
  const update = (input, value) => onChange(updateChartSeriesField(getSeries(), Number(input.dataset.seriesIndex), input.dataset.seriesField || input.dataset.seriesUnset, value));
  root.querySelectorAll('[data-series-field]').forEach(input => input.addEventListener(input.tagName === 'AWC-SELECT' ? 'mdChange' : 'mdInput', event => {
    if (event.target !== input) return;
    const error = root.querySelector(`#${input.id}-error`);
    try {
      if (input.shadowRoot?.querySelector('input')?.validity.badInput) throw new Error('Enter a finite number.');
      const value = parseChartSeriesField(input.dataset.seriesField, input.value);
      update(input, value); input.removeAttribute('aria-invalid'); error.hidden = true;
    } catch (issue) { input.setAttribute('aria-invalid', 'true'); error.textContent = issue.message; error.hidden = false; }
  }));
  root.querySelectorAll('[data-series-unset]').forEach(button => button.addEventListener('click', () => {
    update(button, undefined);
    const input = root.querySelector(`#prop-series-${button.dataset.seriesIndex}-${button.dataset.seriesUnset}`);
    input.value = ''; input.removeAttribute('aria-invalid'); root.querySelector(`#${input.id}-error`).hidden = true;
  }));
  root.querySelectorAll('[data-series-action]').forEach(button => button.addEventListener('click', () => {
    if (button.disabled) return;
    onChange(changeChartSeries(getSeries(), button.dataset.seriesAction, Number(button.dataset.seriesIndex)));
    onStructureChange();
  }));
  const search = () => {
    const query = String(searchInput?.value || '').trim().toLowerCase();
    if (query && CHART_SERIES_FIELDS.slice(4).some(spec => `${spec.name} ${spec.key} ${spec.note}`.toLowerCase().includes(query))) root.querySelectorAll('[data-series-details]').forEach(details => { details.open = true; });
  };
  searchInput?.addEventListener('mdInput', search); search();
  return () => searchInput?.removeEventListener('mdInput', search);
}
