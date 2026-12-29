# @gitbook/openapi-parser

## 3.4.0

### Minor Changes

- 6ae3b50: Display OpenAPI 3.2: streams described with `itemSchema`, `dataValue` and `serializedValue` examples, `additionalOperations`, `kind: badge` tags, `in: querystring` parameters, response summaries, server names, the default alternative of a discriminator, the device authorization flow, and deprecated or URI-referenced security schemes. References are resolved from `$self`.

  Older specs benefit too: parameters show the value of their examples and the schema of their `content`, generated examples follow `const`, `contentSchema` and `prefixItems`, and XML request samples are valid XML.

- dd0abb0: Display OpenAPI 3.2 `QUERY` operations and webhooks. "Test it" is hidden on operations its client can't open: `QUERY`, `in: querystring` and `style: cookie`. Python code samples of `TRACE` operations now use a function that exists.

## 3.3.1

### Patch Changes

- bdbf3fb: Display custom badges on OpenAPI operations and webhooks with the `x-badges` extension. Each badge has a `name` and an optional CSS `color`.
- 4baa192: Use an OpenAPI operation's `x-page-description`, or else its description, as the meta description of its page.
- 358d264: Skip Ajv schema validation when dynamic code generation is disallowed, such as on Cloudflare Workers.

## 3.3.0

### Minor Changes

- f84c90c: Report an unresolved `$ref` of an OpenAPI 3 document at each place it is written, with the path of that `$ref`, instead of once without a location.

### Patch Changes

- 7c6f07b: Report the errors of a Swagger 2.0 document without a path, as their paths point into the converted OpenAPI 3 document instead of the source.

## 3.2.0

### Minor Changes

- 2f60e55: Return the document's `info.version` as `infoVersion`, as the source writes it: YAML `1.0` stays `"1.0"`, and a missing version gives `null` instead of the `0.1.0` that validation fills in.

### Patch Changes

- 36c0079: Resolve relative `$ref`s against the folder of the OpenAPI document instead of the root of its host.
- 36b7e92: Only load external references over HTTP(S) and apply the 40-request limit to absolute URLs too.

## 3.1.0

### Minor Changes

- 1b29a70: Add a `fetch` option to `parseOpenAPI` to customize how external references are loaded.

### Patch Changes

- 4dfe630: Bump @scalar/openapi-parser to 0.29 so valid OpenAPI 3.2 documents no longer report false validation errors.

## 3.0.13

### Patch Changes

- 03bbacf: Add missing link reference to OpenAPI models

## 3.0.12

### Patch Changes

- 7e55cd5: Add an "Available in MCP" badge on OpenAPI operations marked with `x-gitbook-mcp: true`. When `x-gitbook-mcp-url` is set (on the operation, path, or root — most specific wins), the badge becomes a button that copies the MCP server URL to the clipboard.

## 3.0.11

### Patch Changes

- c56b569: Support expand-all options for OpenAPI

## 3.0.10

### Patch Changes

- 8ab419a: Support x-enable-proxy at operation level

## 3.0.9

### Patch Changes

- e074283: Add server-side proxy for Scalar API client to bypass CORS

## 3.0.8

### Patch Changes

- d3f6c38: Update scalar dependencies.

## 3.0.7

### Patch Changes

- 985c1b4: Fix issues with self-reference in OpenAPI specs.

## 3.0.6

### Patch Changes

- 461e15f: Add x-gitbook-prefix and x-gitbook-token-placeholder for OpenAPI security scheme

## 3.0.5

### Patch Changes

- df1966d: Bump Scalar
- 10995e0: Use NPM Trusted publishing for publishing the package.

## 3.0.4

### Patch Changes

- 6142d6b: Mark as sideEffects, fix all package bundles

## 3.0.3

### Patch Changes

- 295f03d: Republish packages

## 3.0.2

### Patch Changes

- 12c9d76: Adapt OpenAPI blocks to eval adaptive exprs & prefill TryIt config
- 7fefe49: Catch OpenAPI validation errors
- 360aa1c: Upgrade Scalar dependencies

## 3.0.1

### Patch Changes

- 42c17f5: Improve OpenAPI parsing errors

## 3.0.0

### Major Changes

- f1a6dec: Less strict OpenAPI parser, now returns { errors, filesystem }

## 2.2.2

### Patch Changes

- b5ad0ce: Fix OpenAPI v2 parsing

## 2.2.1

### Patch Changes

- 1738677: Stricter validation

## 2.2.0

### Minor Changes

- bd553bc: Expose `isJson` and `isYaml` in OpenAPI parser

## 2.1.5

### Patch Changes

- 1e013cd: Optional label in OpenAPI x-codeSamples
- 4f5cbfe: Upgrade Scalar parser

## 2.1.4

### Patch Changes

- d00dc8c: Pass scalar's errors through OpenAPIParseError

## 2.1.3

### Patch Changes

- 2b6c593: Remove stable from x-stability

## 2.1.2

### Patch Changes

- 7bb37c7: Move filterSelectedOpenAPISchemas to @gitbook/openapi-parser
- 5b1e01c: Support for x-stability property
- 813b2af: Support for x-enumDescriptions and x-gitbook-enum

## 2.1.1

### Patch Changes

- 48c18c0: Add option to pass scalar plugins
- 7212973: Update scalar

## 2.1.0

### Minor Changes

- bb3ca9c: Implement OpenAPI models blocks

### Patch Changes

- 0278a14: Upgrade Scalar dependencies
- 052e07a: Support references pointing to invalid files

## 2.0.2

### Patch Changes

- 53f5dbe: Fix typing of `shouldIgnoreEntity`

## 2.0.1

### Patch Changes

- 0924259: Expose helper `shouldIgnoreEntity`

## 2.0.0

### Major Changes

- e24206e: Use Scalar parser to upgrade OpenAPI spec v2

### Patch Changes

- c808bb1: Fallback to untrusted validation in case JSON spec is invalid
- a054554: Implement a trusted mode to speed up OpenAPI spec validation
- da55fac: Render GitBook blocks in OpenAPI operation description

## 1.0.1

### Patch Changes

- 6157583: Improve Markdown parsing

## 1.0.0

### Major Changes

- 727bde2: Improve and split OpenAPI parser into its own package

### Patch Changes

- 46edde9: Improve the OpenAPI package API
