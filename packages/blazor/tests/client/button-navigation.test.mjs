import assert from "node:assert/strict";
import { test } from "node:test";
import { loadModules } from "./support/bundle.mjs";

const { enhancedButtonHref } = await loadModules(["./client/src/button-navigation.ts"]);
const base = "https://example.test/customer/ui/";
const primary = { button: 0, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, defaultPrevented: false };

const route = (href, target = "", click = primary) => enhancedButtonHref(href, target, base, click, URL);

test("selects same-origin links within the hosted Blazor path", () => {
  assert.equal(route("details?id=42"), base + "details?id=42");
  assert.equal(route("/customer/ui/details", "_SELF"), base + "details");
  assert.equal(route("/customer/ui"), base.slice(0, -1));
  assert.equal(route("/customer/ui-other"), undefined);
  assert.equal(route("../outside"), undefined);
});

test("preserves native fragments, external links, distinct targets, and modified clicks", () => {
  for (const href of ["#details", "mailto:info@example.test", "https://another.test/details", "https://me@example.test/customer/ui/details"]) {
    assert.equal(route(href), undefined);
  }
  for (const target of ["_blank", "_parent", "named-frame"]) assert.equal(route("details", target), undefined);
  for (const key of ["altKey", "ctrlKey", "shiftKey", "metaKey", "defaultPrevented"]) {
    assert.equal(route("details", "", { ...primary, [key]: true }), undefined);
  }
  assert.equal(route("details", "", { ...primary, button: 1 }), undefined);
});
