import assert from "node:assert/strict";
import test from "node:test";
import { parseFragment } from "parse5";
import { renderControl } from "../../src/Awc.Blazor.Ssr/node/renderer.mjs";
import { validateCatalogRequest } from "../../src/Awc.Blazor.Ssr/node/catalog-renderer.mjs";
const attr = (node, name) => node.attrs?.find(attribute => attribute.name === name)?.value;
const elements = node => [node, ...(node.childNodes ?? []).flatMap(elements), ...(node.content ? elements(node.content) : [])];
for (const sizing of ["active", "stable"]) for (const selected of [0, 1]) {
  test(`SSR native ${sizing} panels expose only selected ${selected} as a tab stop`, async () => {
    const request = { kind: "catalog", props: { tag: "awc-tabs", snapshot: {
      presentation: {}, value: selected, children: ["first", "second"].map(key => ({ key, data: {
        label: key, icon: "", panelText: `Panel ${key}`, panelSizing: sizing, disabled: false, inlineIcon: false, density: 0,
      } })),
    } } };
    const expected = selected === 0 ? ["0", "-1"] : ["-1", "0"];
    const tree = validateCatalogRequest(request);
    assert.deepEqual(tree.siblings[0].children.map(panel => panel.attributes.tabindex), expected);
    const nodes = elements(parseFragment((await renderControl(request)).html));
    const panels = nodes.filter(node => node.tagName === "awc-tab-panel");
    assert.deepEqual(panels.map(panel => attr(panel, "tabindex")), expected);
    const tabs = nodes.filter(node => node.tagName === "awc-tab");
    panels.forEach((panel, index) => {
      assert.equal(attr(panel, "aria-labelledby"), attr(tabs[index], "id"));
      assert.equal(attr(tabs[index], "controls"), attr(panel, "id"));
      assert.equal(attr(panel, "active") !== undefined, index === selected);
    });
  });
}
