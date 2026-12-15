import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createSelectOptions } = await loadModules(["./client/src/select-options.ts"]);

function control(t, markup = "") {
  const { window } = new JSDOM(`<awc-select id="select">${markup}</awc-select>`);
  t.after(() => window.close());
  const host = window.document.getElementById("select");
  const options = () => [...host.children].filter(child => child.localName === "awc-select-option");
  let reports = 0;
  const apply = createSelectOptions(host, () => reports++);
  return { host, options, apply, reports: () => reports };
}

const option = (key, data = {}) => ({ key, data: { value: key, ...data } });

test("keeps a matching SSR option, replaces mismatched data, and leaves other slots alone", t => {
  const { host, options, apply, reports } = control(t, `
    <awc-select-option data-awc-child-key="a" value="a" label="Alpha"></awc-select-option>
    <awc-select-option data-awc-child-key="b" value="b" label="Stale"></awc-select-option>
    <span slot="dropdown-icon">Icon</span>`);
  const [a, b] = options();
  const icon = host.lastElementChild;
  const labels = apply([option("a", { label: "Alpha" }), option("b", { label: " <b>Beta</b> ", disabled: true })]);
  assert.equal(labels.get("b"), "<b>Beta</b>");
  assert.equal(labels.get("missing"), undefined);
  assert.equal(options()[0], a);
  assert.notEqual(options()[1], b);
  assert.equal(options()[1].getAttribute("label"), " <b>Beta</b> ");
  assert.equal(options()[1].hasAttribute("disabled"), true);
  assert.equal(options()[1].children.length, 0);
  assert.equal(host.contains(icon), true);
  assert.equal(reports(), 1);
});

test("updates, inserts, removes and reorders option carriers by key without replacing survivors", t => {
  const { apply, options, reports } = control(t);
  apply([option("a", { disabled: true }), option("b"), option("c")]);
  const [a, b, c] = options();
  apply([option("c"), option("d"), option("a", { label: "Updated" })]);
  const [first, added, last] = options();
  assert.deepEqual([first, last], [c, a]);
  assert.equal(added.getAttribute("value"), "d");
  assert.equal(a.getAttribute("label"), "Updated");
  assert.equal(a.hasAttribute("disabled"), false);
  assert.equal(b.parentElement, null);
  assert.equal(reports(), 0);
});

test("validates all data before changing the Core subtree", t => {
  const { host, apply } = control(t);
  apply([option("a")]);
  const markup = host.innerHTML;
  assert.throws(() => apply([option("a", { label: "New" }), option("b", { disabled: "yes" })]), /must be boolean/);
  assert.throws(() => apply([option("a", { onclick: "unsafe" })]), /unknown property/);
  assert.equal(host.innerHTML, markup);
});
