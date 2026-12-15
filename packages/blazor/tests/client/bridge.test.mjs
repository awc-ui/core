import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
// Runs against the esbuild output, not the TypeScript source (AD-19). The
// package's `test` script builds it first.
import { createBridge } from "../../dist/lab/bridge.mjs";

const tick = () => new Promise((resolve) => setImmediate(resolve));

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function fixture(t, { kind = "text", epoch = 0, sequence = 0, empty = false } = {}) {
  const tags = { text: "awc-text-field", checkbox: "awc-checkbox", select: "awc-select" };
  const tag = tags[kind];
  const dom = new JSDOM(`<!doctype html><div id="root">
    <awc-blazor-host data-bridge-id="control" data-kind="${kind}" data-epoch="${epoch}"
      data-ack-sequence="${sequence}" data-consumer-class="user-old">
      ${empty ? "" : `<${tag} class="${tag.replace("awc-", "md-")} hydrated user-old" value="initial"></${tag}>`}
    </awc-blazor-host></div>`, { url: "http://localhost/" });
  const { window } = dom;
  const bridge = createBridge(window);
  const shell = window.document.querySelector("awc-blazor-host");
  const host = shell.firstElementChild;
  if (host && kind !== "checkbox") host.value = "initial";
  if (host && kind === "checkbox") { host.checked = false; host.indeterminate = false; }
  const calls = [];
  const dotnet = {
    invokeMethodAsync(name, packet) {
      assert.equal(name, "OnClientChange");
      const pending = deferred();
      calls.push({ packet, ...pending });
      return pending.promise;
    },
  };
  const snapshot = (value = kind === "checkbox" ? false : "initial", overrides = {}) => ({
    epoch, ackSequence: sequence, value, className: "user-old", disabled: false, ...overrides,
  });
  const edit = (value, indeterminate = false) => {
    if (kind === "checkbox") { host.checked = value; host.indeterminate = indeterminate; }
    else host.value = value;
    host.dispatchEvent(new window.CustomEvent(kind === "text" ? "mdInput" : "mdChange", {
      bubbles: true, detail: kind === "checkbox" ? { checked: value, indeterminate } : value,
    }));
  };
  t.after(() => { bridge.disconnect("control"); window.close(); });
  return { window, bridge, shell, host, calls, dotnet, snapshot, edit };
}

test("retains the original host, shadow root, focus and caret across Blazor's synchronous root replacement", async (t) => {
  const { window, bridge, shell, host, snapshot, dotnet } = fixture(t);
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = '<input value="initial">';
  const input = shadow.querySelector("input");
  bridge.prepare();
  input.focus();
  input.setSelectionRange(2, 5, "backward");
  const replacement = shell.cloneNode(false);
  shell.replaceWith(replacement);
  assert.equal(replacement.firstElementChild, host);
  assert.equal(host.shadowRoot, shadow);
  assert.equal(window.document.activeElement, host);
  assert.equal(shadow.activeElement, input);
  assert.deepEqual([input.selectionStart, input.selectionEnd, input.selectionDirection], [2, 5, "backward"]);
  await tick();
  bridge.connect("control", dotnet, snapshot(), null);
  assert.equal(bridge.getDiagnostics().count, 1);
});

test("keeps pre-connect edits and rejects the stale prerender snapshot", async (t) => {
  const { bridge, host, snapshot, dotnet, edit, calls } = fixture(t);
  bridge.prepare();
  edit("first");
  edit("typed before Blazor connected");
  bridge.connect("control", dotnet, snapshot(), null);
  assert.equal(host.value, "typed before Blazor connected");
  await tick();
  assert.deepEqual(calls.map(({ packet }) => packet), [{ epoch: 0, sequence: 2, value: host.value }]);
  calls[0].resolve(snapshot(host.value, { ackSequence: 2 }));
  await tick();
  assert.equal(bridge.getDiagnostics().entries[0].inFlight, false);
});

test("serializes callbacks, coalesces pending edits, and cannot apply an old response over newer input", async (t) => {
  const { bridge, host, snapshot, dotnet, edit, calls } = fixture(t);
  bridge.connect("control", dotnet, snapshot(), null);
  edit("one");
  await tick();
  edit("two");
  edit("three");
  assert.equal(calls.length, 1);
  assert.equal(bridge.update("control", snapshot()), false);
  assert.equal(host.value, "three");
  calls[0].resolve(snapshot("one", { ackSequence: 1 }));
  await tick();
  assert.equal(host.value, "three");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].packet.sequence, 3);
  assert.equal(calls[1].packet.value, "three");
  calls[1].resolve(snapshot("THREE", { ackSequence: 3 }));
  await tick();
  assert.equal(host.value, "THREE");
});

test("an external epoch reset invalidates an in-flight response and still accepts later user edits", async (t) => {
  const { bridge, host, snapshot, dotnet, edit, calls } = fixture(t);
  bridge.connect("control", dotnet, snapshot(), null);
  edit("pending");
  await tick();
  bridge.update("control", snapshot("reset", { epoch: 1 }));
  assert.equal(host.value, "reset");
  edit("after reset");
  calls[0].resolve(snapshot("pending", { ackSequence: 1 }));
  await tick();
  assert.equal(host.value, "after reset");
  assert.deepEqual(calls[1].packet, { epoch: 1, sequence: 1, value: "after reset" });
  calls[1].resolve(snapshot("after reset", { epoch: 1, ackSequence: 1 }));
  await tick();
  assert.equal(bridge.update("control", snapshot("old epoch", { ackSequence: 1 })), false);
  assert.equal(host.value, "after reset");
});

test("consumer class replacement preserves initial and subsequently added Core classes", (t) => {
  const { bridge, host, snapshot, dotnet } = fixture(t);
  bridge.connect("control", dotnet, snapshot(), null);
  host.classList.add("md-text-field--focused");
  bridge.update("control", snapshot("initial", { className: "user-new" }));
  assert.deepEqual([...host.classList].sort(), ["hydrated", "md-text-field", "md-text-field--focused", "user-new"].sort());
  assert.throws(() => bridge.update("control", snapshot("initial", { className: "hydrated" })), /namespace/);
});

test("a reset returned by the old callback can precede its render update without blocking future input", async (t) => {
  const { bridge, host, snapshot, dotnet, edit, calls } = fixture(t);
  bridge.connect("control", dotnet, snapshot(), null);
  edit("pending before reset");
  await tick();
  calls[0].resolve(snapshot("reset", { epoch: 1 }));
  await tick();
  assert.equal(host.value, "reset");
  assert.equal(bridge.getDiagnostics().entries[0].blocked, false);
  edit("after reset");
  await tick();
  assert.deepEqual(calls[1].packet, { epoch: 1, sequence: 1, value: "after reset" });
  calls[1].resolve(snapshot("after reset", { epoch: 1, ackSequence: 1 }));
  await tick();
});

test("parent presentation changes still apply while its bound value is an obsolete echo", async (t) => {
  const { bridge, host, snapshot, dotnet, edit, calls } = fixture(t);
  bridge.connect("control", dotnet, snapshot(), null);
  edit("pending text");
  await tick();
  assert.equal(bridge.update("control", snapshot("initial", { className: "new-style", disabled: true })), false);
  assert.equal(host.value, "pending text");
  assert.equal(host.disabled, true);
  assert.equal(host.classList.contains("new-style"), true);
  assert.equal(host.classList.contains("hydrated"), true);
  calls[0].resolve(snapshot("pending text", { ackSequence: 1, className: "new-style", disabled: true }));
  await tick();
});

test("equal values never invoke the authoritative property setter and composition defers normalization", async (t) => {
  const { window, bridge, host, snapshot, dotnet } = fixture(t);
  let value = "initial", writes = 0;
  Object.defineProperty(host, "value", { get: () => value, set(next) { value = next; writes += 1; } });
  bridge.connect("control", dotnet, snapshot(), null);
  bridge.update("control", snapshot());
  assert.equal(writes, 0);
  host.dispatchEvent(new window.CompositionEvent("compositionstart", { bubbles: true }));
  bridge.update("control", snapshot("normalized"));
  assert.equal(writes, 0);
  host.dispatchEvent(new window.CompositionEvent("compositionend", { bubbles: true }));
  await tick();
  assert.equal(value, "normalized");
  assert.equal(writes, 1);
});

test("explicit external reset takes effect during IME instead of being lost to compositionend", async (t) => {
  const { window, bridge, host, snapshot, dotnet } = fixture(t);
  bridge.connect("control", dotnet, snapshot(), null);
  host.dispatchEvent(new window.CompositionEvent("compositionstart", { bubbles: true }));
  bridge.update("control", snapshot("RESET", { epoch: 1 }));
  assert.equal(host.value, "RESET");
  host.dispatchEvent(new window.CompositionEvent("compositionend", { bubbles: true }));
  await tick();
  assert.equal(host.value, "RESET");
  assert.equal(bridge.getDiagnostics().entries[0].epoch, 1);
});

test("resetting to the already committed value ends native composition and discards provisional input", async (t) => {
  const { window, bridge, host, snapshot, dotnet, calls } = fixture(t);
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = '<input value="initial">';
  const input = shadow.querySelector("input");
  let composing = false;
  input.addEventListener("compositionstart", () => { composing = true; });
  // Match Core's documented blur boundary: abandon provisional composition and
  // restore the committed display, without creating a user-change callback.
  input.addEventListener("blur", () => { composing = false; input.value = host.value; });
  input.addEventListener("compositionend", () => {
    composing = false;
    host.value = input.value;
    host.dispatchEvent(new window.CustomEvent("mdInput", { detail: host.value }));
  });
  bridge.connect("control", dotnet, snapshot(), null);
  input.focus();
  input.dispatchEvent(new window.CompositionEvent("compositionstart", { bubbles: true, composed: true }));
  input.value = "provisional composition";
  assert.equal(host.value, "initial");
  bridge.update("control", snapshot("initial", { epoch: 1 }));
  assert.equal(composing, false);
  assert.equal(input.value, "initial");
  assert.equal(shadow.activeElement, input);
  await tick();
  assert.equal(calls.length, 0);
  assert.equal(bridge.getDiagnostics().entries[0].sequence, 0);
});

test("an abandoned composition that blurs without compositionend releases deferred normalization", async (t) => {
  const { window, bridge, host, snapshot, dotnet } = fixture(t);
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = '<input value="initial">';
  const input = shadow.querySelector("input");
  const button = window.document.createElement("button");
  window.document.body.append(button);
  bridge.connect("control", dotnet, snapshot(), null);
  input.focus();
  input.dispatchEvent(new window.CompositionEvent("compositionstart", { bubbles: true, composed: true }));
  bridge.update("control", snapshot("NORMALIZED"));
  assert.equal(host.value, "initial");
  button.focus();
  await tick();
  assert.equal(host.value, "NORMALIZED");
  assert.equal(window.document.activeElement, button);
});

test("a late event acknowledgement cannot roll back newer presentation-only changes", async (t) => {
  const { bridge, host, snapshot, dotnet, edit, calls } = fixture(t);
  bridge.connect("control", dotnet, snapshot(), null);
  edit("latest input");
  await tick();
  bridge.update("control", snapshot("initial", { className: "current-style", disabled: true }));
  calls[0].resolve(snapshot("latest input", { ackSequence: 1, className: "old-style", disabled: false }));
  await tick();
  assert.equal(host.value, "latest input");
  assert.equal(host.classList.contains("current-style"), true);
  assert.equal(host.classList.contains("old-style"), false);
  assert.equal(host.disabled, true);
});

test("checkbox captures checked and indeterminate while select captures the selected string", async (t) => {
  for (const kind of ["checkbox", "select"]) {
    const { bridge, snapshot, dotnet, edit, calls } = fixture(t, { kind });
    bridge.connect("control", dotnet, snapshot(), null);
    edit(kind === "checkbox" ? true : "large", true);
    await tick();
    const expected = { epoch: 0, sequence: 1, value: kind === "checkbox" ? true : "large" };
    if (kind === "checkbox") expected.indeterminate = true;
    assert.deepEqual(calls[0].packet, expected);
    calls[0].resolve(snapshot(expected.value, { ackSequence: 1, ...(kind === "checkbox" ? { indeterminate: true } : {}) }));
    await tick();
  }
});

test("reconnect resumes the latest retained edit without retry loops or duplicate listeners", async (t) => {
  const { bridge, snapshot, dotnet, edit, calls } = fixture(t);
  bridge.connect("control", dotnet, snapshot(), null);
  edit("first");
  await tick();
  edit("latest");
  calls[0].reject(new Error("circuit disconnected"));
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(bridge.getDiagnostics().entries[0].blocked, true);
  bridge.connect("control", dotnet, snapshot(), null);
  await tick();
  assert.equal(calls.length, 2);
  assert.equal(calls[1].packet.value, "latest");
  assert.equal(calls[1].packet.sequence, 2);
  calls[1].resolve(snapshot("latest", { ackSequence: 2 }));
  await tick();
  edit("next");
  await tick();
  assert.equal(calls.length, 3);
  assert.equal(calls[2].packet.sequence, 3);
  calls[2].resolve(snapshot("next", { ackSequence: 3 }));
  await tick();
});

test("true disposal releases the cached host and listeners while a late reply has no side effects", async (t) => {
  const { bridge, shell, host, snapshot, dotnet, edit, calls } = fixture(t);
  bridge.connect("control", dotnet, snapshot(), null);
  edit("pending");
  await tick();
  shell.remove();
  await tick();
  assert.equal(bridge.getDiagnostics().count, 0);
  calls[0].resolve(snapshot("late overwrite", { ackSequence: 1 }));
  await tick();
  assert.equal(host.value, "pending");
  edit("detached edit");
  await tick();
  assert.equal(calls.length, 1);
});

test("rebinding before an old callback settles delivers the latest unacknowledged edit to the new reference", async (t) => {
  const { bridge, host, snapshot, dotnet, edit, calls } = fixture(t);
  bridge.connect("control", dotnet, snapshot(), null);
  edit("unacknowledged");
  await tick();
  const replacementCalls = [];
  const replacement = {
    invokeMethodAsync(name, packet) {
      replacementCalls.push({ name, packet });
      return Promise.resolve(snapshot(packet.value, { ackSequence: packet.sequence }));
    },
  };
  bridge.connect("control", replacement, snapshot(), null);
  assert.equal(replacementCalls.length, 0); // preserve one in-flight call.
  calls[0].resolve(snapshot("old normalization", { ackSequence: 1 }));
  await tick();
  assert.equal(replacementCalls.length, 1);
  assert.deepEqual(replacementCalls[0].packet, { epoch: 0, sequence: 1, value: "unacknowledged" });
  assert.equal(host.value, "unacknowledged");
  assert.equal(bridge.getDiagnostics().entries[0].inFlight, false);
});

// Added in the TypeScript port (Story 1.2): pins the `lastEdit` clearing rule,
// which the port rewrote from `lastEdit?.sequence <= ackSequence`.
test("rebinding after an acknowledged edit does not resend it to the new reference", async (t) => {
  const { bridge, snapshot, dotnet, edit, calls } = fixture(t);
  bridge.connect("control", dotnet, snapshot(), null);
  edit("acknowledged");
  await tick();
  calls[0].resolve(snapshot("acknowledged", { ackSequence: 1 }));
  await tick();
  const replacementCalls = [];
  const replacement = {
    invokeMethodAsync(name, packet) {
      replacementCalls.push({ name, packet });
      return Promise.resolve(snapshot(packet.value, { ackSequence: packet.sequence }));
    },
  };
  bridge.connect("control", replacement, snapshot("acknowledged", { ackSequence: 1 }), null);
  await tick();
  assert.deepEqual(replacementCalls, []);
  assert.equal(bridge.getDiagnostics().entries[0].pendingSequence, null);
});

test("an already acknowledged reconnect snapshot does not resend a lost-response edit", async (t) => {
  const { bridge, snapshot, dotnet, edit, calls } = fixture(t);
  bridge.connect("control", dotnet, snapshot(), null);
  edit("committed on server");
  await tick();
  calls[0].reject(new Error("response lost"));
  await tick();
  bridge.connect("control", dotnet, snapshot("committed on server", { ackSequence: 1 }), null);
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(bridge.getDiagnostics().entries[0].pendingSequence, null);
});

test("duplicate shells cannot steal a connected host or register another callback", (t) => {
  const { window, bridge, shell, host, snapshot, dotnet } = fixture(t);
  bridge.prepare();
  const duplicate = shell.cloneNode(false);
  window.document.body.append(duplicate);
  assert.match(duplicate.getAttribute("data-bridge-error"), /Duplicate/);
  assert.equal(shell.firstElementChild, host);
  assert.equal(duplicate.children.length, 0);
  assert.throws(() => bridge.connect("control", dotnet, snapshot(), null), /Duplicate/);
  assert.equal(bridge.getDiagnostics().count, 1);
  duplicate.remove();
});

test("client-navigation fallback materializes nested DSD before attaching the Core host", (t) => {
  const { window, bridge, shell, snapshot, dotnet } = fixture(t, { empty: true });
  const shadowOptions = [];
  const originalAttach = window.HTMLElement.prototype.attachShadow;
  window.HTMLElement.prototype.attachShadow = function(options) {
    shadowOptions.push(options);
    return originalAttach.call(this, options);
  };
  bridge.connect("control", dotnet, snapshot(), `<awc-text-field value="initial">
    <template shadowrootmode="open" shadowrootdelegatesfocus><input value="initial"><awc-checkbox>
      <template shadowrootmode="open"><span>check</span></template>
    </awc-checkbox></template></awc-text-field>`);
  const host = shell.firstElementChild;
  assert.equal(host.shadowRoot.querySelector("input").value, "initial");
  assert.equal(host.shadowRoot.querySelector("awc-checkbox").shadowRoot.textContent, "check");
  // JSDOM does not expose ShadowRoot.delegatesFocus; assert the platform option.
  assert.deepEqual(shadowOptions, [{ mode: "open", delegatesFocus: true }, { mode: "open", delegatesFocus: false }]);
});

// F01: text typed before Core upgrade must survive the handoff. The bridge
// installs a document-level capture listener so native input events reach the
// corresponding entry as an authoritative pre-upgrade draft.
test("captures native text input typed before Core upgrade and before Blazor connects", async (t) => {
  const dom = new JSDOM(`<!doctype html><div id="root">
    <awc-blazor-host data-bridge-id="control" data-kind="text" data-epoch="0"
      data-ack-sequence="0" data-consumer-class="user-old">
      <awc-text-field class="md-text-field user-old" value="initial"></awc-text-field>
    </awc-blazor-host></div>`, { url: "http://localhost/" });
  const { window } = dom;
  const host = window.document.querySelector("awc-text-field");
  // Core SSR emits DSD; the custom element itself is not yet registered.
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = '<input type="text" value="initial">';
  const nativeInput = shadow.querySelector("input");
  const bridge = createBridge(window);
  const calls = [];
  const dotnet = {
    invokeMethodAsync(name, packet) {
      const pending = deferred();
      calls.push({ packet, ...pending });
      return pending.promise;
    },
  };
  t.after(() => { bridge.disconnect("control"); window.close(); });

  bridge.prepare();

  // User types before customElements.define(awc-text-field) runs.
  nativeInput.value = "typed before Core";
  nativeInput.dispatchEvent(new window.Event("input", { bubbles: true, composed: true }));

  // Simulate Core upgrade. Core would not re-emit mdInput for a property set,
  // but any echo of the captured value must be suppressed one-shot by the bridge.
  class MdTextField extends window.HTMLElement {
    get value() { return this.getAttribute("value") ?? ""; }
    set value(v) { this.setAttribute("value", v); }
  }
  window.customElements.define("awc-text-field", MdTextField);
  await tick();

  bridge.connect("control", dotnet, {
    epoch: 0, ackSequence: 0, value: "initial", className: "user-old", disabled: false,
  }, null);
  await tick();

  assert.deepEqual(calls.map(({ packet }) => packet),
    [{ epoch: 0, sequence: 1, value: "typed before Core" }]);
  assert.equal(host.value, "typed before Core");
});

// F01: once Core has upgraded, native capture must step aside so Core's own
// mdInput event remains the single source of truth and the sequence does not
// double-advance per keystroke.
test("stops capturing native input once Core is upgraded", async (t) => {
  const { window, bridge, host, snapshot, dotnet, edit, calls } = fixture(t);
  // Register Core so customElements.get(awc-text-field) is truthy.
  class MdTextField extends window.HTMLElement {
    get value() { return this.getAttribute("value") ?? ""; }
    set value(v) { this.setAttribute("value", v); }
  }
  window.customElements.define("awc-text-field", MdTextField);
  bridge.connect("control", dotnet, snapshot(), null);

  // A stray native input event (e.g. autofill into the shadow <input>) must
  // not fire a second edit on top of Core's mdInput.
  edit("typed through Core");
  // Simulate a raw native input echoing the same value.
  const stray = new window.Event("input", { bubbles: true, composed: true });
  host.dispatchEvent(stray);

  await tick();
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].packet, { epoch: 0, sequence: 1, value: "typed through Core" });
});

test("nonzero persisted acknowledgement seeds the next client sequence and invalid snapshots fail closed", async (t) => {
  const { bridge, snapshot, dotnet, edit, calls } = fixture(t, { epoch: 4, sequence: 7 });
  bridge.connect("control", dotnet, snapshot(), null);
  edit("new");
  await tick();
  assert.deepEqual(calls[0].packet, { epoch: 4, sequence: 8, value: "new" });
  assert.throws(() => bridge.update("control", snapshot("future", { ackSequence: 9 })), /exceeds/);
  assert.throws(() => bridge.update("control", snapshot(false)), /Invalid/);
  calls[0].resolve(snapshot("new", { ackSequence: 8 }));
  await tick();
});
