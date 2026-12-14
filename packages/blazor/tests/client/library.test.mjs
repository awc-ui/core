import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createLibrary, CIRCUIT_CONNECTION_EVENT, installCircuitReconnection } = await loadModules(["./client/src/library.ts", "./client/src/reconnection.ts"]);

const tag = "awc-text-field";
const id = "a".repeat(32);
const oldConnection = "b".repeat(32);
const newConnection = "c".repeat(32);
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Development", verbosity: "none" });

function snapshot(stateVersion, label, events = [], updateOn) {
  return {
    type: "snapshot", stateVersion, generation: 1, revision: 0,
    presentation: { properties: { label }, events, updateOn },
  };
}

function value(stateVersion, text, revision = 0, sequence) {
  const fields = { type: "value", stateVersion, generation: 1, revision, value: text };
  return sequence === undefined
    ? { ...fields, directive: "apply" }
    : { ...fields, directive: "ackOnly", sequence };
}

function page(t, { ready = true, invoke, afterSnapshot } = {}) {
  const { window } = new JSDOM(`<awc-shell><${tag}></${tag}></awc-shell>`);
  t.after(() => window.close());
  const shell = window.document.querySelector("awc-shell");
  const host = shell.firstElementChild;
  const operations = [];
  const messages = [];
  const stopped = [];
  const signals = [];
  let quiet = false;
  let claims = 0;
  let releases = 0;
  let onRemoved;
  let readyResolve;
  const readyPromise = new Promise((resolve) => { readyResolve = resolve; });

  function becomeReady() {
    class Core extends window.HTMLElement {
      constructor() {
        super();
        const editor = window.document.createElement("input");
        editor.setAttribute("part", "input");
        this.attachShadow({ mode: "open" }).append(editor);
      }
      #label = "SSR label";
      #value = "SSR value";
      get label() { return this.#label; }
      set label(label) {
        this.#label = label;
        operations.push(["label", label, quiet]);
      }
      get value() { return this.#value; }
      set value(text) {
        this.#value = text ?? "";
        operations.push(["value", text, quiet]);
      }
      draft(text) { this.#value = text; }
    }
    window.customElements.define(tag, Core);
    readyResolve();
  }

  if (ready) becomeReady();
  const library = createLibrary({
    scope: window,
    ownership: {
      claim(controlId, kind, remove) {
        assert.equal(controlId, id);
        assert.equal(kind, tag);
        claims++;
        onRemoved = remove;
        return {
          host,
          markAttached() {
            operations.push(["attached", host.label, host.value]);
            // Restoring focus or dispatching during attachment must not queue events.
            fire("focus");
            fire("mdInput");
          },
          release() { releases++; },
        };
      },
    },
    core: {
      async applyFirstSnapshot(element, signal, apply) {
        assert.equal(element, host);
        signals.push(signal);
        await readyPromise;
        if (signal.aborted) return;
        assert.ok(window.customElements.get(tag));
        quiet = true;
        try { apply(); } finally { quiet = false; }
        afterSnapshot?.();
      },
    },
    console: { error(message) { stopped.push(message); }, warn() {}, info() {}, debug() {} },
  });

  const endpoint = {
    invokeMethodAsync(method, json) {
      assert.equal(method, "Receive");
      const message = JSON.parse(json);
      messages.push(message);
      return invoke?.(message) ?? Promise.resolve(null);
    },
  };

  function fire(name, detail) {
    host.dispatchEvent(new window.CustomEvent(name, { detail }));
  }

  return {
    host, operations, messages, stopped, signals, becomeReady, fire,
    get editor() { return host.shadowRoot.firstElementChild; },
    enter(options) {
      return this.editor.dispatchEvent(new window.KeyboardEvent("keydown", {
        key: "Enter", bubbles: true, composed: true, cancelable: true, ...options,
      }));
    },
    composition(type) {
      this.editor.dispatchEvent(new window.CompositionEvent(type, { bubbles: true, composed: true }));
    },
    multiline() {
      const editor = window.document.createElement("textarea");
      editor.setAttribute("part", "input");
      this.editor.replaceWith(editor);
    },
    get claims() { return claims; },
    get releases() { return releases; },
    remove() { shell.remove(); onRemoved(); },
    connect(connection = oldConnection, options = {}) {
      library.connect(id, connection, options.endpoint ?? endpoint, options.connected ?? connected, options.runtime ?? "server");
    },
    receive(message, connection = oldConnection) { return library.receive(id, connection, JSON.stringify(message)); },
    disconnect(connection = oldConnection) { library.disconnect(id, connection); },
  };
}

test("buffers the latest complete presentation and apply until Core can suppress motion", async (t) => {
  const p = page(t, { ready: false });
  p.connect();
  assert.equal(p.receive(snapshot(2, "old")), "applied");
  assert.equal(p.signals.length, 0);
  assert.equal(p.receive(value(3, "old")), "applied");
  p.receive(snapshot(4, "new", ["focus"]));
  p.receive(value(5, "new"));
  // An acknowledgement cannot replace the buffered authoritative value.
  p.receive(value(6, "ack only", 3, 1));
  assert.equal(p.receive(value(3, "stale")), "ignored");
  p.fire("mdInput");
  await setImmediate();
  assert.equal(Object.hasOwn(p.host, "value"), false);
  assert.equal(Object.hasOwn(p.host, "label"), false);
  assert.deepEqual(p.operations, []);

  p.becomeReady();
  await setImmediate();
  assert.deepEqual(p.operations, [
    ["label", "new", true],
    ["value", "new", true],
    ["attached", "new", "new"],
  ]);
  assert.deepEqual(p.messages, []);
  assert.deepEqual(p.stopped, []);
  assert.equal(p.signals.length, 1);

  p.fire("focus");
  assert.deepEqual(p.messages, [{ type: "command", name: "focus", payload: { detail: null } }]);
  p.receive(snapshot(7, "later"));
  p.fire("focus");
  assert.equal(p.messages.length, 1);
  assert.deepEqual(p.operations.at(-1), ["label", "later", false]);
});

test("queues ordinary text input before the Core change command and preserves the draft on ackOnly", async (t) => {
  let answer;
  const p = page(t, {
    invoke: (message) => message.type === "edit" ? new Promise((resolve) => { answer = resolve; }) : null,
  });
  p.connect(oldConnection, { runtime: "webAssembly" });
  p.receive(snapshot(2, "initial"));
  p.receive(value(3, "initial"));
  await setImmediate();
  p.operations.length = 0;

  p.host.draft("typed");
  p.fire("mdInput", "different event detail");
  p.fire("mdChange", "typed");
  assert.deepEqual(p.messages, [
    { type: "edit", controlId: id, bindingGeneration: 1, baseRevision: 0, sequence: 1, value: "typed" },
  ]);

  p.host.draft("newer local draft");
  answer(JSON.stringify(value(4, "typed", 1, 1)));
  await setImmediate();
  assert.equal(p.host.value, "newer local draft");
  assert.deepEqual(p.operations, []);
  assert.deepEqual(p.messages.at(-1), { type: "command", name: "mdChange", payload: { detail: "typed" } });

  p.fire("mdInput");
  assert.deepEqual(p.messages.at(-1), {
    type: "edit", controlId: id, bindingGeneration: 1, baseRevision: 1, sequence: 2, value: "newer local draft",
  });
  answer(null);
  await setImmediate();

  p.receive(value(5, "newer local draft", 2));
  assert.deepEqual(p.operations, []);
  p.receive(value(6, null, 3));
  p.receive(value(7, null, 4));
  assert.equal(p.host.value, "");
  assert.deepEqual(p.operations, [["value", null, false]]);

  p.host.draft("next");
  p.fire("mdInput");
  assert.deepEqual(p.messages.at(-1), {
    type: "edit", controlId: id, bindingGeneration: 1, baseRevision: 4, sequence: 3, value: "next",
  });
  answer(null);
});

test("a replacement channel rejects old receives, replies and disconnects while retaining the Edit sequence", async (t) => {
  let answerOld;
  const p = page(t);
  p.connect(oldConnection, {
    endpoint: { invokeMethodAsync: () => new Promise((resolve) => { answerOld = resolve; }) },
  });
  p.receive(snapshot(2, "old"));
  p.receive(value(3, "old"));
  await setImmediate();
  p.host.draft("old edit");
  p.fire("mdInput");

  assert.throws(() => p.connect(newConnection, { connected: "{}" }), TypeError);
  assert.equal(p.receive(value(4, "still connected")), "applied");
  p.connect(newConnection);
  p.disconnect(oldConnection);
  assert.equal(p.receive(value(100, "late receive")), "ignored");
  p.receive(snapshot(2, "replacement"), newConnection);
  p.receive(value(3, "replacement"), newConnection);
  await setImmediate();
  answerOld(JSON.stringify(value(101, "late reply")));
  await setImmediate();

  assert.equal(p.host.value, "replacement");
  assert.equal(p.claims, 1);
  assert.equal(p.releases, 0);
  p.host.draft("new edit");
  p.fire("mdInput");
  assert.deepEqual(p.messages, [
    { type: "edit", controlId: id, bindingGeneration: 1, baseRevision: 0, sequence: 2, value: "new edit" },
  ]);
});

test("permanent removal cancels an unready baseline and ignores late traffic", async (t) => {
  const p = page(t, { ready: false });
  p.connect();
  p.receive(snapshot(2, "removed"));
  p.receive(value(3, "removed"));
  p.remove();
  assert.equal(p.signals[0].aborted, true);
  assert.equal(p.receive(value(4, "late")), "ignored");
  p.disconnect();
  p.becomeReady();
  await setImmediate();
  assert.equal(p.releases, 1);
  assert.deepEqual(p.operations, []);
  assert.deepEqual(p.stopped, []);
});

test("removal after reconciliation aborts the readout handoff without revealing the editor", async (t) => {
  const p = page(t);
  const { host } = p;
  const document = host.ownerDocument;
  const scope = document.defaultView;
  host.setAttribute("data-awc-browser-pending", "");
  const readout = document.createElement("span");
  readout.setAttribute("data-awc-browser-placeholder", "awc-text-field");
  host.append(readout);
  let callback;
  const cancelled = [];
  scope.requestAnimationFrame = frame => {
    callback = frame;
    return 17;
  };
  scope.cancelAnimationFrame = id => { cancelled.push(id); };
  const removed = [];
  const removeEventListener = host.removeEventListener;
  host.removeEventListener = function (name, ...args) {
    removed.push(name);
    removeEventListener.call(this, name, ...args);
  };

  p.connect();
  p.receive(snapshot(2, "visible before attach", ["focus"]));
  p.receive(value(3, "model"));
  await setImmediate();
  assert.deepEqual(p.operations, [["label", "visible before attach", true], ["value", "model", true]]);
  assert.equal(typeof callback, "function");

  p.remove();
  assert.equal(p.signals[0].aborted, true);
  assert.deepEqual(cancelled, [17]);
  assert.ok(removed.includes("focus"));
  callback(0);
  p.fire("focus", "late");
  await setImmediate();

  assert.equal(p.releases, 1);
  assert.equal(p.operations.some(([operation]) => operation === "attached"), false);
  assert.equal(host.hasAttribute("data-awc-browser-pending"), true);
  assert.equal(readout.parentElement, host);
  assert.deepEqual(p.messages, []);
  assert.deepEqual(p.stopped, []);
});

test("removal of an attached host leaves queued commands and removed listeners inert", async (t) => {
  let answer;
  const p = page(t, {
    invoke: (message) => message.type === "edit" ? new Promise((resolve) => { answer = resolve; }) : null,
  });
  p.connect();
  p.receive(snapshot(2, "active", ["focus"]));
  p.receive(value(3, "active"));
  await setImmediate();
  p.host.draft("draft");
  p.fire("mdInput");
  p.fire("mdChange", "draft");
  p.remove();
  p.fire("mdInput");
  p.fire("focus");
  answer(JSON.stringify(value(4, "late reply")));
  await setImmediate();
  assert.equal(p.host.value, "draft");
  assert.equal(p.releases, 1);
  assert.deepEqual(p.messages.map(({ type }) => type), ["edit"]);
});

test("change timing waits for blur, then queues the edit before the committed change callback", async (t) => {
  let answer;
  const p = page(t, {
    invoke: (message) => message.type === "edit" ? new Promise((resolve) => { answer = resolve; }) : null,
  });
  p.connect();
  p.receive(snapshot(2, "initial", [], "change"));
  p.receive(value(3, "initial"));
  await setImmediate();
  p.host.draft("draft");
  p.fire("mdInput", "draft");
  p.fire("mdChange", "draft");
  assert.equal(p.host.value, "draft");
  assert.deepEqual(p.messages, []);
  // A blur staying inside Core's shadow tree reaches its root only.
  p.editor.dispatchEvent(new p.editor.ownerDocument.defaultView.FocusEvent("blur"));
  assert.deepEqual(p.messages, [
    { type: "edit", controlId: id, bindingGeneration: 1, baseRevision: 0, sequence: 1, value: "draft" },
  ]);
  p.host.draft("still visibly newer");
  answer(JSON.stringify(value(4, "draft", 1, 1)));
  await setImmediate();
  assert.deepEqual(p.messages.at(-1), { type: "command", name: "mdChange", payload: { detail: "draft" } });
  assert.equal(p.host.value, "still visibly newer");
});

test("change timing commits eligible Enter once and respects cancellation, IME and multiline", async (t) => {
  const p = page(t);
  p.connect();
  p.receive(snapshot(2, "initial", [], "change"));
  p.receive(value(3, "initial"));
  await setImmediate();
  p.host.draft("entered");
  p.fire("mdInput");

  const cancel = event => event.preventDefault();
  p.host.addEventListener("keydown", cancel, { once: true });
  assert.equal(p.enter(), false);
  await nextTask();
  assert.equal(p.enter({ isComposing: true }), true);
  assert.equal(p.enter({ keyCode: 229 }), true);
  assert.equal(p.enter({ shiftKey: true }), true);
  assert.equal(p.enter({ repeat: true }), true);
  p.composition("compositionstart");
  assert.equal(p.enter(), true);
  await nextTask();
  assert.deepEqual(p.messages, []);
  p.composition("compositionend");

  assert.equal(p.enter(), true, "the Library leaves native keydown uncanceled");
  await nextTask();
  p.fire("mdChange", "entered");
  p.fire("blur");
  await setImmediate();
  assert.deepEqual(p.messages.map(({ type }) => type), ["edit", "command"]);

  p.multiline();
  p.host.draft("multiline");
  p.fire("mdInput");
  assert.equal(p.enter(), true);
  await nextTask();
  assert.equal(p.messages.length, 2);
  p.fire("blur");
  await setImmediate();
  assert.deepEqual(p.messages.map(({ type }) => type), ["edit", "command", "edit", "command"]);
});

test("Clear stays immediate in change mode and an authoritative value resets the draft comparison", async (t) => {
  const p = page(t);
  p.connect();
  p.receive(snapshot(2, "initial", [], "change"));
  p.receive(value(3, "initial"));
  await setImmediate();
  p.host.draft("");
  p.fire("mdInput", "");
  p.fire("mdChange", "");
  p.fire("mdClear");
  assert.deepEqual(p.messages, [{ type: "command", name: "mdClear", payload: { detail: null } }]);
  p.fire("blur");
  await setImmediate();
  assert.deepEqual(p.messages.at(-1), { type: "command", name: "mdChange", payload: { detail: "" } });

  p.receive(value(4, "app value", 1));
  p.fire("blur");
  assert.equal(p.messages.length, 3);
  p.receive(snapshot(5, "updated", [], "input"));
  p.host.draft("immediate again");
  p.fire("mdInput");
  assert.equal(p.messages.at(-1).value, "immediate again");
});

test("snapshot timing admits only the two C# projection literals", async (t) => {
  const p = page(t);
  p.connect();
  for (const invalid of [null, "", "Change", "blur", true, 0]) {
    assert.throws(() => p.receive(snapshot(2, "bad", [], invalid)), /presentation\.updateOn/);
  }
  assert.equal(p.receive(snapshot(2, "valid", [], "change")), "applied");
  p.receive(value(3, "initial"));
  await setImmediate();
  for (const invalid of [null, "blur"]) {
    assert.throws(() => p.receive(snapshot(4, "bad", [], invalid)), /presentation\.updateOn/);
  }
  assert.equal(p.receive(snapshot(4, "valid", [], "input")), "applied");
});

function nextTask() { return new Promise((resolve) => setTimeout(resolve, 10)); }

test("drains messages that arrive after Core's first callback but before attachment", async (t) => {
  let first = true;
  const p = page(t, {
    afterSnapshot() {
      if (!first) return;
      first = false;
      queueMicrotask(() => {
        assert.equal(p.receive(snapshot(4, "latest presentation")), "applied");
        assert.equal(p.receive(value(5, "latest value")), "applied");
        p.fire("mdInput");
      });
    },
  });
  p.connect();
  p.receive(snapshot(2, "initial presentation"));
  p.receive(value(3, "initial value"));
  await setImmediate();
  assert.deepEqual(p.operations, [
    ["label", "initial presentation", true],
    ["value", "initial value", true],
    ["label", "latest presentation", true],
    ["value", "latest value", true],
    ["attached", "latest presentation", "latest value"],
  ]);
  assert.deepEqual(p.messages, []);
  assert.deepEqual(p.stopped, []);
});

test("normalization applies only to the current edit and its visible native draft", async (t) => {
  const p = page(t);
  p.connect();
  p.receive(snapshot(2, "Field"));
  p.receive(value(3, "initial"));
  await setImmediate();

  function draft(text) {
    p.host.draft(text);
    p.editor.value = text;
    p.fire("mdInput");
  }

  draft(" old ");
  await setImmediate();
  const old = p.messages.at(-1);
  draft(" newer ");
  await setImmediate();
  const next = p.messages.at(-1);
  function accepted(stateVersion, edit, normalized) {
    p.receive({ type: "outcome", kind: "accepted", stateVersion, sequence: edit.sequence,
      bindingGeneration: edit.bindingGeneration, baseRevision: edit.baseRevision, value: normalized });
  }

  accepted(4, old, "old");
  assert.equal(p.host.value, " newer ");
  accepted(5, next, "newer");
  assert.equal(p.host.value, "newer");

  draft(" committed draft ");
  await setImmediate();
  const composing = p.messages.at(-1);
  p.composition("compositionstart");
  p.editor.value = "native composing draft";
  accepted(6, composing, "committed draft");
  assert.equal(p.host.value, " committed draft ");
  assert.equal(p.editor.value, "native composing draft");
});

test("a method request waits for the first Core snapshot and returns on its own channel", async (t) => {
  const p = page(t, { ready: false });
  p.connect();
  p.receive(snapshot(2, "Field"));
  p.receive(value(3, "initial"));
  const operation = { type: "methodCall", stateVersion: 4, correlationId: 7, name: "setFocus", args: [] };
  assert.equal(p.receive(operation), "applied");
  assert.deepEqual(p.messages, []);
  p.becomeReady();
  p.host.setFocus = async () => { p.operations.push(["setFocus"]); };
  await setImmediate();
  assert.deepEqual(p.operations.at(-1), ["setFocus"]);
  assert.deepEqual(p.messages, [{ type: "methodResult", correlationId: 7, status: "ok", result: null }]);
});

test("an active method produces no result on a replacement connection", async (t) => {
  const p = page(t);
  p.connect();
  p.receive(snapshot(2, "Field"));
  p.receive(value(3, "initial"));
  await setImmediate();
  let finish;
  p.host.checkValidity = () => new Promise(resolve => { finish = resolve; });
  p.receive({ type: "methodCall", stateVersion: 4, correlationId: 6, name: "checkValidity", args: [] });
  assert.equal(typeof finish, "function");
  p.connect(newConnection);
  p.receive(snapshot(2, "Replacement"), newConnection);
  p.receive(value(3, "replacement"), newConnection);
  finish(true);
  await setImmediate();
  assert.ok(p.messages.every(message => message.type !== "methodResult"));
});

async function interruptedAcceptedNotification(t) {
  const pending = [];
  const p = page(t, {
    invoke(message) {
      if (message.type === "edit") return Promise.resolve(JSON.stringify({
        type: "outcome", stateVersion: 10 + message.sequence, sequence: message.sequence, kind: "accepted",
      }));
      if (message.type === "notification") return new Promise(resolve => pending.push(resolve));
    },
  });
  p.connect();
  p.receive(snapshot(2, "initial"));
  p.receive(value(3, "initial"));
  await setImmediate();
  const draft = text => {
    p.host.draft(text);
    p.editor.value = text;
    p.fire("mdInput", text);
  };
  draft("accepted");
  await setImmediate();
  p.fire("mdSearch", "accepted");
  await setImmediate();
  assert.equal(pending.length, 1);
  const document = p.host.ownerDocument;
  const state = (state, target = document) => target.dispatchEvent(new document.defaultView.CustomEvent(CIRCUIT_CONNECTION_EVENT, {
    bubbles: true, detail: { state },
  }));
  return { ...p, pending, draft, state };
}

test("retained restoration requires interruption and consumes that capture before resuming the queue", async t => {
  const p = await interruptedAcceptedNotification(t);
  p.state("up");
  p.draft("acceptedx");
  await setImmediate();
  assert.equal(p.messages.length, 2, "an unrelated up cannot retire the notification");
  p.state("down");
  p.state("down");
  p.state("up");
  await setImmediate();
  assert.equal(p.messages[2].sequence, 2);
  assert.equal(p.messages[2].value, "acceptedx");
  p.fire("mdSearch", "acceptedx");
  p.draft("acceptedxy");
  p.state("up");
  p.pending[0](null);
  await setImmediate();
  assert.equal(p.messages.length, 4, "neither duplicate up nor late completion retires the new callback");
  p.pending[1](null);
  await setImmediate();
  assert.equal(p.messages[4].sequence, 3);
  assert.equal(p.messages[4].value, "acceptedxy");
});

test("retained restoration leaves a callback started between interruption and up alone", async t => {
  const p = await interruptedAcceptedNotification(t);
  p.state("down");
  p.pending[0](null);
  await setImmediate();
  p.fire("mdSearch", "new callback");
  p.draft("acceptedx");
  p.state("up");
  await setImmediate();
  assert.equal(p.messages.length, 3, "without a new interruption the newer invocation keeps its queue slot");
  p.pending[1](null);
  await setImmediate();
  assert.equal(p.messages[3].sequence, 2);
});

for (const reentrant of [false, true]) {
  test(`a ${reentrant ? "reentrant" : "successive"} circuit interruption captures the callback it interrupts`, async t => {
    const p = await interruptedAcceptedNotification(t);
    const window = p.host.ownerDocument.defaultView;
    const states = [];
    window.document.addEventListener(CIRCUIT_CONNECTION_EVENT, event => states.push(event.detail.state));
    let interruptDuringUp = reentrant;
    const options = { reconnectionHandler: {
      onConnectionDown() {},
      onConnectionUp() {
        if (interruptDuringUp) {
          interruptDuringUp = false;
          options.reconnectionHandler.onConnectionDown({});
        }
      },
    } };
    installCircuitReconnection(window, options);
    const handler = options.reconnectionHandler;
    handler.onConnectionDown({});
    p.pending[0](null);
    await setImmediate();
    p.fire("mdSearch", "second callback");
    await setImmediate();
    assert.equal(p.pending.length, 2);
    p.draft("acceptedx");
    if (reentrant) handler.onConnectionUp();
    else handler.onConnectionDown({});
    await setImmediate();
    assert.deepEqual(states, ["down", "down"], "the older up must not confirm the newer interruption");
    assert.equal(p.messages.length, 3, "a down alone cannot retire the second callback");

    handler.onConnectionUp();
    await setImmediate();
    assert.deepEqual(states, ["down", "down", "up"]);
    assert.equal(p.messages.length, 4, "confirmed restoration releases the callback captured by the newest down");
    assert.equal(p.messages[3].sequence, 2);
    assert.equal(p.messages[3].value, "acceptedx");
    assert.equal(p.messages.filter(message => message.type === "notification").length, 2, "interrupted notifications are not replayed");

    p.fire("mdSearch", "fresh callback");
    await setImmediate();
    assert.equal(p.pending.length, 3);
    p.draft("acceptedxy");
    handler.onConnectionUp();
    p.pending[1](null);
    await setImmediate();
    assert.deepEqual(states, ["down", "down", "up"]);
    assert.equal(p.messages.length, 5, "late completion and duplicate up cannot retire a fresh callback");
    p.pending[2](null);
    await setImmediate();
    assert.equal(p.messages[5].sequence, 3);
    assert.equal(p.messages[5].value, "acceptedxy");
  });
}

test("a cancelled circuit transition invalidates its interruption capture", async t => {
  const p = await interruptedAcceptedNotification(t);
  p.state("down");
  p.state("cancelled");
  p.state("up");
  p.draft("acceptedx");
  await setImmediate();
  assert.equal(p.messages.length, 2);
  p.pending[0](null);
  await setImmediate();
  assert.equal(p.messages[2].sequence, 2);
});

test("a cancelled circuit transition invalidates an already-running reconciliation", async t => {
  const held = [];
  const p = page(t, {
    invoke(message) {
      if (message.type === "notification" || message.intent === "retry") {
        return new Promise(resolve => held.push({ message, resolve }));
      }
      if (message.type === "edit" && message.sequence > 1) return Promise.resolve(JSON.stringify({
        type: "outcome", stateVersion: 10 + message.sequence, sequence: message.sequence, kind: "accepted",
      }));
    },
  });
  p.connect();
  p.receive(snapshot(2, "initial"));
  p.receive(value(3, "initial"));
  await setImmediate();
  const draft = text => {
    p.host.draft(text);
    p.editor.value = text;
    p.fire("mdInput", text);
  };
  draft("pending");
  await setImmediate();
  p.fire("mdSearch", "pending");
  await setImmediate();
  const window = p.host.ownerDocument.defaultView;
  const states = [];
  window.document.addEventListener(CIRCUIT_CONNECTION_EVENT, event => states.push(event.detail.state));
  const options = { reconnectionHandler: { onConnectionDown() {}, onConnectionUp() {} } };
  installCircuitReconnection(window, options);
  const handler = options.reconnectionHandler;
  handler.onConnectionDown({});
  handler.onConnectionUp();
  assert.deepEqual(held[1].message, { ...p.messages[0], intent: "retry" });
  draft("pendingx");
  handler.onConnectionDown({}, undefined, true);
  handler.onConnectionUp();
  assert.deepEqual(states, ["down", "up", "cancelled"]);

  held[1].resolve(JSON.stringify({ type: "outcome", stateVersion: 4, sequence: 1, kind: "accepted" }));
  await setImmediate();
  assert.equal(p.messages.length, 3, "a cancelled recovery cannot retire the callback or send the held edit");
  assert.equal(p.host.value, "pendingx");
  assert.equal(p.editor.value, "pendingx");
  handler.onConnectionUp();
  await setImmediate();
  assert.equal(p.messages.length, 3, "an up without a new down cannot revive cancelled recovery");

  held[0].resolve(null);
  await setImmediate();
  assert.equal(p.messages.length, 4, "the callback's actual completion can release the held edit exactly once");
  assert.equal(p.messages[3].sequence, 2);
  assert.equal(p.messages[3].value, "pendingx");
  assert.equal(p.messages.filter(message => message.type === "notification").length, 1);
  draft("pendingxy");
  await setImmediate();
  assert.equal(p.messages[4].sequence, 3);
});

test("component events cannot impersonate the document circuit transition", async t => {
  const p = await interruptedAcceptedNotification(t);
  p.state("down", p.host);
  p.state("up");
  p.draft("acceptedx");
  await setImmediate();
  assert.equal(p.messages.length, 2);
  p.pending[0](null);
  await setImmediate();
  assert.equal(p.messages[2].sequence, 2);
});

test("retained rejoin reconciles a lost edit completion and preserves a newer native draft", async t => {
  const pending = [];
  const p = page(t, { invoke(message) {
    if (message.type === "edit") return new Promise(resolve => pending.push({ message, resolve }));
  } });
  p.connect();
  p.receive(snapshot(2, "initial"));
  p.receive(value(3, "initial"));
  await setImmediate();
  const draft = text => { p.host.draft(text); p.editor.value = text; p.fire("mdInput", text); };
  draft("accepted");
  await setImmediate();
  const options = { reconnectionHandler: { onConnectionDown() {}, onConnectionUp() {} } };
  installCircuitReconnection(p.host.ownerDocument.defaultView, options);
  options.reconnectionHandler.onConnectionDown({});
  draft("acceptedx");
  options.reconnectionHandler.onConnectionUp();
  assert.deepEqual(pending[1].message, { ...pending[0].message, intent: "retry" });
  assert.equal(pending.length, 2);
  pending[1].resolve(JSON.stringify({ type: "outcome", stateVersion: 4, sequence: 1, kind: "accepted" }));
  await setImmediate();
  assert.equal(pending[2].message.sequence, 2);
  assert.equal(pending[2].message.value, "acceptedx");
  assert.equal(p.host.value, "acceptedx");
  assert.equal(p.editor.value, "acceptedx");
  pending[0].resolve(JSON.stringify({ type: "outcome", stateVersion: 99, sequence: 1, kind: "accepted", value: "ACCEPTED" }));
  await setImmediate();
  assert.equal(p.host.value, "acceptedx");
  assert.equal(p.editor.value, "acceptedx");
  pending[2].resolve(JSON.stringify({ type: "outcome", stateVersion: 5, sequence: 2, kind: "accepted" }));
  await setImmediate();
  p.receive(value(6, "server accepted", 1));
  assert.equal(p.host.value, "server accepted", "the retired completion cannot advance the channel version gate");
});
