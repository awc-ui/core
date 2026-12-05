import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { navigationRouteIndex } = await loadModules(["./client/src/navigation-bar-library.ts"]);

test("navigation route matching is exact, prefers explicit query/fragment and excludes unavailable routes", t => {
  const { window } = new JSDOM(`<base href="https://example.test/app/">
    <md-navigation-bar>
      <md-navigation-tab href="orders"></md-navigation-tab>
      <md-navigation-tab href="orders?view=recent"></md-navigation-tab>
      <md-navigation-tab href="orders?view=recent#latest"></md-navigation-tab>
      <md-navigation-tab href="https://other.test/app/orders?view=recent#latest"></md-navigation-tab>
      <md-navigation-tab href="history" soft-disabled></md-navigation-tab>
    </md-navigation-bar>`, { url: "https://example.test/app/orders?view=recent#latest" });
  t.after(() => window.close());
  const bar = window.document.querySelector("md-navigation-bar");
  assert.equal(navigationRouteIndex(bar, window.URL), 2);
  bar.children[2].setAttribute("disabled", "");
  assert.equal(navigationRouteIndex(bar, window.URL), 1);
  window.history.pushState(null, "", "/app/orders/?view=other");
  assert.equal(navigationRouteIndex(bar, window.URL), 0);
  window.history.pushState(null, "", "/app/orders/archive");
  assert.equal(navigationRouteIndex(bar, window.URL), -1);
  window.history.pushState(null, "", "/app/history");
  assert.equal(navigationRouteIndex(bar, window.URL), -1);
  for (const tab of bar.children) tab.removeAttribute("href");
  assert.equal(navigationRouteIndex(bar, window.URL), null);
});


test("repair prefers the previously current destination among equal route matches", t => {
  const { window } = new JSDOM(`<md-navigation-bar>
    <md-navigation-tab href="/orders"></md-navigation-tab>
    <md-navigation-tab href="/orders" target="_blank" active></md-navigation-tab>
    <md-navigation-tab href="/orders?view=recent"></md-navigation-tab>
  </md-navigation-bar>`, { url: "https://example.test/orders" });
  t.after(() => window.close());
  const bar = window.document.querySelector("md-navigation-bar");
  assert.equal(navigationRouteIndex(bar, window.URL), 1);
  assert.equal(navigationRouteIndex(bar, window.URL, bar.children[0]), 0);
  window.history.pushState(null, "", "/orders?view=recent");
  assert.equal(navigationRouteIndex(bar, window.URL, bar.children[0]), 2);
});
