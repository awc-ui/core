import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules, readFixture } from "./support/bundle.mjs";
const { prepareCatalogProperties, loadCoreDefinition, catalogStartupFeature, installOwnership } = await loadModules([
  "./client/src/catalog-properties.ts", "./client/src/core-loader.ts", "./client/src/catalog-startup.ts", "./client/src/ownership.ts",
]);
function fixture(t) {
  const { window } = new JSDOM(`<awc-shell data-awc-id="${"a".repeat(32)}" data-awc-kind="awc-autocomplete" data-awc-mode="shell"><awc-autocomplete data-awc-catalog-pending inert="awc-catalog"></awc-autocomplete></awc-shell>`, { url: "https://example.test/" });
  t.after(() => window.close());
  return { window, shell: window.document.querySelector("awc-shell"), host: window.document.querySelector("awc-autocomplete") };
}
const carrier = (node, props) => node.setAttribute("data-awc-catalog-props", JSON.stringify(props));

test("restores exact non-reflected Core properties before the module defining a tag is imported", async t => {
  const f = fixture(t);
  const props = { options: [{ value: "a", label: "Apple" }], inputValue: "Apple", value: "a", multiple: false, virtualize: "never" };
  carrier(f.host, props);
  const root = f.host.attachShadow({ mode: "open" });
  const field = f.window.document.createElement("awc-text-field");
  root.append(field);
  carrier(field, { value: "Apple", label: "Fruit" });
  const sibling = f.window.document.createElement("awc-tab-panels");
  f.shell.append(sibling);
  carrier(sibling, { sizing: "stable" });
  let imports = 0;
  await loadCoreDefinition(f.window, { library: "1.1.0", core: "1.1.0", protocol: readFixture("catalog.json").protocol },
    "awc-autocomplete", async () => {
      imports++;
      for (const [name, value] of Object.entries(props)) assert.deepEqual(f.host[name], value);
      assert.equal(field.value, "Apple");
      assert.equal(sibling.sizing, "stable");
      return { defineCustomElement() { f.window.customElements.define("awc-autocomplete", class extends f.window.HTMLElement {}); } };
    }, { report() {} }, f.host);
  assert.equal(imports, 1);
  assert.equal(f.host.hasAttribute("data-awc-catalog-props"), false);
  f.host.value = "later";
  prepareCatalogProperties(f.shell);
  assert.equal(f.host.value, "later", "consumed startup data never overwrites later edits");
});

test("validates all property carriers before writing and rejects prototype or unknown members", t => {
  for (const payload of ['{"innerHTML":"unsafe"}', '{"options":[{"__proto__":{}}]}', '[]']) {
    const f = fixture(t);
    carrier(f.host, { value: "first" });
    const next = f.window.document.createElement("awc-autocomplete");
    next.setAttribute("data-awc-catalog-props", payload);
    f.shell.append(next);
    assert.throws(() => prepareCatalogProperties(f.shell));
    assert.equal(f.host.value, undefined);
    assert.equal(f.host.hasAttribute("data-awc-catalog-props"), true);
  }
});

test("bad startup data remains guarded with a visible recoverable failure and prevents loading", async t => {
  const f = fixture(t);
  f.window.console.error = () => {};
  f.host.setAttribute("data-awc-catalog-props", '{"innerHTML":"unsafe"}');
  installOwnership(f.window, "early", [catalogStartupFeature]);
  assert.equal(f.host.hasAttribute("inert"), true);
  assert.ok(f.shell.querySelector('[data-awc-startup-failure][role="alert"] button'));
  await assert.rejects(loadCoreDefinition(f.window, { library: "1.1.0", core: "1.1.0", protocol: 3 },
    "awc-autocomplete", () => assert.fail("invalid initial state must not load Core"), { report() {} }, f.host), /Invalid catalog/);
});


test("a nested carrier streamed after early registration is installed before demand loading", async t => {
  const f = fixture(t);
  installOwnership(f.window, "early", [catalogStartupFeature]);
  const child = f.window.document.createElement("awc-organization-chart");
  const nodes = [{ id: "root", name: "Root" }];
  carrier(child, { nodes });
  f.host.append(child);
  await loadCoreDefinition(f.window, { library: "1.1.0", core: "1.1.0", protocol: 3 }, "awc-autocomplete", async () => {
    assert.deepEqual(child.nodes, nodes);
    return { defineCustomElement() { f.window.customElements.define("awc-autocomplete", class extends f.window.HTMLElement {}); } };
  }, { report() {} }, f.host);
});


test("Search accepts only the adapter's fixed docked/bar startup settings", t => {
  const f = fixture(t);
  const search = f.window.document.createElement("awc-search");
  f.shell.append(search);
  const settings = { layout: "docked", trigger: "bar", triggerFor: "", voiceSearch: false };
  carrier(search, { ...settings, value: "forest" });
  prepareCatalogProperties(f.shell);
  for (const [name, value] of Object.entries(settings)) assert.equal(search[name], value);
  assert.equal(search.value, "forest");
  for (const bad of [{ layout: "full-screen" }, { trigger: "icon" }, { triggerFor: "other" },
    { voiceSearch: true }, { voiceSearch: "false" }, { triggerElement: null }]) {
    carrier(search, { ...settings, ...bad });
    assert.throws(() => prepareCatalogProperties(f.shell), /startup/);
    for (const [name, value] of Object.entries(settings)) assert.equal(search[name], value);
  }
});


test("MultiSelect restores only the adapter's fixed nonvirtualized startup mode", t => {
  const f = fixture(t);
  const select = f.window.document.createElement("awc-multi-select"); f.shell.append(select);
  carrier(select, { virtualize: "never" }); prepareCatalogProperties(f.shell);
  assert.equal(select.virtualize, "never");
  for (const value of ["auto", "always", false, null]) {
    carrier(select, { virtualize: value });
    assert.throws(() => prepareCatalogProperties(f.shell), /startup/);
    assert.equal(select.virtualize, "never");
  }
});
