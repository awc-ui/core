import { prepareCatalogStartup, completeCatalogStartup, capturesCatalogDraft, readCatalogDraft, restoreCatalogDraftSelection } from "./catalog-startup";
import type { LibraryOwnership } from './library';
import { observeEnhancedAdoption } from './enhanced-adoption';
import { isControlId } from './protocol/codec';
import { hasOwnedEmptyShellNotice } from './startup-failure';
import { PROTOCOL_VERSION } from './protocol/messages';
import { areRestoreWindowIds, MAX_RESTORE_WINDOW_IDS } from './restore-window';
import { diagnostics } from './generated/diagnostics';
import { createScriptDiagnostics, MAX_BUFFERED, type ScriptDiagnosticDescriptor, type DiagnosticArg } from './script-diagnostics';

export type OwnershipWindow = Window & typeof globalThis;
export interface Compatibility { library: string; core: string; protocol: number }
const ownershipKey = Symbol.for('awc.blazor.ownership');
const shellKey = Symbol.for('awc.blazor.shell');
const stateKey = Symbol.for('awc.blazor.ownership.features');
const conflictKey = Symbol.for('awc.blazor.ownership.conflict');
const restoreRuntimes = { server: 1, webAssembly: 2 } as const;
const bothRestoreRuntimes = restoreRuntimes.server | restoreRuntimes.webAssembly;
const restoreEnrolled = 4;
const MAX_RESTORE_WINDOW_RECORDS = 2 * MAX_RESTORE_WINDOW_IDS;
const coreMotionReady = 'data-awc-motion-ready';
const semver = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*)?$/;
export function isCompatibilityVersion(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 128 && semver.exec(value)?.[0] === value;
}

export function readCompatibility(scope: OwnershipWindow): Compatibility | undefined {
  try {
    const text = scope.document.querySelector('meta[name="awc-compat"]')?.getAttribute('content');
    if (!text || text.length > 1024) return;
    const value = JSON.parse(text);
    // Preserve member multiplicity and the protocol's integer token spelling,
    // which JSON.parse alone erases. This contract is exactly three flat pairs.
    const tokens = text.match(/"(?:[^"\\]|\\.)*"|[{}:,]|[^ \t\r\n{}:,]+/g);
    if (!tokens || tokens.length !== 13 || tokens[0] !== '{') return;
    const members = new Set<string>();
    for (let index = 1; index < 12; index += 4) {
      if (tokens[index + 1] !== ':' || tokens[index + 3] !== (index === 9 ? '}' : ',')) return;
      const member = JSON.parse(tokens[index]);
      if (!['library', 'core', 'protocol'].includes(member) || members.has(member)) return;
      if (member === 'protocol' && !/^[1-9][0-9]*$/.test(tokens[index + 2])) return;
      members.add(member);
    }
    if (!value || Array.isArray(value) || Object.keys(value).length !== 3) return;
    if (![value.library, value.core].every(isCompatibilityVersion)) return;
    if (!Number.isInteger(value.protocol) || value.protocol < 1 || value.protocol > 2147483647) return;
    return value;
  } catch { return; }
}
export function logUnexpected(scope: OwnershipWindow, error: unknown): void {
  try { scope.console.error(error); } catch { /* Reporting cannot prevent startup. */ }
}
export interface BufferedDiagnostic { descriptor: ScriptDiagnosticDescriptor; args: string[]; controlId?: string }
export interface OwnershipStore {
  readonly version: number;
  readonly installedBy: 'early' | 'initializer';
  readonly installed: boolean;
  readonly shellConstructor: CustomElementConstructor;
  host(id: string): Element | undefined;
  controlIds(): string[];
  hold(id: string): () => void;
  releaseRestoreWindow(runtime: string, controlIds: readonly string[]): void;
  bindRestoreRuntime(controlId: string, attachId: string, runtime: string): void;
  clearRestoreHistory(): void;
  validateShell(controlId: string, attachId: string): 'connected' | 'duplicate';
  kind(controlId: string): string | undefined;
  claimShell: LibraryOwnership["claim"];
  registerShellKind(tag: string): void;
  report(descriptor: ScriptDiagnosticDescriptor, args: readonly DiagnosticArg[], controlId?: string): void;
  takeDiagnostics(): BufferedDiagnostic[];
}
export interface OwnershipFeature { name: string; install(context: { window: OwnershipWindow; store: OwnershipStore }): void }
export function createOwnershipReporter(scope: OwnershipWindow) {
  const buffer: BufferedDiagnostic[] = [];
  const reporter = createScriptDiagnostics({ console: scope.console, transport: () => true });
  return {
    report(descriptor: ScriptDiagnosticDescriptor, args: readonly DiagnosticArg[], controlId?: string) {
      reporter.report(descriptor, args, { controlId });
      if (buffer.length < MAX_BUFFERED) buffer.push({ descriptor, args: args.map(String), ...(controlId === undefined ? {} : { controlId }) });
    },
    takeDiagnostics() { return buffer.splice(0); },
  };
}
function conflict(scope: OwnershipWindow): void {
  const target = scope as unknown as Record<symbol, unknown>;
  if (target[conflictKey]) return;
  Object.defineProperty(scope, conflictKey, { value: true });
  createOwnershipReporter(scope).report(diagnostics.ownershipConflict, []);
}
interface Registration {
  id: string;
  shell: Element | undefined;
  host: Element | undefined;
  holds: number;
  expired: boolean;
  valid: boolean;
  pendingTransfer: boolean;
  mounting?: boolean;
  lease?: HostLease;
  restore?: RestoreHold;
}
interface RestoreHold {
  runtimeMask: number;
  releasedMask: number;
  readonly ceilingMs: number;
  timer?: number;
}
interface FocusBookmark {
  registration: Registration;
  readonly host: Element;
  readonly node: HTMLElement;
  readonly root: Node;
  moving: boolean;
  selection?: { editor: HTMLInputElement | HTMLTextAreaElement; start: number; end: number;
    direction: 'forward' | 'backward' | 'none' | undefined };
}
interface HostLease {
  registration: Registration | undefined;
  readonly observer: MutationObserver;
  readonly onRemoved: () => void;
  attached: boolean;
}

/** Installs the shared Shell store and arms eligible prerender restore holds. */
export function installOwnership(scope: OwnershipWindow, entry: 'early' | 'initializer', features: readonly OwnershipFeature[] = []): OwnershipStore | undefined {
  const globals = scope as unknown as Record<symbol, unknown>;
  const meta = readCompatibility(scope);
  if (meta && meta.protocol !== PROTOCOL_VERSION) { conflict(scope); return; }
  const existing = globals[ownershipKey] as OwnershipStore | undefined;
  const constructor = scope.customElements.get('awc-shell');
  if (ownershipKey in globals || constructor) {
    if (!existing || existing.version !== PROTOCOL_VERSION || existing.installed !== true ||
        !constructor || existing.shellConstructor !== constructor ||
        (constructor as unknown as Record<symbol, unknown>)[shellKey] !== PROTOCOL_VERSION ||
        !['host', 'controlIds', 'hold', 'releaseRestoreWindow', 'bindRestoreRuntime', 'clearRestoreHistory', 'report', 'takeDiagnostics', 'validateShell', 'claimShell', 'registerShellKind', 'kind'].every(k => typeof (existing as unknown as Record<string, unknown>)[k] === 'function')) {
      conflict(scope); return;
    }
    runFeatures(existing); return existing;
  }
  const registrations = new Map<string, Registration>();
  const byShell = new WeakMap<Element, Registration>();
  // Retain at most two runtime maps of scalar close/enrollment history.
  // Active registrations keep their release bits even when history is evicted.
  const restoreWindows = new Map<string, number>();
  const restoreSources = new WeakSet<Element>();
  let detachedRestoreCount = 0;
  const duplicates = new WeakSet<Element>();
  const invalid = new WeakSet<Element>();
  const reporter = createOwnershipReporter(scope);
  let focused: FocusBookmark | undefined;

  function deepActiveElement(): Element | null {
    let active = scope.document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return active;
  }

  function readSelection(bookmark: FocusBookmark) {
    const { node } = bookmark;
    if (!(node instanceof scope.HTMLInputElement || node instanceof scope.HTMLTextAreaElement)) return;
    const { selectionStart: start, selectionEnd: end, selectionDirection } = node;
    if (start !== null && end !== null) {
      bookmark.selection = { editor: node, start, end, direction: selectionDirection ?? undefined };
    }
  }

  function rememberFocus(path: EventTarget[]) {
    const shell = path.find((node): node is HTMLElement => node instanceof Shell);
    const registration = shell && byShell.get(shell);
    const node = path[0];
    const host = registration?.host;
    // A new focus anywhere in the document supersedes a pending restoration.
    focused = undefined;
    if (!registration || !host || !path.includes(host) || !(node instanceof scope.HTMLElement)) return;
    focused = { registration, host, node, root: node.getRootNode(), moving: false };
    readSelection(focused);
  }

  function seedFocus() {
    // Declarative shadow DOM can already be interactive before the early module runs.
    const path: Node[] = [];
    for (let node: Node | null = deepActiveElement(); node;) {
      path.push(node);
      node = node instanceof scope.ShadowRoot ? node.host : node.parentNode;
    }
    rememberFocus(path);
  }

  function focusOut(event: FocusEvent) {
    const bookmark = focused;
    if (!bookmark || event.composedPath()[0] !== bookmark.node) return;
    if (event.relatedTarget) {
      focused = undefined;
      return;
    }
    readSelection(bookmark);
    // Some browsers report a null related target before running the Shell's
    // disconnected callback. Let synchronous removal classify the blur.
    scope.queueMicrotask(() => {
      if (focused === bookmark && !bookmark.moving && deepActiveElement() !== bookmark.node) focused = undefined;
    });
  }

  function restoreFocus(registration: Registration) {
    const bookmark = focused;
    if (!bookmark?.moving || bookmark.registration !== registration) return;
    focused = undefined;
    const { node, root, host, selection } = bookmark;
    if (host !== registration.host || !host.isConnected || !node.isConnected || node.getRootNode() !== root) return;
    const active = deepActiveElement();
    if (active !== node && active && active.localName !== 'body' && active.localName !== 'html') return;
    if (active !== node) node.focus({ preventScroll: true });
    else {
      bookmark.moving = false;
      focused = bookmark;
    }
    if (selection && deepActiveElement() === node && selection.editor.selectionStart !== null) {
      selection.editor.setSelectionRange(selection.start, selection.end, selection.direction);
    }
  }

  function setReadyToken(shell: Element, token: 'attached' | 'mounting', value: boolean) {
    const tokens = new Set((shell.getAttribute('data-awc-ready') ?? '').split(/\s+/).filter(Boolean));
    if (tokens.has(token) === value) return;
    if (value) tokens.add(token);
    else tokens.delete(token);
    if (tokens.size) shell.setAttribute('data-awc-ready', [...tokens].join(' '));
    else shell.removeAttribute('data-awc-ready');
  }
  function finishLease(reg: Registration): HostLease | undefined {
    const lease = reg.lease;
    if (!lease) return;
    lease.observer.disconnect();
    lease.registration = undefined;
    reg.lease = undefined;
    if (reg.shell && lease.attached) setReadyToken(reg.shell, 'attached', false);
    return lease;
  }
  function releaseHold(reg: Registration) {
    if (!reg.valid) return;
    reg.holds--;
    if (!reg.holds && reg.expired && !reg.shell?.isConnected) drop(reg);
  }
  function endRestoreHold(reg: Registration) {
    const hold = reg.restore;
    if (!hold) return;
    reg.restore = undefined;
    if (hold.timer !== undefined) {
      scope.clearTimeout(hold.timer);
      detachedRestoreCount--;
    }
    releaseHold(reg);
  }
  function rememberRestoreState(id: string, state: number) {
    if (!restoreWindows.has(id) && restoreWindows.size === MAX_RESTORE_WINDOW_RECORDS) {
      const oldest = restoreWindows.keys().next().value;
      if (oldest !== undefined) restoreWindows.delete(oldest);
    }
    // Updating a record does not move it to the end of the insertion order.
    restoreWindows.set(id, state);
  }
  function enrollRestoreHold(reg: Registration, shell: Element) {
    if (shell.hasAttribute('data-awc-attach') || restoreSources.has(shell)) return;
    const hint = shell.getAttribute('data-awc-restore') ?? '';
    const match = /^(server|webAssembly|auto):([1-9][0-9]{0,9})$/.exec(hint);
    if (!match || match[0] !== hint) return;
    const [, runtime, digits] = match;
    const ceilingMs = Number(digits);
    if (ceilingMs > 2_147_483_647) return;
    const state = restoreWindows.get(reg.id) ?? 0;
    restoreSources.add(shell);
    if (state & restoreEnrolled) return;
    rememberRestoreState(reg.id, state | restoreEnrolled);
    const runtimeMask = runtime === 'server' ? restoreRuntimes.server
      : runtime === 'webAssembly' ? restoreRuntimes.webAssembly : bothRestoreRuntimes;
    if ((state & runtimeMask) === runtimeMask) return;
    reg.restore = { runtimeMask, releasedMask: state & bothRestoreRuntimes, ceilingMs };
    reg.holds++;
  }
  function drop(reg: Registration) {
    if (focused?.registration === reg) focused = undefined;
    reg.valid = false;
    endRestoreHold(reg);
    if (registrations.get(reg.id) === reg) registrations.delete(reg.id);
    if (reg.shell && byShell.get(reg.shell) === reg) byShell.delete(reg.shell);
    const lease = finishLease(reg);
    if (reg.shell && reg.mounting) setReadyToken(reg.shell, 'mounting', false);
    reg.shell = undefined;
    reg.host = undefined;
    if (lease) {
      try { lease.onRemoved(); } catch (error) { logUnexpected(scope, error); }
    }
  }
  function hostIn(shell: Element): Element | undefined {
    const kind = shell.getAttribute('data-awc-kind');
    const hosts = Array.from(shell.children).filter(child => child.localName === kind);
    return hosts.length === 1 ? hosts[0] : undefined;
  }
  const shellKinds = new Set(['awc-navigation-bar', 'awc-navigation-rail', 'awc-breadcrumbs', 'awc-tabs', 'awc-stepper', 'awc-app-bar', 'awc-text-field', 'awc-checkbox', 'awc-time-picker', 'awc-color-picker', 'awc-transfer-list', 'awc-radio', 'awc-avatar', 'awc-list', 'awc-organization-chart', 'awc-toolbar', 'awc-accordion', 'awc-card', 'awc-badge', 'awc-chip', 'awc-date-picker', 'awc-divider', 'awc-loading-indicator', 'awc-meter', 'awc-progress-indicator', 'awc-skeleton', 'awc-status-dot', 'awc-select', 'awc-autocomplete', 'awc-search', 'awc-otp-field', 'awc-rating', 'awc-number-field', 'awc-slider', 'awc-switch', 'awc-button', 'awc-fab', 'awc-icon-button', 'awc-split-button', 'awc-button-group', 'awc-segmented-button-set', 'awc-multi-select']);
  // MdRadioGroup's one library-owned native radiogroup, retained by the same Shell lease.
  shellKinds.add('div');
  shellKinds.add('awc-table');
  shellKinds.add('awc-table-container');
  shellKinds.add('awc-sparkline');
  shellKinds.add('awc-area-chart');
  shellKinds.add('awc-bar-chart');
  shellKinds.add('awc-line-chart');
  shellKinds.add('awc-pie-chart');
  shellKinds.add('awc-dialog');
  shellKinds.add('awc-bottom-sheet');
  shellKinds.add('awc-side-sheet');
  shellKinds.add('awc-snackbar');
  shellKinds.add('awc-menu');
  shellKinds.add('awc-fab-menu');
  shellKinds.add('awc-tooltip');
  function supportsShell(shell: Element) {
    return shellKinds.has(shell.getAttribute('data-awc-kind') ?? '');
  }
  function canRegisterEmptyShell(shell: Element) {
    return supportsShell(shell) &&
      shell.getAttribute('data-awc-mode') === 'shell' &&
      (shell.childNodes.length === 0 || hasOwnedEmptyShellNotice(shell));
  }
  function canMount(shell: Element) {
    return shell.childNodes.length === 0 && canRegisterEmptyShell(shell);
  }
  function stillOwns(reg: Registration) {
    return !!reg.shell && reg.shell.getAttribute('data-awc-id') === reg.id &&
      (reg.host ? hostIn(reg.shell) === reg.host : canRegisterEmptyShell(reg.shell) || (!!reg.restore && !!hostIn(reg.shell)));
  }
  function publishAttachment(reg: Registration, lease: HostLease) {
    if (!lease.attached || !reg.shell) return;
    if (reg.mounting) {
      // A locally created host stays hidden until Core has rendered the
      // suppressed snapshot and completed its own motion-readiness fence.
      const host = reg.host!;
      if (!host.hasAttribute(coreMotionReady)) {
        lease.observer.observe(host, { attributes: true, attributeFilter: [coreMotionReady] });
        return;
      }
      reg.mounting = false;
      setReadyToken(reg.shell, 'mounting', false);
    }
    if (reg.host instanceof scope.HTMLElement) completeCatalogStartup(scope, reg.host);
    setReadyToken(reg.shell, 'attached', true);
  }
  function bindLease(reg: Registration, lease: HostLease) {
    reg.lease = lease;
    lease.registration = reg;
    lease.observer.observe(reg.shell!, { childList: true, attributes: true, attributeFilter: ['data-awc-kind', 'data-awc-mode'] });
    publishAttachment(reg, lease);
  }
  function connect(shell: Element) {
    const id = shell.getAttribute('data-awc-id');
    const former = byShell.get(shell);
    if (former && former.id !== id) drop(former);
    if (!isControlId(id)) return;
    let old = registrations.get(id);
    if (old && !old.pendingTransfer && !stillOwns(old)) {
      drop(old); old = undefined;
    }
    if (old && old.shell !== shell && old.shell?.isConnected) {
      if (!duplicates.has(shell)) {
        duplicates.add(shell);
        const tag = old.host?.localName ?? 'awc-shell';
        reporter.report(diagnostics.duplicateControlIdentity, [tag]);
      }
      return;
    }
    if (old?.shell === shell && old.pendingTransfer) return;
    const kind = shell.getAttribute('data-awc-kind');
    const host = hostIn(shell);
    if (host instanceof scope.HTMLElement) prepareCatalogStartup(scope, host);
    if (!host && shell.childNodes.length === 0 && old && old.shell !== shell && old.host?.localName === kind && old.shell) {
      const children = Array.from(old.shell.childNodes);
      const retainedHost = old.host;
      // The lease follows the host. Holds and disconnect timers still belong to the source registration.
      const lease = finishLease(old);
      // Reserve the destination before append can run custom-element callbacks.
      const transfer: Registration = {
        id, shell, host: retainedHost, holds: 0, expired: false, valid: true,
        pendingTransfer: true, mounting: old.mounting,
      };
      if (focused?.registration === old && focused.host === retainedHost) {
        focused.registration = transfer;
        focused.moving = true;
      }
      drop(old);
      registrations.set(id, transfer); byShell.set(shell, transfer);
      if (lease) {
        transfer.lease = lease;
        lease.registration = transfer;
      }
      if (transfer.mounting) setReadyToken(shell, 'mounting', true);
      shell.append(...children);
      transfer.pendingTransfer = false;
      // Rekeying or a newer registration invalidates this captured generation.
      if (!transfer.valid || registrations.get(id) !== transfer || byShell.get(shell) !== transfer) return;
      if (hostIn(shell) !== transfer.host) drop(transfer);
      else {
        if (lease && transfer.lease === lease) {
          bindLease(transfer, lease);
          if (lease.attached) restoreFocus(transfer);
        }
        if (shell.isConnected) {
          connect(shell);
          // Pending catalog editors already accept native input. Restore their
          // bookmark at transfer, before asynchronous managed attachment.
          if (transfer.valid && registrations.get(id) === transfer &&
              retainedHost instanceof scope.HTMLElement && capturesCatalogDraft(retainedHost)) {
            const draft = readCatalogDraft(scope, retainedHost);
            restoreFocus(transfer);
            // Core blur normalization can collapse the ownership bookmark;
            // retain the range from the accepted draft in the same task.
            if (draft) restoreCatalogDraftSelection(retainedHost, draft);
          }
        }
      }
      return;
    }
    if (!host && !canRegisterEmptyShell(shell)) {
      if (old?.shell === shell) drop(old);
      if (!invalid.has(shell)) { invalid.add(shell); reporter.report(diagnostics.ownershipConflict, []); }
      return;
    }
    if (old?.shell === shell && (old.host === host || (old.restore && !old.host))) {
      old.host = host;
      old.expired = false;
      return;
    }
    if (old) drop(old);
    const reg: Registration = { id, shell, host, holds: 0, expired: false, valid: true, pendingTransfer: false };
    registrations.set(id, reg); byShell.set(shell, reg);
    enrollRestoreHold(reg, shell);
  }
  class Shell extends scope.HTMLElement {
    static get observedAttributes() { return ['data-awc-id', 'data-awc-kind', 'data-awc-mode', 'data-awc-chart-height']; }
    connectedCallback() { connect(this); }
    attributeChangedCallback(name: string, _previous: string | null, value: string | null) {
      if (name === 'data-awc-chart-height') {
        // Only write this internal layout property. CSSOM applies it under style-src-attr 'none'.
        if (value) this.style.setProperty('--awc-blazor-chart-height', value);
        else this.style.removeProperty('--awc-blazor-chart-height');
        return;
      }
      const old = byShell.get(this);
      if (old && old.id !== this.getAttribute('data-awc-id')) drop(old);
      if (this.isConnected) connect(this);
    }
    disconnectedCallback() {
      const reg = byShell.get(this);
      if (!reg) return;
      // Children streamed after connectedCallback may only now be present.
      const restore = reg.restore;
      if (restore) {
        reg.host ??= hostIn(this);
        if (!reg.host) endRestoreHold(reg);
        else if (restore.timer === undefined) {
          if (detachedRestoreCount >= MAX_RESTORE_WINDOW_RECORDS) endRestoreHold(reg);
          else {
            restore.timer = scope.setTimeout(() => endRestoreHold(reg), restore.ceilingMs);
            detachedRestoreCount++;
          }
        }
      }
      if (focused?.registration === reg) {
        readSelection(focused);
        focused.moving = true;
      }
      scope.setTimeout(() => {
        if (!reg.valid || reg.shell?.isConnected) return;
        reg.expired = true;
        if (!reg.holds) drop(reg);
      }, 0);
    }
  }
  Object.defineProperty(Shell, shellKey, { value: PROTOCOL_VERSION });
  const store: OwnershipStore = Object.freeze({
    version: PROTOCOL_VERSION, installedBy: entry, installed: true, shellConstructor: Shell,
    host: (id: string) => registrations.get(id)?.host,
    controlIds: () => Array.from(registrations.keys()),
    hold(id: string) {
      let reg = registrations.get(id);
      if (reg) reg.holds++;
      return () => {
        if (!reg) return;
        const held = reg; reg = undefined;
        releaseHold(held);
      };
    },
    releaseRestoreWindow(runtime: string, controlIds: readonly string[]) {
      if (runtime !== 'server' && runtime !== 'webAssembly') throw new TypeError('Unknown restore window runtime');
      if (!areRestoreWindowIds(controlIds)) throw new TypeError('Invalid restore window control ids');
      const bit = restoreRuntimes[runtime];
      for (const id of controlIds) {
        const reg = registrations.get(id);
        const hold = reg?.restore;
        const state = (restoreWindows.get(id) ?? 0) | bit;
        rememberRestoreState(id, hold ? state | hold.releasedMask | restoreEnrolled : state);
        if (!reg || !hold) continue;
        hold.releasedMask |= bit;
        // Auto can have entries in both maps even when only one renderer will
        // claim it. An unclaimed Auto host stays eligible for the other map.
        if ((hold.releasedMask & hold.runtimeMask) === hold.runtimeMask) endRestoreHold(reg);
      }
    },
    bindRestoreRuntime(controlId: string, attachId: string, runtime: string) {
      if (runtime !== 'server' && runtime !== 'webAssembly') return;
      const reg = registrations.get(controlId);
      if (reg?.restore?.runtimeMask !== bothRestoreRuntimes ||
          reg.shell?.getAttribute('data-awc-attach') !== attachId) return;
      const bit = restoreRuntimes[runtime];
      reg.restore.runtimeMask = bit;
      if (reg.restore.releasedMask & bit) endRestoreHold(reg);
    },
    clearRestoreHistory() { restoreWindows.clear(); },
    registerShellKind(tag: string) { shellKinds.add(tag); },
    validateShell(id: string, attachId: string) {
      if (!isControlId(id) || !isControlId(attachId)) throw new TypeError('Control and Shell locator must be GUID-N');
      const matches = scope.document.querySelectorAll('awc-shell[data-awc-attach="' + attachId + '"]');
      const shell = matches[0];
      if (matches.length !== 1 || !(shell instanceof Shell) || !shell.isConnected ||
          shell.getAttribute('data-awc-id') !== id || !supportsShell(shell) ||
          shell.getAttribute('data-awc-mode') !== 'shell' || !(hostIn(shell) || canMount(shell))) {
        throw new Error('AWC interactive Shell is unavailable');
      }

      const incumbent = registrations.get(id);
      if (incumbent?.shell !== shell && incumbent?.shell?.isConnected && stillOwns(incumbent)) return 'duplicate';
      if (incumbent?.shell !== shell) connect(shell);

      const current = byShell.get(shell);
      if (!current || current !== registrations.get(id) || current.pendingTransfer || !shell.isConnected ||
          shell.getAttribute('data-awc-attach') !== attachId || !stillOwns(current)) {
        throw new Error('AWC interactive Shell lost ownership');
      }
      return 'connected';
    },
    kind(id: string) { return registrations.get(id)?.shell?.getAttribute('data-awc-kind') ?? undefined; },
    claimShell(id: string, tag: string, onRemoved: () => void) {
      const reg = registrations.get(id);
      const shell = reg?.shell;
      if (!reg || !shell?.isConnected || reg.pendingTransfer || reg.lease || !stillOwns(reg) ||
          shell.getAttribute('data-awc-kind') !== tag) return;
      let host = reg.host ?? hostIn(shell);
      if (host) reg.host = host;
      else {
        if (!canMount(shell)) return;
        host = scope.document.createElement(tag);
        if (!reg.valid || !shell.isConnected || !canMount(shell) || !stillOwns(reg)) return;
        reg.host = host;
        reg.mounting = true;
        setReadyToken(shell, 'mounting', true);
        try {
          shell.append(host);
        } catch (error) {
          if (reg.valid) drop(reg);
          throw error;
        }
        if (!reg.valid || reg.shell !== shell || !shell.isConnected || !stillOwns(reg)) {
          if (reg.valid) drop(reg);
          return;
        }
      }
      const lease: HostLease = {
        registration: reg,
        attached: false,
        onRemoved,
        observer: new scope.MutationObserver(() => {
          const current = lease.registration;
          if (!current || current.pendingTransfer) return;
          if (stillOwns(current)) publishAttachment(current, lease);
          else drop(current);
        }),
      };
      bindLease(reg, lease);
      return {
        host: host as HTMLElement,
        markAttached() {
          const current = lease.registration;
          if (current?.shell && !current.pendingTransfer) {
            restoreFocus(current);
            if (lease.registration !== current || !current.shell) return;
            lease.attached = true;
            publishAttachment(current, lease);
          }
        },
        release() {
          const current = lease.registration;
          if (current) finishLease(current);
        },
      };
    },
    ...reporter,
  });
  Object.defineProperty(scope, ownershipKey, { value: store });
  scope.customElements.define('awc-shell', Shell);
  scope.document.addEventListener('focusin', event => rememberFocus(event.composedPath()), true);
  scope.document.addEventListener('focusout', focusOut, true);
  scope.document.addEventListener('selectionchange', () => {
    if (focused && !focused.moving && deepActiveElement() === focused.node) readSelection(focused);
  });
  seedFocus();
  if (meta) {
    observeEnhancedAdoption(scope, () => {
      const next = readCompatibility(scope);
      return next?.library === meta.library && next.core === meta.core && next.protocol === meta.protocol;
    }, shell => {
      const host = hostIn(shell);
      if (!host && !canMount(shell)) return;
      let reg = byShell.get(shell);
      if (!reg || reg.host !== host) {
        connect(shell);
        reg = byShell.get(shell);
      }
      if (!reg?.valid || reg.pendingTransfer || !stillOwns(reg) || !(reg.host instanceof scope.HTMLElement)) return;
      if (reg.lease) publishAttachment(reg, reg.lease);
      return reg.host;
    }, error => logUnexpected(scope, error));
  }
  runFeatures(store);
  return store;

  function runFeatures(store: OwnershipStore) {
    let names = globals[stateKey] as Set<string> | undefined;
    if (!names) { names = new Set(); Object.defineProperty(scope, stateKey, { value: names }); }
    for (const feature of features) {
      if (names.has(feature.name)) continue;
      names.add(feature.name);
      try { feature.install({ window: scope, store }); } catch (error) { logUnexpected(scope, error); }
    }
  }
}
