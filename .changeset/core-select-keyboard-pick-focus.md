---
"@awc-ui/core": patch
---

Keep `awc-select` closed, with focus on its trigger, after an option is picked with Enter or Space. The menu used to reopen with focus on its first option, so the next Tab left the page's tab order instead of reaching the next field.
