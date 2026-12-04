import { prepareCatalogStartup } from "./catalog-startup";
import { diagnostics } from "./generated/diagnostics";
import { acquireInertGuard } from "./inert-guard";
import { coreComponentTags } from "./generated/metadata";
import { isCompatibilityVersion, type Compatibility, type OwnershipStore, type OwnershipWindow } from "./ownership";

type ImportModule = (url: string) => Promise<unknown>;
const coreRequestsKey = Symbol.for("awc.blazor.core-module-requests.v1");
const startupDefinitionsKey = Symbol.for("awc.blazor.startup-core-definitions.v1");
const coreVersionKey = Symbol.for("@awc-ui/core:definition-version:v1");

class CoreRegistrationConflict extends Error {}

interface StartupDefinitions {
  readonly constructors: Map<string, CustomElementConstructor>;
  readonly reported: Set<string>;
  readonly guardedHosts: WeakMap<HTMLElement, () => void>;
  readonly readyHosts: WeakSet<HTMLElement>;
}

function startupDefinitions(scope: OwnershipWindow, tag: string): StartupDefinitions {
  const globals = scope as unknown as Record<symbol, StartupDefinitions | undefined>;
  const present = globals[startupDefinitionsKey];
  if (present) return present;

  // Take the snapshot before either startup path imports any Core modules.
  // A module can register other tags while loading its own dependencies.
  const definitions: StartupDefinitions = {
    constructors: new Map(), reported: new Set(), guardedHosts: new WeakMap(), readyHosts: new WeakSet(),
  };
  for (const candidate of new Set([...coreComponentTags, tag])) {
    const definition = scope.customElements.get(candidate);
    if (definition) definitions.constructors.set(candidate, definition);
  }
  Object.defineProperty(scope, startupDefinitionsKey, { value: definitions });
  return definitions;
}

function declaredVersion(definition: CustomElementConstructor): string | undefined {
  try {
    const marker = Object.getOwnPropertyDescriptor(definition, coreVersionKey);
    if (marker?.writable === false && !marker.configurable && isCompatibilityVersion(marker.value)) return marker.value;
  } catch {
    // A proxy supplied by the application may reject the descriptor request.
  }
}

const diagnosticVersion = (version: string) => version.length > 64 ? version.slice(0, 61) + "..." : version;

export function releaseCoreRegistrationGuard(scope: OwnershipWindow, host: HTMLElement): void {
  const globals = scope as unknown as Record<symbol, StartupDefinitions | undefined>;
  const definitions = globals[startupDefinitionsKey];
  if (!definitions) return;
  definitions.readyHosts.add(host);
  const release = definitions.guardedHosts.get(host);
  if (!release) return;
  definitions.guardedHosts.delete(host);
  release();
}

export function versionedAssetUrl(scope: OwnershipWindow, set: Compatibility, file: string): string {
  return new scope.URL("_content/Awc.Blazor/v/" + set.library + "/" + file, scope.document.baseURI).href;
}

/** Used by both initializer preloads and demand loading for an interactive-only Shell. */
export function loadCoreDefinition(
  scope: OwnershipWindow, set: Compatibility, tag: string, importModule: ImportModule, store: OwnershipStore, host?: Element,
): Promise<void> {
  if (host instanceof scope.HTMLElement && !prepareCatalogStartup(scope, host)) {
    return Promise.reject(new TypeError("Invalid catalog startup properties"));
  }
  const initial = startupDefinitions(scope, tag);
  function guardHost(): void {
    if (host instanceof scope.HTMLElement && !initial.readyHosts.has(host) && !initial.guardedHosts.has(host)) {
      initial.guardedHosts.set(host, acquireInertGuard(host));
    }
  }
  function hasDefinition(): boolean {
    const definition = scope.customElements.get(tag);
    if (!definition) return false;
    // An own data descriptor identifies this constructor. Reading it does not
    // execute an app-supplied getter or borrow a base constructor's identity.
    const version = declaredVersion(definition);
    if (version && version !== set.core) {
      guardHost();
      if (!initial.reported.has(tag)) {
        initial.reported.add(tag);
        store.report(diagnostics.coreRegistrationVersionMismatch,
          [diagnosticVersion(version), diagnosticVersion(set.core)]);
      }
      throw new CoreRegistrationConflict("The registered Core version does not match the Library.");
    }
    if (!version && initial.constructors.get(tag) === definition) {
      guardHost();
      if (!initial.reported.has(tag)) {
        initial.reported.add(tag);
        store.report(diagnostics.coreRegistrationVersionUnverified, [tag, diagnosticVersion(set.core)]);
      }
    }
    return true;
  }

  try {
    if (hasDefinition()) return Promise.resolve();
  } catch (error) {
    return Promise.reject(error);
  }
  const url = versionedAssetUrl(scope, set, "core/components/" + tag + ".js");
  const globals = scope as unknown as Record<symbol, Map<string, Promise<void>> | undefined>;
  let requests = globals[coreRequestsKey];
  if (!requests) {
    requests = new Map();
    Object.defineProperty(scope, coreRequestsKey, { value: requests });
  }

  const pending = requests.get(url);
  if (pending) return pending;
  // Store the promise before starting import, so both callers join one request.
  const request = Promise.resolve().then(async () => {
    if (hasDefinition()) return;
    const module = await importModule(url) as { defineCustomElement?: () => void } | undefined;
    if (!hasDefinition()) module?.defineCustomElement?.();
    if (!hasDefinition()) throw new Error("Core module did not register its tag");
  }).catch((error: unknown) => {
    if (!(error instanceof CoreRegistrationConflict)) {
      store.report(diagnostics.coreModuleUnavailable, [tag, diagnosticVersion(set.library)]);
    }
    throw error;
  });
  // Keep failures too. Recovery and retry are coordinated separately from initial attachment.
  requests.set(url, request);
  return request;
}
