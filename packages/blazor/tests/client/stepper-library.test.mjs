import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createStepperLibrary, createStepperSteps, readSteps, metadata } = await loadModules([
  "./client/src/stepper-library.ts", "./client/src/stepper-steps.ts", "./client/src/generated/metadata.ts",
]);

const child = (key, text = key, completed = false) => ({ key, data: {
  label: key, description: "", contentText: text, completed, error: false, errorText: "",
  disabled: false, optional: false, editable: false, icon: "", completedIcon: "check",
  errorIcon: "priority_high", accessibleName: null, hideActions: false, density: 0,
} });

test("Stepper retains Core progress across keyed content updates and forwards navigation and completion", async t => {
  const { window } = new JSDOM("<awc-shell><awc-stepper></awc-stepper></awc-shell>", {
    url: "https://example.test/", pretendToBeVisual: true,
  });
  t.after(() => window.close());
  const host = window.document.querySelector("awc-stepper");
  host.attachShadow({ mode: "open" }).append(window.document.createElement("slot"));
  const id = "a".repeat(32);
  const channel = "b".repeat(32);
  const binding = { generation: 0, revision: 0 };
  const rendered = () => [...host.children].forEach((item, index) => {
    item.value = item.getAttribute("value");
    item.setAttribute("data-index", String(index));
    item.setAttribute("data-awc-motion-ready", "");
    if (item.value === host.activeKey) {
      host.active = index;
      item.setAttribute("aria-current", "step");
    } else {
      item.removeAttribute("aria-current");
    }
    if (!item.shadowRoot) {
      const header = window.document.createElement("div");
      header.setAttribute("part", "inner");
      item.attachShadow({ mode: "open" }).append(header);
    }
  });
  let attached = false;
  const messages = [];
  const library = createStepperLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) {
      signal.throwIfAborted();
      host.setAttribute("data-awc-motion-ready", "");
      apply();
      rendered();
    } },
  }, { tag: "awc-stepper", ...metadata["awc-stepper"] });
  let stateVersion = 1;
  const send = (type, fields) => library.receive(id, channel, { type, stateVersion: ++stateVersion, ...fields });
  library.connect(id, channel, { async invokeMethodAsync(_method, json) {
    messages.push(JSON.parse(json));
    return null;
  } }, JSON.stringify({ type: "connected", stateVersion, environment: "Production", verbosity: "none" }), "server");
  t.after(() => library.disconnect(id, channel));

  const snapshot = children => send("snapshot", { ...binding, presentation: { properties: { mode: "linear" } }, children });
  snapshot([child("account"), child("shipping", "<img src=x>")]);
  send("value", { ...binding, directive: "apply", value: "account" });
  await until(() => attached);
  const [account, shipping] = [...host.children];
  assert.equal(shipping.textContent, "<img src=x>");
  assert.equal(shipping.querySelector("img"), null);

  account.completed = true;
  snapshot([child("shipping", "Updated"), child("account")]);
  rendered();
  assert.equal(host.children[0], shipping);
  assert.equal(shipping.textContent, "Updated");
  assert.equal(account.completed, true);
  assert.equal(host.activeKey, "account");

  host.activeKey = "shipping";
  rendered();
  host.dispatchEvent(new window.CustomEvent("mdStepChange", { detail: { index: 0, previous: 1 } }));
  host.dispatchEvent(new window.CustomEvent("mdComplete"));
  await until(() => messages.filter(message => message.type === "command").length === 2);
  assert.equal(messages.find(message => message.type === "edit").value, "shipping");
  assert.deepEqual(messages.find(message => message.name === "mdStepChange").payload.detail, { key: "shipping", previousKey: "account" });
  assert.equal(messages.find(message => message.name === "mdComplete").type, "command");

  async function until(predicate) {
    for (let frame = 0; frame < 60 && !predicate(); frame++) {
      await new Promise(resolve => window.requestAnimationFrame(resolve));
    }
    assert.ok(predicate());
  }
});

test("Stepper registration rejects markup objects in the text carrier", () => {
  assert.throws(() => readSteps([child("bad", { html: "<b>html</b>" })]), /registration/);
});


test("Stepper adopts the direct SSR panel through update, clear, reorder and removal", t => {
  const { window } = new JSDOM(`<awc-stepper>
    <awc-step data-awc-child-key="one" value="one"><div data-awc-stepper-panel>First</div><aside>Consumer <div data-awc-stepper-panel>Nested</div></aside></awc-step>
    <awc-step data-awc-child-key="two" value="two"><div data-awc-stepper-panel>Second</div></awc-step>
  </awc-stepper>`, { pretendToBeVisual: true });
  t.after(() => window.close());
  const host = window.document.querySelector("awc-stepper");
  const [one, two] = host.children;
  const original = one.firstElementChild, second = two.firstElementChild, unrelated = one.lastElementChild;
  const lifetime = new AbortController(); t.after(() => lifetime.abort());
  const apply = createStepperSteps(host, window, lifetime.signal);
  const snapshot = (...rows) => apply(readSteps(rows));
  const panels = step => [...step.children].filter(child => child.hasAttribute("data-awc-stepper-panel"));
  snapshot(child("one", "First"), child("two", "Second"));
  assert.equal(host.firstElementChild, one);
  assert.deepEqual(panels(one), [original]);
  assert.deepEqual(panels(two), [second]);
  one.completed = true; one.error = true; // Core-owned progress survives unchanged authorship.
  snapshot(child("two", "Second"), child("one", "Updated"));
  assert.deepEqual([...host.children], [two, one]);
  assert.deepEqual(panels(one), [original]);
  assert.equal(original.textContent, "Updated");
  assert.equal(one.completed, true); assert.equal(one.error, true);
  snapshot(child("two", "Second"), child("one", null));
  assert.deepEqual(panels(one), []);
  assert.equal(original.isConnected, false);
  assert.equal(one.firstElementChild, unrelated);
  assert.equal(unrelated.textContent, "Consumer Nested");
  snapshot(child("one", "Again"));
  assert.equal(two.isConnected, false);
  assert.equal(panels(one).length, 1);
  assert.equal(panels(one)[0].textContent, "Again");
  // Clearing on the very first snapshot must also remove an adopted SSR panel.
  const adoptAgain = createStepperSteps(host, window, lifetime.signal);
  adoptAgain(readSteps([child("one", "  ")]));
  assert.deepEqual(panels(one), []);
  assert.equal(one.firstElementChild, unrelated);
});
