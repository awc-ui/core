---
"@awc-ui/core": patch
---

Core's production build now writes normalized, version-free component metadata for the Blazor generator: event bubbling, composition and cancelation flags, method signatures and return types, property nullability and defaults, property-versus-attribute behavior, slots and sub-component parents. The metadata stays inside the repository, and no published output changes.
