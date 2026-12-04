// The same v1 key is installed by the Stencil build that owns the host.
const INTERACTION_MOTION = Symbol.for('@awc-ui/core/interaction-motion/v1');

function operationsFor(host) {
  const operations = Object.getOwnPropertyDescriptor(host, INTERACTION_MOTION)?.value;
  if (typeof operations?.run === 'function') return operations;
}

export function applyWithoutInteractionMotion(host, apply) {
  return operationsFor(host)?.run(host, apply) ?? false;
}

export function restoreInteractionMarkers(host) {
  return operationsFor(host)?.run(host, null) ?? false;
}
