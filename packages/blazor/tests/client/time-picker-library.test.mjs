import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createTimePickerLibrary } = await loadModules(["./client/src/time-picker-library.ts"]);
const controlId = "a".repeat(32);
const channelId = "b".repeat(32);

test("the time picker waits for the localized readout and sends only the canonical commit", async t => {
  const { window } = new JSDOM(
    '<awc-shell data-awc-kind="awc-time-picker"><awc-time-picker></awc-time-picker></awc-shell>',
    { pretendToBeVisual: true },
  );
  t.after(() => window.close());
  window.customElements.define("awc-time-picker", class extends window.HTMLElement {});
  const host = window.document.querySelector("awc-time-picker");
  const trigger = window.document.createElement("awc-text-field");
  trigger.setAttribute("part", "trigger");
  trigger.setAttribute("data-awc-motion-ready", "");
  const input = window.document.createElement("input");
  input.setAttribute("part", "input");
  trigger.attachShadow({ mode: "open" }).append(input);
  host.attachShadow({ mode: "open" }).append(trigger);
  const applications = [];
  Object.defineProperty(host, "awcManagedValue", { set({ value }) {
    applications.push(value);
    host.value = value;
  } });

  let attached = false;
  let releaseRepair;
  const messages = [];
  const library = createTimePickerLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) {
      signal.throwIfAborted();
      host.setAttribute("data-awc-motion-ready", "");
      apply();
    } },
  }, {
    tag: "awc-time-picker",
    properties: { format: "consumer", amLabel: "consumer", pmLabel: "consumer" },
    falsy: {},
    reserved: { classes: [], attributes: [], declarations: [] },
  });
  library.connect(controlId, channelId, { async invokeMethodAsync(_method, json) {
    const message = JSON.parse(json);
    messages.push(message);
    if (message.type === "nonEdit") return new Promise(resolve => { releaseRepair = resolve; });
    return null;
  } }, JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" }), "server");
  t.after(() => library.disconnect(controlId, channelId));
  const receive = (type, stateVersion, fields) => library.receive(controlId, channelId, {
    type, stateVersion, generation: 1, revision: 0, ...fields,
  });
  const emit = (name, detail, source = host) => source.dispatchEvent(
    new window.CustomEvent(name, { detail, bubbles: true, composed: true }),
  );

  receive("snapshot", 2, { presentation: { properties: { format: "12h", amLabel: "am", pmLabel: "pm" } } });
  receive("value", 3, { directive: "apply", value: "16:42" });
  await setImmediate();
  assert.equal(attached, false);
  assert.deepEqual(applications, ["16:42"]);
  input.value = "4:42 pm";
  for (let frame = 0; frame < 20 && !attached; frame++) {
    await new Promise(resolve => window.requestAnimationFrame(resolve));
  }
  assert.equal(attached, true);

  emit("awc-form-lifecycle", { source: "stateRestore", value: "08:00" });
  await setImmediate();
  emit("mdOpen");
  releaseRepair(JSON.stringify({ type: "value", stateVersion: 4, generation: 1, revision: 0, directive: "apply", value: "16:42" }));
  await setImmediate();
  assert.deepEqual(applications, ["16:42"]);

  emit("mdInput", { value: "17:25" });
  emit("mdChange", { value: "17:25" }, input);
  emit("mdChange", { value: "7:25" });
  emit("mdChange", { value: "17:25\n" });
  emit("mdChange", { value: "17:25", date: new Date(), isoDateTime: "ignored" });
  await setImmediate();
  assert.deepEqual(messages.map(({ type, value }) => [type, value]), [["nonEdit", "08:00"], ["edit", "17:25"]]);
});
