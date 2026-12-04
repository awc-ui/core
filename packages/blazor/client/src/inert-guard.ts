// The appearance and Library entry points are bundled separately.
const guardKey = Symbol.for("awc.blazor.inert-guard.v1");
const inertAttribute = "inert";
const guardValue = inertAttribute;

interface GuardState {
  count: number;
  ownsAttribute: boolean;
}

type GuardedHost = HTMLElement & { [guardKey]?: GuardState };

function writeInert(host: HTMLElement, value: string | null): void {
  if (value === null) {
    host.removeAttribute(inertAttribute);
    if (host.inert) host.inert = false;
  } else {
    host.setAttribute(inertAttribute, value);
    if (!host.inert) host.inert = true;
  }
}

/** Holds a temporary reason for inertness. Release is idempotent. */
export function acquireInertGuard(host: GuardedHost, adoptStartup = false): () => void {
  const state = host[guardKey] ??= { count: 0, ownsAttribute: adoptStartup };
  state.count++;
  if (adoptStartup) {
    state.ownsAttribute = true;
    writeInert(host, guardValue);
  }
  if (!host.inert && !host.hasAttribute(inertAttribute)) {
    state.ownsAttribute = true;
    writeInert(host, guardValue);
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--state.count !== 0) return;
    delete host[guardKey];
    // A native inert=true write sets the empty string. A different reflected
    // value lets a direct external write take over from this temporary guard.
    if (state.ownsAttribute && host.getAttribute(inertAttribute) === guardValue) writeInert(host, null);
  };
}

/** The consumer attribute as seen by the metadata ownership reconciler. */
export function readConsumerInert(host: GuardedHost): string | null {
  const value = host.getAttribute(inertAttribute);
  return host[guardKey]?.ownsAttribute && value === guardValue ? null : value;
}

export function writeConsumerInert(host: GuardedHost, value: string | null): void {
  const state = host[guardKey];
  if (state) state.ownsAttribute = value === null;
  const effective = state && value === null ? guardValue : value;
  if (host.getAttribute(inertAttribute) !== effective) writeInert(host, effective);
}
