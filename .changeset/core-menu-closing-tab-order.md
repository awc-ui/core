---
"@awc-ui/core": patch
---

Take a closing `awc-menu` out of the tab order as soon as it starts to close, not on its next render. A Tab pressed right after an option was picked in `awc-select` could move focus into the closing menu and then lose it to the page. Typeahead in `awc-menu` also starts over when the menu closes, so a letter typed before the close no longer prefixes the first letter typed after a quick reopen.
