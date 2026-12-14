const fieldsByTag = { 'awc-accordion-item': ['expanded'], 'awc-list-item': ['selected', 'expanded'] };
const rootIDs = (tag, platform) => new Set(['component', platform === 'ios' ? `example-${tag}` : `${tag}-preview`]);

/** Persist actual leaf state; parent List/Accordion state is not a fabricated public property. */
export function setContainmentState(state, values) {
  const tag = state.selected?.tag, fields = fieldsByTag[tag];
  if (!fields || state.nativeScenario) return [];
  const entries = fields.filter(name => typeof values?.[name] === 'boolean').map(name => [name, values[name]]);
  if (!entries.length) return [];
  state.props ||= {};
  if (state.editedTag !== tag) state.editedProps = {};
  state.editedTag = tag;
  state.editedProps ||= {};
  const changed = [];
  for (const [name, value] of entries) {
    if (state.props[name] !== value) changed.push(name);
    state.props[name] = value;
    state.editedProps[name] = value;
  }
  return changed;
}

/** Use committed notifications, never mdItemClick's pre-selection payload. */
export function updateContainmentState(state, events) {
  if (!['ios', 'android'].includes(state.platform) || state.nativeScenario) return [];
  const tag = state.selected?.tag;
  if (!fieldsByTag[tag]) return [];
  const roots = rootIDs(tag, state.platform), values = {};
  for (const event of events) {
    // The Laboratory's List Item recipe has one fixed single-select parent.
    // Its committed selection also tells us when selecting a peer cleared this row.
    if (tag === 'awc-list-item' && event.tag === 'awc-list' && event.nodeID === 'demo-list-context' && event.name === 'mdSelect') {
      if (event.propagationPath?.length && event.propagationPath[0] !== 'demo-list-context') continue;
      if (roots.has(event.detail?.item) && typeof event.detail?.selected === 'boolean') values.selected = event.detail.selected;
      else if (['demo-list-item-1', 'demo-list-item-2'].includes(event.detail?.item) && event.detail?.selected === true) values.selected = false;
      continue;
    }
    if (event.tag !== tag || !roots.has(event.nodeID)) continue;
    if (event.propagationPath?.length && !roots.has(event.propagationPath[0])) continue;
    if (tag === 'awc-accordion-item' && event.name === 'mdItemToggle') values.expanded = event.detail?.expanded;
    if (tag === 'awc-list-item' && event.name === 'mdExpand' && (event.detail?.item === undefined || roots.has(event.detail.item))) values.expanded = event.detail?.expanded;
  }
  return setContainmentState(state, values);
}
