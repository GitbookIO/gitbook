# AGENTS Instructions

## Public repository

This repository is public. Never disclose information from outside this repository in code, comments, documentation, tests, commit messages, or pull request descriptions. That includes internal services, private endpoints or routes, infrastructure details from private repositories, and customer names or URLs.

## Commands

```bash
bun install          # Install dependencies
bun dev              # Start dev server (all packages)
bun run build        # Build all packages
bun run lint         # Lint with Oxlint
bun run format       # Format with Oxfmt (run after every change)
bun run typecheck    # Type-check all packages
bun run unit         # Run unit tests
```

## Development

The dev server proxies published GitBook sites locally. After `bun dev`, access any published site at:

```
http://localhost:3000/url/<published-gitbook-url>
```

Examples:
- `http://localhost:3000/url/gitbook.com/docs`
- `http://localhost:3000/url/open-source.gitbook.io/midjourney`

## Architecture

```
packages/
  gitbook/          # Main Next.js app
    src/
      app/          # Next.js App Router (sites/)
      components/   # React components
      lib/          # Server utilities, data fetching
      intl/         # Internationalization (translations/)
  openapi-parser/   # OpenAPI 3.0/3.1/Swagger parser
  react-openapi/    # OpenAPI rendering components
  react-contentkit/ # ContentKit component rendering
  embed/            # Embeddable GitBook components
  shared/           # Shared utilities
  icons/            # Icon assets
  fonts/            # Font assets
  colors/           # Color tokens
  expr/             # GitBook expression evaluator
  cache-do/         # Cloudflare DO cache
  cache-tags/       # Cache tag utilities
```

## Testing

```bash
bun run unit         # Unit tests via bun test (not vitest)
bun run e2e          # Playwright e2e tests (requires built app)
```

Run a specific test file:
```bash
cd packages/gitbook && bun test src/lib/cache.test.ts
```

## Changes customers see on their live site

Published sites are our customers' product. If a change alters how their content looks or behaves without them changing anything, it needs a comms decision before it merges.

It counts if it ships on by default and any of these are true:
- It changes structure or navigation: outline/"On this page", sidebar, TOC, headings, breadcrumbs, pagination, header or footer.
- Something new appears on every page (or every page of a type), or something existing disappears or moves.
- Layout or typography shifts enough that a customer would notice in a screenshot.
- URLs, anchors, redirects, SEO/meta tags or search/Ask behaviour change.
- A default changes for existing sites.

It does not count when:
- It's behind a flag, a site setting or opt-in that stays off for existing sites until comms go out.
- It's a bug fix that restores the intended behaviour.
- It only affects the editor/app, not published content.

When it counts:
1. Warn the engineer before the PR is opened: "This changes customers' live sites. Have the support and sales leads agreed the rollout and announcement?"
2. Suggest a flag or staged rollout if there isn't one, so it can ship dark and be turned on after the notice goes out.

## Caching and redirects

- **Always use the provided API endpoint from env.** Route API calls through the configured API endpoint rather than hardcoding or bypassing it.
- **Keep `middleware.ts` light.** Do not add published-content or redirect API lookups to every request in middleware when a cheap URL normalization or downstream route can handle it.
- **Bound `Cache-Control` on GitBook-generated permanent redirects (`301`/`308`).** For our own redirects (such as trailing-slash normalization), set an explicit bounded `Cache-Control` (for example `private, max-age=86400`, or `private, no-store` when query parameters are present) so browsers and CDNs do not cache redirect loops indefinitely. Do not add a `Cache-Control` cap to user-defined permanent redirects, since that lifetime is the user's choice. Warned for `Response`/`NextResponse` constructors by Oxlint (`gitbook-cache/no-unbounded-permanent-redirect`).

## Bumping Next.js or OpenNext

Type checks and unit tests miss runtime regressions: OpenNext 4.1.15 changed the composable cache key format, and every `'use cache'` call silently missed for days. Before committing a bump of `next`, `@opennextjs/aws` or `@opennextjs/cloudflare`, run both runtimes locally from `packages/gitbook`:

1. **Next**: `bun run build:local && bun run start`, then load several distinct pages under `http://localhost:3000/url/gitbook.com/docs`.
2. **OpenNext**: `bun run build:cloudflare`, delete `openNext/customWorkers/.wrangler` (stale cache hits otherwise skip the server), then run `bun run dev:cf:server` and `bun run dev:cf:middleware` and load several distinct pages under `http://127.0.0.1:8771/url/gitbook.com/docs`.
3. Diff the changed OpenNext versions' adapters that call our overrides in `openNext/` (incremental, composable and tag cache, queue), e.g. with `npm pack` of the old and new versions.

The bump is safe when every page returns 200 on both runtimes and the server logs show no cache errors (grep `Failed to` and `regional cache`). Report the pages checked and the log result in the PR.

## API fields not yet in `@gitbook/api`

When code needs a field the API already returns but the pinned `@gitbook/api` version doesn't declare yet, read it directly under a `// @ts-expect-error` that says why, for example ``// @ts-expect-error -- `expanded` isn't in the pinned @gitbook/api yet; remove when bumping it.`` Don't use an `in` check, a cast or a local type. When `@gitbook/api` is bumped to a version that declares the field, the directive becomes unused and typecheck fails until it is removed, so the workaround can't outlive its reason. Keep the directive on the line that reads the field, so it covers only that error.

## Changesets

After committing code changes, create a changeset for the affected package:

```md
---
"gitbook": patch
---

Provide a short description of the change.
```

Save as `.changeset/<name>.md`, then commit it separately with message: `changeset`

## Screenshots in pull requests

Upload screenshots and recordings to GitHub with `--attach` on `gh pr create`, `gh pr edit` or `gh pr comment`. A `![alt](./file.png)` reference in the body is rewritten to point at the uploaded file, and attachments the body doesn't reference are appended.

```bash
gh pr edit <number> --body-file body.md --attach ./screenshot.png
```

For before/after screenshots, prefer Argos media: Argos shows each pair side by side and keeps one comment on the pull request listing the media.

```bash
bunx @argos-ci/cli media upload --project GitbookIO/gitbook --pr <number> --description "<what it shows>" <files...>
```

- Name a pair `<name>-before.png` and `<name>-after.png` so Argos pairs them.
- To show the media in the description too, paste the Markdown embeds the command prints.
- Before the pull request exists, pass `--branch <branch>` instead of `--pr`: Argos publishes the media once it opens.
- Authenticate with `bunx @argos-ci/cli login`, or set `ARGOS_TOKEN`.

Screenshots are public, like this repository: capture GitBook's own sites, never a customer's.

## Formatting

Linting uses Oxlint and formatting uses Oxfmt. Always run `bun run format` before committing.

## Git Sync links

An import stores a relative link it cannot resolve as a tree/blob URL of the repository at that time, and Git Sync keeps no history of earlier repositories. Resolve such a URL by the non-root space project directory its path falls in, whatever its host, repository and ref, so links survive repository and provider switches. Only tree URLs qualify: imports never write blob URLs, which are what authors copy from a provider. Keep the URL when its possible ref/path splits identify more than one page.

## Comments

Comment to explain *why*, not *what* — the code already shows what it does. Keep comments short, ideally a single line. Avoid multi-line block comments that narrate mechanics a reader can follow from the code; they add noise and go stale. Reserve longer comments for genuinely non-obvious rationale: a subtle invariant, or a workaround and the reason it exists.
