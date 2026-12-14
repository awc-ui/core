const overlayTags = new Set(['awc-snackbar', 'awc-tooltip', 'awc-dialog', 'awc-bottom-sheet', 'awc-side-sheet']);

/** Persist committed overlay state when the preview is recreated on another platform. */
export function setOverlayOpen(state, open) {
  const tag = state.selected?.tag;
  if (!overlayTags.has(tag) || state.nativeScenario || typeof open !== 'boolean') return false;
  const changed = state.props?.open !== open;
  state.props ||= {};
  state.props.open = open;
  if (state.editedTag !== tag) state.editedProps = {};
  state.editedTag = tag;
  state.editedProps ||= {};
  state.editedProps.open = open;
  return changed;
}

/** Only lifecycle events from the current native component commit its open state. */
export function updateOverlayState(state, events) {
  if (!['ios', 'android'].includes(state.platform)) return false;
  const tag = state.selected?.tag;
  // Swift retains the example node's ID; Android's live host wraps the root
  // callback with its preview ID. Neither transport rewrites these to component.
  const rootIDs = new Set(['component', state.platform === 'ios' ? `example-${tag}` : `${tag}-preview`]);
  let open;
  for (const event of events) {
    if (event.tag !== tag || !rootIDs.has(event.nodeID)) continue;
    // Android's wrapper may also label a descendant callback with the preview
    // ID. The actual propagation origin must still be the selected root.
    if (Array.isArray(event.propagationPath) && event.propagationPath.length && !rootIDs.has(event.propagationPath[0])) continue;
    if (event.name === 'mdOpen') open = true;
    else if (event.name === 'mdClose') open = false;
  }
  return setOverlayOpen(state, open);
}
