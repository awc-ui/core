---
"@awc-ui/core": patch
---

Keep `md-button-group` selection, keyboard focus and connected layout in sync when direct buttons change or the group reconnects. A required group keeps a selection when an enabled member is available, and moved buttons recover their authored settings when they leave. Ignore disabled and vetoed activations, and provide framework adapters a private snapshot of committed selection changes. Both selection modes now expose the accessible `group` role for their toggle buttons.
