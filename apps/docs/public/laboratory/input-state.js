const string = value => typeof value === 'string';
const boolean = value => typeof value === 'boolean';
const strings = value => Array.isArray(value) && value.every(string);
const fields = {
  'md-checkbox': { checked: boolean, indeterminate: boolean },
  'md-radio': { checked: boolean },
  'md-switch': { selected: boolean },
  'md-chip': { selected: boolean },
  'md-select-option': { selected: boolean },
  'md-select': { value: string, open: boolean },
  'md-multi-select': { value: strings, open: boolean },
  'md-autocomplete': { value: value => string(value) || strings(value), inputValue: string, open: boolean },
  'md-transfer-list': { value: strings },
  'md-text-field': { value: string },
  'md-number-field': { value: value => value === null || Number.isFinite(value) },
  'md-otp-field': { value: string },
  'md-search': { value: string, open: boolean },
  'md-color-picker': { value: string, open: boolean },
  'md-date-picker': { value: string, open: boolean },
  'md-time-picker': { value: string, open: boolean },
  'md-rating': { value: Number.isFinite },
  'md-slider': { value: Number.isFinite, valueStart: Number.isFinite, valueEnd: Number.isFinite },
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
      if (tag === 'md-color-picker' && name === 'mdOpenChange') values.open = detail?.open;
    }
    if (tag === 'md-checkbox' && name === 'mdChange') Object.assign(values, { checked: detail?.checked, indeterminate: detail?.indeterminate });
    if (tag === 'md-radio' && name === 'mdChange') values.checked = detail?.checked;
    if (tag === 'md-switch' && name === 'mdChange') values.selected = detail?.selected;
    if (tag === 'md-chip' && name === 'mdSelect') values.selected = detail?.selected;
    if (['md-select', 'md-multi-select', 'md-transfer-list', 'md-autocomplete', 'md-rating'].includes(tag) && name === 'mdChange') values.value = detail;
    if (tag === 'md-autocomplete' && name === 'mdInput') values.inputValue = detail;
    if (['md-text-field', 'md-otp-field'].includes(tag) && ['mdInput', 'mdChange'].includes(name)) values.value = detail;
    if (['md-number-field', 'md-search', 'md-color-picker'].includes(tag) && ['mdInput', 'mdChange'].includes(name)) values.value = detail?.value;
    if (['md-date-picker', 'md-time-picker'].includes(tag) && name === 'mdChange') values.value = detail?.value;
    if (tag === 'md-slider' && !state.props?.controlled && ['mdInput', 'mdChange'].includes(name)) {
      Object.assign(values, { value: detail?.value, valueStart: detail?.valueStart, valueEnd: detail?.valueEnd });
    }
  }
  return setInputState(state, values);
}
