import type { OwnershipFeature, OwnershipWindow } from "./ownership";

const draftCaptureKey = Symbol.for("awc.blazor.draft-capture.v1");
const nativeEditor = "input[part~=input],textarea[part~=input]";
const shellHosts = "awc-shell > awc-text-field";

export type Editor = HTMLInputElement | HTMLTextAreaElement;
type Selection = { readonly start: number; readonly end: number; readonly direction: "forward" | "backward" | "none" };
type Composition = { readonly start: number; readonly end: number; readonly shell: Element | null };
export interface TextFieldDraft {
  readonly committedValue?: string | number | null;
  readonly editorIndex?: number;
  readonly editorValues?: readonly string[];
  readonly text: string;
  readonly composing: boolean;
  readonly composition?: Composition;
  readonly selection?: Selection;
}

interface DraftCapture {
  read(host: HTMLElement): TextFieldDraft | undefined;
  seed(host: HTMLElement): void;
  forget(host: HTMLElement): void;
  rearm(host: HTMLElement, draft: TextFieldDraft | undefined): void;
  observe(observer: (host: HTMLElement, draft: TextFieldDraft | undefined) => void): void;
}

function activeShell(host: HTMLElement): boolean {
  const shell = host.parentElement;
  if (shell?.localName !== "awc-shell" || shell.getAttribute("data-awc-kind") !== "awc-text-field") return false;
  const ready = (shell.getAttribute("data-awc-ready") ?? "").split(/\s+/);
  return !ready.includes("attached") && !ready.includes("failed");
}

function editorOf(host: HTMLElement): Editor | undefined {
  return host.shadowRoot?.querySelector<Editor>(nativeEditor) ?? undefined;
}

function selectionOf(editor: Editor | undefined, text: string): Selection | undefined {
  if (!editor || editor.value !== text || editor.selectionStart === null || editor.selectionEnd === null) return;
  return { start: editor.selectionStart, end: editor.selectionEnd, direction: editor.selectionDirection ?? "none" };
}

/** Whether the current editor already shows the captured draft. */
export function hasNativeTextFieldDraft(host: HTMLElement, draft: TextFieldDraft): boolean {
  return editorOf(host)?.value === draft.text;
}

/** Retain selection only on the editor that actually kept or regained focus. */
export function restoreTextFieldDraftSelection(host: HTMLElement, draft: TextFieldDraft, restoreRange: boolean): void {
  const editor = editorOf(host);
  const composition = draft.composition;
  // A physical DOM rehome can end the browser's composition session even
  // though the same native editor regains focus. Select its retained candidate
  // so the next composition replaces the pending span rather than appending.
  const rehomedComposition = composition && composition.shell !== host.parentElement;
  const range = rehomedComposition ? { start: composition.start, end: composition.end, direction: "forward" as const }
    : restoreRange ? draft.selection : undefined;
  if (editor && range && host.shadowRoot?.activeElement === editor && editor.value === draft.text &&
      (editor.selectionStart !== range.start || editor.selectionEnd !== range.end || editor.selectionDirection !== range.direction)) {
    editor.setSelectionRange(range.start, range.end, range.direction);
  }
}

export interface DraftCapturePolicy {
  readonly selector: string;
  readonly seedOnce?: boolean;
  active(host: HTMLElement): boolean;
  owner(source: HTMLElement): HTMLElement | undefined;
  editor(host: HTMLElement): Editor | undefined;
  text(host: HTMLElement, editor: Editor): string;
  baseline(host: HTMLElement, editor: Editor): string;
  eventText(event: Event, host: HTMLElement): string | undefined;
  committedValue?(event: Event, host: HTMLElement): string | number | null | undefined;
  editorIndex?(host: HTMLElement, editor: Editor): number;
  editorValues?(host: HTMLElement): readonly string[] | undefined;
}

/** The same native selection/composition recorder serves baseline and catalog editors. */
export function createDraftCapture(document: Document, policy?: DraftCapturePolicy): DraftCapture {
  const active = policy?.active ?? activeShell;
  const editorFor = policy?.editor ?? editorOf;
  const owner = policy?.owner ?? ((source: HTMLElement) => source.localName === "awc-text-field"
    ? source : (source.getRootNode() as ShadowRoot).host as HTMLElement | undefined);
  const drafts = new WeakMap<HTMLElement, TextFieldDraft>();
  const seeded = new WeakSet<HTMLElement>();
  const selectionEditors = new WeakMap<HTMLElement, Editor>();
  let observe: ((host: HTMLElement, draft: TextFieldDraft | undefined) => void) | undefined;

  function captureSelection(event: Event): void {
    const editor = event.currentTarget as Editor;
    const root = editor.getRootNode() as ShadowRoot;
    const host = root.host && owner(root.host as HTMLElement);
    if (!host || root.activeElement !== editor || selectionEditors.get(host) !== editor || !active(host)) return;
    const draft = drafts.get(host);
    if (draft) remember(host, draft.text, draft.composing, draft.composition, draft.committedValue);
  }

  function watchSelection(host: HTMLElement, editor?: Editor): void {
    const previous = selectionEditors.get(host);
    if (editor === previous) return;
    previous?.removeEventListener("selectionchange", captureSelection);
    if (editor) {
      // Firefox and WebKit deliver the editor's selection change inside
      // its shadow root, with no corresponding event on the document.
      editor.addEventListener("selectionchange", captureSelection);
      selectionEditors.set(host, editor);
    } else {
      selectionEditors.delete(host);
    }
  }

  function remember(host: HTMLElement, text: string, composing: boolean, composition?: Composition, committedValue?: string | number | null): void {
    const saved = drafts.get(host);
    const editor = editorFor(host);
    const selection = selectionOf(editor, policy && editor ? editor.value : text) ?? (saved?.text === text ? saved.selection : undefined);
    watchSelection(host, editor);
    const editorValues = policy?.editorValues?.(host);
    const draft = { text, composing, composition, selection,
      ...(committedValue === undefined ? {} : { committedValue }),
      ...(policy?.editorIndex && editor ? { editorIndex: policy.editorIndex(host, editor) } : {}),
      ...(editorValues ? { editorValues } : {}) };
    drafts.set(host, draft);
    if (saved?.text !== text || saved?.composing !== composing) observe?.(host, draft);
  }

  function seed(host: HTMLElement): void {
    if (drafts.has(host) || !active(host) || (policy?.seedOnce && seeded.has(host))) return;

    // A declarative Shadow DOM editor can be edited before capture installs.
    // The browser-only editor instead receives its initial value as a Core
    // property; its native defaultValue can remain empty after that write.
    const editor = editorFor(host);
    if (!editor || editor.type === "file") return;
    // Once a catalog editor is observed, only input events can create a new
    // draft. Later Core hydration writes are not evidence of user editing.
    if (policy?.seedOnce) seeded.add(host);
    const baseline = policy ? policy.baseline(host, editor) : host.hasAttribute("data-awc-browser-early")
      ? host.getAttribute("value") ?? ""
      : editor.defaultValue;
    const text = policy ? policy.text(host, editor) : editor.value;
    if (text !== baseline) remember(host, text, false);
  }

  function capture(event: Event): void {
    const source = event.composedPath()[0] as HTMLElement | undefined;
    const host = source && owner(source);
    if (!host || (!policy && host.localName !== "awc-text-field") || !active(host)) return;

    const field = host as HTMLElement;
    const editor = editorFor(field);
    const previous = drafts.get(field);
    const eventText = policy ? policy.eventText(event, field)
      : event.type === "mdInput" && source === host && typeof (event as CustomEvent<unknown>).detail === "string"
        ? (event as CustomEvent<string>).detail : undefined;
    if (eventText !== undefined) {
      remember(field, eventText, previous?.composing ?? false, previous?.composition, policy?.committedValue?.(event, field));
    } else if (event.isTrusted && editor && source === editor && editor.type !== "file") {
      const start = editor.selectionStart;
      if (event.type === "compositionstart" && start !== null) {
        remember(field, policy ? policy.text(field, editor) : editor.value, true, { start, end: start, shell: field.parentElement });
        return;
      }

      const composing = event.type !== "compositionend" && (previous?.composing ?? false);
      const composition = composing ? previous?.composition : undefined;
      const data = (event as InputEvent | CompositionEvent).data;
      const candidate = composition && typeof data === "string"
        ? { ...composition, end: composition.start + data.length } : composition;
      remember(field, policy ? policy.text(field, editor) : editor.value, composing, candidate);
    }
  }

  document.addEventListener("input", capture, true);
  document.addEventListener("mdInput", capture, true);
  if (policy?.committedValue) document.addEventListener("mdChange", capture, true);
  document.addEventListener("compositionstart", capture, true);
  document.addEventListener("compositionend", capture, true);
  document.addEventListener("compositionupdate", capture, true);
  document.addEventListener("selectionchange", () => {
    const host = document.activeElement as HTMLElement | null;
    const draft = host && drafts.get(host);
    if (host && draft && active(host)) remember(host, draft.text, draft.composing, draft.composition, draft.committedValue);
  }, true);

  for (const host of document.querySelectorAll<HTMLElement>(policy?.selector ?? shellHosts)) seed(host);
  return {
    read: host => drafts.get(host),
    seed,
    forget(host) {
      watchSelection(host);
      drafts.delete(host);
      observe?.(host, undefined);
    },
    rearm(host, draft) {
      seeded.delete(host);
      if (draft) {
        drafts.set(host, draft);
        watchSelection(host, editorFor(host));
      } else {
        seed(host);
      }
    },
    observe(observer) { observe = observer; },
  };
}

/** Shared by the early and Library bundles; document listeners install once. */
export function textFieldDraftCapture(scope: object): DraftCapture | undefined {
  const globals = scope as Record<symbol, DraftCapture | undefined>;
  return globals[draftCaptureKey];
}

export const textFieldDraftFeature: OwnershipFeature = {
  name: "text-field-draft-capture",
  install({ window: scope }: { window: OwnershipWindow }) {
    if (!textFieldDraftCapture(scope)) {
      Object.defineProperty(scope, draftCaptureKey, { value: createDraftCapture(scope.document) });
    }
  },
};
