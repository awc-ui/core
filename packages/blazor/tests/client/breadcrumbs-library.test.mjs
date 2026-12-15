import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createBreadcrumbsLibrary, metadata } = await loadModules([
  "./client/src/breadcrumbs-library.ts", "./client/src/generated/metadata.ts",
]);

test("breadcrumbs safely retain keyed labels and intercept only ordinary in-base activations", async t => {
  const { window } = new JSDOM('<awc-shell><awc-breadcrumbs role="navigation"></awc-breadcrumbs></awc-shell>', {
    url: "https://example.test/work/", pretendToBeVisual: true,
  });
  t.after(() => window.close());
  const host = window.document.querySelector("awc-breadcrumbs");
  let attached = false;
  const routes = [];
  const calls = [];
  class Crumb extends window.HTMLElement {
    connectedCallback() {
      this.setAttribute("role", "listitem");
      if (this.shadowRoot) return;
      const shadow = this.attachShadow({ mode: "open" });
      const link = window.document.createElement("a");
      link.setAttribute("part", "link");
      link.href = this.getAttribute("href") || "#summary";
      link.target = this.getAttribute("target") || "";
      link.addEventListener("click", originalEvent => {
        const accepted = this.dispatchEvent(new window.CustomEvent("mdSelect", {
          bubbles: true, composed: true, cancelable: true, detail: { originalEvent },
        }));
        if (!accepted) originalEvent.preventDefault();
      });
      shadow.append(link);
      if (this.getAttribute("data-awc-child-key") === "current") link.setAttribute("aria-current", "page");
    }
  }
  window.customElements.define("awc-breadcrumb-item", Crumb);
  const library = createBreadcrumbsLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, _signal, apply) {
      host.setAttribute("data-awc-motion-ready", "");
      apply();
    } },
  }, { tag: "awc-breadcrumbs", ...metadata["awc-breadcrumbs"] }, {
    URL: window.URL,
    getNavigate: () => href => routes.push(href),
  });

  const control = "a".repeat(32);
  const channel = "b".repeat(32);
  let stateVersion = 1;
  let holdNext;
  let release;

  library.connect(control, channel, { async invokeMethodAsync(_method, json) {
    calls.push(JSON.parse(json));
    if (holdNext) {
      holdNext = false;
      await new Promise(resolve => { release = resolve; });
    }

    return null;
  } }, JSON.stringify({ type: "connected", stateVersion, environment: "Production", verbosity: "none" }), "server");
  t.after(() => library.disconnect(control, channel));

  const child = (key, href, extra) => ({ key, data: {
    label: key, href, target: "", rel: "", icon: "", density: 0, disabled: false,
    disableEnhancedNavigation: false, ...extra,
  } });
  const a = child("a", "section", { label: "<strong>A</strong>" });
  const native = child("native", "native", { disableEnhancedNavigation: true });
  const outside = child("outside", "/elsewhere");
  const fragment = child("fragment", "#summary");
  const current = child("current", "");
  const snapshot = children => library.receive(control, channel, {
    type: "snapshot", generation: 0, revision: 0, stateVersion: ++stateVersion, children, presentation: {},
  });
  const click = (node, init) => {
    const link = node.shadowRoot.querySelector("a");
    const event = new window.MouseEvent("click", { bubbles: true, composed: true, cancelable: true, ...init });
    let wasPrevented;
    // Observe the synchronous decision and suppress JSDOM's pending native navigation.
    host.addEventListener("click", original => {
      wasPrevented = original.defaultPrevented;
      original.preventDefault();
    }, { once: true });
    link.dispatchEvent(event);
    return wasPrevented;
  };
  snapshot([a, native, outside, fragment, current]);
  await until(() => attached);
  const [aRow, nativeRow, outsideRow, fragmentRow] = host.children;
  assert.equal(aRow.textContent, "<strong>A</strong>");
  assert.equal(aRow.children.length, 0);
  assert.equal(click(aRow), true);
  await until(() => routes.length === 1);
  assert.deepEqual(routes, ["https://example.test/work/section"]);
  assert.deepEqual(calls.map(({ name, childKey }) => [name, childKey]), [["mdSelect", "a"]]);

  assert.equal(click(aRow, { ctrlKey: true }), false);
  assert.equal(click(nativeRow), false);
  assert.equal(click(outsideRow), false);
  // A relative fragment stays browser-local even when a Blazor router is available.
  fragmentRow.shadowRoot.querySelector("a").setAttribute("href", "#summary");
  assert.equal(click(fragmentRow), false);
  await until(() => calls.length === 5);
  assert.equal(routes.length, 1);
  snapshot([native, { ...a, data: { ...a.data, label: "Renamed" } }, outside, fragment, current]);
  assert.equal(host.children[1], aRow);
  assert.equal(aRow.textContent, "Renamed");

  const second = child("second", "second");
  snapshot([a, second, current]);
  const secondRow = host.children[1];
  holdNext = true;
  assert.equal(click(aRow), true);
  await until(() => Boolean(release));
  assert.equal(click(secondRow), true);
  release();
  await until(() => routes.length > 1);
  assert.deepEqual(routes, ["https://example.test/work/section", "https://example.test/work/second"]);
  assert.deepEqual(calls.slice(-2).map(({ childKey }) => childKey), ["a", "second"]);


  async function until(condition) {
    for (let frame = 0; frame < 60 && !condition(); frame++) {
      await new Promise(resolve => window.requestAnimationFrame(resolve));
    }
    assert.ok(condition(), "expected the adapter to reach the requested state");
  }
});
