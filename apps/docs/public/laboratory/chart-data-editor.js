// Separate descriptor controls; retained previews use the compatible data/labels API.
export const CHART_DATA_TAGS = Object.freeze(['awc-pie-chart', 'awc-sparkline']);
export const PIE_SLICE_FIELDS = Object.freeze([
  { name: 'label', key: 'label', kind: 'text', required: true },
  { name: 'value', key: 'value', kind: 'number', required: true },
  { name: 'color', key: 'color', kind: 'text' },
  { name: 'sliceId', key: 'id', kind: 'text' },
  { name: 'selected', key: 'selected', kind: 'boolean' },
  { name: 'sliceHidden', key: 'hidden', kind: 'boolean' },
  { name: 'radius', key: 'radius', kind: 'number' },
]);
const fields = new Map(PIE_SLICE_FIELDS.map(field => [field.name, field]));
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const pathText = path => path.map(index => index + 1).join('.');
const pathKey = path => path.join('-');
const pointLabelKinds = new WeakMap();
const labelKind = label => label === undefined ? 'default' : typeof label === 'number' ? 'number' : typeof label === 'string' ? 'text' : 'preserved';
function rememberLabelKinds(props) {
  let kinds = pointLabelKinds.get(props);
  if (!kinds) {
    kinds = new Map((props.data || []).map((_, index) => [index, labelKind(props.labels?.[index])]));
    pointLabelKinds.set(props, kinds);
  }
  return kinds;
}
function parsePath(raw) {
  if (raw === '') return [];
  if (!/^\d+(?:-\d+)*$/.test(raw)) throw new Error('Choose an existing data item.');
  return raw.split('-').map(Number);
}
function number(raw) {
  const text = String(raw ?? '').trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) || !Number.isFinite(Number(text))) throw new Error('Enter a finite number.');
  return Number(text);
}
export function parsePieSliceField(name, raw) {
  const field = fields.get(name);
  if (!field) throw new Error('Unknown slice property.');
  const text = String(raw ?? '');
  if (field.kind === 'text') return text;
  if (!text.trim() && !field.required) return undefined;
  if (field.kind === 'number') return number(text);
  if (text === 'true') return true;
  if (text === 'false') return false;
  throw new Error('Choose Default, On or Off.');
}
function editPieList(data, parentPath, edit) {
  const list = Array.isArray(data) ? data : [];
  if (!parentPath.length) return edit(list);
  const [index, ...rest] = parentPath;
  if (!Number.isInteger(index) || index < 0 || !record(list[index])) throw new Error('Choose an existing slice.');
  return list.map((item, i) => i === index ? {...item, children: editPieList(item.children, rest, edit)} : item);
}
export function updatePieSlice(data, path, name, value) {
  const field = fields.get(name), index = path.at(-1);
  if (!field || !path.length) throw new Error('Choose an existing slice property.');
  return editPieList(data, path.slice(0, -1), list => {
    if (!record(list[index])) throw new Error('Choose an existing slice.');
    const item = {...list[index]};
    if (value === undefined) delete item[field.key]; else item[field.key] = value;
    return list.map((original, i) => i === index ? item : original);
  });
}
function changedList(list, action, index, create) {
  const next = [...list];
  if (action === 'add') { next.push(create(next.length)); return next; }
  if (!Number.isInteger(index) || index < 0 || index >= next.length) throw new Error('Choose an existing data item.');
  if (action === 'remove') next.splice(index, 1);
  else if (action === 'up' || action === 'down') {
    const target = index + (action === 'up' ? -1 : 1);
    if (target >= 0 && target < next.length) [next[index], next[target]] = [next[target], next[index]];
  } else throw new Error('Unknown data action.');
  return next;
}
export function changePieSlices(data, parentPath, action, index) {
  return editPieList(data, parentPath, list => changedList(list, action, index, i => ({label: `Slice ${i + 1}`, value: 1})));
}
export function updateSparklinePoint(props, index, name, raw, kinds) {
  const data = Array.isArray(props.data) ? props.data : [];
  if (!Number.isInteger(index) || index < 0 || index >= data.length) throw new Error('Choose an existing point.');
  if (name === 'value') return {data: data.map((value, i) => i === index ? (String(raw).trim() ? number(raw) : null) : value)};
  const labels = Array.isArray(props.labels) ? Array.from(props.labels) : [];
  // Fill missing entries with their index: labels must never shift relative to values.
  for (let i = 0; i < data.length; i++) if (labels[i] === undefined) labels[i] = i;
  if (name === 'labelKind') {
    if (raw === 'default') labels[index] = index;
    else if (raw === 'text') labels[index] = typeof labels[index] === 'string' ? labels[index] : '';
    else if (raw === 'number') labels[index] = typeof labels[index] === 'number' ? labels[index] : index;
    else throw new Error('Choose Default, Text or Number.');
  } else if (name === 'label') labels[index] = typeof labels[index] === 'number' ? number(raw) : String(raw ?? '');
  else throw new Error('Unknown point property.');
  const allDefault = labels.length <= data.length && data.every((_, i) =>
    (i === index && name === 'labelKind' ? raw : kinds?.get(i) ?? labelKind(props.labels?.[i])) === 'default');
  return {labels: allDefault ? undefined : labels};
}
export function changeSparklinePoints(props, action, index, kinds) {
  const values = Array.isArray(props.data) ? props.data : [];
  const labels = Array.isArray(props.labels) ? props.labels : undefined;
  const points = values.map((value, i) => ({value, ...(labels && labels[i] !== undefined && (kinds?.get(i) ?? labelKind(labels[i])) !== 'default' ? {label: labels[i]} : {})}));
  const next = changedList(points, action, index, () => ({value: 0}));
  const patch = {data: next.map(point => point.value)};
  if (labels) {
    const remaining = labels.slice(values.length);
    const aligned = [...next.map((point, i) => Object.hasOwn(point, 'label') ? point.label : i), ...remaining];
    patch.labels = labels.length === 0 ? [] : !remaining.length && next.every(point => !Object.hasOwn(point, 'label')) ? undefined : aligned;
  }
  return patch;
}
function actions(kind, path, index, count) {
  const label = `${kind} ${pathText(path)}`, key = pathKey(path);
  return `<div class="chart-series-actions">${[['up','↑'],['down','↓'],['remove','Remove']].map(([action,text]) => `<awc-button variant="text" size="xs" data-chart-data-action="${action}" data-chart-data-path="${key}" aria-label="${action === 'remove' ? 'Remove' : 'Move'} ${label.toLowerCase()}${action === 'remove' ? '' : ` ${action}`}" ${action === 'up' && index === 0 || action === 'down' && index === count - 1 ? 'disabled' : ''}>${text}</awc-button>`).join('')}</div>`;
}
function fieldControl(spec, value, path, kind) {
  const id = `prop-chart-data-${pathKey(path)}-${spec.name}`;
  const label = `${kind} ${pathText(path)} ${spec.name}`;
  const attrs = `id="${id}" data-chart-data-field="${spec.name}" data-chart-data-path="${pathKey(path)}" aria-label="${escape(label)}" aria-describedby="${id}-error"`;
  let control;
  if (spec.kind === 'boolean') control = `<awc-select ${attrs} variant="outlined" density="-3" value="${escape(value === undefined || value === null ? '' : String(value))}"><awc-select-option value="">Default</awc-select-option><awc-select-option value="true">On</awc-select-option><awc-select-option value="false">Off</awc-select-option></awc-select>`;
  else control = `<awc-text-field ${attrs} variant="outlined" density="-3" type="${spec.kind === 'number' ? 'number' : 'text'}" value="${escape(value)}" placeholder="${kind === 'Point' && spec.name === 'value' ? 'Gap (null)' : 'Default'}"></awc-text-field>`;
  return `<div class="chart-series-field"><div class="prop-heading"><label class="prop-label" for="${id}"><code>${spec.name}</code></label>${!spec.required && spec.kind === 'text' ? `<awc-button variant="text" size="xs" data-chart-data-unset="${spec.name}" data-chart-data-path="${pathKey(path)}" aria-label="Unset ${escape(label)}">Unset</awc-button>` : ''}</div>${control}<span class="prop-error" role="status" id="${id}-error" hidden></span></div>`;
}
function pieCards(data, path = []) {
  const list = Array.isArray(data) ? data : [];
  return list.map((item, index) => {
    const at = [...path, index], label = `Slice ${pathText(at)}`;
    return `<section class="chart-series-card" aria-label="${label}"><header><h4>${label}</h4>${actions('Slice', at, index, list.length)}</header>${record(item) ? PIE_SLICE_FIELDS.slice(0,3).map(spec => fieldControl(spec,item[spec.key],at,'Slice')).join('') + `<details data-chart-data-details="fields-${pathKey(at)}"><summary>More slice properties</summary>${PIE_SLICE_FIELDS.slice(3).map(spec=>fieldControl(spec,item[spec.key],at,'Slice')).join('')}</details><details data-chart-data-details="children-${pathKey(at)}"><summary>childSlices · ${Array.isArray(item.children) ? item.children.length : 0}</summary><p class="prop-note">Nested slices divide this slice into another ring.</p>${pieCards(item.children,at)}<awc-button variant="tonal" size="xs" data-chart-data-action="add" data-chart-data-path="${pathKey(at)}" aria-label="Add child slice to ${label.toLowerCase()}">Add child slice</awc-button></details>` : '<p class="prop-note">This entry is not a slice object. Remove it to add a new slice.</p>'}</section>`;
  }).join('');
}
function pointCards(props) {
  const list = Array.isArray(props.data) ? props.data : [];
  return list.map((value,index) => {
    const label = props.labels?.[index];
    const kind = rememberLabelKinds(props).get(index) ?? labelKind(label);
    const id = `prop-chart-data-${index}-labelKind`;
    return `<section class="chart-series-card" aria-label="Point ${index+1}"><header><h4>Point ${index+1}</h4>${actions('Point',[index],index,list.length)}</header>${fieldControl({name:'value',kind:'number',required:true},value,[index],'Point')}<p class="prop-note">Leave value blank for a gap (null). Zero is a plotted value.</p><div class="chart-series-field"><label class="prop-label" for="${id}"><code>label</code></label><awc-select id="${id}" variant="outlined" density="-3" data-chart-data-field="labelKind" data-chart-data-path="${index}" aria-label="Point ${index+1} label type" value="${kind}"><awc-select-option value="default">Default (index)</awc-select-option><awc-select-option value="text">Text</awc-select-option><awc-select-option value="number">Number</awc-select-option>${kind === 'preserved' ? '<awc-select-option value="preserved" disabled>Preserved value</awc-select-option>' : ''}</awc-select><span class="prop-error" role="status" id="${id}-error" hidden></span></div>${['text','number'].includes(kind) ? fieldControl({name:'label',kind,required:true},label,[index],'Point') : ''}</section>`;
  }).join('');
}
export function renderChartDataEditor(tag, props) {
  if (!CHART_DATA_TAGS.includes(tag)) return '';
  const pie = tag === 'awc-pie-chart', name = pie ? 'Slices' : 'Points';
  const data = Array.isArray(props.data) ? props.data : [];
  return `<section class="prop-control chart-data-editor" data-search="data labels value label color selected radius sliceid id slicehidden hidden childslices children slices points gaps" aria-label="Chart ${name.toLowerCase()}"><div class="chart-series-toolbar"><strong>${name}<span class="chart-series-count">${data.length}</span></strong><awc-button variant="tonal" size="xs" data-chart-data-action="add" data-chart-data-path="" aria-label="Add ${pie ? 'slice' : 'point'}">Add ${pie ? 'slice' : 'point'}</awc-button></div><p class="prop-note">Configure each ${pie ? 'slice' : 'point'} separately. Changes update the chart and usage code.</p>${pie ? pieCards(data) : pointCards(props)}${!data.length ? `<p class="prop-note chart-series-empty">No ${name.toLowerCase()} yet.</p>` : ''}${!pie && Array.isArray(props.labels) && props.labels.length > data.length ? '<p class="prop-note">Additional labels beyond the current points are preserved in the labels property.</p>' : ''}</section>`;
}
export function bindChartDataEditor(root, {tag,getProps,onChange,onStructureChange,searchInput}) {
  if (!CHART_DATA_TAGS.includes(tag)) return () => {};
  const pie = tag === 'awc-pie-chart';
  root.querySelectorAll('[data-chart-data-field]').forEach(input => input.addEventListener(input.tagName === 'AWC-SELECT' ? 'mdChange' : 'mdInput', event => {
    if (event.target !== input) return;
    const error = root.querySelector(`#${input.id}-error`);
    try {
      if (input.shadowRoot?.querySelector('input')?.validity.badInput) throw new Error('Enter a finite number.');
      const path = parsePath(input.dataset.chartDataPath), name = input.dataset.chartDataField;
      onChange(pie ? {data:updatePieSlice(getProps().data,path,name,parsePieSliceField(name,input.value))} : updateSparklinePoint(getProps(),path[0],name,input.value,rememberLabelKinds(getProps())));
      input.removeAttribute('aria-invalid'); error.hidden = true;
      if (name === 'labelKind') {
        const kinds = rememberLabelKinds(getProps()); kinds.set(path[0],input.value); pointLabelKinds.set(getProps(),kinds);
        onStructureChange();
      }
    } catch (issue) { input.setAttribute('aria-invalid','true'); error.textContent = issue.message; error.hidden = false; }
  }));
  root.querySelectorAll('[data-chart-data-unset]').forEach(button => button.addEventListener('click', () => {
    const path = parsePath(button.dataset.chartDataPath), name = button.dataset.chartDataUnset;
    onChange({data:updatePieSlice(getProps().data,path,name,undefined)});
    const input = root.querySelector(`#prop-chart-data-${pathKey(path)}-${name}`);
    input.value = ''; input.removeAttribute('aria-invalid'); root.querySelector(`#${input.id}-error`).hidden = true;
  }));
  root.querySelectorAll('[data-chart-data-action]').forEach(button => button.addEventListener('click', () => {
    if (button.disabled) return;
    const path = parsePath(button.dataset.chartDataPath), action = button.dataset.chartDataAction;
    const current = getProps();
    const kinds = !pie && rememberLabelKinds(current);
    const nextKinds = kinds && changedList((current.data || []).map((_,i)=>kinds.get(i)), action, path[0], ()=>'default');
    onChange(pie ? {data:changePieSlices(getProps().data,action === 'add' ? path : path.slice(0,-1),action,path.at(-1))} : changeSparklinePoints(getProps(),action,path[0],kinds));
    if (nextKinds) pointLabelKinds.set(getProps(),new Map(nextKinds.map((value,i)=>[i,value]).filter(([,value])=>value !== undefined)));
    onStructureChange();
  }));
  const search = () => {
    const query = String(searchInput?.value || '').trim().toLowerCase();
    if (query && /child|hidden|sliceid|radius|selected/.test(query)) root.querySelectorAll('[data-chart-data-details]').forEach(details => {details.open=true;});
  };
  searchInput?.addEventListener('mdInput',search); search();
  return () => searchInput?.removeEventListener('mdInput',search);
}
