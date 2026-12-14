import { prepareCatalogProperties } from "./catalog-properties";
import { installOwnership, type OwnershipWindow } from "./ownership";
import { createChannelRegistry, type ControlChannel, type DotNetEndpoint } from "./channel";
import type { DeliveryModule, SubmitCut } from "./delivery";
import { persistStartupDrafts } from "./draft-storage";
import { acquireInertGuard, readConsumerInert, writeConsumerInert } from "./inert-guard";
import type { LibraryOptions } from "./library";
import type { JsonValue, MethodCallMessage, SnapshotMessage, SubmitDecisionMessage } from "./protocol/messages";
import { setHostReadiness } from "./readiness";
import { clearStartupFailure, showStartupFailure } from "./startup-failure";
import { submitFlush, type SubmitParticipant } from "./submit-flush";

const tag = "awc-radio";
const groupHosts = new WeakMap<HTMLElement, { shell: HTMLElement; close(): void }>();
const forwarded = ["mdChange", "mdFocus", "mdBlur", "mdValidityChange", "awc-form-lifecycle"] as const;

interface RadioHost extends HTMLElement {
  checked: boolean;
  disabled: boolean;
  softDisabled: boolean;
  name: string;
  value: string;
  density: number;
  required: boolean;
  valueMissingLabel: string;
  checkValidity(): Promise<boolean>;
  reportValidity(): Promise<boolean>;
  select(): Promise<void>;
  setBlur(): Promise<void>;
  setCustomValidity(message: string): Promise<void>;
  setFocus(): Promise<void>;
  syncValidityFromGroup(): Promise<void>;
}

interface Member {
  key: string;
  instance: string;
  value: string;
  density: number;
  required: boolean;
  disabled: boolean;
  softDisabled: boolean;
  valueMissingLabel: string;
  attributes: ReadonlyMap<string, string>;
}

interface Snapshot {
  generation: number;
  revision: number;
  name: string;
  selected: string | null;
  members: Member[];
}

interface LiveMember {
  node: RadioHost;
  data: Member;
  signal: AbortController;
  upgraded: boolean;
  readiness?: Promise<void>;
  releaseStartup?: () => void;
  pendingValidity?: { version: Snapshot; detail: JsonValue };
}

const presentationAttribute = /^(?:id|class|style|title|dir|lang|hidden|inert|aria-(?:label|labelledby|describedby|errormessage)|data-(?!awc-)[a-z0-9_.:-]+)$/;

function readSnapshot(message: SnapshotMessage, grouped: boolean): Snapshot {
  const { name, selected } = message.presentation;
  if (typeof name !== "string" || (grouped && !name.trim()) ||
      (selected !== null && typeof selected !== "string") || !message.children ||
      (!grouped && (message.children.length !== 1 || message.children[0].key !== "radio")))
    throw new TypeError("Invalid radio presentation");

  const members = message.children.map(({ key, data }): Member => {
    const { instance, value, density, required, disabled, softDisabled, valueMissingLabel, attributes } = data;
    if (!key.trim() || typeof instance !== "string" || !/^[a-f0-9]{32}$/.test(instance) ||
        typeof value !== "string" || typeof density !== "number" || !Number.isInteger(density) ||
        density < -4 || density > 0 || typeof required !== "boolean" || typeof disabled !== "boolean" ||
        typeof softDisabled !== "boolean" || typeof valueMissingLabel !== "string" ||
        !attributes || typeof attributes !== "object" || Array.isArray(attributes))
      throw new TypeError("Invalid radio member");

    const entries = new Map<string, string>();
    for (const [attribute, text] of Object.entries(attributes)) {
      if (!presentationAttribute.test(attribute) || typeof text !== "string")
        throw new TypeError("Invalid radio presentation attribute");
      entries.set(attribute, text);
    }
    return { key, instance, value, density, required, disabled, softDisabled, valueMissingLabel, attributes: entries };
  });
  return { generation: message.generation, revision: message.revision, name, selected, members };
}

function consumerClasses(value: string | undefined): string[] {
  // The awc-radio host keeps Core's md-radio state classes.
  return value?.split(/\s+/).filter(name => name && name !== "hydrated" && !name.startsWith("md-radio")) ?? [];
}

function presentation(node: RadioHost, data: Member, previous: Member | undefined, name: string, initial: boolean): void {
  const classes = new Set(consumerClasses(data.attributes.get("class")));
  for (const name of consumerClasses(previous?.attributes.get("class"))) {
    if (!classes.has(name)) node.classList.remove(name);
  }
  for (const name of classes) node.classList.add(name);

  for (const attribute of previous?.attributes.keys() ?? []) {
    if (attribute === "inert" && !data.attributes.has(attribute)) writeConsumerInert(node, null);
    else if (attribute !== "class" && !data.attributes.has(attribute)) node.removeAttribute(attribute);
  }
  for (const [attribute, text] of data.attributes) {
    if (attribute === "inert") writeConsumerInert(node, text);
    else if (attribute !== "class" && node.getAttribute(attribute) !== text) node.setAttribute(attribute, text);
  }
  if (initial) {
    if (name) node.setAttribute("name", name);
    else node.removeAttribute("name");
    node.setAttribute("value", data.value);
    node.setAttribute("value-missing-label", data.valueMissingLabel);
    node.setAttribute("density", String(data.density));
    node.toggleAttribute("disabled", data.disabled);
    node.toggleAttribute("soft-disabled", data.softDisabled);
    node.toggleAttribute("required", data.required);
  } else {
    if (node.name !== name) node.name = name;
    if (node.value !== data.value) node.value = data.value;
    if (node.valueMissingLabel !== data.valueMissingLabel) node.valueMissingLabel = data.valueMissingLabel;
    if (node.density !== data.density) node.density = data.density;
    if (node.disabled !== data.disabled) node.disabled = data.disabled;
    if (node.softDisabled !== data.softDisabled) node.softDisabled = data.softDisabled;
    if (node.required !== data.required) node.required = data.required;
  }
}

function createRadioSurface(root: HTMLElement, grouped: boolean, options: LibraryOptions, attached: () => void) {
  const Controller = options.scope.AbortController ?? AbortController;
  const lifetime = new Controller();
  const members = new Map<string, LiveMember>();
  const output = options.console ?? globalThis.console;
  const release = acquireInertGuard(root, grouped && root.getAttribute("inert") === "awc-catalog");
  let snapshot: Snapshot | undefined;
  let applied: Snapshot | undefined;
  let ready: Promise<void> = Promise.resolve();
  let send: ControlChannel["send"] | undefined;
  let initial: { key: string; instance: string } | undefined;
  let sequence = 0;
  let resetQueued = false;
  let updating = false;
  let markedReady = false;
  let latestSelection: SubmitCut["after"];
  let selectionTail = Promise.resolve();
  const waitingSubmits = new Set<string>();
  const submits = submitFlush(options.scope);
  const participant: SubmitParticipant = {
    prepare: () => applied && applied === snapshot && !resetQueued ? "ready" : "unavailable",
    cut: () => ({ ...(latestSelection && { after: latestSelection }) }),
    async request(request) {
      if (request.type === "submitAbandoned") {
        waitingSubmits.delete(request.formKey);
        return;
      }

      waitingSubmits.add(request.formKey);
      try {
        // This is the existing command completion, not a second selection
        // delivery. Its model and event callbacks finish before asking to save.
        await selectionTail;
        if (waitingSubmits.has(request.formKey) && !lifetime.signal.aborted &&
            request.after === latestSelection && applied === snapshot)
          await send?.(request);
      } finally {
        waitingSubmits.delete(request.formKey);
      }
    },
    clearDraft() {},
  };
  const unregisterSubmit = submits?.register(root, participant);


  function clearFailure(): void {
    root.removeAttribute("data-awc-radio-failed");
    clearStartupFailure(root);
  }

  function live(member: LiveMember): boolean {
    return !lifetime.signal.aborted && root.isConnected && members.get(member.data.key) === member &&
      (grouped ? member.node.parentElement === root : member.node === root);
  }

  function project(key: string | null): void {
    // Clear first so a checked property never depends on a stale reflected attribute.
    for (const member of members.values()) {
      if (member.data.key !== key && member.node.checked) member.node.checked = false;
    }
    const selected = key !== null ? members.get(key) : undefined;
    if (selected && !selected.node.checked) selected.node.checked = true;
    for (const member of members.values()) void member.node.syncValidityFromGroup();
  }

  function sendCommand(name: string, current: Snapshot, member?: LiveMember, detail?: JsonValue, edit?: number): void {
    const command = {
      type: "command" as const, name, childKey: member?.data.key,
      payload: {
        generation: current.generation, revision: current.revision,
        ...(member && { instance: member.data.instance }),
        ...(detail !== undefined && { detail }),
        ...(edit !== undefined && { sequence: edit }),
      },
    };
    const deliver = async () => {
      if (snapshot !== current || lifetime.signal.aborted || (member && !live(member))) return;
      try {
        await send?.(command);
      } catch {
        if (!lifetime.signal.aborted) output.warn("An Awc.Blazor radio event could not be delivered.");
      }
    };

    if (edit === undefined) {
      void deliver();
    } else {
      latestSelection = { bindingGeneration: current.generation, baseRevision: current.revision, sequence: edit };
      // Serialize selections and native resets within this snapshot. Other
      // messages, including method results, must be able to complete a callback.
      selectionTail = selectionTail.then(deliver);
    }
  }

  function onEvent(member: LiveMember, event: Event): void {
    if (event.target !== member.node || !live(member) || !applied || !snapshot) return;
    const current = snapshot;
    if (event.type === "mdValidityChange" && (updating || current !== applied)) {
      // Core can emit multiple intermediate validity changes while a snapshot
      // updates related members. Forward the last Core event for that member.
      const buffered = { version: current, detail: (event as CustomEvent<JsonValue>).detail };
      member.pendingValidity = buffered;
      options.scope.queueMicrotask(() => {
        void ready.then(() => {
          if (member.pendingValidity !== buffered) return;
          member.pendingValidity = undefined;
          if (applied === buffered.version && snapshot === applied && live(member))
            sendCommand(event.type, buffered.version, member, buffered.detail);
        });
      });
      return;
    }

    if (updating || current !== applied) return;
    if (event.type === "awc-form-lifecycle") {
      if ((event as CustomEvent).detail?.source !== "formReset" || resetQueued) return;
      resetQueued = true;
      const before = sequence;
      options.scope.queueMicrotask(() => {
        resetQueued = false;
        if (applied !== current || snapshot !== current || !root.isConnected || lifetime.signal.aborted || before !== sequence) return;
        const candidate = initial && members.get(initial.key);
        const defaultMember = candidate && candidate.data.instance === initial?.instance ? candidate : undefined;
        project(defaultMember?.data.key ?? null);
        sendCommand("radioReset", current, defaultMember, undefined, ++sequence);
      });
    } else if (event.type === "mdChange") {
      if (!member.node.checked || member.node.disabled || member.node.softDisabled) return;
      sendCommand(event.type, current, member, undefined, ++sequence);
    } else if (event.type === "mdValidityChange") {
      const detail = (event as CustomEvent<JsonValue>).detail;
      sendCommand(event.type, current, member, detail);
    } else {
      sendCommand(event.type, current, member);
    }
  }

  function retire(member: LiveMember, remove = true): void {
    members.delete(member.data.key);
    member.signal.abort();
    member.releaseStartup?.();
    if (grouped && remove) member.node.remove();
  }

  function update(next: Snapshot): void {
    if (!snapshot) {
      const first = next.members.find(member => member.key === next.selected);
      if (first) initial = { key: first.key, instance: first.instance };
    }
    // A new projection supersedes unread commands from the previous DOM
    // snapshot. An already sent command still faces the renderer's version gate.
    if (snapshot && (snapshot.generation !== next.generation || snapshot.revision !== next.revision)) {
      latestSelection = undefined;
      selectionTail = Promise.resolve();
    }
    const adopting = !snapshot && grouped;
    const retained = new Map<string, RadioHost>();
    if (adopting) {
      prepareCatalogProperties(root);
      for (const node of Array.from(root.children)) {
        if (node.localName !== tag) continue;
        const key = node.getAttribute("data-awc-child-key");
        if (key === null) continue; // An unrendered fallback has no authored member identity.
        if (retained.has(key)) throw new TypeError("Duplicate prerendered radio key");
        retained.set(key, node as RadioHost);
      }
    }
    snapshot = next;
    if (grouped) root.setAttribute("data-awc-radio-group-name", next.name);
    updating = true;
    const work: Promise<void>[] = [];
    try {
      const incoming = new Map(next.members.map(member => [member.key, member]));
      for (const member of members.values()) {
        if (incoming.get(member.data.key)?.instance !== member.data.instance) retire(member);
      }
      let cursor = root.firstElementChild;
      for (const data of next.members) {
        let member = members.get(data.key);
        if (!member) {
          const node = grouped ? retained.get(data.key) ?? root.ownerDocument.createElement(tag) as RadioHost : root as RadioHost;
          const signal = new Controller();
          member = { data, node, signal, upgraded: false };
          if (grouped) {
            node.setAttribute("data-awc-child-key", data.key);
            // The group owns readiness for nested members. Core's Shell startup
            // path cannot claim them individually; retain its temporary guard here.
            member.releaseStartup = acquireInertGuard(node, node.getAttribute("inert") === "awc-catalog");
            node.removeAttribute("data-awc-catalog-pending");
            node.removeAttribute("data-awc-catalog-unrendered");
          }
          members.set(data.key, member);
          if (grouped && initial?.key === data.key && initial.instance === data.instance) node.setAttribute("checked", "");
          const previous = adopting && retained.has(data.key)
            ? { ...data, attributes: new Map(Array.from(node.attributes)
              .filter(attribute => presentationAttribute.test(attribute.name) && (attribute.name !== "inert" || readConsumerInert(node) !== null))
              .map(attribute => [attribute.name, attribute.value])) } : undefined;
          presentation(node, data, previous, next.name, true);
          const listenerMember = member;
          for (const event of forwarded) node.addEventListener(event, value => onEvent(listenerMember, value), { signal: signal.signal });
        } else {
          presentation(member.node, data, member.data, next.name, !member.upgraded);
          member.data = data;
        }

        if (grouped && member.node !== cursor) {
          const parent = root as HTMLElement & { moveBefore?: (node: Element, before: Element | null) => void };
          if (member.node.parentElement === root && parent.moveBefore) parent.moveBefore(member.node, cursor);
          else root.insertBefore(member.node, cursor);
        }
        cursor = member.node.nextElementSibling;
        if (!member.upgraded) {
          const pending = member;
          pending.readiness ??= options.core.applyFirstSnapshot(pending.node, pending.signal.signal, () => {
            if (live(pending)) pending.upgraded = true;
          });
          work.push(pending.readiness);
        }
      }
      if (adopting) {
        const kept = new Set(Array.from(members.values(), member => member.node));
        for (const node of Array.from(root.children)) {
          if (node.localName === tag && !kept.has(node as RadioHost)) node.remove();
        }
      }
    } finally {
      updating = false;
    }

    const finish = () => {
      if (snapshot !== next || lifetime.signal.aborted || !root.isConnected) return;
      updating = true;
      try {
        project(next.selected);
        if (grouped) {
          for (const member of members.values()) member.releaseStartup?.();
          for (const node of Array.from(root.children)) {
            if (node.hasAttribute("data-awc-catalog-status")) node.remove();
          }
        }
        applied = next;
        const recoveredGroup = grouped && root.hasAttribute("data-awc-radio-failed");
        clearFailure();
        if (!markedReady || recoveredGroup) {
          markedReady = true;
          release();
          attached();
        }
      } finally {
        updating = false;
      }
    };
    if (work.length === 0) finish();
    ready = Promise.all(work).then(() => { if (work.length) finish(); }).catch(() => {
      if (snapshot !== next || lifetime.signal.aborted || !root.isConnected ||
          root.hasAttribute("data-awc-radio-failed")) return;
      root.setAttribute("data-awc-radio-failed", "");
      if (grouped) root.removeAttribute("data-awc-radio-ready");
      const notice = showStartupFailure(root, () => {
        if (lifetime.signal.aborted || !root.isConnected) return;
        persistStartupDrafts(options.scope, root.ownerDocument);
        options.scope.history.go(0);
      }, grouped ? "beside-target" : "shell");
      // A native group owns the shell's only direct div. Keep its failure notice
      // outside that shell before ownership observes the child-list mutation.
      const shell = root.parentElement;
      if (grouped && notice && shell?.localName === "awc-shell") shell.after(notice);
      output.error("The Awc.Blazor radio preview could not load Core.");
    });
  }

  async function invoke(request: MethodCallMessage): Promise<void> {
    const current = snapshot;
    const [generation, revision, key, instance, message] = request.args;
    const pending = typeof key === "string" ? members.get(key) : undefined;
    const valid = () => current && snapshot === current && applied === current && current.generation === generation &&
      current.revision === revision && pending && pending.data.instance === instance && live(pending);
    await ready;
    const correlationId = request.correlationId;
    if (!valid() || !pending) {
      await send?.({ type: "methodResult", correlationId, status: "notReady" });
      return;
    }

    let result: boolean | null = null;
    try {
      const node = pending.node;
      switch (request.name) {
        case "setFocus": await node.setFocus(); break;
        case "setBlur": await node.setBlur(); break;
        case "select": await node.select(); break;
        case "checkValidity": result = await node.checkValidity(); break;
        case "reportValidity": result = await node.reportValidity(); break;
        case "setCustomValidity":
          if (typeof message !== "string") throw new TypeError("Expected a radio validation message");
          await node.setCustomValidity(message);
          break;
        default: throw new TypeError("Unknown radio method");
      }
    } catch {
      await send?.({ type: "methodResult", correlationId, status: valid() ? "error" : "notReady" });
      return;
    }
    if (valid()) await send?.({ type: "methodResult", correlationId, status: "ok", result });
    else await send?.({ type: "methodResult", correlationId, status: "notReady" });
  }

  return {
    listen(channel: ControlChannel) { send = channel.send.bind(channel); },
    receive(message: SnapshotMessage | MethodCallMessage | SubmitDecisionMessage) {
      if (message.type === "snapshot") update(readSnapshot(message, grouped));
      else if (message.type === "submitDecision") submits?.decide(participant, message);
      else void invoke(message).catch(() => { if (!lifetime.signal.aborted) output.warn("A radio method result could not be delivered."); });
    },
    close() {
      lifetime.abort();
      waitingSubmits.clear();
      unregisterSubmit?.();
      send = undefined;
      clearFailure();
      release();
      // The Shell owns retained DOM; closing a channel removes listeners, not
      // the visible group that a replacement peer may adopt.
      for (const member of members.values()) retire(member, false);
    },
  };
}

export function createRadioLibrary(options: LibraryOptions): DeliveryModule {
  const active = new Map<string, {
    connectionId: string; surface: ReturnType<typeof createRadioSurface>; release(): void;
  }>();
  const registry = createChannelRegistry({ onMessage(message, id) {
    if (message.type === "snapshot" || message.type === "methodCall" || message.type === "submitDecision") active.get(id)?.surface.receive(message);
  } });
  const disconnect = (id: string, connectionId: string) => {
    const control = active.get(id);
    if (!control || control.connectionId !== connectionId) return;
    active.delete(id);
    registry.disconnect(id, connectionId);
    control.surface.close();
    control.release();
  };
  return {
    connect(id, connectionId, dotnet, connectedJson, runtime) {
      if (runtime !== "server") throw new TypeError("MdRadio requires Interactive Server");
      const prior = active.get(id);
      if (prior) disconnect(id, prior.connectionId);
      const owner = options.ownership.claim(id, tag, () => disconnect(id, connectionId));
      if (!owner) throw new Error("Cannot claim the MdRadio Shell");
      const surface = createRadioSurface(owner.host, false, options, () => {
        setHostReadiness(owner.host, "presentation-ready");
        owner.markAttached();
      });
      active.set(id, { connectionId, surface, release: () => owner.release() });
      try { surface.listen(registry.connect(id, connectionId, dotnet, connectedJson)); }
      catch (error) { disconnect(id, connectionId); throw error; }
    },
    receive: registry.receive,
    disconnect,
  };
}

/** One peer leases the native group through the same Shell transfer protocol as controls. */
export function createRadioGroupPeer(shell: HTMLElement, options: LibraryOptions) {
  const scope = shell.ownerDocument.defaultView as OwnershipWindow | null;
  if (!scope || shell.localName !== "awc-shell" || shell.getAttribute("data-awc-kind") !== "div" || !shell.isConnected)
    throw new TypeError("Invalid MdRadioGroup Shell");
  const store = installOwnership(scope, "initializer");
  if (!store) throw new TypeError("MdRadioGroup ownership is unavailable");
  let attributes = new Map<string, string>();
  let owner: { id: string; connection: string; host: HTMLElement;
    surface: ReturnType<typeof createRadioSurface>; lease: ReturnType<typeof store.claimShell> } | undefined;
  let closed = false;
  const registry = createChannelRegistry({ onMessage(message) {
    if (message.type === "snapshot" || message.type === "methodCall" || message.type === "submitDecision") owner?.surface.receive(message);
  } });

  function present(value: unknown) {
    if (closed) return;
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Invalid radio group attributes");
    const next = new Map<string, string>();
    for (const [name, text] of Object.entries(value)) {
      if (!presentationAttribute.test(name) || typeof text !== "string") throw new TypeError("Invalid radio group attribute");
      next.set(name, text);
    }
    const host = owner?.host;
    if (host) {
      const previous = new Set([...attributes.keys(), ...Array.from(host.attributes, attribute => attribute.name)
        .filter(name => presentationAttribute.test(name))]);
      for (const name of previous) if (!next.has(name)) {
        if (name === "inert") writeConsumerInert(host, null);
        else host.removeAttribute(name);
      }
      for (const [name, text] of next) {
        if (name === "inert") writeConsumerInert(host, text);
        else if (host.getAttribute(name) !== text) host.setAttribute(name, text);
      }
    }
    attributes = next;
  }

  function close() {
    closed = true;
    if (!owner) return;
    const { id, connection, surface, host, lease } = owner;
    owner = undefined;
    groupHosts.delete(host);
    registry.disconnect(id, connection);
    surface.close();
    lease?.release();
    host.removeAttribute("data-awc-radio-ready");
    // Keep disposed-but-retained DOM guarded until a replacement channel owns it.
    if (host.isConnected && !host.hasAttribute("inert")) host.setAttribute("inert", "awc-catalog");
  }

  return {
    present,
    connect(id: string, connection: string, dotnet: DotNetEndpoint, json: string, runtime: string, attach: string) {
      if (closed || owner || runtime !== "server" || !shell.isConnected || shell.getAttribute("data-awc-attach") !== attach)
        throw new TypeError("Invalid MdRadioGroup connection");
      if (store.validateShell(id, attach) === "duplicate") return "duplicate";
      const existing = store.host(id);
      const prior = existing instanceof scope.HTMLElement ? groupHosts.get(existing) : undefined;
      if (prior) {
        if (prior.shell === shell || prior.shell.isConnected) throw new TypeError("Invalid MdRadioGroup connection");
        // A new interactive instance follows the transferred host; retire the old
        // channel before claiming its lease, keeping the visible keyed DOM intact.
        prior.close();
      }
      const lease = store.claimShell(id, "div", close);
      if (!lease) throw new TypeError("Invalid MdRadioGroup connection");
      const host = lease.host;
      if (groupHosts.has(host)) { lease.release(); throw new TypeError("Invalid MdRadioGroup connection"); }
      host.setAttribute("role", "radiogroup");
      host.setAttribute("data-awc-radio-group-id", id);
      const surface = createRadioSurface(host, true, options, () => {
        host.setAttribute("data-awc-radio-ready", "");
        // A native group has no Core lifecycle; all member Core fences have completed.
        host.setAttribute("data-awc-motion-ready", "");
        lease.markAttached();
      });
      owner = { id, connection, surface, host, lease };
      groupHosts.set(host, { shell, close });
      try {
        present(Object.fromEntries(attributes));
        surface.listen(registry.connect(id, connection, dotnet, json));
        store.bindRestoreRuntime(id, attach, runtime);
        return "connected";
      } catch (error) { close(); throw error; }
    },
    receive: registry.receive,
    disconnect(id: string, connection: string) {
      if (owner?.id === id && owner.connection === connection) close();
    },
    close,
  };
}
