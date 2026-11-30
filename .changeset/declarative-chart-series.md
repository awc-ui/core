---
"@awc-ui/core": minor
"@awc-ui/react": minor
"@awc-ui/vue": minor
"@awc-ui/angular": minor
"@awc-ui/svelte": minor
---

Add a nonvisual `md-chart-series` child for Line, Area and Bar charts, with individual typed properties for each series field. Direct default-slot children update reactively and preserve authored order; removing them restores the existing `series` array. Use `seriesId` and `seriesHidden` for series metadata while keeping standard HTML `id` and `hidden` semantics. Generated framework integrations include the new component, and the existing array API remains compatible.
