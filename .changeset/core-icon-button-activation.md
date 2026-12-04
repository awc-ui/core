---
"@awc-ui/core": patch
---

Add a synchronous internal activation hook to `md-icon-button` so framework adapters can veto activation or replace navigation while preserving the public `mdClick` payload.
