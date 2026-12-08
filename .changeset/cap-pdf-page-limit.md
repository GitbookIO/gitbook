---
"gitbook": patch
---

Cap the `limit` query parameter on PDF export routes at 1000 pages and fall back to the default limit for non-positive, fractional, or non-numeric values.
