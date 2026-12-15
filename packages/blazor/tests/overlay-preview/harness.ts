import { version as coreVersion } from "../../../core/package.json";
import { createActionLibrary } from "../../client/src/action-library";
import { readAbandonmentMs } from "../../client/src/head-config";
import { installOwnership } from "../../client/src/ownership";
import { createProductModule } from "../../client/src/product-library";
import { PROTOCOL_VERSION } from "../../client/src/protocol/messages";
import { bindShellOverlay, type ShellOverlayHost } from "../../client/src/shell-overlay";

const attachId = "a".repeat(32);
const control = "b".repeat(32);
let connection = "";
let connectionNumber = 0;
let version = 0;
let correlation = 0;
const messages: Record<string, unknown>[] = [];
const sessions = new WeakMap<HTMLElement, ReturnType<typeof bindShellOverlay>>();

document.querySelector<HTMLMetaElement>('meta[name="awc-compat"]')!.content =
  JSON.stringify({ library: "1.0.0", core: coreVersion, protocol: PROTOCOL_VERSION });
installOwnership(window, "initializer")!.registerShellKind("awc-dialog");

const product = createProductModule(new Map([["awc-dialog", {
  dependencies: ["awc-ripple", "awc-button"],
  create: options => createActionLibrary(options, {
    tag: "awc-dialog", properties: { headline: "consumer" }, falsy: {},
    reserved: { classes: [], attributes: ["open"], declarations: [] },
  }, ({ host, sink, presentation }) => {
    const session = bindShellOverlay(host as unknown as ShellOverlayHost, {
      ceilingMs: readAbandonmentMs(host.ownerDocument),
      allowDismiss: () => presentation()?.attributes.get("data-preview-block-dismiss") !== "true",
      onNativeClose: () => { sink.command("previewNativeClose", { detail: {} }); },
      onClosed: () => { sink.command("previewClosed", { detail: {} }); },
      onFailure: () => { sink.command("previewFailure", { detail: {} }); },
    });
    sessions.set(host, session);
    return () => {
      sessions.delete(host);
      session.release();
    };
  }, host => Boolean(host.shadowRoot?.querySelector('[role="dialog"], [role="alertdialog"]')), () => host => {
    if (host.querySelector("input")) return;
    const input = document.createElement("input");
    input.setAttribute("aria-label", "Preview input");
    host.append(input);
  }, undefined, "afterHandoff", (host, name, args) => {
    if (args.length || (name !== "show" && name !== "close")) return;
    return async () => {
      const session = sessions.get(host);
      return name === "show" ? (await session?.open()) ?? false : session?.close() ?? false;
    };
  }),
}]]));

function mount() {
  const shell = document.createElement("awc-shell");
  shell.setAttribute("data-awc-kind", "awc-dialog");
  shell.setAttribute("data-awc-mode", "shell");
  shell.setAttribute("data-awc-id", control);
  shell.setAttribute("data-awc-attach", attachId);
  document.querySelector("#mount")!.append(shell);
  return shell;
}

function connect() {
  connection = (++connectionNumber).toString(16).padStart(32, "0");
  version = 1;
  const connectionAtCall = connection;
  return product.connect(control, connection, {
    async invokeMethodAsync<T>(_method: string, ...[value]: unknown[]): Promise<T> {
      if (typeof value !== "string") throw new TypeError("Expected the existing JSON transport.");
      messages.push({ connection: connectionAtCall, ...JSON.parse(value) });
      return null as T;
    },
  }, JSON.stringify({ type: "connected", stateVersion: version, environment: "Production", verbosity: "none" }),
  "server", attachId);
}

function send(payload: object) {
  product.receive(control, connection, JSON.stringify({ ...payload, stateVersion: ++version }));
}

function snapshot(block = false) {
  send({ type: "snapshot", generation: 0, revision: 0, presentation: {
    properties: { headline: "Preview dialog" },
    attributes: { "data-preview-block-dismiss": String(block) },
  } });
}

function call(name: string, args: unknown[] = []) {
  const correlationId = ++correlation;
  send({ type: "methodCall", name, args, correlationId });
  return correlationId;
}

Object.assign(window, { overlayPreview: {
  messages, mount, connect, snapshot, call,
  disconnect: () => product.disconnect(control, connection),
} });
