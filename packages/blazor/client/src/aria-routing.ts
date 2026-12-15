import { setAriaReferences } from "@awc-ui/core/aria-references";
import { createReconciler, type ReconcilerOptions } from "./reconcile";

type ReferenceRoot = Document | ShadowRoot;
type ReferenceWriter = typeof setAriaReferences;

const routes = [
  ["aria-labelledby", "labelledBy"],
  ["aria-describedby", "describedBy"],
  ["aria-errormessage", "errorMessage"],
] as const;

type ReferenceAttribute = typeof routes[number][0];
type ReferenceKind = typeof routes[number][1];
type References = Record<ReferenceKind, readonly Element[]>;
const supported = new Set(["awc-text-field", "awc-select", "awc-checkbox", "awc-button", "awc-split-button"]);

const roots = new WeakMap<ReferenceRoot, {
  observer: MutationObserver;
  listeners: Set<() => void>;
}>();

/** Split the checked snapshot before handing its remaining attributes to the host reconciler. */
export function isRoutedAriaAttribute(tag: string, attribute: string): boolean {
  if (!supported.has(tag)) return false;
  if (attribute === "aria-describedby" || attribute === "aria-errormessage") return true;
  // Checkbox's role-bearing node is always the host, whose native label and
  // same-tree aria-labelledby are already managed by its Shell adapter.
  return (tag === "awc-button" || tag === "awc-split-button") && attribute === "aria-labelledby";
}

/** Uses live routing only for the browser adapter; the metadata writer can also run before an upgrade. */
export function createLibraryReconciler(options: ReconcilerOptions) {
  const { host } = options;
  const Observer = host.ownerDocument.defaultView?.MutationObserver;
  if (!Observer) return createReconciler(options);

  const routing = createAriaRouting(host, Observer, setAriaReferences);
  return createReconciler({
    ...options,
    aria: {
      ...routing,
      routes: name => isRoutedAriaAttribute(host.localName, name),
    },
  });
}

function watchIds(root: ReferenceRoot, Observer: typeof MutationObserver, listener: () => void): () => void {
  let entry = roots.get(root);
  if (!entry) {
    const listeners = new Set<() => void>();
    const observer = new Observer(() => {
      for (const refresh of listeners) refresh();
    });
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["id"] });
    entry = { observer, listeners };
    roots.set(root, entry);
  }

  entry.listeners.add(listener);
  return () => {
    entry.listeners.delete(listener);
    if (!entry.listeners.size) {
      entry.observer.disconnect();
      roots.delete(root);
    }
  };
}

function resolve(root: ReferenceRoot, ids: readonly string[]): Element[] {
  return ids.map(id => root.getElementById(id)).filter((element): element is HTMLElement => element !== null);
}

function sameReferences(left: References, right: References): boolean {
  return routes.every(([, relation]) => left[relation].length === right[relation].length &&
    left[relation].every((element, index) => element === right[relation][index]));
}

/**
 * Owns consumer IDREFs for one Shell lease. Apply the full checked attribute
 * snapshot after Core readiness and on every presentation update. Only locate
 * IDs in the host's own tree; the public Core API handles the nested surface.
 */
export function createAriaRouting(host: HTMLElement, Observer: typeof MutationObserver, setReferences: ReferenceWriter) {
  let root: ReferenceRoot | undefined;
  let unwatch: (() => void) | undefined;
  let tokens = new Map<ReferenceAttribute, readonly string[]>();
  let applied: References | undefined;
  let released = false;

  function stopWatching() {
    unwatch?.();
    unwatch = undefined;
    root = undefined;
  }

  function clear() {
    if (applied) setReferences(host, {});
    applied = undefined;
  }

  function refresh() {
    if (!host.isConnected || !tokens.size) {
      stopWatching();
      clear();
      return;
    }

    const current = host.getRootNode() as ReferenceRoot;
    if (root !== current) {
      stopWatching();
      root = current;
      unwatch = watchIds(root, Observer, refresh);
    }

    const references: References = { labelledBy: [], describedBy: [], errorMessage: [] };
    for (const [attribute, relation] of routes) {
      const ids = tokens.get(attribute);
      if (ids) references[relation] = resolve(current, ids);
    }
    if (applied && sameReferences(applied, references)) return;
    if (routes.every(([, relation]) => !references[relation].length)) {
      clear();
    } else if (setReferences(host, references)) {
      applied = references;
    }
  }

  return {
    apply(attributes: ReadonlyMap<string, string>): void {
      if (released) return;
      tokens = new Map();
      for (const [attribute] of routes) {
        if (attribute === "aria-labelledby" && host.localName === "awc-checkbox") continue;
        const value = attributes.get(attribute);
        if (!value) continue;
        const ids = [...new Set(value.split(/[\t\n\f\r ]+/).filter(Boolean))];
        if (ids.length) tokens.set(attribute, ids);
      }
      refresh();
    },
    release(): void {
      released = true;
      stopWatching();
      clear();
    },
  };
}
