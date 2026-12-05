import { persistStartupDrafts } from './draft-storage';
import { installOwnership, readCompatibility, createOwnershipReporter, logUnexpected, type OwnershipWindow, type Compatibility, type OwnershipStore } from './ownership';
import { diagnostics } from './generated/diagnostics';
import { loadCoreDefinition, versionedAssetUrl } from './core-loader';
import { features } from './features';
import { installCircuitReconnection } from './reconnection';

export function createInitializer({ window: scope, importModule, reload }: {
  window: OwnershipWindow; importModule: (url: string) => Promise<unknown>; reload: () => void;
}) {
  let started = false;
  let subscribed = false;
  let reloaded = false;
  let invalidReported = false;
  let loaded: Compatibility | undefined;
  let store: OwnershipStore | undefined;
  const urls = new Set<string>();
  const local = createOwnershipReporter(scope);
  function safely(action: () => void): void {
    try { action(); } catch (error) { logUnexpected(scope, error); }
  }
  function compat() {
    const value = readCompatibility(scope);
    if (!value && !invalidReported) {
      invalidReported = true;
      (store ?? local).report(diagnostics.headMetaInvalid, ['awcCompat']);
    }
    return value;
  }
  function load(set: Compatibility) {
    const version = set.library.length > 64 ? set.library.slice(0, 61) + '...' : set.library;
    const url = versionedAssetUrl(scope, set, 'awc-bridge.js');
    if (!urls.has(url)) {
      urls.add(url);
      const failed = () => safely(() => (store ?? local).report(diagnostics.libraryScriptUnavailable, [version]));
      try { Promise.resolve(importModule(url)).catch(failed); } catch { failed(); }
    }
    if (!store) return;
    for (const id of store.controlIds()) {
      const host = store.host(id);
      // Native group hosts are owned by the radio peer, which loads their Core members.
      if (host && host.localName !== "div") void loadCoreDefinition(scope, set, host.localName, importModule, store, host).catch(() => {});
    }
  }
  function start(_options?: unknown): void {
    safely(() => {
      if (started) return;
      started = true;
      store = installOwnership(scope, 'initializer', features);
      const set = compat();
      if (!store || !set) return;
      loaded = set; load(set);
    });
  }
  function enhanced() {
    safely(() => {
      if (reloaded) return;
      store?.clearRestoreHistory();
      const next = compat();
      if (!next) return;
      if (!loaded || next.library !== loaded.library || next.core !== loaded.core || next.protocol !== loaded.protocol) {
        reloaded = true;
        persistStartupDrafts(scope, scope.document);
        reload();
        return;
      }
      load(loaded);
    });
  }
  return {
    beforeWebStart: start, beforeWebAssemblyStart: start,
    beforeServerStart(options?: unknown): void {
      start(options);
      safely(() => installCircuitReconnection(scope, options));
    },
    afterWebStarted(blazor: { addEventListener(name: string, callback: () => void): void }): void {
      safely(() => {
        if (subscribed) return;
        subscribed = true;
        blazor.addEventListener('enhancedload', enhanced);
      });
    },
  };
}
let instance: ReturnType<typeof createInitializer> | undefined;
function invoke(name: keyof ReturnType<typeof createInitializer>, argument: unknown): void {
  const scope = globalThis as OwnershipWindow;
  try {
    instance ??= createInitializer({ window: scope, importModule: url => import(url), reload: () => scope.history.go(0) });
    (instance[name] as (arg: unknown) => void)(argument);
  } catch (error) { logUnexpected(scope, error); }
}
export function beforeWebStart(options?: unknown): void { invoke('beforeWebStart', options); }
export function beforeServerStart(options?: unknown): void { invoke('beforeServerStart', options); }
export function beforeWebAssemblyStart(options?: unknown): void { invoke('beforeWebAssemblyStart', options); }
export function afterWebStarted(blazor: unknown): void { invoke('afterWebStarted', blazor); }
