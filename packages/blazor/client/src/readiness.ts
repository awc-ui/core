import { restoreInteractionMarkers } from "@awc-ui/core/interaction-motion";
import { hasRenderedTextFieldSnapshot, revealTextField } from "./browser-placeholder";
import type { OwnershipFeature } from "./ownership";

type Readiness = "markup-available" | "capture-ready" | "core-upgraded" | "blazor-connected" | "presentation-ready";

function hostShell(host: Element): Element | undefined {
  const shell = host.parentElement;
  if (shell?.localName === "awc-shell" && shell.getAttribute("data-awc-kind") === host.localName) return shell;
}

export function hasHostReadiness(host: Element, state: Readiness | "mounting"): boolean {
  return hostShell(host)?.getAttribute("data-awc-ready")?.split(/\s+/).includes(state) ?? false;
}

export function setHostReadiness(host: Element, state: Readiness, active = true): void {
  const shell = hostShell(host);
  if (!shell) return;

  const flags = new Set((shell.getAttribute("data-awc-ready") ?? "").split(/\s+/).filter(Boolean));
  if (flags.has(state) === active) return;
  if (active) flags.add(state);
  else flags.delete(state);
  if (flags.size > 0) shell.setAttribute("data-awc-ready", [...flags].join(" "));
  else shell.removeAttribute("data-awc-ready");
}

export const textFieldReadinessFeature: OwnershipFeature = {
  name: "text-field-readiness",
  install({ window: scope }) {
    function update(host: Element): void {
      if (!(host instanceof scope.HTMLElement) || host.localName !== "awc-text-field") return;
      const pending = host.hasAttribute("data-awc-browser-pending");
      const mounting = host.parentElement?.getAttribute("data-awc-ready")?.split(/\s+/).includes("mounting");
      if (!mounting || pending) setHostReadiness(host, "markup-available");
      if (host.hasAttribute("data-awc-motion-ready")) {
        setHostReadiness(host, "core-upgraded");
        // The prerender port only opts in editors whose full startup behavior
        // is in their initial markup. The earlier draft listeners are live.
        if (pending && host.hasAttribute("data-awc-browser-early") && restoreInteractionMarkers(host) &&
            hasRenderedTextFieldSnapshot(host, host.getAttribute("label") ?? "", host.getAttribute("value") ?? "")) {
          setHostReadiness(host, "capture-ready");
          revealTextField(host);
        }
      }
      if (!mounting && !pending && host.shadowRoot?.querySelector("input,textarea")) {
        setHostReadiness(host, "capture-ready");
      }
    }
    for (const host of scope.document.querySelectorAll("awc-shell > awc-text-field")) update(host);

    // This attribute is a per-host signal from Core, independent of whether
    // Blazor has opened the .NET channel. No global readiness await is needed.
    const observer = new scope.MutationObserver(records => {
      for (const record of records) update(record.target as Element);
    });
    observer.observe(scope.document, { subtree: true, attributes: true, attributeFilter: ["data-awc-motion-ready"] });
  },
};
