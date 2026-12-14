import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { persistStartupDrafts, persistUnacknowledgedText, recoverStartupDraft, textFieldDraftFeature, textFieldDraftRecoveryFeature } = await loadModules([
  "./client/src/draft-storage.ts", "./client/src/draft-capture.ts",
]);
const storageName = "awc.blazor.drafts.v1";
const claim = "0011223344556677";
const isolation = "a".repeat(64);

async function fixture(t, url = "https://example.test/app/order/1") {
  const { window } = new JSDOM('<base href="/app/">', { url });
  t.after(() => window.close());
  if (window.document.readyState === "loading") {
    await new Promise(resolve => window.document.addEventListener("DOMContentLoaded", resolve, { once: true }));
  }
  const add = (options = {}) => {
    const { ordinal = 0, scope = isolation, controlId = "zz", type = "text", autocomplete = "", value = "Initial", parent = window.document.body } = options;
    const shell = window.document.createElement("awc-shell");
    shell.setAttribute("data-awc-kind", "awc-text-field");
    shell.setAttribute("data-awc-draft-claim", `${claim}.${ordinal}`);
    if (scope) shell.setAttribute("data-awc-draft-key", scope);
    shell.setAttribute("data-awc-id", controlId);
    const host = window.document.createElement("awc-text-field");
    const editor = window.document.createElement("input");
    editor.setAttribute("part", "input");
    editor.type = type;
    editor.autocomplete = autocomplete;
    editor.defaultValue = value;
    host.attachShadow({ mode: "open" }).append(editor);
    shell.append(host);
    parent.append(shell);
    return {
      host,
      edit(text) {
        editor.value = text;
        host.dispatchEvent(new window.CustomEvent("mdInput", { composed: true, bubbles: true, detail: text }));
      },
    };
  };
  textFieldDraftFeature.install({ window });
  return { window, add, persist: () => persistStartupDrafts(window, window.document) };
}

test("restores one route-scoped draft and removes the consumed copy", async (t) => {
  const first = await fixture(t);
  const field = first.add();
  field.edit("Queued edit");
  first.persist();
  const record = first.window.sessionStorage.getItem(storageName);
  assert.ok(record);

  const siblingRoute = await fixture(t, "https://example.test/app/order/2");
  siblingRoute.window.sessionStorage.setItem(storageName, record);
  assert.equal(recoverStartupDraft(siblingRoute.window, siblingRoute.add().host, "Initial"), undefined);

  const next = await fixture(t);
  next.window.sessionStorage.setItem(storageName, record);
  const recovery = recoverStartupDraft(next.window, next.add().host, "Initial");
  assert.deepEqual(recovery?.draft, { text: "Queued edit", composing: false });
  recovery.discard();
  assert.equal(next.window.sessionStorage.getItem(storageName), null);
});

test("interactive recovery needs confirmation and uses the last committed model as its baseline", async (t) => {
  const first = await fixture(t);
  const field = first.add();
  persistUnacknowledgedText(first.window, field.host, "Last draft", "Later commit");
  const stored = first.window.sessionStorage.getItem(storageName);
  assert.ok(stored);

  const next = await fixture(t);
  next.window.sessionStorage.setItem(storageName, stored);
  const host = next.add().host;
  const recovery = recoverStartupDraft(next.window, host, "Later commit");
  assert.equal(recovery?.requiresConfirmation, true);
  assert.deepEqual(recovery?.draft, { text: "Last draft", composing: false });
  assert.equal(recoverStartupDraft(next.window, host, "Initial"), undefined);

  const sensitive = await fixture(t);
  const password = sensitive.add({ type: "password" }).host;
  persistUnacknowledgedText(sensitive.window, password, "Secret", "Initial");
  assert.equal(sensitive.window.sessionStorage.getItem(storageName), null);
});

test("a newer model baseline invalidates a stored draft for that field", async (t) => {
  const page = await fixture(t);
  const field = page.add();
  field.edit("Queued edit");
  page.persist();
  assert.ok(page.window.sessionStorage.getItem(storageName));
  assert.equal(recoverStartupDraft(page.window, field.host, "Changed baseline"), undefined);
  assert.equal(page.window.sessionStorage.getItem(storageName), null);
});

test("duplicate claims, unkeyed forms and unavailable storage produce no saved copy", async (t) => {
  const duplicate = await fixture(t);
  duplicate.add().edit("Queued edit");
  duplicate.add({ ordinal: 1, scope: null, controlId: "another" });
  duplicate.persist();
  assert.equal(duplicate.window.sessionStorage.getItem(storageName), null);

  const noFormName = await fixture(t);
  const form = noFormName.window.document.createElement("form");
  noFormName.window.document.body.append(form);
  noFormName.add({ parent: form }).edit("Queued edit");
  noFormName.persist();
  assert.equal(noFormName.window.sessionStorage.getItem(storageName), null);

  const denied = await fixture(t);
  const field = denied.add();
  field.edit("Queued edit");
  Object.defineProperty(denied.window, "sessionStorage", { get() { throw new Error("storage disabled"); } });
  assert.doesNotThrow(denied.persist);
  assert.equal(recoverStartupDraft(denied.window, field.host, "Initial"), undefined);
});

test("checks actual editor exclusions and size before writing drafts to browser storage", async (t) => {
  for (const options of [
    { type: "password" }, { autocomplete: "off" }, { autocomplete: "one-time-code" },
    { autocomplete: "new-password" }, { autocomplete: "section-card cc-number" },
    { autocomplete: "section-account current-password" }, { longValue: true },
  ]) {
    const page = await fixture(t);
    page.add(options).edit(options.longValue ? "a".repeat(4097) : "Sensitive");
    page.persist();
    assert.equal(page.window.sessionStorage.getItem(storageName), null, JSON.stringify(options));
  }
});

test("an opt-in scope cannot recover another account or record's saved draft", async (t) => {
  const first = await fixture(t);
  first.add().edit("Account A draft");
  first.persist();
  const stored = first.window.sessionStorage.getItem(storageName);
  assert.ok(stored);

  const second = await fixture(t);
  second.window.sessionStorage.setItem(storageName, stored);
  assert.equal(recoverStartupDraft(second.window, second.add({ scope: "b".repeat(64) }).host, "Initial"), undefined);

  const noOptIn = await fixture(t);
  noOptIn.add({ scope: null }).edit("No recovery scope");
  noOptIn.persist();
  assert.equal(noOptIn.window.sessionStorage.getItem(storageName), null);
});

test("release after an enhanced address change saves a draft only for its original route", async (t) => {
  const page = await fixture(t);
  textFieldDraftRecoveryFeature.install({ window: page.window });
  const originalField = page.add();
  originalField.edit("Draft on order 1");
  page.window.history.replaceState({}, "", "/app/order/2");
  originalField.host.parentElement.remove();
  await new Promise(resolve => page.window.queueMicrotask(resolve));
  assert.ok(page.window.sessionStorage.getItem(storageName));
  assert.equal(recoverStartupDraft(page.window, page.add().host, "Initial"), undefined);

  page.window.document.body.querySelector("awc-shell").remove();
  page.window.history.replaceState({}, "", "/app/order/1");
  assert.equal(recoverStartupDraft(page.window, page.add().host, "Initial")?.draft.text, "Draft on order 1");
});
