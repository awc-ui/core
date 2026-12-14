---
'@awc-ui/core': major
---

**Breaking: every Core custom element is renamed from `md-*` to `awc-*`. Migrate immediately when you upgrade.**

All 84 public elements keep their suffix and change prefix: `<md-button>` is now
`<awc-button>`, `<md-text-field>` is now `<awc-text-field>`, and so on. There
are no aliases, no opt-in flag and no deprecation period. Core does not register
any `md-*` element, so markup, CSS selectors, DOM queries and imports that still
use the old names stop matching as soon as you install this version. Update them
in the same change as the upgrade.

What changes with the tag:

- Tag-based entry points: `@awc-ui/core/components/awc-button.js` (and
  `components-csr/`), whose exported class is now `AwcButton`.
- Tag-derived TypeScript names: `HTMLAwcButtonElement`,
  `AwcButtonCustomEvent`, `Components.AwcButton`, `JSX.AwcButton`, and the
  `HTMLElementTagNameMap` / `JSX.IntrinsicElements` keys.
- Stencil scoped classes: `sc-awc-*`.

What stays the same: React, Angular, Vue and Blazor wrapper names (`MdButton`,
…), event names (`mdChange`, `mdInput`, `mdClick`, …), the `--md-*` design
tokens and component CSS custom properties, the internal `md-*` host classes,
and payload types such as `MdButtonClickDetail`.

Because Core no longer uses the `md-*` namespace, an element such as Material
Web's `md-text-field` can be registered on the same page.

The migration guide lists all 84 old and new tag pairs, with markup, selector,
import and framework-configuration examples:
https://awc-ui.dev/guides/migrating-to-awc-prefix/
