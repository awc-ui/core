// Prototype boundary: Razor owns the shell; this module exclusively owns its
// Core subtree. Register the shell before Blazor.start(), not in OnAfterRender.
//
// Typed port of the laboratory's bridge.mjs (AD-1). The logic is unchanged;
// rewrites are limited to what strict TypeScript needs to type the same
// runtime behavior: `a != null && a.b <= c` in place of `a?.b <= c` (and the
// same for `>`; identical for every value of `a`), one local for a
// CustomEvent's `detail`, and type assertions that are erased from the build.

// Lookups index TAGS with the raw `data-kind` attribute (`TAGS[kind as
// ControlKind]`); the erased cast keeps the prototype's exact lookup, where an
// unknown kind yields undefined or an Object member that never equals a tag.
const TAGS = Object.freeze({
  text: "awc-text-field",
  checkbox: "awc-checkbox",
  select: "awc-select",
});

/** The control kinds a shell's `data-kind` may name. */
export type ControlKind = keyof typeof TAGS;
/** A control value: checked state for a checkbox, text otherwise. */
export type ControlValue = string | boolean;

/** A versioned control snapshot from a render update or a callback reply. */
export interface ControlSnapshot {
  epoch: number;
  ackSequence: number;
  value: ControlValue;
  indeterminate?: boolean;
  className?: string;
  disabled?: boolean;
}

/** A user edit delivered to .NET through `OnClientChange`. */
export interface ControlEdit {
  epoch: number;
  sequence: number;
  value: ControlValue;
  indeterminate?: boolean;
}

/** The part of Blazor's `DotNetObjectReference` the bridge calls. */
export interface DotNetReference {
  invokeMethodAsync<T>(methodIdentifier: string, ...args: unknown[]): Promise<T>;
}

/** The browser globals the bridge uses; a window, or a test window. */
export interface BridgeScope {
  customElements: CustomElementRegistry;
  HTMLElement: typeof HTMLElement;
  CustomEvent: typeof CustomEvent;
  document: Document;
  queueMicrotask(callback: VoidFunction): void;
}

export interface BridgeEntryDiagnostics {
  id: string;
  kind: ControlKind;
  epoch: number;
  sequence: number;
  pendingSequence: number | null;
  inFlight: boolean;
  blocked: boolean;
  connected: boolean;
}

export interface BridgeDiagnostics {
  count: number;
  entries: BridgeEntryDiagnostics[];
}

export interface Bridge {
  prepare(): void;
  connect(id: string, dotnet: DotNetReference, snapshot: ControlSnapshot, initialHtml?: string | null): void;
  update(id: string, snapshot: ControlSnapshot): boolean;
  disconnect(id: string): void;
  retryPending(): void;
  getDiagnostics(): BridgeDiagnostics;
}

/** A Core host element; its typed properties exist once Core has upgraded it. */
interface CoreHost extends Element {
  value?: unknown;
  checked?: unknown;
  indeterminate?: unknown;
  disabled?: unknown;
}

/** The focused node inside a Core host, usually its native input. */
interface FocusTarget extends EventTarget {
  readonly isConnected?: boolean;
  focus(options?: FocusOptions): void;
  blur(): void;
  selectionStart?: number | null;
  selectionEnd?: number | null;
  selectionDirection?: string | null;
  setSelectionRange?: (start: number, end: number | null | undefined, direction?: string | null) => void;
}

type SelectionState = [number, number | null | undefined, string | null | undefined];

/** What the pre-upgrade capture handler reads from an event path entry. */
type PathEntry = (EventTarget & { nodeType?: unknown; localName?: unknown; value?: unknown }) | null;

interface Entry {
  id: string;
  kind: ControlKind;
  host: CoreHost;
  shell: Element;
  consumerClasses: Set<string>;
  coreClasses: Set<string>;
  epoch: number;
  sequence: number;
  dotnet: DotNetReference | null;
  pending: ControlEdit | null;
  lastEdit: ControlEdit | null;
  inFlight: object | null;
  blocked: boolean;
  disposed: boolean;
  composing: boolean;
  resetting: boolean;
  deferredComposition: ControlSnapshot | null;
  listeners: Array<[string, EventListener]>;
  focused: boolean;
  focusTarget: FocusTarget | null | undefined;
  suppressEchoValue?: string;
}

const instances = new WeakMap<BridgeScope, Bridge>();
const integer = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const reservedClass = (value: string) =>
  value === "hydrated" || value.startsWith("md-") || value.startsWith("sc-");

function classes(value: unknown = ""): Set<string> {
  if (typeof value !== "string") throw new TypeError("className must be a string");
  return new Set(value.split(/\s+/).filter(Boolean));
}

function validValue(kind: ControlKind, value: unknown): value is ControlValue {
  return kind === "checkbox" ? typeof value === "boolean" : typeof value === "string";
}

function attributeInteger(element: Element, name: string): number {
  const value = Number(element.getAttribute(name) ?? 0);
  if (!integer(value)) throw new TypeError(`Invalid ${name}`);
  return value;
}

function valueOf(entry: Entry): ControlValue {
  const { host, kind } = entry;
  if (kind === "checkbox") {
    return typeof host.checked === "boolean" ? host.checked : host.hasAttribute("checked");
  }
  return typeof host.value === "string" ? host.value : host.getAttribute("value") ?? "";
}

function indeterminateOf(entry: Entry): boolean {
  return typeof entry.host.indeterminate === "boolean"
    ? entry.host.indeterminate
    : entry.host.hasAttribute("indeterminate");
}

/** An isolated factory also permits tests without browser globals. */
export function createBridge(scope: BridgeScope): Bridge {
  if (!scope?.customElements || !scope.HTMLElement) {
    throw new TypeError("The Blazor bridge requires a browser window");
  }
  if (instances.has(scope)) return instances.get(scope)!;
  const entries = new Map<string, Entry>();
  // Drafts captured from native input events while Core is not yet registered.
  // Keyed by data-bridge-id when no entry exists yet; otherwise the capture
  // handler flushes directly onto the entry. Clears once the draft is adopted.
  const preUpgradeDrafts = new Map<string, string>();
  let prepared = false;

  function report(shell: Element | null | undefined, error: { message: string }) {
    if (shell) {
      shell.setAttribute("data-bridge-error", error.message);
      shell.dispatchEvent(new scope.CustomEvent("awc-bridge-error", {
        bubbles: true,
        detail: { message: error.message },
      }));
    }
  }

  function shellFor(id: string): Element {
    const matches = [...scope.document.querySelectorAll("awc-blazor-host[data-bridge-id]")]
      .filter((shell) => shell.getAttribute("data-bridge-id") === id);
    if (matches.length !== 1) {
      throw new Error(matches.length ? `Duplicate bridge id: ${id}` : `Missing bridge shell: ${id}`);
    }
    return matches[0];
  }

  function materialize(html: unknown, kind: string | null): CoreHost {
    if (typeof html !== "string" || !html.trim()) throw new TypeError("Missing initial SSR markup");
    const template = scope.document.createElement("template");
    template.innerHTML = html;
    const roots = [...template.content.children];
    if (roots.length !== 1 || roots[0].localName !== TAGS[kind as ControlKind]) {
      throw new Error("Initial markup must contain exactly the expected Core host");
    }
    // Template content is inert. Attach DSD before inserting it into the live
    // document, where registered custom elements will upgrade.
    function visit(root: ParentNode) {
      for (const child of [...root.children]) {
        if (child.localName === "template" && child.hasAttribute("shadowrootmode")) {
          const host = child.parentElement;
          if (!host || child.getAttribute("shadowrootmode") !== "open" || host.shadowRoot) {
            throw new Error("Invalid or duplicate declarative shadow root");
          }
          const shadow = host.attachShadow({
            mode: "open",
            delegatesFocus: child.hasAttribute("shadowrootdelegatesfocus"),
          });
          shadow.append((child as HTMLTemplateElement).content);
          child.remove();
          visit(shadow);
        } else {
          visit(child);
        }
      }
    }
    visit(template.content);
    return roots[0];
  }

  function applyValue(entry: Entry, packet: ControlSnapshot) {
    // Avoid needless property writes: Core treats them as authoritative and a
    // text-field write may interrupt composition or reposition the caret.
    if (valueOf(entry) !== packet.value) {
      if (entry.kind === "checkbox") entry.host.checked = packet.value;
      else entry.host.value = packet.value;
    }
    if (entry.kind === "checkbox" && typeof packet.indeterminate === "boolean" &&
        indeterminateOf(entry) !== packet.indeterminate) {
      entry.host.indeterminate = packet.indeterminate;
    }
  }

  function applyMetadata(entry: Entry, packet: ControlSnapshot) {
    if (Object.hasOwn(packet, "className")) {
      const next = classes(packet.className);
      if ([...next].some(reservedClass)) {
        throw new TypeError("Consumer classes cannot use Core's md-/sc-/hydrated namespace");
      }
      for (const token of entry.consumerClasses) {
        if (!next.has(token) && !reservedClass(token) && !entry.coreClasses.has(token)) {
          entry.host.classList.remove(token);
        }
      }
      for (const token of next) entry.host.classList.add(token);
      entry.consumerClasses = next;
    }
    if (typeof packet.disabled === "boolean" && entry.host.disabled !== packet.disabled) {
      entry.host.disabled = packet.disabled;
    }
  }

  function updateEntry(entry: Entry, packet: ControlSnapshot | null | undefined, presentation = true): boolean {
    if (!packet || !integer(packet.epoch) || !integer(packet.ackSequence) ||
        !validValue(entry.kind, packet.value)) {
      throw new TypeError("Invalid versioned control snapshot");
    }
    if (entry.disposed || packet.epoch < entry.epoch) return false;
    let resetCompositionTarget: FocusTarget | null = null;
    if (packet.epoch > entry.epoch) {
      // Stencil suppresses equal-value setters. During IME, the host can still
      // expose the old committed value while its native input is provisional.
      // A same-value reset therefore needs Core's ordinary blur boundary to
      // cancel composition; writing the equal property would do nothing.
      if (entry.kind === "text" && entry.composing && valueOf(entry) === packet.value &&
          entry.focusTarget?.isConnected) resetCompositionTarget = entry.focusTarget;
      entry.epoch = packet.epoch;
      entry.sequence = packet.ackSequence;
      entry.pending = null;
      entry.lastEdit = null;
      entry.deferredComposition = null;
      entry.blocked = false;
      // A deliberate external reset is authoritative even during composition.
      // Core's property setter aborts the old IME session. Only same-epoch
      // normalization waits for the user's composition to finish.
      entry.composing = false;
    } else if (packet.ackSequence > entry.sequence) {
      throw new Error("Acknowledgement exceeds the latest local input sequence");
    }
    if (presentation) applyMetadata(entry, packet);
    if (packet.ackSequence !== entry.sequence) return false;
    if (entry.pending != null && entry.pending.sequence <= packet.ackSequence) entry.pending = null;
    if (entry.lastEdit != null && entry.lastEdit.sequence <= packet.ackSequence) entry.lastEdit = null;
    if (resetCompositionTarget) {
      const restoreFocus = entry.focused;
      entry.resetting = true;
      try {
        resetCompositionTarget.blur();
        applyValue(entry, packet);
        if (restoreFocus) resetCompositionTarget.focus({ preventScroll: true });
      } finally {
        entry.resetting = false;
      }
      return true;
    }
    if (entry.composing && entry.kind === "text") {
      entry.deferredComposition = packet;
    } else {
      applyValue(entry, packet);
    }
    return true;
  }

  function pump(entry: Entry) {
    if (entry.disposed || entry.inFlight || entry.blocked || !entry.dotnet || !entry.pending) return;
    const sent = entry.pending;
    entry.pending = null;
    const reference = entry.dotnet;
    const operation = {};
    entry.inFlight = operation;
    Promise.resolve()
      .then(() => reference.invokeMethodAsync<ControlSnapshot | null | undefined>("OnClientChange", sent))
      .then((acknowledgement) => {
        if (entry.disposed || entry.dotnet !== reference) return;
        // A reset can complete in .NET before its render update reaches JS.
        // The callback then returns the new authoritative epoch, not an ack of
        // the superseded edit. Normal epoch rules preserve newer local edits.
        if (acknowledgement != null && acknowledgement.epoch > sent.epoch) {
          updateEntry(entry, acknowledgement, false);
          return;
        }
        // A reset during validation invalidates the old reply, regardless of
        // anything the old asynchronous callback happened to return.
        if (sent.epoch !== entry.epoch) return;
        if (!acknowledgement || acknowledgement.epoch !== sent.epoch ||
            acknowledgement.ackSequence !== sent.sequence) {
          throw new Error("Callback returned a mismatched acknowledgement");
        }
        // Presentation belongs to Razor's render snapshots, not asynchronous
        // event acknowledgements that may carry an older class/disabled value.
        updateEntry(entry, acknowledgement, false);
      })
      .catch((error) => {
        if (entry.disposed || entry.dotnet !== reference || sent.epoch !== entry.epoch) return;
        if (!entry.pending || entry.pending.sequence < sent.sequence) entry.pending = sent;
        // Keep the latest edit, but do not hammer a disconnected circuit.
        // connect() or retryPending() resumes after reconnection.
        entry.blocked = true;
        report(entry.shell, new Error(`Blazor callback failed: ${error.message}`));
      })
      .finally(() => {
        if (entry.inFlight === operation) entry.inFlight = null;
        pump(entry);
      });
  }

  function edit(entry: Entry, value: unknown, indeterminate?: unknown) {
    if (entry.disposed || entry.resetting || !validValue(entry.kind, value)) return;
    entry.sequence += 1;
    entry.deferredComposition = null;
    entry.pending = { epoch: entry.epoch, sequence: entry.sequence, value };
    if (entry.kind === "checkbox") entry.pending.indeterminate = Boolean(indeterminate);
    entry.lastEdit = entry.pending;
    pump(entry);
  }

  function endComposition(entry: Entry) {
    entry.composing = false;
    scope.queueMicrotask(() => {
      const packet = entry.deferredComposition;
      entry.deferredComposition = null;
      if (!entry.disposed && packet?.epoch === entry.epoch && packet.ackSequence === entry.sequence) {
        applyValue(entry, packet);
      }
    });
  }

  function createEntry(shell: Element, host: CoreHost): Entry {
    const id = shell.getAttribute("data-bridge-id");
    const kind = shell.getAttribute("data-kind");
    if (!id || !TAGS[kind as ControlKind] || host.localName !== TAGS[kind as ControlKind]) throw new Error("Invalid bridge shell");
    const consumerClasses = classes(shell.getAttribute("data-consumer-class") ?? "");
    const entry: Entry = {
      id, kind: kind as ControlKind, host, shell, consumerClasses,
      coreClasses: new Set([...host.classList].filter((token) => !consumerClasses.has(token))),
      epoch: attributeInteger(shell, "data-epoch"),
      sequence: attributeInteger(shell, "data-ack-sequence"),
      dotnet: null, pending: null, lastEdit: null, inFlight: null, blocked: false, disposed: false,
      composing: false, resetting: false, deferredComposition: null, listeners: [],
      focused: false, focusTarget: null,
    };
    const listen = <E extends Event>(name: string, handler: (event: E) => void) => {
      host.addEventListener(name, handler as EventListener);
      entry.listeners.push([name, handler as EventListener]);
    };
    listen<FocusEvent>("focusin", (event) => {
      entry.focused = true;
      entry.focusTarget = event.composedPath()[0] as FocusTarget;
    });
    listen<FocusEvent>("focusout", (event) => {
      // Removal can clear browser focus before the new shell reconnects.
      // An intentional focus change while still connected must not be undone.
      if (host.contains(event.relatedTarget as Node | null) ||
          host.shadowRoot?.contains(event.relatedTarget as Node | null)) return;
      if (event.relatedTarget) {
        entry.focused = false;
        endComposition(entry);
        return;
      }
      // Chromium can emit a null-target focusout while the old shell still
      // reports connected, immediately before Blazor detaches the root.
      const oldShell = entry.shell;
      scope.queueMicrotask(() => {
        if (!entry.disposed && entry.shell === oldShell && oldShell?.isConnected &&
            scope.document.activeElement !== host &&
            !host.contains(scope.document.activeElement)) {
          entry.focused = false;
          endComposition(entry);
        }
      });
    });
    listen<CustomEvent<unknown>>(kind === "text" ? "mdInput" : "mdChange", (event) => {
      if (event.target !== host) return;
      if (kind === "checkbox") {
        const detail = event.detail as { checked?: unknown; indeterminate?: unknown } | null | undefined;
        if (detail && typeof detail.checked === "boolean") {
          edit(entry, detail.checked, detail.indeterminate);
        }
      } else {
        // One-shot echo suppression for a value that was already captured as a
        // pre-upgrade draft. Core's property setter normally does not re-emit
        // mdInput, but some Stencil paths can echo once right after upgrade.
        if (entry.suppressEchoValue !== undefined && event.detail === entry.suppressEchoValue) {
          entry.suppressEchoValue = undefined;
          return;
        }
        entry.suppressEchoValue = undefined;
        edit(entry, event.detail);
      }
    });
    if (kind === "text") {
      listen("compositionstart", () => { entry.composing = true; });
      listen("compositionend", () => endComposition(entry));
    }
    entries.set(id, entry);
    // F01: if a pre-upgrade draft was captured for this shell, flush it as an
    // authoritative edit so the .NET callback receives the native text that was
    // typed before Core and Blazor came up.
    const draft = preUpgradeDrafts.get(id);
    if (draft !== undefined) {
      preUpgradeDrafts.delete(id);
      if (kind === "text" && typeof draft === "string" && draft !== valueOf(entry)) {
        entry.suppressEchoValue = draft;
        try { entry.host.value = draft; } catch { /* host not yet upgraded; sequence still advances */ }
        edit(entry, draft);
      }
    }
    return entry;
  }

  function release(entry: Entry) {
    entry.disposed = true;
    entry.dotnet = null;
    entry.pending = null;
    entry.lastEdit = null;
    entry.deferredComposition = null;
    for (const [name, handler] of entry.listeners) entry.host.removeEventListener(name, handler);
    entry.listeners = [];
    if (entries.get(entry.id) === entry) entries.delete(entry.id);
  }

  function adopt(shell: Element): Entry | null {
    const id = shell.getAttribute("data-bridge-id");
    const kind = shell.getAttribute("data-kind");
    if (!id || !TAGS[kind as ControlKind]) throw new Error("Invalid bridge shell");
    const existing = entries.get(id);
    if (existing && existing.shell !== shell && existing.shell?.isConnected) {
      throw new Error(`Duplicate bridge id: ${id}`);
    }
    if (existing) {
      if (existing.kind !== kind) throw new Error("A bridge id cannot change control kind");
      existing.shell = shell;
      // Blazor's interactive shell has no child render frames. Moving only the
      // cached Core host leaves Razor ownership of the shell itself intact.
      if (existing.host.parentNode !== shell) {
        const target = existing.focusTarget;
        const selection: SelectionState | null = target && typeof target.selectionStart === "number"
          ? [target.selectionStart, target.selectionEnd, target.selectionDirection]
          : null;
        shell.replaceChildren(existing.host);
        if (existing.focused && target?.isConnected) {
          target.focus({ preventScroll: true });
          if (selection && typeof target.setSelectionRange === "function") {
            target.setSelectionRange(...selection);
          }
        }
      }
      return existing;
    }
    const children = [...shell.children];
    if (!children.length) return null; // connect() can supply client-navigation markup.
    if (children.length !== 1 || children[0].localName !== TAGS[kind as ControlKind]) {
      throw new Error("Shell must contain exactly the expected Core host");
    }
    return createEntry(shell, children[0]);
  }

  function onPreUpgradeInput(event: Event) {
    // F01: capture native text input that is typed before Core registers its
    // custom elements. Once Core is registered, its mdInput event is the only
    // authoritative source — this handler steps aside so we never commit twice.
    const path: PathEntry[] = typeof event.composedPath === "function" ? event.composedPath() : [event.target];
    let shell: Element | null = null;
    for (const node of path) {
      if (node?.nodeType === 1 && node.localName === "awc-blazor-host") { shell = node as Element; break; }
    }
    if (!shell) return;
    const kind = shell.getAttribute("data-kind");
    if (kind !== "text") return;
    if (scope.customElements.get(TAGS[kind])) return;
    const target: PathEntry = path[0] && typeof path[0].value === "string" ? path[0] : event.target;
    if (!target || typeof target.value !== "string") return;
    const id = shell.getAttribute("data-bridge-id");
    if (!id) return;
    const entry = entries.get(id);
    const value = target.value;
    if (entry && !entry.disposed) {
      entry.suppressEchoValue = value;
      try { entry.host.value = value; } catch { /* host not upgraded; sequence still advances */ }
      edit(entry, value);
    } else {
      preUpgradeDrafts.set(id, value);
    }
  }

  function prepare() {
    if (prepared) return;
    if (scope.customElements.get("awc-blazor-host")) {
      throw new Error("awc-blazor-host was registered by another bridge");
    }
    class AwcBlazorHost extends scope.HTMLElement {
      connectedCallback() {
        try { adopt(this); } catch (error) { report(this, error as Error); }
      }
      disconnectedCallback() {
        scope.queueMicrotask(() => {
          const entry = entries.get(this.getAttribute("data-bridge-id") as string);
          // Same-batch root replacement has already synchronously rehomed the
          // original host into another connected shell. Real removals release it.
          if (entry?.shell === this && !this.isConnected) release(entry);
        });
      }
    }
    scope.customElements.define("awc-blazor-host", AwcBlazorHost);
    scope.document.addEventListener("input", onPreUpgradeInput, { capture: true });
    prepared = true;
  }

  function connect(id: string, dotnet: DotNetReference, snapshot: ControlSnapshot, initialHtml?: string | null) {
    prepare();
    if (typeof dotnet?.invokeMethodAsync !== "function") throw new TypeError("Invalid .NET reference");
    const shell = shellFor(id);
    let entry = adopt(shell);
    if (!entry) {
      const host = materialize(initialHtml, shell.getAttribute("data-kind"));
      shell.append(host);
      entry = createEntry(shell, host);
    }
    const rebind = entry.dotnet && entry.dotnet !== dotnet;
    entry.dotnet = dotnet;
    entry.blocked = false;
    shell.removeAttribute("data-bridge-error");
    updateEntry(entry, snapshot);
    // A replacement .NET reference must receive edits that the old reference
    // had not acknowledged. Keep one in-flight invocation: its settlement
    // releases the pump, which then delivers the latest retained edit to the new
    // reference. Replies from the old reference cannot mutate this entry.
    if (rebind && entry.lastEdit && (!entry.pending || entry.pending.sequence < entry.lastEdit.sequence)) {
      entry.pending = entry.lastEdit;
    }
    pump(entry);
  }

  function update(id: string, snapshot: ControlSnapshot): boolean {
    const entry = entries.get(id);
    if (!entry) return false;
    return updateEntry(entry, snapshot);
  }

  function disconnect(id: string) {
    const entry = entries.get(id);
    if (entry) release(entry);
  }

  function retryPending() {
    for (const entry of entries.values()) {
      entry.blocked = false;
      entry.shell?.removeAttribute("data-bridge-error");
      pump(entry);
    }
  }

  function getDiagnostics(): BridgeDiagnostics {
    return {
      count: entries.size,
      entries: [...entries.values()].map((entry) => ({
        id: entry.id, kind: entry.kind, epoch: entry.epoch, sequence: entry.sequence,
        pendingSequence: entry.pending?.sequence ?? null,
        inFlight: Boolean(entry.inFlight), blocked: entry.blocked,
        connected: Boolean(entry.shell?.isConnected),
      })),
    };
  }

  const api: Bridge = { prepare, connect, update, disconnect, retryPending, getDiagnostics };
  instances.set(scope, api);
  return api;
}

const current = () => createBridge(globalThis.window);
export const prepare = () => current().prepare();
export const connect = (...args: Parameters<Bridge["connect"]>) => current().connect(...args);
export const update = (...args: Parameters<Bridge["update"]>) => current().update(...args);
export const disconnect = (...args: Parameters<Bridge["disconnect"]>) => current().disconnect(...args);
export const retryPending = () => current().retryPending();
export const getDiagnostics = () => current().getDiagnostics();
