// Do not edit. Generated from metadata/awc-components.json and generator/overrides/; regenerate with `node apps/test-blazor/tabs/generate.mjs`.
// Data only: per tag, the ownership mode, the binding, each property's ownership class, the Core value null stands
// for on each enum property that has one, each event's class (or deferred), each slot's parameter, and the class,
// attribute, and inline declaration names the Library script never writes on the Core element (a trailing * marks a prefix).
export const coreComponentTags = ["awc-tab","awc-tabs"] as const;
export const metadata = {
  "awc-tab": {
    mode: "registration-only",
    parent: "awc-tabs",
    discovery: "direct",
    binding: null,
    properties: {
      active: "parent-owned",
      disabled: "consumer",
      label: "consumer",
      variant: "parent-owned",
    },
    falsy: {
    },
    events: {
      mdTabClick: { deferred: true },
    },
    slots: {
    },
    reserved: {
      classes: ["hydrated", "md-tab", "md-tab--*", "sc-awc-*"],
      attributes: ["active", "badge", "controls", "density", "disabled", "icon", "inline-icon", "label", "variant", "s-id", "c-id", "slot", "data-awc-*", "on*"],
      declarations: [],
    },
  },
  "awc-tabs": {
    mode: "shell",
    binding: { property: "activeTabIndex", event: "mdTabChange", wire: "number" },
    properties: {
      activeTabIndex: "bound",
    },
    falsy: {
    },
    events: {
      mdTabChange: { class: "value", bubbles: true, composed: true, cancel: "none" },
    },
    slots: {
    },
    reserved: {
      classes: ["hydrated", "md-tabs", "md-tabs--*", "sc-awc-*"],
      attributes: ["active-tab-index", "aria-label", "divider", "tab-width", "variant", "width", "s-id", "c-id", "slot", "data-awc-*", "on*"],
      declarations: [],
    },
  },
} as const;
