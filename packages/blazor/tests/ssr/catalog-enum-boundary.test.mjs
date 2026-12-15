import assert from "node:assert/strict";
import test from "node:test";
import { validateCatalogRequest } from "../../src/Awc.Blazor.Ssr/node/catalog-renderer.mjs";

test("AppBar catalog rejects the deferred search variant before Core rendering", () => {
  const request = variant => ({ kind: "catalog", props: { tag: "awc-app-bar", snapshot: {
    presentation: { properties: { variant } }, value: null, children: [],
  } } });
  for (const variant of ["small", "medium", "large"]) assert.ok(validateCatalogRequest(request(variant)));
  assert.equal(validateCatalogRequest(request("search")), null);
});
