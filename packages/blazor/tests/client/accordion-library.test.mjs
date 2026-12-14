import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createAccordionLibrary, readAccordionItems, metadata } = await loadModules([
  "./client/src/accordion-library.ts", "./client/src/accordion-items.ts", "./client/src/generated/metadata.ts",
]);

const child = (key, text = key) => ({ key, data: {
  headline: "", headlineText: key, contentText: text, supportingText: "", icon: "",
  disabled: false, contentMaxHeight: "", density: 0,
} });

test("Accordion applies direct keyed text, retains stable nodes and queues each typed toggle on its own ordered Edit", async t => {
  const { window } = new JSDOM("<awc-shell><awc-accordion></awc-accordion></awc-shell>", {
    url: "https://example.test/", pretendToBeVisual: true,
  });
  t.after(() => window.close());
  const host = window.document.querySelector("awc-accordion");
  host.attachShadow({ mode: "open" }).append(window.document.createElement("slot"));
  const id = "a".repeat(32);
  const channel = "b".repeat(32);
  const binding = { generation: 0, revision: 0 };
  const rendered = () => [...host.children].forEach((item, index) => {
    item.value = item.getAttribute("value");
    item.setAttribute("data-index", String(index));
    item.setAttribute("data-awc-motion-ready", "");
    if (!item.shadowRoot) {
      const header = window.document.createElement("button");
      header.setAttribute("aria-expanded", "false");
      item.attachShadow({ mode: "open" }).append(header);
    }
  });
  let attached = false;
  const messages = [];
  const library = createAccordionLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) {
      signal.throwIfAborted();
      host.setAttribute("data-awc-motion-ready", "");
      apply();
      rendered();
    } },
  }, { tag: "awc-accordion", ...metadata["awc-accordion"] });
  let stateVersion = 1;
  let replyToFirst;
  const send = (type, fields) => library.receive(id, channel, { type, stateVersion: ++stateVersion, ...fields });
  library.connect(id, channel, { async invokeMethodAsync(_method, json) {
    const message = JSON.parse(json);
    messages.push(message);
    if (message.sequence === 1) return new Promise(resolve => { replyToFirst = resolve; });
    return null;
  } }, JSON.stringify({ type: "connected", stateVersion, environment: "Production", verbosity: "none" }), "server");
  t.after(() => library.disconnect(id, channel));

  const snapshot = children => send("snapshot", { ...binding, presentation: { properties: { exclusive: true } }, children });
  snapshot([child("overview"), child("details", "<img src=x>")]);
  send("value", { ...binding, directive: "apply", value: ["overview"] });
  await until(() => attached);
  const details = host.children[1];
  assert.equal(details.textContent, "details<img src=x>");
  assert.equal(details.querySelector("img"), null);

  snapshot([child("details", "Updated"), child("overview")]);
  rendered();
  assert.equal(host.children[0], details);
  assert.equal(details.textContent, "detailsUpdated");
  assert.deepEqual(host.value, ["overview"]);

  const toggle = expanded => {
    host.value = expanded ? ["details"] : [];
    host.dispatchEvent(new window.CustomEvent("mdToggle", { detail: { index: 0, expanded } }));
  };
  toggle(true);
  await until(() => messages.length === 1);
  toggle(false);
  toggle(true);
  assert.deepEqual(messages.map(message => message.value), [["details", "details"]]);
  replyToFirst(null);
  await until(() => messages.length === 3);
  assert.deepEqual(messages.map(({ type, sequence, value }) => ({ type, sequence, value })), [
    { type: "edit", sequence: 1, value: ["details", "details"] },
    { type: "edit", sequence: 2, value: ["details"] },
    { type: "edit", sequence: 3, value: ["details", "details"] },
  ]);

  async function until(predicate) {
    for (let frame = 0; frame < 60 && !predicate(); frame++) {
      await new Promise(resolve => window.requestAnimationFrame(resolve));
    }
    assert.ok(predicate());
  }
});

test("Accordion registration rejects non-string slot content", () => {
  assert.throws(() => readAccordionItems([child("unsafe", { html: "<b>html</b>" })]), /registration/);
});
