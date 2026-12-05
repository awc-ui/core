---
"@awc-ui/core": patch
---

Include the producing Core version on constructors in the direct, CSR, and lazy browser builds. Framework wrappers can reuse compatible registrations and report an explicit version mismatch while the browser retains its existing definition.
