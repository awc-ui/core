import { textFieldDraftCapture, type TextFieldDraft } from "./draft-capture";
import type { OwnershipFeature } from "./ownership";

const storageName = "awc.blazor.drafts.v1";
const draftRecoveryKey = Symbol.for("awc.blazor.draft-recovery.v1");
const draftAttribute = "data-awc-draft-key";
const claimAttribute = "data-awc-draft-claim";
const maxDraftLength = 4096;
const maxStoredLength = 128_000;
const maxEntries = 16;
const lifetime = 15 * 60 * 1000;
const nativeEditor = "input[part~=input],textarea[part~=input]";
const sensitiveAutocomplete = /(?:^|\s)(?:off|one-time-code|new-password|current-password|cc-\S*)(?:\s|$)/i;

export type DraftStorageScope = Partial<Pick<Window, "sessionStorage">>;

interface SavedDraft {
  readonly key: string;
  readonly baseline: string;
  readonly text: string;
  readonly expires: number;
  readonly requiresConfirmation?: true;
}

// This is the only access to browser storage. Storage restrictions or quotas
// can disable recovery and must not block startup or the requested reload.
function sessionDraftStorage(scope: DraftStorageScope): Storage | undefined {
  try { return scope.sessionStorage; } catch { return; }
}

function fingerprint(value: string): string {
  let result = 14695981039346656037n;
  for (let index = 0; index < value.length; index++) {
    result = ((result ^ BigInt(value.charCodeAt(index))) * 1099511628211n) & 18446744073709551615n;
  }
  return result.toString(16).padStart(16, "0");
}

function recoveryKey(host: HTMLElement): string | undefined {
  const shell = host.parentElement;
  const claim = shell?.getAttribute(claimAttribute);
  const isolation = shell?.getAttribute(draftAttribute);
  if (shell?.localName !== "awc-shell" || !claim || !/^[a-f0-9]{16}\.0$/.test(claim) ||
      !isolation || !/^[a-f0-9]{64}$/.test(isolation)) return;

  const doc = shell.ownerDocument;
  if (doc.readyState === "loading") return;
  const form = shell.closest("form");
  const formIdentity = form?.getAttribute("name") || form?.getAttribute("id");
  if (form && !formIdentity) return;

  // A second DOM claim may have a different ordinal. The prerender and its
  // interactive replacement can coexist briefly with the same control ID.
  const ids = new Set<string | null>();
  const prefix = claim.slice(0, 17);
  for (const other of doc.querySelectorAll("awc-shell[data-awc-draft-claim]")) {
    const candidate = other.getAttribute(claimAttribute);
    if (candidate?.startsWith(prefix)) ids.add(other.getAttribute("data-awc-id"));
    if (ids.size > 1) return;
  }
  const path = doc.URL.split("#", 1)[0];
  if (path.length > 2048 || doc.baseURI.length > 2048 || (formIdentity?.length ?? 0) > 256) return;
  return fingerprint(JSON.stringify([doc.baseURI.split("#", 1)[0], path, formIdentity ?? "", claim, isolation]));
}

function readRecords(storage: Storage, now: number): SavedDraft[] {
  try {
    const raw = storage.getItem(storageName);
    if (!raw || raw.length > maxStoredLength) return [];
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values) || values.length > maxEntries) return [];
    return values.filter((candidate): candidate is SavedDraft => {
      if (typeof candidate !== "object" || candidate === null) return false;
      const { key, baseline, text, expires, requiresConfirmation } = candidate as Record<string, unknown>;
      return typeof key === "string" && /^[a-f0-9]{16}$/.test(key) &&
        typeof baseline === "string" && /^[a-f0-9]{16}$/.test(baseline) &&
        typeof text === "string" && text.length <= maxDraftLength &&
        typeof expires === "number" && Number.isFinite(expires) && expires > now && expires <= now + lifetime &&
        (requiresConfirmation === undefined || requiresConfirmation === true);
    });
  } catch { return []; }
}

function writeRecords(storage: Storage, input: SavedDraft[]): void {
  try {
    if (!input.length) {
      storage.removeItem(storageName);
      return;
    }
    const records = input.slice(-maxEntries);
    let json = JSON.stringify(records);
    while (json.length > maxStoredLength && records.length > 1) {
      records.shift();
      json = JSON.stringify(records);
    }
    storage.setItem(storageName, json);
  } catch { /* Keep the existing explicit warning if storage rejects. */ }
}

function eligibleEditor(host: HTMLElement): HTMLInputElement | HTMLTextAreaElement | undefined {
  const editor = host.shadowRoot?.querySelector<HTMLInputElement | HTMLTextAreaElement>(nativeEditor);
  if (!editor || editor.type === "password" || editor.type === "file" ||
      sensitiveAutocomplete.test(editor.autocomplete) || editor.disabled || editor.readOnly) return;
  return editor;
}

interface DraftCandidate {
  readonly shell: HTMLElement;
  readonly isolation: string;
  readonly value: Omit<SavedDraft, "expires">;
}

function readCandidate(host: HTMLElement, draft: TextFieldDraft | undefined, committed?: string, originalKey?: string): DraftCandidate | undefined {
  if (!draft || draft.composing || draft.text.length > maxDraftLength) return;
  const editor = eligibleEditor(host);
  const shell = host.parentElement;
  const isolation = shell?.getAttribute(draftAttribute);
  if (!editor || !shell || !isolation) return;
  const key = originalKey ?? recoveryKey(host);
  if (!key) return;
  const baseline = committed ?? (host.hasAttribute("data-awc-browser-early")
    ? host.getAttribute("value") ?? ""
    : editor.defaultValue);
  if (baseline === draft.text) return;
  return { shell, isolation, value: {
    key, baseline: fingerprint(baseline), text: draft.text,
    ...(committed === undefined ? {} : { requiresConfirmation: true }),
  } };
}

function writeCandidates(scope: DraftStorageScope, candidates: Iterable<DraftCandidate>): void {
  const storage = sessionDraftStorage(scope);
  if (!storage) return;
  const now = Date.now();
  const records = readRecords(storage, now);
  let changed = false;
  for (const candidate of candidates) {
    if (candidate.shell.getAttribute(draftAttribute) !== candidate.isolation) continue;
    const value = candidate.value;
    const previous = records.findIndex(record => record.key === value.key);
    if (previous >= 0) {
      const stored = records[previous];
      if (stored.text === value.text && stored.baseline === value.baseline &&
          stored.requiresConfirmation === value.requiresConfirmation) continue;
      records.splice(previous, 1);
    }
    records.push({ ...value, expires: now + lifetime });
    changed = true;
  }
  if (changed) writeRecords(storage, records);
}

function pendingRecovery(scope: DraftStorageScope): Map<HTMLElement, DraftCandidate> | undefined {
  const globals = scope as Record<symbol, Map<HTMLElement, DraftCandidate> | undefined>;
  return globals[draftRecoveryKey];
}

/** Take the address and form namespace at edit time, before Enhanced navigation mutates the page. */
export const textFieldDraftRecoveryFeature: OwnershipFeature = {
  name: "text-field-draft-recovery",
  install({ window: scope }) {
    const capture = textFieldDraftCapture(scope);
    if (!capture || pendingRecovery(scope)) return;
    const drafts = new Map<HTMLElement, DraftCandidate>();
    Object.defineProperty(scope, draftRecoveryKey, { value: drafts });

    const document = scope.document;
    const observer = new scope.MutationObserver(() => {
      const removed: DraftCandidate[] = [];
      for (const [host, draft] of drafts) {
        if (host.isConnected) continue;
        removed.push(draft);
        drafts.delete(host);
      }
      if (removed.length > 0) writeCandidates(scope, removed);
      if (!drafts.size) observer.disconnect();
    });

    function remember(host: HTMLElement, draft: TextFieldDraft | undefined) {
      const candidate = readCandidate(host, draft);
      if (!candidate) {
        drafts.delete(host);
        if (!drafts.size) observer.disconnect();
        return;
      }
      if (!drafts.size) observer.observe(document, { childList: true, subtree: true });
      drafts.delete(host);
      drafts.set(host, candidate);
      if (drafts.size > maxEntries) {
        const oldest = drafts.keys().next();
        if (!oldest.done) drafts.delete(oldest.value);
      }
    }

    capture.observe(remember);
    for (const host of document.querySelectorAll<HTMLElement>("awc-shell[data-awc-draft-key] > awc-text-field")) {
      remember(host, capture.read(host));
    }
  },
};

/** Store captured pre-attachment drafts synchronously before leaving this document. */
export function persistStartupDrafts(scope: DraftStorageScope, document: Document): void {
  const capture = textFieldDraftCapture(scope);
  if (!capture) return;
  const pending = pendingRecovery(scope);
  const candidates = new Map(pending);
  for (const host of document.querySelectorAll<HTMLElement>("awc-shell[data-awc-draft-key] > awc-text-field")) {
    if (candidates.has(host)) continue;
    const candidate = readCandidate(host, capture.read(host));
    if (candidate) candidates.set(host, candidate);
  }
  writeCandidates(scope, candidates.values());
}

/** An interactive draft may have committed on the retired circuit. Restore only by user action. */
export function persistUnacknowledgedText(scope: DraftStorageScope, host: HTMLElement, text: string, committed: string): void {
  const candidate = readCandidate(host, { text, composing: false }, committed);
  if (candidate) writeCandidates(scope, [candidate]);
}

/** Capture the address and form while the Edit's Shell is still in the DOM. */
export function prepareUnacknowledgedText(
  scope: DraftStorageScope, host: HTMLElement, text: string,
): ((committed: string) => void) | undefined {
  if (!host.isConnected || text.length > maxDraftLength || !eligibleEditor(host)) return;
  const key = recoveryKey(host);
  const shell = host.parentElement;
  if (!key || !shell) return;
  const id = shell.getAttribute("data-awc-id");
  const claim = shell.getAttribute(claimAttribute);
  const isolation = shell.getAttribute(draftAttribute);

  return committed => {
    const current = host.parentElement;
    if (!current || current.getAttribute("data-awc-id") !== id ||
        current.getAttribute(claimAttribute) !== claim || current.getAttribute(draftAttribute) !== isolation) return;
    const candidate = readCandidate(host, { text, composing: false }, committed, key);
    if (candidate) writeCandidates(scope, [candidate]);
  };
}

export interface RecoveredTextFieldDraft {
  readonly draft: TextFieldDraft;
  readonly requiresConfirmation: boolean;
  readonly discard: () => void;
}

/** Offer recovery only against the model baseline captured during the earlier edit. */
export function recoverStartupDraft(
  scope: DraftStorageScope, host: HTMLElement, baseline: string,
): RecoveredTextFieldDraft | undefined {
  const key = recoveryKey(host);
  const storage = key && sessionDraftStorage(scope);
  if (!storage) return;
  const records = readRecords(storage, Date.now());
  const saved = records.find(record => record.key === key);
  if (!saved) return;

  const discard = () => writeRecords(storage, readRecords(storage, Date.now()).filter(record =>
    record.key !== saved.key || record.expires !== saved.expires || record.text !== saved.text));
  if (saved.baseline !== fingerprint(baseline)) {
    discard();
    return;
  }
  return { draft: { text: saved.text, composing: false }, requiresConfirmation: saved.requiresConfirmation === true, discard };
}
