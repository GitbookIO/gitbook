---
"gitbook": patch
"@gitbook/react-contentkit": patch
---

Isolate integration webframe messaging and scoped capabilities (`site:visitor:claims` and `site:url:query`) to per-integration content origins, and discard queued webframe state when a frame changes source URL.
