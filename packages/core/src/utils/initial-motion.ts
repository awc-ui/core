import { Build, getElement } from '@stencil/core';

/** Private presentation marker. Never serialized by the server renderer. */
const READY = 'data-awc-motion-ready';
// This key is shared with the stateless package entry across Stencil builds.
const INTERACTION_MOTION = Symbol.for('@awc-ui/core/interaction-motion/v1');
type ComponentRef = object | HTMLElement;
interface MotionState {
  element: HTMLElement;
  loaded: boolean;
  rendered: boolean;
  ready: boolean;
  // Undefined is unprotected; null is the synchronous callback. An event
  // stack identifies the dispatch epoch during the subsequent paint fence.
  snapshotInput?: Event[] | null;
  frames: number;
  registry: MotionRegistry;
}
interface MotionRegistry {
  document: Document;
  pending: Set<MotionState>;
  cancel?: () => void;
  ready: Set<MotionState>;
  inputEvents: Event[];
  flushed?: boolean;
}
const states = new WeakMap<HTMLElement, MotionState>();
const registries = new WeakMap<Document, MotionRegistry>();
const interactionMotion = Object.freeze({
  run(element: HTMLElement, apply: (() => void) | null): boolean {
    const state = states.get(element);
    if (!state?.loaded || !element.isConnected) return false;

    if (apply === null) {
      if (!element.classList.contains('hydrated')) element.classList.add('hydrated');
      if (state.ready && !element.hasAttribute(READY)) element.setAttribute(READY, '');
    } else {
      const nested = state.snapshotInput === null;
      state.snapshotInput = null;
      try {
        suppressState(state, state.registry.inputEvents);
        apply();
      } finally {
        if (!nested) state.snapshotInput = state.registry.inputEvents;
      }
    }
    return true;
  },
});

function host(ref: ComponentRef): HTMLElement {
  return (ref as HTMLElement).nodeType === 1 ? ref as HTMLElement : getElement(ref);
}

function parent(element: Element): HTMLElement | null {
  return element.assignedSlot ?? element.parentElement ?? ((element.getRootNode() as ShadowRoot).host as HTMLElement | undefined) ?? null;
}

function hasPendingOwner(element: HTMLElement, minimumFrames: number | null = Infinity): boolean {
  for (let current = parent(element); current; current = parent(current)) {
    const owner = states.get(current);
    if (owner?.snapshotInput === null) return true;
    if (minimumFrames !== null && owner && !owner.ready && (!owner.loaded || owner.frames < minimumFrames)) return true;
  }
  return false;
}

/** A late-defined owner can adopt controls in light DOM, shadow DOM or slots. */
function quietDescendants(owner: MotionState, snapshotInput?: Event[]): void {
  // Without an armed control there is no enabled descendant to quiet.
  // Pending children already wait on their owner via the composed ancestry.
  if (!snapshotInput && !owner.registry.ready.size) return;
  // Set iteration visits newly discovered nodes once, including forwarded slots.
  const nodes = new Set<Element>([owner.element]);
  for (const node of nodes) {
    if (node !== owner.element) {
      const child = states.get(node as HTMLElement);
      if (child && (child.ready || snapshotInput)) quiet(child, snapshotInput);
      if (!snapshotInput && !owner.registry.ready.size) return;
    }
    for (const child of Array.from(node.children)) nodes.add(child);
    if (node.shadowRoot) for (const child of Array.from(node.shadowRoot.children)) nodes.add(child);
    if (node.localName === 'slot') {
      for (const child of (node as HTMLSlotElement).assignedElements?.() ?? []) nodes.add(child);
    }
  }
}

function schedule(registry: MotionRegistry): void {
  if (registry.cancel || !registry.pending.size) return;
  const view = registry.document.defaultView;
  if (!view) return;
  const useTimer = registry.document.hidden || !view.requestAnimationFrame;
  // A native frame can skip callbacks from a discarded iframe. Schedule with
  // the destination realm's resolver and let it deliver our Promise reaction.
  const PaintPromise = (view as Window & typeof globalThis).Promise ?? Promise;
  let handle!: number;
  const painted = new PaintPromise<number | void>(resolve => {
    handle = useTimer ? view.setTimeout(resolve, 16) : view.requestAnimationFrame(resolve);
  });
  const cancel = registry.cancel = (useTimer ? view.clearTimeout : view.cancelAnimationFrame).bind(view, handle);
  void painted.then(() => {
    if (registry.cancel !== cancel) return;
    registry.cancel = undefined;
    tick(registry);
  });
}

function arm(state: MotionState): void {
  state.ready = true;
  state.snapshotInput = undefined;
  state.registry.ready.add(state);
  state.registry.pending.delete(state);
  state.element.setAttribute(READY, '');
}

function tick(registry: MotionRegistry): void {
  for (const state of registry.pending) {
    if (!state.element.isConnected) {
      registry.pending.delete(state);
    } else if (state.loaded) {
      state.frames++;
    }
  }
  let needsFrame = false;
  for (const state of registry.pending) {
    if (!state.loaded) continue;
    if (state.frames >= 2 && !hasPendingOwner(state.element, 2)) arm(state);
    // A not-yet-loaded owner will schedule us when its lifecycle completes.
    else if (!needsFrame && state.element.isConnected && !hasPendingOwner(state.element, 0)) needsFrame = true;
  }
  if (needsFrame) schedule(registry);
}

function registryFor(document: Document): MotionRegistry {
  let registry = registries.get(document);
  if (registry) return registry;
  registry = {
    document, pending: new Set(), ready: new Set(),
    inputEvents: [],
  };
  registries.set(document, registry);
  // Capture precedes component handlers. A first genuine action must not lose
  // feedback merely because it arrived before the normal paint boundary.
  const onInput = (event: Event) => {
    if (!registry.pending.size) return;
    if (!activeInput(registry)) {
      const events: Event[] = [];
      registry.inputEvents = events;
      registry.flushed = false;
      // Native dispatch can checkpoint microtasks before later handlers.
      // Keep this epoch's stack until the task ends.
      setTimeout(() => { events.length = 0; }, 0);
    }
    registry.inputEvents.push(event);
    const path = event.composedPath();
    const target = path.find(node => states.has(node as HTMLElement)) as HTMLElement | undefined;
    if (target) activateInteractionMotion(target);
  };
  for (const type of ['pointerdown', 'keydown', 'click']) document.addEventListener(type, onInput, true);
  return registry;
}

function activeInput(registry?: MotionRegistry): Event | undefined {
  if (!registry) return;
  const { inputEvents } = registry;
  while (inputEvents.at(-1)?.eventPhase === 0) inputEvents.pop();
  return inputEvents.at(-1);
}

function quiet(state: MotionState, snapshotInput?: Event[]): void {
  if (snapshotInput && state.snapshotInput !== null) state.snapshotInput = snapshotInput;
  state.ready = false;
  state.registry.ready.delete(state);
  state.frames = 0;
  state.element.removeAttribute(READY);
  if (state.element.isConnected) state.registry.pending.add(state);
}

function register(element: HTMLElement): MotionState {
  let state = states.get(element);
  if (state) return state;
  state = {
    element, loaded: false, rendered: false, ready: false, frames: 0,
    registry: registryFor(element.ownerDocument),
  };
  states.set(element, state);
  Object.defineProperty(element, INTERACTION_MOTION, { value: interactionMotion });
  quiet(state);
  // A parent module can land after its independently imported children.
  quietDescendants(state);
  return state;
}

/** Called before initial property/slot/owner synchronization. */
export function beginInitialInteractionMotion(ref: ComponentRef): void {
  if (Build.isBrowser) register(host(ref));
}

function restartBaseline(state: MotionState): void {
  state.frames = 0;
  if (!state.ready && state.loaded && state.element.isConnected) {
    state.registry.pending.add(state);
    schedule(state.registry);
  }
}

/** Called after the component's complete componentDidLoad work. */
export function completeInitialInteractionMotion(ref: ComponentRef): void {
  if (!Build.isBrowser) return;
  const state = register(host(ref));
  state.loaded = true;
  restartBaseline(state);
  schedule(state.registry);
}

/** Initial reconciliation renders restart the baseline, never later renders. */
export function initialInteractionMotionRendered(ref: ComponentRef): void {
  if (!Build.isBrowser) return;
  const state = states.get(host(ref));
  if (state) {
    state.rendered = true;
    if (!state.ready) restartBaseline(state);
  }
}

/** Preserve readiness across moves; resume a disconnected initial render. */
export function reconnectInteractionMotion(ref: ComponentRef): void {
  if (!Build.isBrowser) return;
  const state = states.get(host(ref));
  if (!state) return;
  if (state.registry.document !== state.element.ownerDocument) {
    detach(state);
    state.registry = registryFor(state.element.ownerDocument);
    if (state.snapshotInput) state.snapshotInput = state.registry.inputEvents;
    if (!state.ready && state.loaded && state.rendered && state.element.isConnected &&
        state.snapshotInput === undefined && !hasPendingOwner(state.element, null)) {
      // The defining document may be discarded immediately after adoption.
      // Commit the already-rendered snapshot while its callbacks are live.
      state.element.getBoundingClientRect();
      arm(state);
    }
  }
  if (state.ready) state.registry.ready.add(state);
  else if (state.loaded) restartBaseline(state);
}

export function disconnectInteractionMotion(ref: ComponentRef): void {
  if (!Build.isBrowser) return;
  const state = states.get(host(ref));
  if (!state) return;
  detach(state);
}

function detach(state: MotionState): void {
  const { registry } = state;
  registry.ready.delete(state);
  registry.pending.delete(state);
  if (!registry.pending.size) {
    registry.cancel?.();
    registry.cancel = undefined;
  }
}

function suppressState(state: MotionState, snapshotInput?: Event[]): void {
  quiet(state, snapshotInput);
  quietDescendants(state, snapshotInput);
  schedule(state.registry);
}

/** Whether the current write belongs to an owner's initial snapshot. */
export function isApplyingInteractionSnapshot(ref: ComponentRef): boolean {
  return Build.isBrowser && states.get(host(ref))?.snapshotInput === null;
}

/** For an initial owner snapshot applied to a separately rendered control. */
export function suppressInteractionMotion(element: HTMLElement): void {
  if (!Build.isBrowser) return;
  const state = states.get(element);
  if (state) suppressState(state);
}

/** Arm a real imperative action or early input after committing its baseline. */
export function activateInteractionMotion(element: HTMLElement, fromInput = false): void {
  if (!Build.isBrowser) return;
  const registry = registries.get(element.ownerDocument);
  if (!registry?.pending.size) return;
  const input = activeInput(registry);
  if (fromInput && !input) return;
  // Walk once without allocating arrays for every ancestor at cold startup.
  const pending: MotionState[] = [];
  let root = element;
  for (let current: HTMLElement | null = element; current; current = parent(current)) {
    const state = states.get(current);
    if (!state) continue;
    // Snapshot writes remain quiet after the callback. A later input can
    // bypass the fence only if it starts a new, trusted dispatch.
    if (state.snapshotInput === null || (state.snapshotInput &&
        (!input?.isTrusted || state.snapshotInput === registry.inputEvents))) return;
    root = current;
    if (!state.ready && state.rendered && current.isConnected) pending.push(state);
  }
  if (!pending.length) return;
  // Only the exceptional early-action path needs a synchronous layout flush.
  // The normal path uses shared paint scheduling, with no per-component reads.
  if (!input || !registry.flushed) {
    root.getBoundingClientRect();
    registry.flushed = true;
  }
  for (const state of pending) arm(state);
}

/** Synchronous property updates made by an external input handler are actions,
 * even when the affected control is not on the original event's composed path. */
export function prepareInteractionUpdate(ref: ComponentRef): void {
  if (Build.isBrowser) activateInteractionMotion(host(ref), true);
}

/** Use for interaction keyframes/WAAPI, never for intrinsic loading activity. */
export function canAnimateInteraction(element: HTMLElement): boolean {
  if (!Build.isBrowser || !element.isConnected) return false;
  activateInteractionMotion(element, true);
  if (!element.hasAttribute(READY)) return false;
  if (element.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  return states.get(element)?.snapshotInput !== null && !hasPendingOwner(element);
}
