// Do not edit. Generated from metadata/awc-components.json and generator/overrides/; regenerate with `node apps/test-blazor/tabs/generate.mjs`.
// Data only: per tag, the ownership mode, the binding, each property's ownership class, the Core value null stands
// for on each enum property that has one, each event's class (or deferred), each slot's parameter, and the class,
// attribute, and inline declaration names the Library script never writes on the Core element (a trailing * marks a prefix).
export const metadata = {
  "md-tab": {
    mode: "registration-only",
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
      classes: ["hydrated", "md-tab", "md-tab--*", "sc-md-*"],
      attributes: ["active", "badge", "controls", "density", "disabled", "icon", "inline-icon", "label", "variant", "s-id", "c-id", "slot", "data-awc-*", "on*"],
      declarations: [],
    },
  },
  "md-tabs": {
    mode: "shell",
    binding: null,
    properties: {
      activeTabIndex: "consumer",
    },
    falsy: {
    },
    events: {
      mdTabChange: { class: "command", bubbles: true, composed: true, cancel: "none" },
    },
    slots: {
    },
    reserved: {
      classes: ["hydrated", "md-tabs", "md-tabs--*", "sc-md-*"],
      attributes: ["active-tab-index", "aria-label", "divider", "tab-width", "variant", "width", "s-id", "c-id", "slot", "data-awc-*", "on*"],
      declarations: [],
    },
  },
} as const;
