import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { applyTextFieldSlots } = await loadModules(["./client/src/text-field-slots.ts"]);

function field(t, content) {
  const { window } = new JSDOM(`<awc-shell><awc-text-field>${content}</awc-text-field></awc-shell>`);
  t.after(() => window.close());
  const host = window.document.querySelector("awc-text-field");
  return { window, host };
}

test("adopts the marked SSR icon and preserves its node through updates and rehome", (t) => {
  const { window, host } = field(t,
    '<span slot="leading-icon" data-awc-slot="leading-icon" class="material-symbols-outlined" aria-hidden="true">search</span>');
  const icon = host.firstElementChild;
  const observer = new window.MutationObserver(() => {});
  t.after(() => observer.disconnect());
  observer.observe(host, { childList: true, subtree: true });

  applyTextFieldSlots(host, new Map([["leading-icon", "search"]]));
  assert.deepEqual(observer.takeRecords(), []);
  applyTextFieldSlots(host, new Map([["leading-icon", "edit"]]));
  assert.equal(host.firstElementChild, icon);
  assert.equal(icon.textContent, "edit");

  const shell = window.document.createElement("awc-shell");
  window.document.body.append(shell);
  shell.append(host);
  applyTextFieldSlots(host, new Map([["leading-icon", "check"]]));
  assert.equal(host.firstElementChild, icon);
  assert.equal(icon.textContent, "check");
});

test("creates plain-text icons and removes only managed direct spans", (t) => {
  const { host } = field(t,
    '<div slot="awc-browser-placeholder" data-awc-browser-placeholder="awc-text-field">Preview</div>' +
    '<span slot="trailing-icon">Foreign icon</span>' +
    '<div slot="supporting-text"><span slot="error-icon" data-awc-slot="error-icon">Nested</span></div>' +
    '<span slot="speech-icon" data-awc-slot="speech-icon"><b>Authored markup</b></span>');
  const untouched = [...host.children];
  const literal = '<img src=x onerror=alert(1)>';
  applyTextFieldSlots(host, new Map([
    ["clear-icon", literal],
    ["trailing-icon", "do not replace"],
    ["speech-icon", "do not replace"],
    ["awc-browser-placeholder", "do not replace"],
  ]));

  const icon = host.lastElementChild;
  assert.deepEqual([...host.children], [...untouched, icon]);
  assert.equal(icon.localName, "span");
  assert.equal(icon.getAttribute("slot"), "clear-icon");
  assert.equal(icon.getAttribute("data-awc-slot"), "clear-icon");
  assert.equal(icon.getAttribute("aria-hidden"), "true");
  assert.equal(icon.className, "material-symbols-outlined");
  assert.equal(icon.textContent, literal);
  assert.equal(icon.children.length, 0);
  applyTextFieldSlots(host, new Map());
  assert.deepEqual([...host.children], untouched);
});

test("retains the first managed icon and drops only duplicate managed spans", (t) => {
  const { host } = field(t,
    '<span slot="leading-icon" data-awc-slot="leading-icon">search</span>' +
    '<span slot="leading-icon">Foreign</span>' +
    '<span slot="leading-icon" data-awc-slot="leading-icon">duplicate</span>');
  const [original, foreign] = host.children;

  applyTextFieldSlots(host, new Map([["leading-icon", "edit"]]));
  assert.deepEqual([...host.children], [original, foreign]);
  assert.equal(original.textContent, "edit");
  applyTextFieldSlots(host, new Map());
  assert.deepEqual([...host.children], [foreign]);
});
