---
"@awc-ui/react": patch
---

Keep `className` in the server-rendered HTML of the default `@awc-ui/react` entry, so application selectors match before hydration. Later class changes still preserve the classes Core adds to the host. Component props such as `variant` and `disabled` are still set in the browser by this entry; use `@awc-ui/react/server` to render them on the server.
