---
"@gitbook/openapi-parser": minor
---

Return the document's `info.version` as `infoVersion`, as the source writes it: YAML `1.0` stays `"1.0"`, and a missing version gives `null` instead of the `0.1.0` that validation fills in.
