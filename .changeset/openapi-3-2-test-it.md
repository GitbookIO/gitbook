---
"gitbook": minor
"@gitbook/react-openapi": major
---

Upgrade the "Test it" client to Scalar's v2, half the size to download, so it opens on every OpenAPI 3.2 operation: `QUERY` and `additionalOperations`, `in: querystring` and `style: cookie` parameters, `dataValue` examples and the device authorization flow.

Breaking: the module served at `scalarRuntimeURL` now exports `createApiClientModal` from `@scalar/api-client/modal` and `createWorkspaceStore` from `@scalar/workspace-store/client`.
