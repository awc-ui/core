const string = value => typeof value === 'string';
const boolean = value => typeof value === 'boolean';
const strings = value => Array.isArray(value) && value.every(string);
const fields = {
  'awc-checkbox': { checked: boolean, indeterminate: boolean },
  'awc-radio': { checked: boolean },
  'awc-switch': { selected: boolean },
  'awc-chip': { selected: boolean },
  'awc-select-option': { selected: boolean },
  'awc-select': { value: string, open: boolean },
  'awc-multi-select': { value: strings, open: boolean },
  'awc-autocomplete': { value: value => string(value) || strings(value), inputValue: string, open: boolean },
  'awc-transfer-list': { value: strings },
  'awc-text-field': { value: string },
  'awc-number-field': { value: value => value === null || Number.isFinite(value) },
  'awc-otp-field': { value: string },
  'awc-search': { value: string, open: boolean },
  'awc-color-picker': { value: string, open: boolean },
  'awc-date-picker': { value: string, open: boolean },
  'awc-time-picker': { value: string, open: boolean },
  'awc-rating': { value: Number.isFinite },
  'awc-slider': { value: Number.isFinite, valueStart: Number.isFinite, valueEnd: Number.isFinite },
};
export const supportsInputState = tag => Object.hasOwn(fields, tag);
const equal = (a, b) => Array.isArray(a) && Array.isArray(b)
  ? a.length === b.length && a.every((value, i) => value === b[i]) : Object.is(a, b);
const copy = value => Array.isArray(value) ? [...value] : value;

/** Persist public control state, without changing unrelated authored props. */
export function setInputState(state, values) {
  const tag = state.selected?.tag;
  if (!supportsInputState(tag) || state.nativeScenario) return [];
  const entries = Object.entries(fields[tag]).filter(([name, valid]) => valid(values?.[name]));
  if (!entries.length) return [];
  state.props ||= {};
  if (state.editedTag !== tag) state.editedProps = {};
  state.editedTag = tag;
  state.editedProps ||= {};
  const changed = [];
  for (const [name] of entries) {
    if (!equal(state.props[name], values[name])) changed.push(name);
    state.props[name] = copy(values[name]);
    state.editedProps[name] = copy(values[name]);
  }
  return changed;
}

/** Input notifications are not interchangeable with committed selections or picker drafts. */
export function updateInputState(state, events) {
  const tag = state.selected?.tag;
  if (!['ios', 'android'].includes(state.platform) || !supportsInputState(tag) || state.nativeScenario) return [];
  const roots = new Set(['component', `example-${tag}`, `${tag}-preview`]);
  const values = {};
  for (const event of events) {
    if (event.tag !== tag || !roots.has(event.nodeID)) continue;
    if (event.propagationPath?.length && !roots.has(event.propagationPath[0])) continue;
    const { name, detail } = event;
    if (fields[tag].open) {
      if (name === 'mdOpen') values.open = true;
      if (name === 'mdClose') values.open = false;
      if (tag === 'awc-color-picker' && name === 'mdOpenChange') values.open = detail?.open;
    }
    if (tag === 'awc-checkbox' && name === 'mdChange') Object.assign(values, { checked: detail?.checked, indeterminate: detail?.indeterminate });
    if (tag === 'awc-radio' && name === 'mdChange') values.checked = detail?.checked;
    if (tag === 'awc-switch' && name === 'mdChange') values.selected = detail?.selected;
    if (tag === 'awc-chip' && name === 'mdSelect') values.selected = detail?.selected;
    if (['awc-select', 'awc-multi-select', 'awc-transfer-list', 'awc-autocomplete', 'awc-rating'].includes(tag) && name === 'mdChange') values.value = detail;
    if (tag === 'awc-autocomplete' && name === 'mdInput') values.inputValue = detail;
    if (['awc-text-field', 'awc-otp-field'].includes(tag) && ['mdInput', 'mdChange'].includes(name)) values.value = detail;
    if (['awc-number-field', 'awc-search', 'awc-color-picker'].includes(tag) && ['mdInput', 'mdChange'].includes(name)) values.value = detail?.value;
    if (['awc-date-picker', 'awc-time-picker'].includes(tag) && name === 'mdChange') values.value = detail?.value;
    if (tag === 'awc-slider' && !state.props?.controlled && ['mdInput', 'mdChange'].includes(name)) {
      Object.assign(values, { value: detail?.value, valueStart: detail?.valueStart, valueEnd: detail?.valueEnd });
    }
  }
  return setInputState(state, values);
}
