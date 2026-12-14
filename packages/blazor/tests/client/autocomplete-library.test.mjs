import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createAutocompleteLibrary } = await loadModules(["./client/src/autocomplete-library.ts"]);
const tag = "awc-autocomplete";
const control = "a".repeat(32);
const channel = "b".repeat(32);
const kind = {
  tag,
  properties: { label: "consumer" },
  falsy: {},
  reserved: { classes: [], attributes: [], declarations: [] },
};
const option = (value, label, extra) => ({ key: value, data: { value, label, ...extra } });
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" });
const defaultOptions = [option("a", "Apple", { disabled: true, icon: "fruit", iconColor: "red", supportingText: "Fresh" })];

function fixture(t, receiveMessage = () => null) {
  const { window } = new JSDOM(
    `<awc-shell data-awc-kind="${tag}" data-awc-ready="mounting"><${tag}></${tag}></awc-shell>`,
    { url: "https://example.test/", pretendToBeVisual: true },
  );
  t.after(() => window.close());
  const calls = [];
  window.customElements.define(tag, class extends window.HTMLElement {
    disabled = false;
    softDisabled = false;
    freeSolo = false;
    inputValue = "";
    open = false;
    #value = "";
    get value() { return this.#value; }
    set value(value) {
      this.#value = value;
      // Model Core's closed-menu value watcher.
      this.inputValue = this.options?.find(option => option.value === value)?.label ?? value;
    }
    async focusInput() { calls.push(["focusInput"]); }
    async showMenu() { calls.push(["showMenu"]); this.open = !this.disabled; }
    async closeMenu() { calls.push(["closeMenu"]); this.open = false; }
    async checkValidity() { calls.push(["checkValidity"]); return false; }
    async reportValidity() { calls.push(["reportValidity"]); return true; }
    async setCustomValidity(message) { calls.push(["setCustomValidity", message]); }
  });
  const host = window.document.querySelector(tag);
  const field = window.document.createElement("awc-text-field");
  field.setAttribute("part", "field");
  host.attachShadow({ mode: "open" }).append(field);
  const editor = field.attachShadow({ mode: "open" });
  const messages = [];
  let attached = false;
  const adapter = createAutocompleteLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) {
      signal.throwIfAborted();
      host.setAttribute("data-awc-motion-ready", "");
      apply();
    } },
  }, kind);
  adapter.connect(control, channel, { async invokeMethodAsync(method, json) {
    if (method !== "Receive") return null;
    const message = JSON.parse(json);
    messages.push(message);
    return receiveMessage(message);
  } }, connected, "server");

  let version = 1;
  function receive(type, fields) {
    return adapter.receive(control, channel, { type, stateVersion: ++version, ...(type === "snapshot" && { generation: 1, revision: 0 }), ...fields });
  }
  return {
    host, field, messages, calls, receive,
    get attached() { return attached; },
    snapshot(children = defaultOptions, presentation = { properties: { label: "Fruit" } }) {
      return receive("snapshot", { presentation, children });
    },
    value(value, directive = "apply", generation = 1) {
      return receive("value", { generation, revision: 0, directive, value, ...(directive === "ackOnly" && { sequence: 1 }) });
    },
    render(label, value) {
      editor.innerHTML = '<span part="label"></span><input role="combobox">';
      editor.querySelector("span").textContent = label;
      editor.querySelector("input").value = value;
    },
    emit(name, detail, source = host) {
      source.dispatchEvent(new window.CustomEvent(name, { bubbles: true, composed: true, detail }));
    },
  };
}

test("waits for the latest rendered label and value before exposing capture and methods", async t => {
  const f = fixture(t);
  const methods = [
    ["focusInput", [], null], ["showMenu", [], null], ["closeMenu", [], null],
    ["checkValidity", [], false], ["reportValidity", [], true], ["setCustomValidity", ["Invalid"], null],
  ];
  for (const [index, [name, args]] of methods.entries()) {
    f.receive("methodCall", { correlationId: index + 1, name, args });
  }
  f.snapshot(undefined, { properties: { label: "Fruit" }, attributes: { role: "button", "aria-haspopup": "dialog" } });
  await setImmediate();
  assert.equal(f.attached, false);
  f.value("a");
  f.render("Fruit", "a");
  assert.equal(f.attached, false);
  assert.equal(f.host.value, "a");
  assert.equal(f.host.inputValue, "Apple");
  assert.equal(f.host.multiple, false);
  assert.equal(f.host.virtualize, "never");
  assert.deepEqual(f.host.options, [{
    value: "a", label: "Apple", disabled: true, icon: "fruit", iconColor: "red", supportingText: "Fresh",
  }]);
  assert.equal(f.host.getAttribute("role"), null);
  assert.equal(f.host.getAttribute("aria-haspopup"), null);
  assert.deepEqual(f.calls, []);

  f.snapshot([option("a", "Apricot")], { properties: { label: "Fresh fruit" } });
  f.render("Fruit", "Apple");
  await setImmediate();
  assert.equal(f.attached, false);
  f.render("Fresh fruit", "Apricot");
  for (let frame = 0; frame < 5 && !f.attached; frame++) {
    await new Promise(resolve => f.host.ownerDocument.defaultView.requestAnimationFrame(resolve));
  }
  await setImmediate();
  assert.equal(f.attached, true);
  assert.match(f.host.parentElement.getAttribute("data-awc-ready"), /capture-ready/);
  assert.deepEqual(f.calls, methods.map(([name, args]) => [name, ...args]));
  assert.deepEqual(f.messages.filter(m => m.type === "methodResult").sort((a, b) => a.correlationId - b.correlationId).map(m => [m.status, m.result]),
    methods.map(([, , result]) => ["ok", result]));
});

async function attach(f) {
  f.snapshot();
  f.value("a");
  f.render("Fruit", "Apple");
  await setImmediate();
  assert.equal(f.attached, true);
}

test("uses the option value for omitted, empty, and whitespace-only labels", async t => {
  const f = fixture(t);
  const children = [
    { key: "missing", data: { value: "missing" } },
    option("empty", ""),
    option("blank", " \t "),
    option("named", " Named "),
  ];
  f.snapshot(children);
  f.value("blank");
  f.render("Fruit", "blank");
  await setImmediate();

  assert.equal(f.attached, true);
  assert.deepEqual(f.host.options.map(({ label }) => label), ["missing", "empty", "blank", "Named"]);
  assert.equal(f.host.inputValue, "blank");

  f.value("named", "apply", 2);
  assert.equal(f.host.inputValue, "Named");
  f.snapshot([...children.slice(0, -1), option("named", "  ")]);
  assert.equal(f.host.inputValue, "named");
  assert.equal(f.messages.some(message => message.type === "edit"), false);
});

test("keeps typed queries across snapshots and silently resyncs on same-value apply", async t => {
  const f = fixture(t);
  await attach(f);
  f.snapshot([option("a", "Apricot")]);
  assert.equal(f.host.inputValue, "Apricot");

  // This is a user query even though it currently equals the selected label.
  f.host.open = true;
  f.emit("mdInput", "Apricot");
  const options = f.host.options;
  f.snapshot([option("a", "Apricot")], { properties: { label: "New label" } });
  assert.equal(f.host.options, options);
  f.snapshot([option("a", "Avocado")]);
  assert.equal(f.host.inputValue, "Apricot");
  assert.equal(f.host.open, true);
  f.value("a", "ackOnly");
  assert.equal(f.host.inputValue, "Apricot");
  assert.equal(f.host.open, true);
  f.value("a", "apply", 2);
  assert.equal(f.host.open, false);
  assert.equal(f.host.value, "a");
  assert.equal(f.host.inputValue, "Avocado");
  await setImmediate();
  assert.deepEqual(f.messages.map(m => [m.type, m.name, m.payload?.detail]),
    [["notification", "mdInput", "Apricot"]]);
});

test("delegates programmatic showMenu when the host is soft-disabled", async t => {
  const f = fixture(t);
  await attach(f);
  f.host.softDisabled = true;
  f.receive("methodCall", { correlationId: 1, name: "showMenu", args: [] });
  await setImmediate();
  assert.equal(f.host.open, true);
  assert.deepEqual(f.calls, [["showMenu"]]);
});

test("coalesces queued query notifications and forwards only host commits and commands", async t => {
  let release;
  const f = fixture(t, message => {
    if (message.name === "mdOpen") return new Promise(resolve => { release = resolve; });
    return null;
  });
  await attach(f);
  f.emit("mdOpen");
  for (const query of ["p", "pe", "pea"]) {
    f.host.inputValue = query;
    f.emit("mdInput", query);
  }
  f.emit("mdChange", "nested", f.field);
  f.emit("mdInput", "nested", f.field);
  f.host.value = "pear";
  f.emit("mdChange", "pear");
  f.emit("mdClear");
  f.emit("mdValidityChange", { valid: true });
  f.emit("mdClose");
  release(null);
  await setImmediate();
  assert.deepEqual(f.messages.map(m => [m.type, m.name, m.value ?? m.payload?.detail]), [
    ["command", "mdOpen", null],
    ["notification", "mdInput", "pea"],
    ["edit", undefined, "pear"],
    ["command", "mdClear", null],
    ["notification", "mdValidityChange", { valid: true }],
    ["command", "mdClose", null],
  ]);
});

test("an accepted canonical value preserves a query typed after the commit", async t => {
  const f = fixture(t);
  await attach(f);
  f.snapshot([option("a", "Apple"), option("b", "Banana")]);
  f.host.value = "b";
  f.emit("mdChange", "b");
  f.emit("mdInput", "Banana");
  await setImmediate();

  f.host.open = true;
  f.host.inputValue = "pe";
  f.emit("mdInput", "pe");
  const { sequence, bindingGeneration, baseRevision } = f.messages.find(m => m.type === "edit");
  f.receive("outcome", { kind: "accepted", sequence, bindingGeneration, baseRevision, value: "a" });
  assert.equal(f.host.value, "a");
  assert.equal(f.host.inputValue, "pe");
  assert.equal(f.host.open, true);
  f.value("a", "apply", 2);
  assert.equal(f.host.inputValue, "Apple");
  assert.equal(f.messages.filter(m => m.type === "edit").length, 1);
});
