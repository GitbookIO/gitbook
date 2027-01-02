# gitbook

## 0.34.0

### Minor Changes

- 63563c3: Render the custom icons that an organization adds to its own set.

### Patch Changes

- 424b3c7: Show the custom icons of an organization in AI answers and their sources, even when the current page doesn't use them.
- 58abb0b: Show the AI assistant's suggested questions set for the reader's language, including none when that list is empty. Other languages keep the default ones.
- f50d29c: Keep the OpenAPI response example readable on short screens, and open the format selector of a response with Enter and Space.
- d213ce8: Keep URL normalization redirects on the current origin when a site is opened through `/url/`.
- 8af69e9: Send the visitor token with insights events, instead of the claims decoded from it.
- Updated dependencies [f50d29c]
- Updated dependencies [63563c3]
  - @gitbook/react-openapi@3.0.1
  - @gitbook/icons@0.7.0
  - @gitbook/react-contentkit@0.7.21

## 0.33.0

### Minor Changes

- cd71e61: Upgrade the "Test it" client to Scalar's v2, half the size to download, so it opens on every OpenAPI 3.2 operation: `QUERY` and `additionalOperations`, `in: querystring` and `style: cookie` parameters, `dataValue` examples and the device authorization flow.

  Breaking: the module served at `scalarRuntimeURL` now exports `createApiClientModal` from `@scalar/api-client/modal` and `createWorkspaceStore` from `@scalar/workspace-store/client`.

### Patch Changes

- 6ae3b50: Display OpenAPI 3.2: streams described with `itemSchema`, `dataValue` and `serializedValue` examples, `additionalOperations`, `kind: badge` tags, `in: querystring` parameters, response summaries, server names, the default alternative of a discriminator, the device authorization flow, and deprecated or URI-referenced security schemes. References are resolved from `$self`.

  Older specs benefit too: parameters show the value of their examples and the schema of their `content`, generated examples follow `const`, `contentSchema` and `prefixItems`, and XML request samples are valid XML.

- dd0abb0: Display OpenAPI 3.2 `QUERY` operations and webhooks. "Test it" is hidden on operations its client can't open: `QUERY`, `in: querystring` and `style: cookie`. Python code samples of `TRACE` operations now use a function that exists.
- Updated dependencies [6ae3b50]
- Updated dependencies [cd71e61]
- Updated dependencies [dd0abb0]
  - @gitbook/react-openapi@3.0.0
  - @gitbook/openapi-parser@3.4.0

## 0.32.0

### Minor Changes

- 9e0f13c: Add informal German (`de-informal`) interface language.

### Patch Changes

- 555e564: Return 404 instead of 500 for malformed change request and revision IDs on published routes.
- cec04a4: Center the cookie banner on desktop so it no longer covers the chat launcher.
- dc19c4d: Show a not-found page instead of a server error when a change request preview is unavailable.
- 12e4778: Render embeds shown by an integration with the token the API gives for them.
- 77eed56: Fix attached files failing to open with a 502 on share-link and visitor-auth sites whose content is partly generated, such as from an OpenAPI spec.
- 7c5b14a: Retry stalled font downloads during the build instead of waiting on them indefinitely.
- 5d84546: Stop caching integration blocks for days when the API marks their render as uncacheable, such as for integrations in development mode.
- 90aed53: Render pages with very large tables without running out of memory.
- dc47fff: Log why a file of a share-link or visitor-auth site fails to load.
- de0d5c0: Add an optional Connect with MCP button to the sidebar that shows how to connect AI tools to the site's MCP server. The MCP page action now opens the same dialog.
- eb24a63: Let MCP clients search one variant of the docs, name the variant of each search result, and search only the variant of the MCP URL when it isn't the default one
- 467e2bb: Read the spec of an OpenAPI block with the token the API gives for it.
- bdbf3fb: Display custom badges on OpenAPI operations and webhooks with the `x-badges` extension. Each badge has a `name` and an optional CSS `color`.
- 4baa192: Use an OpenAPI operation's `x-page-description`, or else its description, as the meta description of its page.
- a33b065: Add PowerShell (`Invoke-RestMethod`) as a default code sample language for OpenAPI operations.
- 9cb7e14: Preload OpenAPI specs with the token the API gives for their block, so a page fetches each spec once
- 86583c9: Remove repository URL cross-space link resolution in favor of Git page references.
- d3ff15d: Restrict scoped integration webframes (`site:visitor:claims` and `site:url:query`) to per-integration content origins by removing `content.<base>` from the scoped webframe allowlist.
- 33c9a9d: Preserve the shared site URL when visitors sign in or out through Auth0.
- 467e2bb: Follow the cache lifetime set by the API when rendering a site revision.
- cc14767: Stop links from re-prefetching in a loop after the daily content token rotation.
- 179ce78: Return 400 or upstream 4xx instead of 500 on malformed `POST /~gitbook/search` requests.
- Updated dependencies [9e0f13c]
- Updated dependencies [bdbf3fb]
- Updated dependencies [4baa192]
- Updated dependencies [358d264]
- Updated dependencies [a33b065]
  - @gitbook/react-openapi@2.0.5
  - @gitbook/openapi-parser@3.3.1

## 0.31.0

### Minor Changes

- 4229dee: Show an annotation its author marked as a note behind an info icon after its text, instead of underlining the text as a definition.
- 6ec1565: Show a card's cover image as a small icon above its fields when the cards view uses the icon cover style.
- 1e03870: Add a full-screen search, turned on by the site's full-screen search setting and off by default: it takes over the screen, with its filters beside the results on wide screens and behind a Filters button on narrower ones, and Back closes it. Sections, with their versions under them, and languages can each be checked: a language keeps only content in it, and a value that would search nothing is greyed out with the reason. With nothing checked, All docs shows that every section is searched, and checking a section greyed out by the languages unchecks them.
- 9fd6486: Use the site's description, when it has one, as the summary at the top of llms.txt and as the meta description of pages that don't have their own.
- 663b4af: Render the pages block, which lists the sub-pages of the page it is on as links or cards, optionally with nested sub-pages. An empty page's list of sub-pages now also leaves out hidden groups and links, like the navigation.

### Patch Changes

- 600075c: Report the entry point of each Assistant question in site insights, and track Ask buttons and inputs in pages.
- 818115c: Keep code blocks and other references out of the Assistant's search query.
- c9ae197: Bump Next.js to 16.5.2, @opennextjs/aws to 4.3.1 and @opennextjs/cloudflare to 1.21.1.
- 1e03870: Center the sparkle inside the magnifying glass of the AI search icon.
- 632f823: Start page groups set to collapse by default closed in the table of contents, except the group of the current page.
- 8c102d3: Serve the published-docs MCP endpoint independently of the Connect with MCP page action.
- 0603e63: Add a `background` option to the Docs Embed. Set it to `plain` to remove the radial gradient at the bottom of the frame. It works with the standalone script's `configure`, `frame.configure` and `<GitBookFrame>` props.
- 79a7183: Reject requests whose `x-gitbook-url` header is not signed by the GitBook proxy.
- 86b170f: Resolve links stored as Git page references to the page of the site they point to.
- 357410b: Highlight matched search terms in opened articles using the CSS Custom Highlight API.
- 41d52a7: Keep the selected variant when switching sections whenever another section has a variant with the same name, even if the sections have different sets of variants.
- 3fb4da4: Switch content tabs with the arrow keys, Home and End, show which tab has keyboard focus, and move Tab from the tabs to the shown panel.
- 11860b8: Resolve the live space revision when generating `llms.txt` and `llms-full.txt` so published changes across site spaces are reflected immediately instead of waiting for site-level cache expiration.
- c036222: Show dates in the Updates block and the "Last updated" tooltip in the site language.
- 7015f50: The MCP server asks site search for every matching section and the first section of the top pages; the search fallback route asks for one section per page.
- b9eaabb: Update the MCP `searchDocumentation` tool description to note that it accepts both natural-language questions and specific keywords.
- 35faebd: Show the parent pages of each page, the parent headings of each section and an excerpt of each forum or blog result in the MCP `searchDocumentation` tool.
- 9c87e20: Open site change request previews by number or public ID and refresh both cached URLs when the change request's saved revision advances.
- 17e33e0: Fix heading hash links not showing on OpenAPI operation titles.
- 5c915e7: Fix an empty page header when Edit on Git is enabled without Git Sync.
- 2977b1d: Add automatic Article JSON-LD structured data to indexable published pages.
- 5e9a802: Show the claims of the previewed visitor in expressions on site previews.
- d7d753e: Show background colors on table cells
- fffac63: Open attached files of share-link and visitor-auth sites through the site, so only visitors who can access the site can read them.
- 023980e: Read whether the MCP endpoint is served only from the published MCP setting, dropping the page action fallback.
- 6c3eb38: Stop flagging links to the spaces of the site as external.
- f749eea: Add the Glow, Window and Spotlight styles for generated social preview images, used when a site picks one in its social preview settings.
- 8ab1625: Render social preview images and site icons with Takumi instead of `next/og`, and show right-to-left page titles in social preview images.
- 6e67824: Fix sidebar group titles showing their own gradient box with the gradient theme.
- a4ee710: Send the claims of the visitor's token with site insights events, so insights can break visitors down by any of their attributes.
- 83276bc: Let content on wide pages without a sidebar span the header's width.
- Updated dependencies [0603e63]
- Updated dependencies [8ab1625]
- Updated dependencies [9c87e20]
- Updated dependencies [f84c90c]
- Updated dependencies [7c6f07b]
- Updated dependencies [fffac63]
  - @gitbook/embed@0.9.0
  - @gitbook/fonts@0.2.0
  - @gitbook/cache-tags@0.3.5
  - @gitbook/openapi-parser@3.3.0
  - @gitbook/react-openapi@2.0.4

## 0.30.0

### Minor Changes

- 0f7ca03: Let visitors choose their country in a country picker, overriding the detected one, on sites that enable it and declare regions. Countries are grouped by the site's regions, then under "Other".
- 9b99768: Fill the Ask button with the primary color on sites that set the AI button style to prominent, so it stands out in the header.

### Patch Changes

- 9df1331: Add Icelandic (`is`) site UI translations.
- b7fdddd: Stop asking for follow-up questions in `?ask=` answers and the MCP `askQuestion` tool, so answers come back sooner.
- b3deb5f: Show the target page and the full feedback text before a reader confirms sending feedback from the Assistant, and submit feedback to the page shown in that prompt.
- 6b4afc5: Bind Site OAuth consent requests and decisions to the site resolved for the request.
- 660d1bb: Block IPv4-mapped and other non-unicast IPv6 addresses in the OpenAPI proxy.
- 7249f0a: Improve handling of malformed requests
- 623b5c1: Fix the table of contents shifting on load when the current page is nested.
- d59acb9: Cap the `limit` query parameter on PDF export routes at 1000 pages and fall back to the default limit for non-positive, fractional, or non-numeric values.
- 25ed8da: Reword the hover card on unresolved links so it no longer says "Page not found" when the target may only require logging in.
- 04f20c9: Stop the header links from flickering and shifting when hovering a dropdown on smaller screens, and keep an open dropdown's trigger readable on bold headers.
- db7f9ff: Add `og:type` and `og:url` meta tags to published pages so every page has the required Open Graph tags.
- 1c8da29: Strip the trailing slash from the API URL used by browser site search.
- 8e64a5f: Show the sub-pages of pages marked as expanded in the table of contents by default.
- 9f785bf: Fix scroll stutter and a growing gap under the title on API reference pages in Firefox.
- 619205f: Return HTTP 404 on dynamic missing pages and set a localized not-found title and noindex robots metadata on 404 pages.
- 7d687b8: Strip percent characters from forwarded ask visitor headers and require a non-empty `apiToken` when resolving site contexts.
- c7ee3e2: Reject reserved prototype keys when parsing visitor claims and Rison payloads.
- 3b0c25a: Preserve search result highlighting for quoted search queries.
- 5f16a35: Improve WCAG contrast across published documentation navigation, disabled buttons, and empty task-list checkboxes.
- 896343b: Support per-integration content origins for integration webframes (`site:visitor:claims` and `site:url:query`) alongside the legacy content host during migration, and discard queued webframe state when a frame changes source URL.
- 991e17a: Keep the external-link arrow off anchor and relative links.
- 31ebd56: Link local Font Awesome icon assets during local development and localhost builds when `GITBOOK_ICONS_URL` is unset.
- 33e80f6: List every section the search returns for a page in `searchDocumentation` MCP results, each with its own link.
- 18055df: Preserve the search API's global page rank order in published MCP `searchDocumentation` results.
- b575d92: Point MCP `searchDocumentation` results to the matching section, and let `getPage` return one section from a `#anchor` URL, or the outline of a very long page.
- 83f3d07: Merged table cells use their own horizontal and vertical alignment when set, and inline images in a merged cell can grow to the cell's width.
- 87a4f32: Update OpenAPI code samples and HTTP Host headers when switching the selected server, and show the updated code immediately while re-highlighting.
- df3d443: Look up site-relative and space-relative site redirect candidates in parallel on missing pages.
- 5b326bf: Use a permanent 308 redirect with a bounded Cache-Control header for trailing-slash GET and HEAD requests.
- 876d1ec: Preserve the active language, variant, or section base path across Docs Embed redirects, tabs, iframe API navigation, and embed loader script.
- d1c916d: Preserve browser Origin validation for Server Actions on resolved site routes
- 20c90d5: Stop images, scripts, fetches, prefetches and frames embedded by other sites from logging visitors out of authenticated sites.
- d51605f: Advertise the public URL in the MCP OAuth metadata of sites served from a custom subdirectory, so MCP clients accept the connection.
- c2daee4: Fix MCP sign-in showing "This authorization link has expired" after login on sites served from a custom subdirectory.
- fde36c3: Expose each published page tag slug in a `gitbook:page-tag` meta element so integrations can read the tags.
- de7bafc: Reduce padding inside tab panels so tab content aligns with tab labels.
- 6fa16c9: Remember the search scope set in the URL or picked in the search, and restore it when the search is reopened on another page.
- b034376: Remove temporary search route reason and fallback headers.
- e672b0c: Reply to selected text in Assistant answers, and stop showing the paragraph Ask button there.
- 90ae233: Clear internal middleware headers from incoming requests before forwarding
- 9383154: Split llms.txt into per-section and per-page indexes when it exceeds 100,000 characters, and point pages to their llms.txt with a `describedby` link header.
- bd99de3: Allow filtering search results by section group.
- 82d1654: Show the version in the search filter for readers on another version than the default one, so they can widen the search.
- 6086102: Send the number of results with search query insights events, so searches that return nothing can be measured.
- 757a547: Search only the reader's version of a section picked in the search scope, when that section has a variant with the same path.
- 6184900: Run the Cloudflare server worker next to the GitBook API.
- 348a04d: Coalesce typing-prefix search_type_query events and skip single-character ASCII queries before flushing insights batches.
- 6184900: Start the requests a site page needs as soon as their inputs are known, instead of when each component renders.
- 61845da: Keep the search popover in place while the page scrolls.
- 1835cac: Strip `Authorization`, `Proxy-Authorization`, and `Cookie` headers when the OpenAPI proxy follows a redirect to a different origin.
- a48fb00: Hide the date of each update in an Updates block when the block's date display is set to hidden
- f648e55: Enforce `api.TranslationLanguage` parity in site UI translations and support `fr-ca`, `es-mx`, and `es-419` locales in OpenAPI blocks.
- cbe77e6: Render table header cells that span several columns, so a title such as "Supported on" sits over all the columns it groups.
- ba41694: Make the sidebar stop above the footer smoothly while scrolling, with CSS instead of a scroll script.
- 4657883: Give updates more width: the date now sits above each update when the content area is narrower than the default width, and the side date column is narrower and sized to the date format.
- 3edf1c0: Skip image resizing in AI answers and only accept v3 image signatures.
- f184ae1: Validate the analytics event proxy's org and site parameters, cap its request body at 64 KiB, and stop returning the upstream response.
- b12d607: Validate Site OAuth consent redirect URLs before returning them to the browser.
- 49b37b1: Harden handling of proxied requests.
- 2ab6f8a: Allow integration webframes with the `site:url:query` scope to read non-reserved parent page query parameters via `state.page.query`, update them in place via `@webframe.updateQuery`, and pass them through `@webframe.navigate`.
- Updated dependencies [b3deb5f]
- Updated dependencies [1f67212]
- Updated dependencies [5f16a35]
- Updated dependencies [896343b]
- Updated dependencies [87a4f32]
- Updated dependencies [2f60e55]
- Updated dependencies [36c0079]
- Updated dependencies [36b7e92]
- Updated dependencies [3c33ebe]
- Updated dependencies [f648e55]
- Updated dependencies [2ab6f8a]
  - @gitbook/browser-types@0.1.7
  - @gitbook/react-openapi@2.0.3
  - @gitbook/colors@0.4.6
  - @gitbook/react-contentkit@0.7.20
  - @gitbook/openapi-parser@3.2.0

## 0.29.0

### Minor Changes

- 7ad3fff: Open a link in the same or a new tab when its author chose one, instead of the site-wide external links setting.

### Patch Changes

- 4eb32b1: Keep links in generated Markdown usable outside the source page.
- 13c0ff0: Handle optional emoji and icon values when rendering tags.
- 5755e6d: Point agents to the site MCP server from Markdown pages, the page HTML, llms.txt and llms-full.txt.
- bd38317: Serve the site AI Catalog as specification version 0.9, with identifiers in its `urn:air:{publisher}:{name}:{kind}` format.
- 960d7ec: Fade the bottom of collapsed code blocks so readers can tell there is more code, matching the editor.
- 818cbbe: Answer Assistant questions with medium reasoning instead of low, matching AI search.
- ddccd3d: Bump Next.js to 16.4.6 and OpenNext (Cloudflare 1.20.17, AWS 4.1.16), keeping the dev-mode OOM patch.
- b0f3822: Bump `@opennextjs/aws` to 4.2.0 and `@opennextjs/cloudflare` to 1.20.18.
- a3d37f3: Bump @opennextjs/aws to 4.2.1 and @opennextjs/cloudflare to 1.20.19.
- 0c3a51e: Fix horizontal page scroll caused by card carousels bleeding past the viewport.
- 68e3dac: Retry direct site search on the site's own domain after a network error or timeout.
- 22df281: Name a site's MCP server as docs, such as "Acme Docs MCP Server", in AI clients and in the install commands and links, so it is not confused with a product's own MCP server.
- a9535cd: Emit an `escape` event from the Docs Embed when Escape is pressed inside it and nothing in the embed used it, so the host can close its own panel.
- 36cde87: Emit a `navigate` event from the Docs Embed when the reader opens a page or switches tab, with the page's path, URL and title. Listen to it, and to `close` and `escape`, with `GitBook('on', ...)` in the standalone script or the `onNavigate`, `onClose` and `onEscape` props of `<GitBookFrame>`.
- 6b2e806: Use the site's suggested questions when the embedded Assistant receives an empty or omitted list, including from older SDKs.
- fa87151: Render Heading 4 blocks.
- 7e2658a: Reduce the wait after typing in site search to 100 ms.
- 7af524a: Prevent self-redirect loops and skip redirects targeting hidden adaptive content.
- ae1e370: Fix the table of contents keeping published pages busy in older Chrome versions such as Chrome 130.
- c85d84f: Fix `'use cache'` entries never being stored in or read from R2 and the regional cache on Cloudflare.
- 5997a66: Remove duplicated declarations from the global stylesheet.
- c3df458: Keep inline code and highlighted text readable when a paragraph crosses the bottom edge of a background page cover.
- 1ecd2ca: Keep published pages available when an integration block needs its connection or settings checked.
- 7cee30e: Keep published site search results visible while visitors refine a query.
- 265ca4b: Add a skip link, keyboard navigation between content tabs, focusable table of contents toggles, and hide decorative icons from assistive technologies.
- 76e1abd: Apply the default language-aware search scope to legacy search links.
- 9fcde5f: Reduce memory and CPU use of the OpenNext workers: minify the middleware, resolve the site context once per request, cache parsed OpenAPI descriptions across a spec, drop the redis client and the unused force-revalidate route from the server bundle.
- 9b5b8c8: Load the OpenAPI stylesheet only on pages with OpenAPI blocks.
- a3b5ce5: Render the llms.txt directive as the first element in the page body so agents find it before the navigation.
- 21b96e1: Count only MCP tool calls in the MCP request insights event.
- adbc358: Answer GET requests to the MCP endpoint with an `Allow: POST` header.
- fa7d4a9: Challenge MCP clients to authorize again when a visitor-auth site rejects their bearer token.
- 596b8c5: Support MCP protocol version 2025-11-25 on published site MCP servers.
- adfd921: Limit the MCP `searchDocumentation` tool to one language: the one the client passes in the new optional `language` argument, or else the language of the site variant the MCP endpoint is served from.
- 19660ed: Flush insights events when the page is hidden, preload the search index at low priority and prioritize the dark page cover on dark-default sites.
- a035d19: Keep published revision URLs out of search results.
- 867da7b: Resolve GitBook links in OpenAPI schema descriptions to the site's published URLs instead of the editor.
- 43df49c: List the operations of an OpenAPI tag page after its description.
- 506aa78: Publish an OpenSearch description on every site so browsers can offer its search from the address bar.
- c09da2e: Show H3 headings in the page outline.
- d2be885: Render a page's search keywords in its metadata.
- 6cdbafc: Respect disabled change request previews on published sites.
- 19660ed: Fix the search button accessible name, hoverable link previews, IME-safe Enter on Safari, cookie banner semantics, active outline item announcement and textarea shrinking.
- d2c56e5: Send change request and revision links to the site preview, where GitBook members can sign in, when a site turns off public change request previews.
- 65210b7: Respect reduced motion for enter and exit animations, keep the header separator and input focus visible in forced colors mode, and size mobile surfaces with dynamic viewport units.
- 3e86382: Send only the site origin as referrer to third parties, and only let the embedding page open the embed messaging channel.
- 7d1cd9f: Remove the ChatGPT-specific plain text response for Markdown and llms.txt routes; these now always serve `text/markdown`.
- e237a74: Remove the MCP server link from the screen-reader-only agent directive in page HTML.
- 3ec61a7: Drop description HTML supplied by OpenAPI specs and sanitize example descriptions that could render HTML.
- 63a4a98: Track the displayed position and search request ID when a visitor opens a search result.
- cf8c3d5: Send site searches straight to the search API when the site hands out a search pass, and use the site's search route when it does not or when the API refuses a search.
- 48fe81b: Include navigation-hidden published spaces in direct browser search lookup and avoid latching on unknown spaces.
- adbec4c: Send each search once on sites without a top header, and make search work between 768 and 1023 px wide.
- 8f5175e: Show loading rows shaped like search results while search waits for the server.
- 386a5c1: Show search results with one-line breadcrumbs and no icons or shortcut hints, and select the result under the mouse.
- b145bfc: Stop caching site search results in the framework cache, so every search reaches the API.
- 7856e08: Show one server-ordered search list and open its top result on Enter.
- a10eff9: Load the data of the page actions menu from the menu itself, so it can be cached apart from the page body.
- 2597ce7: Load Shiki languages and themes from static assets instead of bundling them.
- 1c71849: Follow the API's cache lifetime for site data, so a site preview shows layout changes soon after they are saved.
- 7f08fb1: Show site revision previews as their site revision pins them, including OpenAPI specs.
- b5f7e55: Render small cards in a responsive four-column grid and carousel.
- 8dd308b: Ignore tag category references when displaying assigned tags and update filters.
- 4cbbda7: Update the GitBook API SDK for site revision responses.
- 060f1f6: Fix wide content in Updates blocks overflowing into the page outline.
- 17c1169: Restrict updates pagination to single top-level Updates blocks.
- 7a025d6: Fix Updates tag loading skeleton and scroll to top on pagination.
- 22f3778: Paginate published Updates pages with more than 50 entries into 20-entry pages.
- Updated dependencies [a9535cd]
- Updated dependencies [36cde87]
- Updated dependencies [6b2e806]
- Updated dependencies [9fcde5f]
- Updated dependencies [265ca4b]
- Updated dependencies [262749a]
- Updated dependencies [b1cfef2]
- Updated dependencies [65210b7]
  - @gitbook/embed@0.8.0
  - @gitbook/icons@0.6.0
  - @gitbook/react-openapi@2.0.2
  - @gitbook/react-contentkit@0.7.19

## 0.28.2

### Patch Changes

- b53e73c: Link suggested follow-up questions in markdown AI answers to the `.md` ask route so agents get markdown back.
- 4a40547: Fix the page outline not scrolling to keep the active section visible on long pages.
- 7ddd023: Fix search prewarming on public sites.
- Updated dependencies [31e88d1]
  - @gitbook/embed@0.7.0

## 0.28.1

### Patch Changes

- a023a71: Warn visitors not to share sensitive personal info in the Assistant context popover.
- 6344646: Fix bash code blocks colouring the last letter of a word before `>` differently, as in `<name>`.
- 7e096d5: Bump Next.js to 16.4.3, keeping the dev-mode OOM patch.
- 198cafe: Bump Next.js to 16.4.5 and OpenNext (Cloudflare 1.20.16, AWS 4.1.15), keeping the dev-mode OOM patch.
- f61578f: Preconnect each asset origin once, skip same-origin icon URLs, and open the fonts preconnect in CORS mode so font requests can reuse it.
- 26ec43e: Stop caching failed searches, so a rate-limited or failing search is retried on the next query instead of being served from cache for 15 minutes.
- 8689736: Remove italic from dfn styling
- 04f39f1: Declare the Tailwind layer order in each component stylesheet, so a route whose first stylesheet is one of them still puts `base` before `components` and preflight does not strip their padding and borders.
- a512777: Forward the visitor's user agent on ask and Assistant calls so questions are classified by who asked.
- 508f1bc: Load the inline expression runtime only on pages whose code blocks or text use expressions, so other pages ship less JavaScript.
- 04f39f1: Pack the class lists that every block, heading anchor and table cell repeats into shared CSS classes, and carry a table cell's width once as a custom property instead of spelling it out as both width and min-width, so a large page carries far less markup.
- bd431f1: Split llms-full.txt into parts by size so large sites no longer fail with "content too large"
- a5d58bc: Follow site and space redirects when the MCP getPage tool resolves a page URL.
- e6b8502: Fix the MCP `getPage` tool returning "Page not found" for the Markdown URL of a page (`<page>.md`).
- e745c88: Add a search input to filter models by name on OpenAPI models pages.
- 96c5683: Let analytics tools like GA4 track outbound link clicks by using native link navigation.
- 347a1cc: Set `Partitioned` on visitor cookies set inside an iframe so authenticated embeds work cross-site.
- 3837c48: Fix encoded or non-normalized links on proxied sites redirecting to the internal proxy path instead of the public URL.
- ea01850: Support a secondary brand colour for secondary buttons and `$secondary` text, background, icon and tag colours. Sites without one render as before.
- c00a7b3: Resolve the published content with the full URL in a single lookup and always send the visitor country.
- 063e685: Resolve dark-mode image URLs in published Markdown.
- 09a8310: Serve a disallow-all robots.txt instead of redirecting to sign-in on authenticated access sites.
- b7b8ae6: Keep lists, paragraphs and code blocks as HTML in Updates RSS feeds, instead of running all the text together
- 4a72ead: Only apply a site preview customization override to the section or variant it was made for.
- 38f60f2: Render soft line breaks in paragraphs that contain buttons.
- 1383a79: Fix visitors being logged out right after signing in on sites with a logout link in the header.
- be658e1: Truncate long tab titles one by one and show the selected tab's full title, instead of hiding tabs behind a "…" menu
- Updated dependencies [6c12872]
- Updated dependencies [04f39f1]
- Updated dependencies [1b29a70]
- Updated dependencies [4dfe630]
  - @gitbook/colors@0.4.5
  - @gitbook/react-contentkit@0.7.18
  - @gitbook/openapi-parser@3.1.0
  - @gitbook/react-openapi@2.0.1

## 0.28.0

### Minor Changes

- 3d37684: Add a carousel layout option to cards blocks, rendering them as a horizontally-scrolling, scroll-snapping row instead of a wrapping grid.
- 523b7cd: Support external links in published site navigation.
- 89c4a0f: Add an `askQuestion` tool to the site MCP server. Alongside `searchDocumentation` and `getPage`, MCP clients can now ask a natural-language question and get a synthesized answer with links to the source pages, powered by the same AI search backend as the site's "ask a question" experience. The tool accepts an optional `goal` param so calling agents can attach the intent they're trying to accomplish, which tailors the answer and is tracked in analytics. The tool is only exposed on sites that have AI enabled.

### Patch Changes

- a17ed29: Fix admin toolbar magnification, tooltip placement, title truncation and logo colour.
- 048c4e4: Fix "View activity" disclosure in AI Chat not opening after the Base UI migration.
- 996d7ec: Scroll to an in-page heading even when the URL hash is unchanged (e.g. clicking the same anchor again).
- fa9c9b3: Force software rendering (SwiftShader) in Playwright Chromium to eliminate image downscaling drift between GPU-equipped local runs and headless CI runs in Argos screenshots.
- 3ed448f: Stop the `?ask` query briefly appearing in the search field before an integration assistant opens.
- 2137c2d: Track which Ask AI entry point opened the chat in ask view analytics.
- a9e6814: Add `leaveAgentFeedback` and `leaveUserFeedback` assistant tools, reporting documentation findings to the site's team through the same path as the MCP `sendFeedback` tool, and record an `agent_feedback` insights event on both surfaces.
- d9fc460: Stop showing previously asked questions as suggestions in the GitBook Assistant
- 1ee1853: Add an assistant tool to rate its own previous response when the user reacts to it.
- cef1870: Add an assistant tool to submit feedback about the current page on behalf of the user.
- 49d35aa: Assistant: you can now send follow-up questions while an answer is still being written. Each one appears as your own message with a "Queued" badge (hover for when it will send, × to cancel), and they're sent automatically one at a time as each answer completes.
- 8ad7465: Simplify carousel overflow with symmetric edge masks and visible-item paging. Replaces complex negative-margin bleed logic with transparent edge fades and page-by-visible-item scrolling.
- 6199242: Recolor text over a background page cover in the first frame after hydration.
- b3db1c5: Keep the breadcrumbs from covering the page actions' hit area.
- 1bf3bd4: Update API
- 9b822ab: Include published page descriptions in the page's Markdown output.
- 64e143a: Bump Next.js to 16.3.3.
- 9d62cb4: Fix table of contents scrolling back to the current page when expanding another group.
- c08d05a: Fix select filters not working on table and cards blocks.
- a566153: Chunk oversized visitor auth cookies to fix an infinite redirect loop when the visitor token exceeds the browser cookie size limit.
- 1b7ac0e: Fix inline Ask AI buttons opening a configured custom assistant.
- ae9367d: Assistant: the "Explored briefly" activity heading no longer appears when there's nothing to show. It now renders only when the answer is preceded by a real preamble or one or more tool calls, so a simple answer with an empty reasoning step no longer surfaces an empty collapsible.
- b0cb035: Mark blocks, pages and titles so comments can target them on change request previews.
- 688515e: Fix ContentKit buttons to size to their content instead of stretching to the full container width.
- e041e49: Stop the built-in cookie banner from flashing on sites using a consent integration such as Osano or OneTrust.
- 5f88f4e: Fix breadcrumbs for cross-space page links in grouped sites.
- dff0c79: Automatically resolve GitHub and GitLab page links to matching pages in the same published site, including cross-space links imported before their target page was available.
- 1ef7160: Show the theme toggle in the footer whenever the outline column that hosts the other toggle isn't pinned open, so it stays reachable on laptop-sized screens in wide layouts and while the AI chat is open.
- 3939125: Disable click-to-zoom for inline line sized images.
- 39316fc: Give the prompt block a default "Copy prompt" action alongside "Open in Claude", "Open in Codex" and "Open in Cursor", and remember the visitor's last pick across every prompt block.
- c366796: Keep the docs embed open when switching section, variant or language.
- f35be52: Add `defaultTab` and `defaultPage` options to the Docs Embed to choose where it opens. `defaultTab` opens the embed on the assistant, search or docs tab. `defaultPage` sets the page the docs tab opens on in place of the site's home page, and the embed opens on that page unless `defaultTab` says otherwise. Both work with the standalone script's `configure`, `frame.configure` and `<GitBookFrame>` props.
- 177ef85: Fix host action buttons in the Docs Embed not reaching the assistant.
- 4e9071d: Fix the docs embed `navigateToPage` API on multi-space sites. Deep-linking to a page in a different space/section (e.g. `navigateToPage('/help-center/integrations')`) previously 404'd because the section base was not placed before `~gitbook/embed/page`. The target is now resolved to its space server-side, so pages in any space resolve correctly. The input accepts the page path, an absolute path, or the full published URL.
- 94a496c: Fix the Docs Embed widget rendering with a dark surface when the visitor's OS is in dark mode, even on a light page or a site published with a light theme. The embed script now accepts `?theme=light|dark` to force a scheme.
- 9002f65: Fix suggested question clicks in the embed search not opening the assistant.
- 13059b8: Fix switching from the Search tab to the Docs or Assistant tab in the embed doing nothing.
- b5f3c14: Add configurable default visibility to Prompt block
- a69a307: A near-white tint color (e.g. a warm `#F5F3EF`) is now taken as the exact page background, mirroring the existing behavior for near-black tints. The tint's exact lightness, hue and chroma are preserved, and the color is anchored to whichever scale step the active theme renders as the background — so it matches exactly on `muted` (which uses the second step) as well as `clean`. This applies only to near-neutral tints that are light enough to read as a background; saturated or merely light-ish colors keep their normal accent scale. The `bold` theme is unaffected: it already uses the tint for the header and stays intentionally two-tone.
- 02f4cbc: Restrict expressions to an allowlist of methods and syntax, and report unsupported expressions when parsing.
- f9ad9b5: Introduce client-side content selection (`select`): a site-wide, recency-ordered list of selected slugs, persisted in localStorage and shareable via `?select=`, applied to `<html>` before first paint so the right variant renders with no flash. All variants stay server-rendered, so pages are byte-identical for every visitor (no cache impact).

  Tabs now use it: switching a tab activates its slug, and every tab group offering that slug follows, across pages. Tabs no longer write to the URL fragment (`#` returns to anchors only); deep-links into a tab still activate and scroll to it.

- 03bbacf: Add missing link reference to OpenAPI models
- 530f98a: Skip internal paths (`~gitbook/*`, `.well-known/oauth-protected-resource`, `llms.txt`, `robots.txt`, `sitemap.xml`, `rss.xml`) when building URL lookup alternatives, to avoid resolving URLs that can never match content.
- cc441c9: Keep published search results within the selected site-space scope during local and remote result fusion.
- 0911abc: Fix page cover image jumping on load
- fce8a6f: Fix the double slash in the example page URLs of the MCP server's getPage and sendFeedback tools.
- 357af3f: Only advertise RSS feeds on pages with Updates blocks.
- 4452fd7: Fix page link titles showing the site section name instead of the target space title.
- b1102fc: Use the DocumentTextColor type defined in API schema.
- 9f22456: Allow sites and the embedded Assistant to load inside Ionic and Capacitor iOS apps by permitting the `ionic:` and `capacitor:` schemes in `frame-ancestors`.
- 7f8ab7d: Serve Markdown responses as plain text to OpenAI's ChatGPT Search crawler.
- d0a63ba: Update the URL hash when a tab is selected, so a copied link scrolls back to that tab
- 7bab574: Self-host default Google fonts and inline only the @font-face rules of the fonts a site uses, instead of shipping render-blocking stylesheets covering all 23 families on every page.
- 05cff0a: Hide heading and expandable anchor links on pages whose layout disables anchors (landing pages).
- 6928a9b: Hide card fields that render no content, along with their title
- 3ae1524: Hide the Intercom launcher while the Assistant panel is open, so it no longer overlaps the message box.
- 8bc381d: Fix low-contrast button labels inside success, warning and danger hints.
- c41cf9c: Add cover image background mode and masks
- 56c2558: Upgrade react-hotkeys-hook to v5 and use its native `useKey` option so keyboard shortcuts match the produced key on non-QWERTY layouts.
- d685660: Agents can now send a goal with any question they ask on the Markdown version of a page.
- 9f5290b: Fix inline Ask AI inputs and buttons doing nothing before search is opened.
- 39156ee: Button blocks now respect the `size` option, so you can render small, medium, or large buttons.
- 552538a: Track server-side Insights events (markdown, llms.txt, RSS, ask) with the site's public URL instead of the proxy URL.
- 380af10: Send the previous page's URL with site insights events so broken links can be traced to the page linking to them.
- bf674a4: Add an optional `context` property (string, up to 512 characters) to the `confirmation` of custom AI tools, shown above the confirmation dialog to help the user understand what they are approving or rejecting. The `confirmation` can now also be a function that receives the AI-provided input and returns the confirmation, so the context can be derived dynamically from the arguments the tool is about to run with. Available both to integrations (`GitBookIntegrationTool`) and to embed consumers (`GitBookToolDefinition`).
- c1b5be0: Keep embed demos and frames on the deployment that served them.
- b13fd91: Fix a hydration mismatch on every page load caused by the AI chat time-based greeting being computed in the server timezone.
- 3370103: Fix blurry YouTube thumbnails in tabs by lazy-loading all embeds until they are visible.
- 9632516: Fix Loom videos staying blank on pages with many Loom embeds by lazy-loading them.
- 2ccd43e: Lazy-load the Mermaid code block so pages that have code blocks but no diagram no longer ship its rendering dependencies.
- 65f99ea: Lazy load the Scalar API client modal and stop preloading the Scalar runtime. The modal is now code-split into its own chunk, fetched in parallel with the runtime only when a reader clicks "Test it", and a spinner is shown on the button until the client opens.

  Breaking: the package no longer ships the modal in its main entry — consumers must serve the emitted `ScalarApiModal` chunk and use a bundler that supports dynamic `import()`, and the Scalar runtime is no longer preloaded on page load. The internal `preloadScalarRuntime` helper is removed.

- 810244e: Stop preloading the zoom-modal variant of every zoomable image at render time; it downloaded each image twice during the initial page load. The modal image still loads on hover or click.
- 581abe0: Announce pagination at the top of every part of a multi-part llms-full.txt, with absolute links to the previous and next parts.
- 75bdff3: Serve an indexable `X-Robots-Tag` on markdown pages requested by AI agents
- 2ff77e1: Bump `@gitbook/api` to 0.199.0, and record a markdown request made from the page actions menu as a page action rather than an agent request.
- d7c867a: Fix the page-actions dropdown closing before the "Copied" confirmation could be shown when copying the MCP server URL, an MCP install command, or the page as Markdown.
- ccb9d7b: Submit `sendFeedback` MCP tool findings through the dedicated `submitSiteAgentFeedback` API endpoint. The `pageUrl` is now required and an optional `goal` can be provided.
- 9f94067: Update Mermaid to 11.16.1 to match the editor, adding support for doughnut charts.
- 65acba0: Fix Mermaid block diagrams falling back to a code block on published sites.
- 65acba0: Fix long Mermaid labels being clipped instead of wrapping at some browser zoom levels.
- d8dc59b: Improve dark theme contrast for Mermaid edge labels.
- 01c9b05: Mermaid diagrams no longer hijack page scrolling: zooming with the wheel now requires holding Ctrl/Cmd inline, while the fullscreen view keeps free wheel zoom.
- b3db1c5: Migrate the headless UI primitives from Radix and react-aria to Base UI.
- a664407: Persist content selection (tabs and other `select` blocks) in localStorage only, dropping the `?select=` query parameter from the URL. A tab click still writes the tab's hash, so a copied URL lands on that tab and reactivates it on load.
- c7c1b79: Improve the prompt for agents to ask questions.
- 14562e9: Serve `X-Robots-Tag: noindex` on internal search/assistant URLs (`?q=` / `?ask=`) and stop disallowing them in robots.txt, so Google can crawl the directive and drop them from the index instead of reporting "Indexed, though blocked by robots.txt".
- bdc2497: Missing pages with accented or non-Latin characters in the URL now return 404 instead of an endless redirect.
- 90b5468: Redesign the site OAuth consent screen for published sites MCP and translate its strings
- 40a879a: Drop a column instead of shrinking them all when a section group dropdown runs out of room
- a9c5d1b: Let a section group dropdown scroll when it is taller than the screen
- 827e4f9: Fix the variant switcher linking to the wrong URL for non-default variants of the default section
- 35be383: Skip the rendering work for off-screen OpenAPI blocks, so pages with many operations stay smooth to scroll.
- db176ba: Add an "On this page" table of contents on OpenAPI models pages. Each model in a grouped/multi-model "Models" section is now listed as its own section, matching operations and webhooks.
- 5c4a808: Fix OpenAPI schemas that reference themselves through a nullable union rendering forever when expanded, which crashed PDF exports.
- 332089e: Improve cookie handling in the OpenAPI "Test it" request proxy.
- a80d412: Serve the OpenAPI "Test it" request proxy from GitBook's own domain.
- 1424c56: Keep the OpenAPI renderer out of the initial bundle of pages that have no OpenAPI block, by building its context on the client behind a dynamic boundary.
- e4b214e: Fix OpenAPI webhook payload and schema example panels being clipped instead of scrollable.
- ffebd17: Use the page's tag title, when set, for the HTML `<title>` of published pages.
- 7009bb9: Move paragraph block styles behind a single `paragraph` class and drop the `page-cover-background:` gate from the cover-contrast text. The gate combined with the per-paragraph `:not(:has(...))` made every DOM insertion re-style all paragraphs, which froze very long pages.
- 40150f0: Serve Markdown responses to ChatGPT with a `text/plain` Content-Type for compatibility.
- e460ec3: Preserve external page destinations returned by published search.
- 148a43a: Use one canonical backend-ranked result set for published searches across site sections.
- 5da854f: Preserve canonical backend ranking and present page or section context that matches each published search destination.
- 78c589f: Align the Previous page navigation button to the left edge and the Next button to the right edge, including when only one of them is present.
- b9453a9: Preserve the full site preview path and query parameters when redirecting users to log in.
- ad6262b: Fix previewed customization and theme overrides being lost when navigating between pages inside the site preview. The preview cookie was scoped to the site's canonical base path instead of the preview route it is actually served under, so the browser dropped it on the next in-preview navigation.
- 8e87856: Fix pages resolving to "not found" when a root URL lookup resolves to a custom homepage, by no longer using the homepage pathname as a prefix for the requested page path.
- 1faa57b: Keep current-space search results inside revision previews.
- 7543eb8: Prewarm published search caches when readers open the search interface.
- 990e702: Clarify the not-found page on sites with login-protected content: prompt anonymous visitors to log in, and tell logged-in visitors they may not have access.
- 185dd83: Inject site tracking scripts (analytics integrations) after `load` + idle instead of preloading them and executing them during the critical loading window.
- 77058e3: Render horizontal and vertical merged table cells on published pages.
- e4638f1: Pass page context to webframes opened from integration modals.
- 0540ebc: Stop page group breadcrumbs from linking to a URL that redirects to the group's first page.
- 634a24f: Fix text disappearing in Firefox and iOS Safari on pages with a background cover
- 64ce9e1: Render a site-space custom home page at its placement root while preserving the full space and normal page URLs.
- b95add7: Apply release notes tag filters from the URL via CSS before first paint, so the filtered entries, the "page contents" section list, and the tag chip highlighting all show correctly from the start on cached pages, with no flash of unfiltered content. Also stop the "page contents" scroll highlight from defaulting to an entry hidden by the filter.
- 8e13169: Scroll the table of contents to the active page after client-side navigation.
- d839d9d: Site redirects whose source path has accented or non-Latin characters now redirect visitors instead of returning 404.
- f1d5123: Show site UI in French or Spanish for spaces set to Canadian French, Mexican Spanish or Latin American Spanish.
- b967b24: Fix analytics and adaptive content silently breaking on sites served from a different host than the one configured (apex vs www, domain alias, CDN). The insights and visitor-claims endpoints are now requested relative to the page's own origin instead of the configured host, which a prerendered page cannot know.

  Keep the traffic of GitBook's own preview deployments out of the sites' analytics, now that those requests reach the events endpoint.

- 81dba64: Resolve stable page, space and file refs in images, definitions and HTML blocks of published markdown pages, instead of leaking internal `/pages/{id}`, `/spaces/{id}` and `/files/{id}` URLs.
- ac84365: Restore the Next.js dev-mode OOM patch that was silently dropped by the 16.3.8 upgrade.
- 70bfdda: Restore the Next.js dev-mode OOM patch that was silently dropped by the 16.3.6 upgrade (root `package.json`'s `patchedDependencies` still pinned it to the old `16.3.3` patch file, so Bun stopped applying it).
- da7fb13: Fail closed in `/~gitbook/revalidate` when `GITBOOK_SECRET` is not configured, returning `403 Revalidation is disabled` instead of skipping the signature check, consistent with `force-revalidate`.
- a9a52fe: Remove GBO's redundant re-selection of the best-scoring search section. The search API now returns a single highest-scoring section per page (and orders sections highest-score-first), so GBO no longer needs its own `getBestScoredResult` helper to pick the best section for the search and MCP previews. No user-visible change.
- 195c9e6: Fix the docs embed not applying `?theme=light`/`?theme=dark`. The theme was dropped when the embed redirected to its default tab, and the embed tabs couldn't read it because they render statically (their request headers are empty). The middleware now threads a forced embed theme through the embed route context (scoped to the embed, not the main site), so the embed tabs honor it while staying statically rendered, and the redirect forwards it to the default tab. The forced theme is also persisted to the embed's own theme storage so it is remembered across tab navigation instead of only applying while the query string is present.
- 597fe34: Sync the API reference responses selector with the "Responses" collapsibles, and keep the selected response in sync across every operation on the page (like the code sample language selector). Selecting a status code now expands the matching response section and applies to all operations at once.
- e14609c: Fix a light/dark flash on published sites configured to respect the system default (no theme toggle). Such sites forced the `system` theme, but `next-themes`' pre-paint script applies a forced value verbatim without resolving `prefers-color-scheme`, so the page painted light and only switched to dark after hydration. We now leave the theme unforced when the default is `system` (only concrete light/dark themes are forced), letting `next-themes`' existing pre-paint script resolve the system preference before first paint.
- 98b2df4: Add a `sendFeedback` MCP tool so AI agents can report documentation findings (outdated / incoherent / gap / other) as `agent_feedback` insights events. The tool only accepts finding categories, so it never records positive feedback.
- 8e9a49d: Separate the prompt block actions into a primary "Open in" dropdown and a secondary "Copy prompt" button, instead of a single combined button group, and align the block's design with the expandable block (bordered frame, left disclosure chevron, and subtle elevation when expanded).
- cf4efc7: Fix the search field losing focus if it was focused just before the page finished hydrating.
- e73b182: Fix the docs embed widget shipping a stale script: declare the embed package's `standalone/` bundle as a Turbo build output. Because it wasn't declared, changes confined to the standalone widget (which compiles to `standalone/` but not `dist/`) didn't invalidate the downstream `generate` cache that copies it into the app, so the deployed widget could lag the source — e.g. the `clipboard-write` permission on the widget iframe never reached production, breaking the copy button in the Assistant embed.
- 6d02b8a: Fix code block syntax highlighting so comment delimiters (e.g. `//`, `/*`) use the same color as the rest of the comment. Previously the delimiter fell through to the generic punctuation scope, making it a different color from the comment body (most visible in dark mode).
- bcd1c41: Scroll to the top when selecting a search result for the page already being viewed.
- 1f250d1: Add end-to-end coverage for root and nested external links in site section navigation.
- 8a0e0df: Fix section links in search results opening the page without scrolling to the section.
- 484cc11: Fix ScrollContainer scroll buttons not reflecting content overflow immediately or after dynamic content changes (e.g. search results).
- c1b5be0: Allow published search to be scoped to any visible site section.
- 9f447aa: Let search buttons open search limited to the current space.
- d33e570: Fix the spacebar being ignored in the search bar, which made multi-word queries impossible.
- 0a82628: Keep keyboard focus within search while the results are open.
- 5889642: Keep the last search query visible after closing search, and restore it when reopening, without breaking navigation when clicking a search result.
- 3db14ad: Link page-level search matches to the top of the page while preserving section anchors for section matches.
- e94a508: Fix keyboard focus getting trapped inside the header search popover, allowing Tab/Shift+Tab to exit it as expected.
- d053984: Fix the section group dropdown keeping the wrong width when moving quickly between groups.
- 0dd2f4f: Show the containing section name when hovering a direct link to a space.
- 8c10d92: Fix the section group menu dismissing while the mouse is still inside it, when the collapsed sidebar rail overlaps the menu on no-sidebar pages.
- ded2f56: Show loose sections in a section group dropdown as secondary links unless the group starts with one
- 0ff21b7: Stop the section tabs in the header from showing a scroll button and faded edge when all tabs already fit.
- 848a39d: Send the visitor country to resolvePublishedContentByUrl on dev, preview, staging and selected sites, using the forwarded `x-gitbook-country` header on revalidation requests.
- 03aa0f7: Render a single Ask AI paragraph button that moves to the hovered paragraph, instead of one hidden button per paragraph.
- cd506e3: Keep Shiki out of the initial page bundle by splitting the highlighter from the plain-text token helpers, so client code no longer pulls the engine and language bundles in through a shared import.
- ad3399b: Refine the per-paragraph AI ask button: shorten its tooltip to "Ask" (from "Ask <assistant> about this"), and hide it inside cards where it would otherwise be clipped by the card's overflow.
- 0e0085e: Fix the first item of a sidebar page group sometimes appearing cut off after navigating.
- 931cbe7: Use cached Git metadata (via @gitbook/api 0.201.0's `cachedMetadata` param) when rendering Edit on Git actions.
- df2841c: Fix the site auth login link sometimes redirecting back to an internal URL after login.
- e0bd04f: Render headings with the site's heading font when one is configured, falling back to the main font otherwise.
- a625112: Skip rendering the Ask AI paragraph button inside table cells, where it is hidden, to keep pages with large tables within memory limits.
- afbc57c: Don't track a page view for 404s on internal `~gitbook` routes, so they no longer appear as broken URLs.
- 0f0cfde: Narrow a table or card grid to the reader's content selection: choosing an option in a tab or a select button now filters any select column that offers it. The table says what it has been narrowed to, and offers a Clear that drops the selection.
- bf29570: Fix the tabs "more" dropdown showing when no tab is overflowing, and stop a tab click re-rendering every tab group on the page.
- 703e654: Split the default-scope site search into two parallel API requests — one restricted to the current site space and one for the other site spaces — rendering each result set as soon as its response arrives. All results are ranked together by score, with the current site space scores boosted.
- 0b515b0: Fix 404 on Markdown pages (View as Markdown) in site previews and when a theme is forced with `?theme=`.
- 57f3077: Keep the "On this page" and "Ask" buttons pinned below the header while scrolling on desktop API reference pages, so the page outline stays reachable throughout long operations.
- 8676ad1: Hide unfocusable unlabelled button from screen readers
- 6cf4278: Only show the "Back to [space]" shortcut for cross-space links in the table of contents, not for in-content text links or other ways of reaching another space.
- 7594a33: Show image thumbnails, including SVG previews, for file attachments on published sites.
- 5725da1: Let a tab keep its content selection across a rename, by honouring an explicit slug set on the tab instead of always deriving one from its title.
- 5c74eef: Make the table search "no results" empty state more prominent with vertical spacing so it no longer blends into the content below.
- 5f38ae6: Adjust tab panel and tab button padding so tabbed content has more breathing room.
- 038008c: Fix heading anchor links being unreachable on touch devices by adding a tap-to-reveal state. The anchor icon now appears after the heading text without wrapping onto an orphan line while retaining its existing desktop placement. Use `pointerup` for the dismiss listener to fix unreliable dismissal on iOS Safari, and enlarge the anchor's touch tap target to a square 24px area (meeting the WCAG 2.5.8 minimum) so the icon stays centered instead of overflowing shorter headings' line height.
- a9a1a60: Fix search results from a previous scope staying stuck on top of the new results when switching the search filter.
- 46b3a18: Fix tabs nested inside another tab group rendering an empty body once a tab in the outer group was selected.
- 8a6baab: Load the admin toolbar and its CSS lazily so published pages no longer ship a render-blocking stylesheet for admin-only UI.
- a9c5d1b: Remove the gap between the columns of a section group dropdown holding a large group
- a9041a3: Remove the fallback query parameter after successful page navigation without adding a browser history entry.
- 931cbe7: Restore Edit on Git page actions for Git-synced pages.
- ea19801: Support localized custom AI Assistant greeting subtitles.
- 1dccf8f: Fix the first item of a table-of-contents page group appearing cut off (faded under the group header) after client-side navigation.
- 48fba7c: Highlight a table-of-contents link entry as active when it points to the page — or the section of a page — you are currently viewing.
- 96626fe: Fix the admin toolbar insights button to link to the site's analytics page.
- 048c4e4: Fix chevrons and open-state styling incorrectly reacting to a tooltip opening on the same trigger, by switching from the shared Base UI `data-popup-open` attribute to `aria-expanded`.
- fc06bc6: Track `ask_trigger_click` insights event when an Ask entry point is clicked.
- 8dd9444: Track Insights link clicks on the Download button of file blocks.
- d04f8bc: Point the "Powered by GitBook" trademark link to gitbook.com/powered-by.
- a73800e: Upgrade object-identity to preserve value types when caching object arguments.
- 679ea07: Read the production hostnames that receive the visitor country from the `GITBOOK_VISITOR_COUNTRY_HOSTNAMES` build-time env variable.
- f3408ed: a11y screen reader fixes
- 3bf55ce: Support query params in the `@webframe.navigate` action.
- cb92754: Let integration block webframes navigate the reader to another page in the site by posting a `@webframe.navigate` action with a `path` (and optional `anchor`). Resolved client-side against the site base path, so navigation stays in-site and drives the standard navigation progress bar.
- 6083a88: Expose the current page (`id`, `path`, `title`) to integration block webframes through the client-only webframe `state.page`, alongside adaptive visitor claims.
- f7dc7fa: Reserve the webframe's size in the server-rendered layout so anchor links to content below integration blocks no longer land too high.
- 2c4d40a: Expose the site's MCP tools to browser agents through WebMCP when the MCP page action is enabled.
- 8a70022: Only track embed view events once the frame is actually shown to the reader
- cf94386: Fix an issue where certain keywords could cause an exception when rendering emojis
- 673f4b6: Add the `select` action to InlineButton. Clicking the button activates its slug, so any block containing that slug switches to it.
- Updated dependencies [f35be52]
- Updated dependencies [94a496c]
- Updated dependencies [a69a307]
- Updated dependencies [02f4cbc]
- Updated dependencies [03bbacf]
- Updated dependencies [bf674a4]
- Updated dependencies [65f99ea]
- Updated dependencies [5c4a808]
- Updated dependencies [1424c56]
- Updated dependencies [3ef1802]
- Updated dependencies [1e8c34a]
- Updated dependencies [3bf55ce]
- Updated dependencies [cb92754]
- Updated dependencies [6083a88]
- Updated dependencies [f7dc7fa]
  - @gitbook/embed@0.6.0
  - @gitbook/colors@0.4.4
  - @gitbook/expr@1.4.0
  - @gitbook/react-openapi@2.0.0
  - @gitbook/openapi-parser@3.0.13
  - @gitbook/browser-types@0.1.6
  - @gitbook/react-contentkit@0.7.17

## 0.27.2

### Patch Changes

- bb30db1: Add a hover affordance in the document margin to ask the AI Assistant about a paragraph. On devices with a fine pointer, hovering a top-level paragraph reveals a small button that stages the paragraph's text as context and opens the assistant — making the existing text-selection "Ask" flow more discoverable.
- 62ca6d3: Show a "Back to [space]" shortcut at the top of the table of contents when a reader follows a link into a different space, so they don't lose track of where they were browsing from.
- fdea8f1: Show where a page lives in the site at the start of the page breadcrumbs: its section (including any enclosing section groups) and variant. Hovering any breadcrumb item reveals a dropdown to switch to its siblings at the same level — other section groups, sections, variants, page groups or pages — computed on the server from already-available data (no extra request). Language variants are left to the dedicated language picker rather than shown as a crumb. Also restyles the breadcrumbs to normal casing (matching search results).
- 37c2dd8: Navigate customer visual tests with `domcontentloaded` to avoid `load`-event hangs on external sites.
- c923c65: Fix center- and end-aligned paragraphs shifting left on wide/no-TOC pages when the AI Assistant is enabled, caused by the per-paragraph ask-button wrapper not inheriting the block alignment.
- 37c2dd8: Fix flaky customer e2e screenshots by waiting for the built-in cookie banner before capturing.
- 37c2dd8: Add a `data-testid` to the admin toolbar so e2e tests can assert its presence while hiding it from visual screenshots (it animates open, causing flaky diffs).
- 36dbdb4: Support an optional `goal` query parameter on the markdown ask interface (`?ask=…&goal=…`), letting agents describe the broader end goal they are working towards so the answer can be steered towards it.
- 7e55cd5: Add an "Available in MCP" badge on OpenAPI operations marked with `x-gitbook-mcp: true`. When `x-gitbook-mcp-url` is set (on the operation, path, or root — most specific wins), the badge becomes a button that copies the MCP server URL to the clipboard.
- 6146f8e: Reduce the size of `searchDocumentation` MCP responses by returning only the best-matching section per page instead of concatenating every section body.
- 37c2dd8: Disable the content max-width transition under reduced motion, matching the surrounding layout transitions.
- 37c2dd8: Reset cross-space navigation state between e2e navigations so the "Back to <space>" shortcut can't leak in and cause flaky screenshots.
- bcea23e: Render `anyOf`/`oneOf` with a `null` member as a nullable schema instead of a `null` union branch.
- 77efd44: Show changed pages in preview toolbars for change requests and revisions.
- 578a3a8: Fix site section dropdowns not being bounded by their container during the open/resize animation, causing the contents to visually clip.
- 2dc76a2: Fix grouped top-nav section dropdowns rendering empty when the site is embedded in an iframe (visitor-auth embeds, editor preview) or shown in the embeddable view. The dropdown viewport is composited and animated, and a clipped composited layer fails to rasterize its text in Chromium when painted inside a sub compositing root; the rounded-corner clipping is now done on an inner wrapper so the viewport itself is no longer clipped.
- 9f65133: Improve the 404 page: remove the table of contents sidebar and center the content, suggest related pages (ranked from the already-cached search index, so no extra request per 404), show a search or assistant input depending on the site's AI configuration, and move "Go to homepage" to the bottom as a last resort.
- Updated dependencies [3fedaaa]
- Updated dependencies [7e55cd5]
  - @gitbook/expr@1.3.1
  - @gitbook/openapi-parser@3.0.12
  - @gitbook/react-openapi@1.5.15

## 0.27.1

### Patch Changes

- acf2719: Mark the AI Assistant chat as `aria-busy` while it is generating a response (including the follow-up suggestion phase), so assistive technologies are notified of the in-progress state.
- 72a1596: Fix the AI assistant panel overflowing its frame when rendering single/multi-choice question forms with long option text.
- 77c717c: Assistant: group all of a turn's tool calls behind a single "Explored with N tools" expandable instead of rendering a separate single-item expandable for each client-side tool call.
- c44d822: Trust an optional cookieless integration content host (`GITBOOK_INTEGRATIONS_CONTENT_HOST`) for WebFrame postMessage, in preparation for isolating integration-rendered content onto a separate origin. Defaults to `GITBOOK_INTEGRATIONS_HOST`, so behavior is unchanged until the content host is configured.
- 7655041: Match keyboard shortcuts by the logical character typed instead of the physical key position, so that ⌘-C no longer opens the Assistant on the Dvorak layout (and other non-QWERTY layouts).
- af3cda1: Fix wide content (such as code blocks and tables) overflowing the edges of hint blocks instead of scrolling within them.
- 0ca4952: Remove the external link button from the link tooltip hover card, as its arrow read as clickable even though the preview card isn't interactive.
- 3ff88ba: Add a Prompt block
- 251630c: Drive page actions ordering and default action from the new `pageActions.items` list, including the reorderable assistant action
- ddba803: Add a page reference chip when opening the Assistant from the page action, so the assistant is informed about the page the reader is currently on.
- f4469b2: Support OpenAPI one-operation-per-page mode
- 6c967c9: Add a client-side search field to table blocks, with per-column filters for select and checkbox columns
- 882dfcd: Tidy prompt and add e2e test
- Updated dependencies [f4469b2]
- Updated dependencies [88b94b5]
  - @gitbook/react-openapi@1.5.14

## 0.27.0

### Minor Changes

- aa9d41a: Update llms.txt footer for GitBook sites
- 4f754a7: Add GitBook information to footer of markdown pages
- 2ecbdd8: Add a `navigateToPage` assistant tool that lets the AI open a documentation page on the reader's behalf. The page opens instantly (no confirmation) and is pushed to the browser history so the reader can navigate back.

### Patch Changes

- 7036b67: Fix custom assistants (e.g. Kapa, Inkeep) being opened twice when clicking "Ask with …" in the search bar.
- 2885a13: Fix heading anchor alignment with heading text and translate its accessibility label.
- b9bb535: Allow Mermaid diagrams to be enlarged into a fullscreen dialog from a control in the bottom-right corner. Clicking outside the dialog, pressing Escape, or using the reduce control returns to the inline view.
- b116a0a: Fix OpenAPI CodeBlock scroll
- d83ea4c: Improve a11y of list item collapse/extend toggle
- 92b6856: Add Ask AI in CodeBlock
- 7a1236a: Fix search results linking to the page instead of the section anchor when a section snippet is displayed.
- b9bb535: Make `Tooltip` content non-interactive when `disableHoverableContent` is set, so its portaled popper wrapper no longer steals pointer events (e.g. hover-revealed controls) from the trigger.
- Updated dependencies [6eabaec]
- Updated dependencies [f158064]
  - @gitbook/expr@1.3.0
  - @gitbook/react-openapi@1.5.13

## 0.26.2

### Patch Changes

- 67f31aa: Allow user-triggered AI assistants (ChatGPT-User, Claude-User, Perplexity-User) to read pages on non-indexable sites, so end-users can pull content into an LLM without an MCP connection. Search engines and training crawlers remain blocked.
- 0c577a0: Allow CORS for the same root domain
- 51fef84: Remove the date-gated header logo height logic and always apply the compact logo size to prevent size shifts between sections and translations.
- f405fff: Add icon support in tab items
- 3697dfe: Add support for hiding page actions from page layout options.
- 127ef54: Add tag filtering controls for Updates blocks.

## 0.26.1

### Patch Changes

- b70b8fd: Fix llms-full.txt pagination to include pages from all site sections.
- 6ba5e54: Support isComposing for search
- 47c8ccb: Render icons as svg markup
- a9ba996: Fix left/right aligment of images with caption
- 56aeb19: Fix events tracked from the middleware missing some properties.
- Updated dependencies [47c8ccb]
- Updated dependencies [37a9453]
  - @gitbook/icons@0.5.0
  - @gitbook/embed@0.5.1
  - @gitbook/react-contentkit@0.7.16

## 0.26.0

### Minor Changes

- d3d5150: Add "Content-Signal" to "robots.txt"
- 7595706: Allow AI agents to ask questions and get the answer in markdown when fetching with `?ask=<question>`.
- a17ab65: Support variant selector in hidden section

### Patch Changes

- d1a2958: Skip AI questions when it matches the example provided to agents / crawlers.
- e3aca9e: Fix embeddable search links
- 4b78672: Fix links to other spaces/sections in the llms.txt.
- d1a2958: Pass visitor session to Ask AI.

## 0.25.1

### Patch Changes

- aa1fc24: Add support for sticky first column in tables

## 0.25.0

### Minor Changes

- 88c38fa: Add Search tab to Docs Embed, refactor search
- 709964f: Rework page layout

### Patch Changes

- 789c2fa: Adjust empty TOC logic and layout
- 8d2a95b: Docs Embed: Better support light/dark mode overrides
- 7fd381c: Hide empty sidebar on OpenAPI pages
- 723e579: Fix rendering multi-expandable block in a column
- 68c842b: Translations dropdown should show language spaces that best matches the current space title
- Updated dependencies [8d2a95b]
- Updated dependencies [88c38fa]
  - @gitbook/embed@0.5.0

## 0.24.0

### Minor Changes

- 50653ab: Redirect sitemap.md and .well-known/sitemap.md to llms.txt.
- 50653ab: Improve AI agent detection and readability by outputting 200 for page not found.

### Patch Changes

- 126d4b7: Improve Assistant form controls
- Updated dependencies [8242f18]
  - @gitbook/expr@1.2.5
  - @gitbook/react-openapi@1.5.12

## 0.23.2

### Patch Changes

- Updated dependencies [ab17ff4]
  - @gitbook/icons@0.4.6
  - @gitbook/react-contentkit@0.7.15

## 0.23.1

### Patch Changes

- Updated dependencies [3c141f0]
  - @gitbook/icons@0.4.5
  - @gitbook/react-contentkit@0.7.14

## 0.23.0

### Minor Changes

- 8e5a2aa: Pan and zoom controls for mermaid diagrams

### Patch Changes

- b77c4fc: Add getPage MCP tool
- 31e77d4: Track new events for site analytics.
- f884477: Associate questions asked in the embeddable assistant to the proper channel.
- deabce9: Sort results by score to mix records and pages.
- 4909044: Add Claude Code and Codex connect actions
- da648ca: Fix regressions in Assistant UX
- 3ce7e52: Fix Variant dropdown not showing in GitBook embed
- 7f4e644: Small OpenAPI Improvements
- 4787b7e: Use localized titles/descriptions for site entities
- 7ab6351: Import site redirect patterns from @gitbook/api
- b40465e: Fix normalization of URL causing invalid redirections.
- b5d6f2e: Fix translation quality across 11 locales
- 3151864: Track events from the proper server URL.
- 16bfafe: Add option to sticky header row in tables
- 7c2823c: Fix full width header alignment
- c4a2604: Fix PDF export crash when page contains an OpenAPI block
- c56b569: Support expand-all options for OpenAPI
- Updated dependencies [7f4e644]
- Updated dependencies [b5d6f2e]
- Updated dependencies [9dd2db6]
- Updated dependencies [c56b569]
- Updated dependencies [ccd21e4]
  - @gitbook/react-openapi@1.5.11
  - @gitbook/openapi-parser@3.0.11
  - @gitbook/icons@0.4.4
  - @gitbook/react-contentkit@0.7.13

## 0.22.3

### Patch Changes

- f182680: Add backward compatibility for OpenAPI spec content URL
- bdc6cd9: Use OpenAPI publicURL as Scalar specUrl
- b3875a1: Refactor embeddable context to merge local & site properties in one unified way
- eceec6f: Move ~scalar/proxy route to site route group
- 887c3f8: Add token verification on OpenAPI proxy
- d666212: Add support for localized site section titles
- Updated dependencies [b3875a1]
- Updated dependencies [bdc6cd9]
- Updated dependencies [8ab419a]
- Updated dependencies [eceec6f]
- Updated dependencies [887c3f8]
  - @gitbook/embed@0.4.0
  - @gitbook/react-openapi@1.5.10
  - @gitbook/openapi-parser@3.0.10

## 0.22.2

### Patch Changes

- e074283: Add server-side proxy for Scalar API client to bypass CORS
- afa868e: Show "Ask Assistant" search result immediately
- 0803db0: Track opening of search results for records and in the assistant.
- cb71511: Wrap tracking call with waitUntil
- 4a6f91a: Show social accounts in header
- 370b731: Docs Embed: Make trademark optional
- afa476c: Add server-side insight event tracking for MCP route
- Updated dependencies [e074283]
- Updated dependencies [370b731]
  - @gitbook/openapi-parser@3.0.9
  - @gitbook/react-openapi@1.5.9
  - @gitbook/embed@0.3.0

## 0.22.1

### Patch Changes

- 9d5e397: Remove code syntax highlighting patch for Safari
- 3d8e89c: Show favicon for record search results in the assistant.
- 5f66860: Use isCookiesTrackingDisabled for cookie consent integrations
- 426aabe: Fix TOC header logo on bold themes
- ae30a57: Integrate Ask AI with upcoming insights by passing visitor session IDs.
- f7c251e: Update Reddit social account rendering
- e31a8f4: Hide cookie banner for AI user agents
- 2e495cb: Add Global Privacy Control (GPC) support
- Updated dependencies [1a7ef78]
- Updated dependencies [93eea0b]
- Updated dependencies [b4b471f]
- Updated dependencies [5f66860]
- Updated dependencies [2ebb18d]
- Updated dependencies [11d9b80]
- Updated dependencies [2e495cb]
- Updated dependencies [f517035]
  - @gitbook/react-openapi@1.5.8
  - @gitbook/embed@0.2.2
  - @gitbook/browser-types@0.1.5

## 0.22.0

### Minor Changes

- e00d1c5: Support code themes customization
- f294818: Serve a markdown version of the page when the "Accept" header contains "text/markdown".

### Patch Changes

- 9d6457f: OpenAPI styling tweaks
- d738e11: Prevent form submission during IME composition
- 1e53376: Add sidesheet component, use it for TOC and AIChat
- f7f6f9d: Set <html lang> based on translated language
- 89de966: Support social links
- b53cb1d: Align styling of PageLinkItem and PageDocumentItem
- 27a34b7: Support `defaultExpanded` in Expandable block
- a5ef44a: Better conditional display of page actions
- 07c02eb: Header & TOC tweaks
- 29e2b22: Fix ordered list item index calculation
- f6cf62a: Standardise toggle chevrons across the app
- b57561d: Fix rendering of images in reusable content from an external space with the new dereferencing in the API.
- e172b25: Grow InlineActionButton to take available width on line
- 7a11861: Add support for custom cookie banner registration
- 8f32f4f: Better handle huge section groups
- 0aa34cc: Fix Embed options in React
- Updated dependencies [e00d1c5]
- Updated dependencies [96e24a1]
- Updated dependencies [4e2d863]
- Updated dependencies [d3f6c38]
- Updated dependencies [3ba9e46]
- Updated dependencies [717ad0b]
- Updated dependencies [6f1db32]
- Updated dependencies [7a11861]
- Updated dependencies [0aa34cc]
- Updated dependencies [48ca21e]
  - @gitbook/react-openapi@1.5.7
  - @gitbook/embed@0.2.1
  - @gitbook/openapi-parser@3.0.8
  - @gitbook/icons@0.4.3
  - @gitbook/browser-types@0.1.4
  - @gitbook/react-contentkit@0.7.12

## 0.21.3

### Patch Changes

- Updated dependencies [bf63045]
  - @gitbook/react-openapi@1.5.6

## 0.21.2

### Patch Changes

- ca68236: Fix 404 when accessing rss.xml for the root page.
- 21851d3: Round page cover corners on extrawide screens
- 695e99f: Update button sizing
- 7517e98: Clean up button and input across the app
- 99d788e: Update page cover styling
- ebf3b2b: Fix an issue where content refs to spaces outside of site was resolving with share links
- 35efc9d: Fix TOCPageIcons backgrounds on gradient and bold themes
- a7f58ab: Fix embed tab button size regression
- 360b525: Switch icon masking method to fix visual cutoffs in FA7
- Updated dependencies [985c1b4]
- Updated dependencies [360b525]
  - @gitbook/openapi-parser@3.0.7
  - @gitbook/icons@0.4.2
  - @gitbook/react-openapi@1.5.5
  - @gitbook/react-contentkit@0.7.11

## 0.21.1

### Patch Changes

- Updated dependencies [e7fb771]
  - @gitbook/icons@0.4.1
  - @gitbook/react-contentkit@0.7.10

## 0.21.0

### Minor Changes

- 3553db0: Add a RSS feed to all pages with update blocks.

### Patch Changes

- f478ddc: Add Input component
- 3817289: Fix overflowing section groups
- 86e7aa6: Fix search results cursor
- 1430cee: Improve Docs Embed with separate Assistant and Docs tabs
- ed9e8fe: Add support for button actions
- 9c69cc4: Add customizable suggested questions
- c51076e: Fix links to other spaces and root page in embeddable view.
- 6278a18: Support `greeting` and fix suggested questions if there are no custom ones defined
- 04a4175: Remove hidden site spaces from navigation
- 74f8931: Fix hidden section not found
- 344842f: Improve OpenAPI circular references
- Updated dependencies [4766092]
- Updated dependencies [8761cee]
- Updated dependencies [461e15f]
- Updated dependencies [1430cee]
- Updated dependencies [62438f4]
- Updated dependencies [3e40b4d]
- Updated dependencies [87d68ea]
- Updated dependencies [344842f]
  - @gitbook/react-openapi@1.5.4
  - @gitbook/openapi-parser@3.0.6
  - @gitbook/embed@0.2.0
  - @gitbook/icons@0.4.0
  - @gitbook/react-contentkit@0.7.9

## 0.20.0

### Minor Changes

- 1d92dc1: Update site layout and blocks with container queries and better transitions

### Patch Changes

- 8fdc5c8: Fix webframe height issue
- 9022d87: Add breadcrumbs to search results
- 0c01832: SearchInput fixes — Translate Clear button, Bold theme color, "Esc" keyboard shortcut
- 1d1f0a7: Fix search container shadow
- 2aa4f2e: Update dropdown menu styling
- a49781e: Printable collapsed code block
- 7d6a316: Revert contentref anchor title
- e27986b: Reword "Everywhere" search scope to "All docs"
- 758b34d: Move the "Ask <query>" to the bottom of search results if query is not a question
- 0ae7cfd: Improve AI Search branding
- f9f8011: Add alt text support to card covers
- ebbb476: Improve ancestor label in references
- 1b0613e: Tweak language dropdown styling
- 3355960: Fix ToggeableLinkItem display
- c31e564: Fix icon resolution for page group
- 55c0b03: Support translations and generic variants together
- 3876f70: Edgeless Assistant window on `depth: flat` sites
- 683bb8f: Add confirmation to "Copy MCP URL" page action
- 4534ea8: Implement unique title tags for sections & variants
- 6d56df7: Treat pages without visible TOC items as `no-toc`
- 8606f22: Add padding to TOC page group items
- 3676d64: Update search scope UI
- c32d449: Fix OpenAPI path display
- 8ce7322: Add OpenAPI servers selection
- 2c3066e: Improve OAuth2 scopes handling in OpenAPI
- 6b1c9fe: Fix opacity of ScrollContainer buttons on bold themes
- Updated dependencies [b4a021a]
- Updated dependencies [a512c90]
- Updated dependencies [df1966d]
- Updated dependencies [b45feaf]
- Updated dependencies [10995e0]
- Updated dependencies [f9f8011]
- Updated dependencies [10995e0]
- Updated dependencies [8ce7322]
- Updated dependencies [2c3066e]
  - @gitbook/react-openapi@1.5.3
  - @gitbook/openapi-parser@3.0.5
  - @gitbook/react-contentkit@0.7.8
  - @gitbook/browser-types@0.1.3
  - @gitbook/cache-tags@0.3.4
  - @gitbook/react-math@0.6.4
  - @gitbook/colors@0.4.3
  - @gitbook/embed@0.1.5
  - @gitbook/fonts@0.1.3
  - @gitbook/icons@0.3.4
  - @gitbook/expr@1.2.4

## 0.19.2

### Patch Changes

- 6142d6b: Mark as sideEffects, fix all package bundles
- 75543b1: Update minimum Node version in .npmrc
- 511f1cf: Add scroll margin to Expandable
- Updated dependencies [6142d6b]
  - @gitbook/emoji-codepoints@0.2.2
  - @gitbook/react-contentkit@0.7.7
  - @gitbook/openapi-parser@3.0.4
  - @gitbook/browser-types@0.1.2
  - @gitbook/react-openapi@1.5.2
  - @gitbook/cache-tags@0.3.3
  - @gitbook/react-math@0.6.3
  - @gitbook/colors@0.4.2
  - @gitbook/fonts@0.1.2
  - @gitbook/icons@0.3.3
  - @gitbook/expr@1.2.3

## 0.19.1

### Patch Changes

- 295f03d: Republish packages
- Updated dependencies [bdde392]
- Updated dependencies [295f03d]
  - @gitbook/react-contentkit@0.7.6
  - @gitbook/browser-types@0.1.1
  - @gitbook/cache-tags@0.3.2
  - @gitbook/colors@0.4.1
  - @gitbook/emoji-codepoints@0.2.1
  - @gitbook/expr@1.2.2
  - @gitbook/fonts@0.1.1
  - @gitbook/icons@0.3.2
  - @gitbook/openapi-parser@3.0.3
  - @gitbook/react-math@0.6.2
  - @gitbook/react-openapi@1.5.1

## 0.19.0

### Minor Changes

- ed7d47d: Show a toolbar for authenticated users with access to the current site.
- 50c1be3: Move inline expression evaluation from API to GBO
- 56e46ce: Add Italian translation
- b932e4e: Scope search across sections and variants

### Patch Changes

- 162cfe4: Hide sections if only one is present
- 1456251: Unify section display condition
- 9344431: Fix missing geo data in site insights because of incorrect proxying of events.
- eea8f1e: Enhance OpenAPI security scopes handling
- 2b8a2d2: Add stable scroll gutter to search container
- b498521: Fix robots.txt preventing favicon from being indexed.
- ceb32b1: Redo search scope UI
- 8e99871: Highlight discriminator properties in oneOf, allOf, anyOf objects
- 2fc2127: Make search accessible
- f3e4041: Adapt OpenAPI code samples to prefill API key using visitor data
- 6815dd1: Fix markdownPageURL for PageActions
- c06b3dd: Improve default site icon
- cba583a: Use sitespace title instead of space title in search
- e434442: Support nested site section groups
- 469b332: Add support for inline expressions rendering with visitor data on GBO side
- 0ef5dc8: Update to column width sizing
- 1e4e54e: Fix rounded outline items
- 379d486: Expose "Best match" when site has translations
- c21693f: Improve screen reader accessibility for hints
- badf3a9: Add alt text to inline image
- c23d4ef: Fix crash for card cover defined without objectFit
- d74f8a7: Improve wide page width layout
- b8388e5: Add scrollcontainer component
- b85eccd: Refactor section tabs
- 1e53f46: Fix button content truncate
- 7a504b7: Fix OpenAPI response dropdown & vertical overflow
- a4c3399: Fix OpenAPI alternatives not showing
- Updated dependencies [a629900]
- Updated dependencies [eea8f1e]
- Updated dependencies [8e99871]
- Updated dependencies [f3e4041]
- Updated dependencies [319a1e5]
- Updated dependencies [529f940]
- Updated dependencies [754cc11]
- Updated dependencies [d7948e3]
- Updated dependencies [a4c3399]
  - @gitbook/expr@1.2.1
  - @gitbook/react-openapi@1.5.0

## 0.18.0

### Minor Changes

- 262afa3: Expose a MCP server for the docs site under /~gitbook/mcp

### Patch Changes

- Updated dependencies [262afa3]
  - @gitbook/icons@0.3.1
  - @gitbook/react-openapi@1.4.3
  - @gitbook/react-contentkit@0.7.5

## 0.17.2

### Patch Changes

- @gitbook/react-openapi@1.4.2

## 0.17.1

### Patch Changes

- 24f601d: Small optim in resolveTryItPrefillForOperation
- aea5eb1: Persist language choice across sections if possible
- 1165a81: Language selector edge cases
- f9a2977: Better handling for external link "mailto:" in Hovered Card in GBO
- Updated dependencies [24f601d]
  - @gitbook/react-openapi@1.4.1

## 0.17.0

### Minor Changes

- 12c9d76: Adapt OpenAPI blocks to eval adaptive exprs & prefill TryIt config
- 7911350: Add language selector to site header
- 659be55: Track insight event when embedded assistant is displayed.

### Patch Changes

- 2e0d706: Fix corner radius of active section on "Line" sidebar style
- 78a632b: Fix edit on GitHub button doesn't take you to GitHub
- 1edc5d6: Add "hold message" to Assistant
- 4520728: Support bold in headings
- 61b8507: OpenAPI: Make responses without objects clickable
- d1fdc13: Remove ligatures from Lato font
- a8fca0e: Fix custom assistant keyboard shortcut
- 262a9b1: Fix embed script and assets being cached for too long
- c890e01: Fix order in robots.txt preventing indexation of images by Google.
- 1839ea2: Fix content min-height with sections
- 9201e2c: Adds vertical align to column block
- 193d591: Use space language as source of truth for UI locale
- f08dd29: Fix Search results are not clickable on sites without header
- 17dd382: Add `original` background color step
- 4f35882: Fix event ask_question not being tracked
- d51b79e: Fix Search bar is broken on site with sections when header is disabled
- 6f368b5: Fix embed assistant window width on small screens
- Updated dependencies [193d591]
- Updated dependencies [12c9d76]
- Updated dependencies [4927e96]
- Updated dependencies [61b8507]
- Updated dependencies [7fefe49]
- Updated dependencies [360aa1c]
- Updated dependencies [98e42cf]
- Updated dependencies [17dd382]
  - @gitbook/colors@0.4.0
  - @gitbook/react-openapi@1.4.0
  - @gitbook/openapi-parser@3.0.2

## 0.16.0

### Minor Changes

- 6830815: Support custom AI providers
- cbc71a5: Allow integrations to provide tools to the Docs Assistant
- cc2e615: Emit a <link rel="alternate"> for the markdown version of a page
- 81a6bd7: Support customization of buttons and tools through iframe API
- 8927e8f: Start routes for embeddable version of the assistant and docs pages.

### Patch Changes

- d30bcba: Improve `Button` and `ButtonGroup` styling
- e1b2cf6: Fix scroll of page outline
- d655d3e: Support "objectivec" as alias for Objective C syntax
- 13ff22b: Fix AI Search follow-up question closing search
- ffa866c: Small fixes to search modal
- 36af03f: Fixes to `PageAside`
- fb858a1: Tweaks to AIChatButton and AIChatInput
- bcfa8d8: Improve vertical alignment of site items and fix floating page aside
- ea7e94f: Fix search bar layout shift caused by ToC
- 2e6e28e: Fix: Long strings overflow out of message bubble in docs assistant
- ff96bb5: Support new coverDefinitionDark for cards & image type
- 388b20d: Clear AI chat properly
- ba7ec14: Fix bug in search highlight in GBO
- 6217a2e: Page outline: scroll to active item
- 42c17f5: Improve OpenAPI parsing errors
- 854c448: Custom assistants followup
- 43766d6: Fix Custom logo not rendering on the published site
- Updated dependencies [cbc71a5]
- Updated dependencies [25e2b40]
- Updated dependencies [42c17f5]
- Updated dependencies [854c448]
  - @gitbook/browser-types@0.1.0
  - @gitbook/icons@0.3.0
  - @gitbook/openapi-parser@3.0.1
  - @gitbook/react-contentkit@0.7.4
  - @gitbook/react-openapi@1.3.6

## 0.15.0

### Minor Changes

- d130532: Suggest questions in the current space context

### Patch Changes

- 44f4151: Fix close buttons tooltips
- d903273: Strip visitor params from URL
- df7de8f: Fix an issue where links were not rendering properly in Ask AI answers
- d270b4a: All tracking is now disabled for dynamic routes such as the site preview.
- b1f608b: Implement basic URL scheme for assistant with ask
- d024658: Prevent page breaks inside blocks when printing
- 185cdb4: Fix scrolling to anchor positionning
- 5c49235: Remove highlighting in Safari for PowerShell and C++ to avoid page crash until next version with bug fix is released
- f1a6dec: Update OpenAPI parser
- 2cdba53: Upgrade to Tailwind v4
- Updated dependencies [2cdba53]
- Updated dependencies [f1a6dec]
  - @gitbook/react-math@0.6.1
  - @gitbook/icons@0.2.2
  - @gitbook/openapi-parser@3.0.0
  - @gitbook/react-contentkit@0.7.3
  - @gitbook/react-openapi@1.3.5

## 0.14.1

### Patch Changes

- 7c951ef: 'Support new colors in text formatting
- 39c4f76: Add fullwidth page option
- eb1bd3a: AI response feedback buttons
- 2ba7e54: Fix headings styles in hint block
- 250c194: Add nosnippet to announcement banner.
- 4aeb81b: Fix search input styling & text cutoff
- 68f0dbc: Add confirmation modal to contentkit button
- 611e286: Remove padding on first Heading in Columns
- b0c534f: Tweaks to AI Chat and AI Actions Dropdown
- Updated dependencies [b5ad0ce]
  - @gitbook/openapi-parser@2.2.2
  - @gitbook/react-openapi@1.3.4

## 0.14.0

### Minor Changes

- 0003030: Implement AI actions dropdown
- acb9f53: New search layout

### Patch Changes

- 334cfdd: Fix responsive class for SearchInput button
- 6816f0f: add browserlists and fix old browser css-masks
- 9ee9082: Refactor icon loading state in AIAction components
- 52ab368: Reposition AI Actions dropdown
- 7212345: Fix AI Actions dropdown and LLM integration
- 8daede5: Ensure all content links are resolved relatively to preview.
- ed684c1: Move AI Actions markdown fetching to client-side
- 9cc5a78: Generalise keyboard shortcuts, add Cmd+J to AI Chat
- Updated dependencies [6816f0f]
- Updated dependencies [1738677]
  - @gitbook/icons@0.2.1
  - @gitbook/openapi-parser@2.2.1
  - @gitbook/react-contentkit@0.7.2
  - @gitbook/react-openapi@1.3.3

## 0.13.1

### Patch Changes

- f5894bc: Fix incorrect revision ID in Markdown fetch logic
- 1b59e7c: Styling improvements to AI Chat Followup questions
- Updated dependencies [bd553bc]
  - @gitbook/openapi-parser@2.2.0
  - @gitbook/react-openapi@1.3.2

## 0.13.0

### Minor Changes

- af98402: Add support for inline icons.
- 7d3fe23: Add circular corners and depth styling
- f3affc3: Display MCP tool calls in AI chat.
- fa12f9e: Support dark-mode specific page cover image
- df848ef: Add support for icons in buttons.
- b7a0db3: Fix rendering of ogimage with SVG logos.
- c3b620e: Best effort at preserving current variant when navigating between sections by matching the pathname against site spaces in the new section.
- 4fb2a4a: Rework full-width layout, add support for full-width page option
- df848ef: Add support for text alignment for headings and paragraphs.
- f033734: Add support for site customization option to change how external links open.
- 7b38f89: Enable AI chat when AI mode is configured to assistant
- 8d65983: Add AI chat

### Patch Changes

- 42d88da: Fix UX issue about highlighting the search term in search result sections
- 6aa3ff9: Fix three small visual issues

  - Fix sidebar showing on `no-toc` pages in the gradient theme
  - Fix variant selector truncating incorrectly in header when sections are present
  - Fix page cover alignment on `lg` screens without TOC

- 015615d: Respect fullWidth and defaultWidth for images
- e8fb84d: Fix hash with align in columns
- 4721403: Hide scrollbar on sections
- d410381: Add docs.testgitbook.com to ADAPTIVE_CONTENT_HOSTS list
- 7d5a6d2: fix nested a tag causing hydration error
- bc1eca8: Error handling for AI Chat
- b3a7ad6: fix href being empty in TOC
- dc4268d: Fix navigation between sections/variants when previewing a site in v2
- 58d7f3c: Fix revision id for computed content
- 11a6511: Fix crash when integration script fails to render block.
- 7a00880: Improve support for OAuth2 security type
- c0ee60e: Adds Columns layout block to GBO
- 9316ccd: Update Models page styling
- 42d43e0: Show scrollbars
- 72cd0e5: Optimize performances by using a smarter per-request cache arround data cached functions
- af66ff7: add a force-revalidate api route to force bust the cache in case of errors
- e2afc07: Fix resolution of page by resolving site redirects before space redirects
- 88a35ed: Fix crash when integration is triggering invalid requests.
- 711cf38: Optimize the fetch of revision files by using only the getRevision cache.
- f58b904: encode customization header
- 4f5fec7: Fix CodeBlock layout
- 3bfe347: Show tabs when there is a single section group present
- a7a713b: Scroll to active TOC when clicking a link
- ba0094a: fix ISR on preview env
- 521052d: Fix concurrent execution in Vercel causing pages to not be attached to the proper tags.
- 33726c8: Generate a llms-full.txt version of the docs site
- 500c8cb: Don't crash ogimage generation on RTL text, as a workaround until we can support it.
- 6859f7d: Fix rendering of ogimage when logo or icon are AVIF images.
- a28a997: Add margin to adjacent buttons
- 67998b6: Fix ogimage generation failing with some JPEG images.
- 8c0a53a: Fix page group not expanded by default
- dfa8a37: Don't cache unexpected API errors for more than a few minutes.
- 73e0cbb: Fix an issue where PDF export URLs were not keeping their query params.
- e5bac69: Fix markdown page generation for groups
- 6294bbb: add a global error boundary
- b60039b: Fix links to other spaces within a section.
- 59da30f: Add support for cover repositioning
- b403962: Handle nullish OpenAPI mediaTypeObject
- c730845: Fix missing title on button to close the announcement banner.
- 231167d: Make icons for page groups more contrasting
- d99da6a: Ignore case while highlighting search results.
- dae019c: Consistently show variant selector in section bar if site has sections
- dd65987: Include page group children under the .md route
- 57bb146: Make TOC height dynamic based on visible header and footer elements
- 4f7c0ee: Clicking an active TOC item toggles its descendants
- ca3b9ac: Improve AI Chat context popup
- 5726999: Fix viewing a page from a revision
- 392f594: Fix InlineLinkTooltip having a negative impact on performance, especially on larger pages.
- c9373ef: Fix bold header links hover color
- fa3eb07: cache fonts and static image used in OGImage in memory
- e7a591d: Fix border being added to cards
- 427f748: Add metadata for adding site to Apple devices home
- a3a944d: Fix crash during rendering of ogimage for VA sites with default icon.
- 4b67fe5: Add `urlObject.hash` to `linker.toLinkForContent` to pass through URL fragment identifiers, used in search
- caaa692: Allow to zoom images on mobile if relevant
- 902c3c6: apply customization for dynamic context
- b6b5975: Reverse order of feedback smileys
- fbfcca5: Fix ogimage using incorrect Google Font depending on language.
- 2932077: remove trailing slash from linker
- 2350baa: Support for OpenAPI Array request body
- Updated dependencies [957afd9]
- Updated dependencies [7a00880]
- Updated dependencies [11a6511]
- Updated dependencies [fbfcca5]
- Updated dependencies [a0c06a7]
- Updated dependencies [b403962]
- Updated dependencies [1e013cd]
- Updated dependencies [4f5cbfe]
- Updated dependencies [4c9a9d0]
- Updated dependencies [40df91a]
- Updated dependencies [2350baa]
  - @gitbook/react-openapi@1.3.1
  - @gitbook/react-contentkit@0.7.1
  - @gitbook/fonts@0.1.0
  - @gitbook/openapi-parser@2.1.5

## 0.12.0

### Minor Changes

- 8339e91: Fix images in reusable content across spaces.
- 326e28e: Design tweaks to code blocks and OpenAPI pages
- 3119066: Add support for reusable content across spaces.
- 7d7806d: Pass SVG images through image resizing without resizing them to serve them from optimal host.

### Patch Changes

- c4ebb3f: Fix openapi-select hover in responses
- aed79fd: Decrease rounding of header logo
- 42ca7e1: Fix openapi CR preview
- e6ddc0f: Fix URL in sitemap
- 5e975ab: Fix code highlighting for HTTP
- 5d504ff: Fix resolution of links in reusable contents
- 95a1f65: Better print layouts: wrap code blocks & force table column auto-sizing
- 0499966: Fix invalid sitemap.xml generated with relative URLs instead of absolute ones
- 2a805cc: Change OpenAPI schema-optional from `info` to `tint` color
- 580101d: Fix schemas disclosure label causing client error
- 12a455d: Fix OpenAPI layout issues
- 97b7c79: Increase logging around caching behaviour causing page crashes.
- 373f18f: Prevent section group popovers from opening on click
- 3f29206: Update the regex for validating site redirect
- 0c973a3: Always link main logo to the root of the site
- ae5f1ab: Change `Dropdown`s to use Radix's `DropdownMenu`
- 0e201d5: Add border to filled sidebar on gradient theme
- dd043df: Revert investigation work around URL caches.
- 89a5816: Fix OpenAPI disclosure label ("Show properties") misalignment on mobile
- Updated dependencies [c3f6b8c]
- Updated dependencies [d00dc8c]
- Updated dependencies [42ca7e1]
- Updated dependencies [326e28e]
- Updated dependencies [5e975ab]
- Updated dependencies [f7a3470]
- Updated dependencies [580101d]
- Updated dependencies [20ebecb]
- Updated dependencies [80cb52a]
- Updated dependencies [cb5598d]
- Updated dependencies [c6637b0]
- Updated dependencies [a3ec264]
  - @gitbook/colors@0.3.3
  - @gitbook/openapi-parser@2.1.4
  - @gitbook/react-openapi@1.3.0

## 0.11.1

### Patch Changes

- Updated dependencies [ebc39e9]
- Updated dependencies [b6b09d4]
  - @gitbook/react-openapi@1.2.1

## 0.11.0

### Minor Changes

- d67699a: Add OpenAPI Webhook block

### Patch Changes

- 4b8a621: Show sections tabs only if there is at least two sections
- 8ed1bda: Translate OpenAPI blocks
- 7588cfe: Improve OpenAPIResponses examples and schemas
- Updated dependencies [eeb977f]
- Updated dependencies [3363a18]
- Updated dependencies [d67699a]
- Updated dependencies [8ed1bda]
- Updated dependencies [7588cfe]
- Updated dependencies [ad1dc0b]
  - @gitbook/react-openapi@1.2.0

## 0.10.1

### Patch Changes

- Updated dependencies [77397ca]
  - @gitbook/cache-tags@0.3.1

## 0.10.0

### Minor Changes

- b62b101: Do not set cookie to identify visitor for insights when disabled.

### Patch Changes

- 95ea22d: Cache AI Page Link summary
- daf41fc: Tweak footer design (and refactor)
- de53946: Fix security issue with injection of "javacript:` url in the back button of PDFs
- b92ecfa: Implement retry logic for the DO cache to prevent when revalidating content.
- 528eee3: Add superscript and subscript text rendering
- aa3357a: Fix OpenAPISchemas description padding
- 168a4fa: Add support for buttons to GitBook.
- 70c4182: Improve OpenAPI schema style
- 2b6c593: Remove stable from x-stability
- 580f7ad: Improve the error message returned by the revalidate endpoint.
- cbd768a: Improve OpenAPI codesample (add OpenAPISelect component)
- c765463: Fix ogimage generation crashing when site is using a custom WOFF2 font
- e59076a: Improve OpenAPI schemas block ungrouped style. Classnames have changed, please refer to this PR to update GBX.
- 29aaba5: Override Scalar's overscroll-behavior
- 90ead98: Better error handling in cache revalidation.
- Updated dependencies [116575c]
- Updated dependencies [cdffd7c]
- Updated dependencies [70c4182]
- Updated dependencies [2b6c593]
- Updated dependencies [cbd768a]
- Updated dependencies [e59076a]
- Updated dependencies [eedefdd]
- Updated dependencies [23cedd2]
  - @gitbook/cache-tags@0.3.0
  - @gitbook/colors@0.3.2
  - @gitbook/react-openapi@1.1.10
  - @gitbook/openapi-parser@2.1.3

## 0.9.2

### Patch Changes

- da7b369: Fix missing headers in OpenAPIResponses
- 139a805: Fix OpenAPI enum display
- Updated dependencies [da7b369]
- Updated dependencies [da485f5]
- Updated dependencies [139a805]
  - @gitbook/react-openapi@1.1.9

## 0.9.1

### Patch Changes

- fb90eb0: Limit tinted background on bold theme to sites with filled sidebar
- 7d0b422: Handle grouped OpenAPISchemas
- Updated dependencies [7d0b422]
- Updated dependencies [fb90eb0]
  - @gitbook/react-openapi@1.1.8
  - @gitbook/colors@0.3.1

## 0.9.0

### Minor Changes

- 77fd393: Track event when visitor is opening a search result.
- d70d566: Support site announcement banner
- 77fd393: Track event when clicking announcement banner link.

### Patch Changes

- e84a46a: Fix OpenAPI tabs indicator overflow
- bc90adb: Fix favicon not being displayed in Google because `robots.txt` was preventing the indexation of the image route
- 434af90: Fix image resizing when using the proxy feature in a site.
- c756761: Add breadcrumbs to search results
- 40e8e69: Disallow crawling by web-robots of search/ask URLs
- 77fd393: Fix clicking search results when the site is embedded in an iframe.
- 1505ddb: Fix multiple request examples selector not showing
- 61db166: Add OpenAPI write-only indicator
- 6f71da8: Fix padding in schemas
- fa91eb7: Fix PDF generation when user has dark mode configured.
- 5b1e01c: Support for x-stability property
- 57ca4e0: Fix a crash when a page contains a block of an integration that is no longer installed
- d236bf0: Fix flash when loading sites with dark mode as default theme
- cd99ed5: Fix spec properties rendering and missing keys
- 813b2af: Support for x-enumDescriptions and x-gitbook-enum
- e9fa50d: Trim the search query to avoid showing a loading state when typing
- Updated dependencies [bd35348]
- Updated dependencies [ae78fc5]
- Updated dependencies [7bb37c7]
- Updated dependencies [373183a]
- Updated dependencies [1505ddb]
- Updated dependencies [61db166]
- Updated dependencies [5b1e01c]
- Updated dependencies [cd99ed5]
- Updated dependencies [813b2af]
- Updated dependencies [a25fded]
  - @gitbook/react-openapi@1.1.7
  - @gitbook/openapi-parser@2.1.2

## 0.8.2

### Patch Changes

- ed07206: Fix OpenAPI path overflow on mobile
- 4dab1c5: Fix alignment of `prominent` search bar on full-width pages
- 6eae764: Support body examples
- 54ee014: Add initial support for loading custom fonts
- d2facb2: Mark properties as optional if not required
- bba2e52: Fix site redirects when it includes a section/variant path
- 4723f03: Restyle section group dropdown
- 24b7808: Fix `prominent` search bar width on `md` screens
- 1fe3286: Fix OpenAPI block overflow issue
- Updated dependencies [48c18c0]
- Updated dependencies [6eae764]
- Updated dependencies [7212973]
- Updated dependencies [d2facb2]
- Updated dependencies [73e2b47]
- Updated dependencies [70be2c6]
- Updated dependencies [fc00b51]
- Updated dependencies [a84b06b]
  - @gitbook/openapi-parser@2.1.1
  - @gitbook/react-openapi@1.1.6

## 0.8.1

### Patch Changes

- 886e204: Update OpenAPI operation path design
- Updated dependencies [886e204]
- Updated dependencies [4f0a772]
  - @gitbook/react-openapi@1.1.5
  - @gitbook/colors@0.3.0

## 0.8.0

### Minor Changes

- eec3eed: Add styling for prominent search bar option

### Patch Changes

- 16292de: Display sidebar on no-TOC pages
- 9b5f971: Transparent background for OpenAPI path block
- 99da8df: Optimize favicons and og:image using the image resizer
- b011ea0: Fix rendering of code blocks in Ask AI when being streamed
- 9bc3d50: Info hint background and link color fixes
- 31d800e: Render OpenAPISchemas block
- Updated dependencies [6aaeae2]
- Updated dependencies [c60e9ba]
- Updated dependencies [9108c56]
- Updated dependencies [31d800e]
- Updated dependencies [ff3b708]
- Updated dependencies [f32bf1f]
- Updated dependencies [c9ea239]
  - @gitbook/react-contentkit@0.7.0
  - @gitbook/react-openapi@1.1.4
  - @gitbook/cache-tags@0.2.0

## 0.7.3

### Patch Changes

- eaf2d68: OpenAPI operation title fallback in sections
- Updated dependencies [844059f]
- Updated dependencies [88f64b0]
  - @gitbook/react-openapi@1.1.3
  - @gitbook/icons@0.2.0
  - @gitbook/react-contentkit@0.6.2

## 0.7.2

### Patch Changes

- f127d28: Rename OpenAPIModels to OpenAPISchemas
- Updated dependencies [f127d28]
  - @gitbook/react-openapi@1.1.2

## 0.7.1

### Patch Changes

- Updated dependencies [f574858]
  - @gitbook/react-openapi@1.1.1

## 0.7.0

### Minor Changes

- bb3ca9c: Implement OpenAPI models blocks

### Patch Changes

- 5907bd9: Adjust hint block spacing
- 9ffc3b6: Fix content overflowing out of its container in tabs
- Updated dependencies [0278a14]
- Updated dependencies [bb3ca9c]
- Updated dependencies [3173d8e]
- Updated dependencies [052e07a]
  - @gitbook/openapi-parser@2.1.0
  - @gitbook/react-openapi@1.1.0

## 0.6.5

### Patch Changes

- 05ffd0e: Improving data cache management for computed content
- 8beb5d6: Add input elements to ContentKit
- Updated dependencies [53f5dbe]
- Updated dependencies [05ffd0e]
- Updated dependencies [8beb5d6]
  - @gitbook/openapi-parser@2.0.2
  - @gitbook/cache-tags@0.1.0
  - @gitbook/react-contentkit@0.6.1
  - @gitbook/react-openapi@1.0.5

## 0.6.4

### Patch Changes

- 9b914d1: Fix getProxyModeBasePath that was computing incorrect base path in some scenarios
- 2ae76f9: Change how a site in proxy mode is resolved
- 027a859: Add support for links style customization option
- 3e11678: fix: lost section groups
- 3319375: Support OpenAPI operation block
- Updated dependencies [722f02e]
- Updated dependencies [0924259]
  - @gitbook/react-openapi@1.0.4
  - @gitbook/openapi-parser@2.0.1

## 0.6.3

### Patch Changes

- a820739: Remove unused search api method from gitbook/api/lib
- a054554: Implement a trusted mode to speed up OpenAPI spec validation
- 66d0fc0: Update design for hint block: use semantic colors (info, warning, danger, success) and add alternative styling for hints with headings
- 9f0de74: Add support for new OpenAPI ref
- da55fac: Render GitBook blocks in OpenAPI operation description
- Updated dependencies [c808bb1]
- Updated dependencies [dc2dbc5]
- Updated dependencies [f1d1d2f]
- Updated dependencies [e24206e]
- Updated dependencies [a054554]
- Updated dependencies [05e1d8c]
- Updated dependencies [b4a12d6]
- Updated dependencies [9f0de74]
- Updated dependencies [da55fac]
  - @gitbook/openapi-parser@2.0.0
  - @gitbook/react-openapi@1.0.3

## 0.6.2

### Patch Changes

- 359bb97: Fix opening external links when the GitBook page is embedded in an iframe
- 6157583: Improve Markdown parsing
- 82cd9f2: Add support for anchor links in OpenAPI blocks
- Updated dependencies [445baaa]
- Updated dependencies [bb5c6a4]
- Updated dependencies [a3f1fea]
- Updated dependencies [6157583]
- Updated dependencies [7419ee7]
- Updated dependencies [82cd9f2]
  - @gitbook/colors@0.2.0
  - @gitbook/react-openapi@1.0.2
  - @gitbook/openapi-parser@1.0.1

## 0.6.1

### Patch Changes

- dddb4ec: Fix long tab group description
- Updated dependencies [f8d4c76]
- Updated dependencies [dddb4ec]
- Updated dependencies [f8d4c76]
  - @gitbook/react-openapi@1.0.1

## 0.6.0

### Minor Changes

- 98245e5: Adapt code to pull token from customer backend generated custom cookies
- af3c6a9: Reintroduce a safety check around search whilst we continue investigating caching.
- 95f2aa4: Track new events for site insights when ads are being clicked
- 08acea6: Investigate an issue causing caches to return empty objects instead of null/undefined.
- 1138d59: Add support for sidebar background styles
- 9e18ae6: Overhaul colour scale & Tailwind colour classes
- e86e51f: Fix an issue where the redirects of potentially malicious images were not going through.
- 7059c2b: Add support for computed content by fetching computed documents for pages.
- c71d159: Track events for site insights using the new dedicated API.
- eb7c22f: Revert scalar to 1.0.87 to mitigate an issue with ApiClientModalProvider
- ea1468c: Send redirectOnError param to getPublishedContent when token is pulled from cookie
- 7ee9158: Restyle PageAside to use sidebar list styles
- dbba50c: Fix an issue where search and Ask AI triggers unnecessary renders when in a Visitor Authenticated site.
- 1417279: Track clicks on links (header, footer, content) for site insights.
- 9eca010: Improve the display of recommended questions by streaming them.
- 160fca1: new OpenAPI blocks design
- 71688a8: Introduction of new themes: Clean, Muted, Bold, and Gradient
- 1823101: Fix internal properties appearing in OpenAPI docs.
- 6a073e1: Add antialiasing for text rendering
- 8126a83: Improve readability of tables with hover style and vertical dividers
- db74ea3: Image optimization endpoint redirects to underlying image URL if the signature is not the latest.
- 99579ac: Fix a vulnerability issue for images using an older version of the image signing parameter.
- e4e2f52: Track an event into site insights when visitor is opening the Scalar API client.

### Patch Changes

- d876399: Fix UI search without ask AI enabled and fix error with questions not returned from API
- c30bc24: Fix empty sitemap
- e90c96f: page outline on the right remains visible when scrolling, move mode toggler to PageAside
- 5b4e710: Support llms.txt
- b6c3870: Add support for keyboard marks
- 6059efe: Fix search no results error showing while there are results
- c77142a: Log component stack in Sentry
- 1de9d1a: Apply antialiasing on any text that are not code inline/blocks to avoid contrast issues
- 32aa1f9: Handle security issue with cookies on Safari
- d935fb1: Don't add extra page scroll when footer is not present
- 53de5b1: Fix site section URL resolution in Ask AI sources
- 24f5249: Fix vertical section overflow color
- 1762f85: Reduce gap between subsequent header buttons
- c1e27cc: Fix pass Sentry release properly
- 5ae1b88: Fix shrinking page icons
- 8f046a9: Start using tint in more places, TOC and PageAside
- 665b6be: Ignore invalid API calls to `getSiteRedirectFromSource` API

  To reduce the load on the API and also avoid errors.

- 26e6401: Remove KV cache backend and only rely on DO as an external cache backend
- 8cfa67c: Fix default outline list styling
- d66c184: Ignore errors from event flushing
- 6088fa5: Simplify search results logic to investigate a bug
- 68287d3: Cache API spec for 24 hours, revalidated every 2 hours
- 09c7c30: Try to fix error on og image generation
- ae99f87: Improve emoji setup, align with GitBook app
- 2906e60: Downgrade to Next.js v14 to fix incompatibilities with next-on-pages causing multiple bugs.
- 3a7210d: Fix zoom image view transition on Safari
- 718a8a5: Position the variant picker in the ToC
- e5dc05e: Update footer styling and allow for more than 4 footer groups
- 8276ba0: Make cookies access safer
- 1b8a456: Fix Image blocks zoomable behaviour
- 56c52e0: Handle Firefox security error on localStorage
- 0510b6f: Add section description to SectionGroupTile
- 1fcc807: Fix errors from customization not found
- 46edde9: Improve the OpenAPI package API
- 8af1abc: Improve contrast of search box placeholder
- 92b7668: Improve header offset
- d9c8d57: Do not dereference before caching OpenAPI spec.
- 94876e3: Fix regression issue with page icons for multi-line titles
- 47971dc: Fix OG image generation for non-latin characters
- 82dc9c4: Simplify the `useHash` algo used.
- 128ad20: Ignore cache invalidation error from local backend
- ff05e20: Improvements to inline images in headings
- cb100d5: Allow only good values for theme query parameter. Avoid having a 500 error when we pass an invalid value.
- d5aaccd: Remove use of deprecatd API createSitesPageFeedback
- 48ab59f: Improve colour contrast of list item decoration
- d2bc567: Set Sentry release
- 37d13d8: Avoid error on fetch by passing a string URL
- d3e573c: Generate sitemap for all sections and spaces
- f7b801b: Add feedback form to page rating control
- d370a3f: Update the routes for changes/revisions in multi-id mode to match the normal mode
- 46f63cb: Fix code format overriding inline link styles
- 5950657: Fix emojis display
- 528a053: Fix server actions stability leading to no results found sometimes on search
- eac1314: Lazy load iframely script to make page more responsive
- ad19060: Cards stand out slighly more on tinted and dark mode sites, and have better support for headings inside them
- 6f54826: New highlight colors
- 5c87ec7: Implement a safer way to interact with localStorage.

  If it's disabled on the browser it should not throw error.

- 02d876e: Fix search UI behaviour
- f4a90de: Fix two issues where pages would crash due Recoil not behaving correctly in RSC.
- 5576906: Fix table of content displaying arrow next to page with only hidden pages
- aaab157: Visual fix for section group in Safari
- cbe6139: Fix dynamic tabs infinite loop
- 65cc4af: Fix error when accessing a change request not found
- 727bde2: Improve and split OpenAPI parser into its own package
- 0b6ddca: Fix variant selector contrast for non-default themes
- 87b8ea8: Fix issue leading to increase the storage write and the stability of the platform
- fde32e2: Force route handler to be dynamic to avoid errors
- a025118: Change card layout depending on cover aspect ratio
- 300f7bf: Fix search loading state
- 29d5979: Disable C/C++ highlight temporarily
- 18953b2: Subtler tint color when based on the primary color, by mixing in some gray
- 1c97536: Fix Sentry instrumentation
- b0bd871: Even safer localStorage
- b950a64: Avoid errors on legacy browsers
- 38061bd: Add section groups to section tabs
- 160fca1: Support deprecated and x-deprecated-sunset in OpenAPI spec
- 0e601e2: Improve styling of header buttons with shadows and high-contrast styles
- 6691492: Fix viewing PDF from space
- e8e64bf: Fix bullet list display on full size blocks
- 16194c5: Vertical orientation for sections list on sites without header
- b41d425: Improve OpenAPI rendering performances by caching markdown parsing
- 1f8e416: Improve performances by highlighting code client-side if the code block is offscreen
- 1429384: Fix error when accessing some not found pages.
- 21cbd9e: Change link color to primary-subtle
- 5dab70f: Fix "Parser" language syntax highlighting
- deb8c54: Upgrade Next.js to v15, upgrade Shiki and use JS RegExp engine
- 56331d2: Fix breadcrumbs emoji display + add contrast styles
- a6f6591: Fix server actions cache compromised. Leading to some bugs on frontend.
- 44a20fe: Improve smoothness of scroll listener
- 5664e5a: Fix variant dropdown styling in header
- 6b50360: Fix view transition error on Safari
- 741dd49: Bump `heading-3` font size to offset it from paragraphs
- 5112e3e: Fix Sentry instrumentation server-side
- 1de338c: Remove animation on section tabs. Page is reloaded (for technical reasons), so the animation is not accurate here.
- Updated dependencies [d9029c7]
- Updated dependencies [6e54a06]
- Updated dependencies [162b4b7]
- Updated dependencies [e4e2f52]
- Updated dependencies [0c03676]
- Updated dependencies [3e5e458]
- Updated dependencies [46edde9]
- Updated dependencies [d9c8d57]
- Updated dependencies [ccf2cff]
- Updated dependencies [dda0cc6]
- Updated dependencies [eb7c22f]
- Updated dependencies [ea1468c]
- Updated dependencies [648f0e9]
- Updated dependencies [160fca1]
- Updated dependencies [f92e906]
- Updated dependencies [e721f17]
- Updated dependencies [727bde2]
- Updated dependencies [dff08ae]
- Updated dependencies [fc7b16f]
- Updated dependencies [fe8acc9]
- Updated dependencies [1823101]
- Updated dependencies [a652958]
- Updated dependencies [2f73db7]
- Updated dependencies [160fca1]
- Updated dependencies [12c7862]
- Updated dependencies [b41d425]
  - @gitbook/react-openapi@1.0.0
  - @gitbook/openapi-parser@1.0.0
  - @gitbook/react-contentkit@0.6.0

## 0.5.0

### Minor Changes

- 57cdd25: GitBook Open now supports Ask AI in sites. When asking a question to Ask AI, GitBook will use context from across your site sections and variants to provide the best answer.
- ca134c8: Fix an issue where the active site section indicator appeared above any dropdowns.
- d48926e: Fix an issue where the space dropdown was shown under the site sections in Safari.
- 9fe8142: Fix an issue where Ask AI was erroring due to an object being passed as a param.
- d843e5e: Fix an issue where the space dropdown could appear behind the header.
- a2e5647: Fix the styling of site section tabs on smaller screens.

### Patch Changes

- 076dc48: Fix expandable block anchore resolution
- d9bb9f9: Fix an issue with the cookie banner buttons being non responsive
- 23584c9: Update the site header with new styling, a new search button, and refactored layout
- 664debc: Add support for tint color
- 4d56f11: Update styling of search+ask modal
- 061c0c1: Fix a regression in variant drop-down caused by missing z-index.
- 2f76712: Add breadcrumbs above page title
- 07cf835: Add scroll margin to the top when there are sections
- 5d72b35: Smoother tab transition for sections
- 7c71363: Don't adjust fallback font for mono font.
- 7675c2c: Optimize performances by using new API endpoint for fetching site data.
- 87eea73: Fix margin and image resolution of header logo
- aa2ed0f: Restyle hint blocks
- ffd3937: Fix security issue with image resizing that could be used for phishing
- 2ce59d7: Fix - whitespace added to site section tabs with icons.
- c73e07d: Increase token max length to fix code not highlighted
- 3b3d6e2: Add icons to sections
- 1ed18c0: style: adds missing scalar css variables
- Updated dependencies [b7a5106]
- Updated dependencies [4771c78]
- Updated dependencies [ff50ac2]
- Updated dependencies [867481c]
- Updated dependencies [7ba67fd]
- Updated dependencies [a78c1ec]
  - @gitbook/cache-do@0.1.1
  - @gitbook/react-openapi@0.7.1

## 0.4.0

### Minor Changes

- e09f747: Revalidate change request cached content when pressing refresh button
- 2fa0851: Add navigation tabs for sections
- a4b63b8: Support resolution of new site URLs with sections
- 5c35f36: Replace all icons, previously imported from Geist, by new package `@gitbook/icons`
- e9b31a5: Unify section tab styles with page item styles
- f12a215: Add support for Norwegian language
- f4c9536: Optimize layout shift while transitioning between pages with full width blocks (ex: OpenAPI blocks)
- 1f24fe4: Add support for page icons
- cda08a9: Add support for searching results in a sections site
- b32e40c: Persist state of tabs and dynamically sync them based on title
- 15d2ee3: Show the caption for file blocks
- f885e88: Improve the toolbar for change-requests and revisions to show more actions
- 07ea45b: Remove deprecated synced block from GitBook Open
- c3675fd: Added support for new Reusable Content block.
- 1f24fe4: Add support for icons style customization for sites
- 4c19014: Prevent search indexation for pages where it's configured as disabled
- 3422ad4: Update rendering of community ads to match new API response, and make it possible to preview ads.
- 1152445: Changed the alternative URL resolution criteria in order to support site URLs without /v/ prefix
- 2c437f7: Fix linking to a tab itself

### Patch Changes

- aa32198: Avoid multiple <h1> in the page by using a <div> for the title in the header
- 51fa3ab: Adds content-visibility css property to OpenAPI Operation for better render performance
- a7066cc: Fix scroll position when navigating pages on mobile
- c754fc9: Add automatic color contrast in site header, restyle search button
- 5fe7adb: RND-3532: drop down menu for hidden links at small screen size
- 6295881: Change dark mode shadow for multi-space search toolbar
- f89b31c: Upgrade the scalar api client package
- 13c7534: Use ellipsis and fix icon color for more links in the header on small screen
- f885e88: Improve consistency of change request preview by removing cache-control on response
- 16e6171: Improve performances of loading pages with embeds by caching them
- 34d36c6: Fix GitBook specific static assets not being served correctly when deployed on Cloudflare
- af9e66e: Only display spaces dropdown in compact header when site is multi-variants
- e3a3d6a: Improve perception of fast loading by not rendering skeletons for individual blocks in the top part of the viewport
- 042b850: Automatically scroll to active item in TOC
- d43202f: Optimize bundle size of the server output by reducing bundle size of shiki (skipping themes)
- bfbed1a: Ensure "Sponsored via GitBook" can be translated in all languages
- fe9e6c1: Update ogimage with new design
- 17f71ba: Use url hash to open Expandable and scroll to anchor
- 3c07e65: Fix margin for paragraphs in quote blocks
- 636b868: Use new cache backend, powered by Durable Objects, alongside the existing ones (KV, etc).
- f16560c: Include offset in calculations of whether scrollable element is in view
- 689f553: Fix inconsistent click area in table because of scroll indicator
- 6ce3cea: Stop using KV cache backend for now, but also improves it for higher performances
- e914903: Synchronize response and response example tabs
- 0f990c7: Show definition title when visible in cards
- e3a3d6a: Fix flickering when displaying an "Ask" answer with code blocks
- 4cbcc5b: Rollback of scalar modal while fixing perf issue
- 3996110: Optimize images rendered in community ads
- 133c3e7: Update design of Checkbox to be more consistent and readable
- 5096f7f: Disable KV cache for gitbook.com/docs as a test, also disable it for change-request to improve consistency
- 0f1565c: Add optional env `GITBOOK_INTEGRATIONS_HOST` to configure the host serving the integrations
- 2ff7ed1: Fix table of contents being visible on mobile when disabled at the page level
- b075f0f: Fix accessibility of the table of contents by using `aria-current` instead of `aria-selected`
- cb782a7: Fix "ip" being passed to BSA for community ads
- a7af3ca: Improving the look and feel of new section tabs
- 0bf985a: Don't show hidden pages in the empty state of a page
- d6c28a0: Update header styling of sections, variant selector, and button links

  - Change position of variant selector depending on context (next to logo or in table of contents)
  - Update section tab styling and animation
  - Make header buttons smaller with a new `medium` button size

- Updated dependencies [51fa3ab]
- Updated dependencies [9b8d519]
- Updated dependencies [cf3045a]
- Updated dependencies [f89b31c]
- Updated dependencies [d0f4860]
- Updated dependencies [ef9d012]
- Updated dependencies [094e9cd]
- Updated dependencies [636b868]
- Updated dependencies [56f5fa1]
- Updated dependencies [5c35f36]
- Updated dependencies [4247361]
- Updated dependencies [aa8c49e]
- Updated dependencies [e914903]
- Updated dependencies [4cbcc5b]
- Updated dependencies [0f1565c]
- Updated dependencies [237b703]
- Updated dependencies [51955da]
- Updated dependencies [a679e72]
- Updated dependencies [c079c3c]
- Updated dependencies [5c35f36]
- Updated dependencies [776bc31]
  - @gitbook/react-openapi@0.7.0
  - @gitbook/cache-do@0.1.0
  - @gitbook/icons@0.1.0
  - @gitbook/react-contentkit@0.5.1
  - @gitbook/react-math@0.6.0

## 0.3.0

### Minor Changes

- 24b785c: Update shiki for code block syntax highlighting, with support for more languages and fixes for diffs. It also patches the deployment on Cloudflare to support edge functions larger than 4MB.

### Patch Changes

- acc3f2f: Fix error with the "Try it" of OpenAPI block because of the Scalar proxy failing on Cloudflare with the `cache` option
- Updated dependencies [709f1a1]
- Updated dependencies [ede2335]
- Updated dependencies [0426312]
  - @gitbook/react-openapi@0.6.0

## 0.2.2

### Patch Changes

- Updated dependencies [3445db4]
  - @gitbook/react-contentkit@0.5.0
  - @gitbook/react-openapi@0.5.0
  - @gitbook/react-math@0.5.0

## 0.2.1

### Patch Changes

- Updated dependencies [24cd72e]
  - @gitbook/react-contentkit@0.4.0
  - @gitbook/react-math@0.4.0
  - @gitbook/react-openapi@0.4.0

## 0.2.0

### Minor Changes

- de747b7: Refactor the repository to be a proper monorepo and publish JS files on NPM instead of TypeScript files.

### Patch Changes

- Updated dependencies [de747b7]
- Updated dependencies [de747b7]
  - @gitbook/react-contentkit@0.3.0
  - @gitbook/react-openapi@0.3.0
  - @gitbook/react-math@0.3.0
