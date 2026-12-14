import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createAvatarLibrary, metadata } = await loadModules([
  "./client/src/action-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-avatar";

test("Avatar delivers first-snapshot and subsequent image notifications to the owning control in order", async t => {
  const { window } = new JSDOM("<awc-shell><awc-avatar></awc-avatar></awc-shell>".repeat(2));
  t.after(() => window.close());
  function emit(origin, name, src) {
    origin.dispatchEvent(new window.CustomEvent(name, { detail: { src }, bubbles: true, composed: true }));
  }
  window.customElements.define(tag, class extends window.HTMLElement {
    #src = "";
    get src() { return this.#src; }
    set src(value) {
      this.#src = value;
      // Model Core emitting during the first apply, before the handoff resolves.
      if (value) emit(this, value.startsWith("./cached") ? "mdLoad" : "mdError", value);
    }
  });

  const controls = [...window.document.querySelectorAll(tag)].map((host, index) => ({
    id: String(index).repeat(32), host, attached: false, messages: [],
  }));
  const connection = "b".repeat(32);
  const adapter = createAvatarLibrary({
    scope: window,
    ownership: {
      claim(id) {
        const control = controls.find(entry => entry.id === id);
        return { host: control.host, markAttached() { control.attached = true; }, release() {} };
      },
    },
    core: {
      async applyFirstSnapshot(host, _signal, apply) {
        apply();
        host.setAttribute("role", "img");
        host.setAttribute("aria-label", "Core label");
        host.style.setProperty("--_avatar-size-from-prop", "4rem");
        host.setAttribute("data-awc-motion-ready", "");
      },
    },
  }, { ...metadata[tag], tag });
  for (const control of controls) {
    adapter.connect(control.id, connection, {
      async invokeMethodAsync(_method, json) { control.messages.push(JSON.parse(json)); },
    }, JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" }), "server");
  }

  const send = (control, version, properties, attributes, style) => adapter.receive(control.id, connection, {
    type: "snapshot", stateVersion: version, generation: 1, revision: 0,
    presentation: { properties, attributes, style },
  });
  const first = { alt: "Portrait", colorFromName: false, crossorigin: "anonymous", density: -2,
    initials: "AL", label: "Core label", loading: "eager", name: "Ada Lovelace", shape: "rounded",
    size: "4rem", src: "./cached.svg?q=1" };
  const failed = "../broken.svg";
  const [a, b] = controls;
  send(a, 2, first, { role: "button", "aria-label": "override", "aria-hidden": "true", title: "title" },
    "--md-avatar-size: 99px; --_avatar-size-from-prop: 1px; opacity: 0.8");
  send(b, 2, { ...first, src: failed });
  await setImmediate();

  for (const control of controls) assert.equal(control.attached, true);
  assert.deepEqual(Object.fromEntries(Object.keys(first).map(key => [key, a.host[key]])), first);
  assert.equal(a.host.getAttribute("role"), "img");
  assert.equal(a.host.getAttribute("aria-label"), "Core label");
  assert.equal(a.host.hasAttribute("aria-hidden"), false);
  assert.equal(a.host.getAttribute("title"), "title");
  assert.equal(a.host.style.getPropertyValue("--md-avatar-size"), "99px");
  assert.equal(a.host.style.getPropertyValue("--_avatar-size-from-prop"), "4rem");
  assert.equal(a.host.style.opacity, "0.8");

  const shadow = a.host.attachShadow({ mode: "open" });
  const nested = shadow.appendChild(window.document.createElement(tag));
  emit(nested, "mdError", first.src);
  emit(a.host, "mdLoad", 42);
  const update = { alt: "", colorFromName: true, crossorigin: "", density: 0, initials: "",
    label: "", loading: "lazy", name: "", shape: "square", size: "small", src: "./recovery.svg" };
  send(a, 3, update);
  assert.deepEqual(Object.fromEntries(Object.keys(update).map(key => [key, a.host[key]])), update);
  assert.equal(a.host.hasAttribute("title"), false);
  emit(a.host, "mdLoad", first.src);
  emit(a.host, "mdLoad", update.src);
  emit(a.host, "mdLoad", update.src);
  await setImmediate();

  adapter.disconnect(a.id, connection);
  emit(a.host, "mdLoad", update.src);
  emit(b.host, "mdError", failed);
  await setImmediate();
  const delivered = control => control.messages
    .filter(message => message.type === "notification").map(({ name, payload }) => [name, payload.detail.src]);
  assert.deepEqual(delivered(a), [
    ["mdLoad", first.src], ["mdError", update.src], ["mdLoad", update.src], ["mdLoad", update.src],
  ]);
  assert.deepEqual(delivered(b), [["mdError", failed], ["mdError", failed]]);
  adapter.disconnect(b.id, connection);
});

test("Avatar delivers an active image result while its replacement snapshot is pending handoff", async t => {
  const { window } = new JSDOM("<awc-shell><awc-avatar></awc-avatar></awc-shell>", { pretendToBeVisual: true });
  t.after(() => window.close());
  window.customElements.define(tag, class extends window.HTMLElement {});
  const host = window.document.querySelector(tag);
  const control = "a".repeat(32);
  const connection = "b".repeat(32);
  const received = [];
  let attached = false;
  const adapter = createAvatarLibrary({
    scope: window,
    ownership: {
      claim() { return { host, markAttached() { attached = true; }, release() {} }; },
    },
    core: {
      async applyFirstSnapshot(_host, _signal, apply) {
        apply();
        host.setAttribute("role", "img");
      },
    },
  }, { ...metadata[tag], tag });
  adapter.connect(control, connection, {
    async invokeMethodAsync(_method, json) {
      const message = JSON.parse(json);
      if (message.type === "notification") received.push([message.name, message.payload.detail.src]);
    },
  }, JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" }), "server");
  const send = (version, src) => adapter.receive(control, connection, {
    type: "snapshot", stateVersion: version, generation: 1, revision: 0,
    presentation: { properties: { src } },
  });
  const settle = (name, src) => host.dispatchEvent(new window.CustomEvent(name, { detail: { src } }));

  send(2, "./first.svg");
  await setImmediate();
  assert.equal(attached, false);
  send(3, "./replacement.svg");
  assert.equal(host.src, "./first.svg");
  settle("mdLoad", "./first.svg");

  host.setAttribute("data-awc-motion-ready", "");
  await setImmediate();
  assert.equal(attached, true);
  assert.equal(host.src, "./replacement.svg");
  settle("mdError", "./first.svg");
  settle("mdError", "./replacement.svg");
  await setImmediate();
  assert.deepEqual(received, [["mdLoad", "./first.svg"], ["mdError", "./replacement.svg"]]);
  adapter.disconnect(control, connection);
});
