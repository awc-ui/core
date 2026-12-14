const fieldsByTag = {
  'awc-app-bar': { searchValue: value => typeof value === 'string' },
  'awc-menu': { open: value => typeof value === 'boolean' },
  'awc-navigation-bar': { activeIndex: Number.isInteger },
  'awc-navigation-rail': { activeIndex: Number.isInteger, variant: value => ['standard', 'expanded'].includes(value) },
  'awc-stepper': { active: Number.isInteger },
  'awc-tabs': { activeTabIndex: Number.isInteger },
};

/** Keep committed public state when a platform or style change recreates a preview. */
export function setNavigationState(state, values) {
  const tag = state.selected?.tag, fields = fieldsByTag[tag];
  if (!fields || state.nativeScenario) return [];
  const entries = Object.entries(fields).filter(([name, valid]) => valid(values?.[name]));
  if (!entries.length) return [];
  state.props ||= {};
  if (state.editedTag !== tag) state.editedProps = {};
  state.editedTag = tag;
  state.editedProps ||= {};
  const changed = [];
  for (const [name] of entries) {
    const value = values[name];
    if (state.props[name] !== value) changed.push(name);
    state.props[name] = value;
    state.editedProps[name] = value;
  }
  return changed;
}

/** Consume committed notifications from the selected root, never nested menus or pre-change events. */
export function updateNavigationState(state, events) {
  const tag = state.selected?.tag;
  if (!['ios', 'android'].includes(state.platform) || !fieldsByTag[tag] || state.nativeScenario) return [];
  const roots = new Set(['component', `example-${tag}`, `${tag}-preview`,
    ...(tag === 'awc-menu' ? ['demo-menu'] : []), ...(tag === 'awc-tabs' ? ['reference-tabs'] : [])]);
  const values = {};
  for (const event of events) {
    if (event.tag !== tag || !roots.has(event.nodeID)) continue;
    if (event.propagationPath?.length && !roots.has(event.propagationPath[0])) continue;
    if (tag === 'awc-app-bar' && event.name === 'mdSearchInput') values.searchValue = event.detail?.value;
    if (tag === 'awc-menu' && ['mdOpen', 'mdClose'].includes(event.name)) values.open = event.name === 'mdOpen';
    if (tag === 'awc-navigation-bar' && event.name === 'mdChange') values.activeIndex = event.detail?.index;
    // -1 means no enabled tab; preserve the requested index for later re-enabling.
    if (tag === 'awc-tabs' && event.name === 'mdTabChange' && event.detail?.index >= 0) values.activeTabIndex = event.detail.index;
    if (tag === 'awc-stepper' && event.name === 'mdStepChange') values.active = event.detail?.index;
    if (tag === 'awc-navigation-rail') {
      if (event.name === 'mdTabChange') values.activeIndex = event.detail?.index;
      if (event.name === 'mdExpand') values.variant = 'expanded';
      if (event.name === 'mdCollapse') values.variant = 'standard';
    }
  }
  return setNavigationState(state, values);
}
