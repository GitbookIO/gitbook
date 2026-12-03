---
"gitbook": patch
"@gitbook/react-contentkit": patch
---

Allow integration webframes with the `site:url:query` scope to read non-reserved parent page query parameters via `state.page.query`, update them in place via `@webframe.updateQuery`, and pass them through `@webframe.navigate`.
