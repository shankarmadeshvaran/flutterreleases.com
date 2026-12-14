# FlutterReleases Architecture

This document explains how release data moves through FlutterReleases and where contributors should make changes. The project intentionally keeps one canonical release dataset and generates every public representation from it.

## System Overview

```text
Flutter SDK archive + official Flutter/GitHub sources
  -> scripts/crawl-releases.js
  -> packages/web/public/releases.json
  -> shared release selectors
  -> React UI + static HTML + JSON + Markdown + RSS + sitemap + LLM files
  -> Cloudflare Pages
```

`packages/web/public/releases.json` is the source of truth for published release facts. Homepage values, release pages, the Flutter versions hub, compatibility results, RSS, sitemap release entries, Markdown pages, and LLM files must consume that dataset rather than maintain separate version facts.

## Application and Routing

Unknown public paths use the generated top-level `404.html`, with HTTP 404 and
links to existing resources. Shared recovery copy lives in `data/not-found.json`;
the React fallback reuses Header, Footer and global theme state. The generated
error marker prevents release routes from redirecting a missing version to the
homepage after JavaScript starts. The page is excluded from the sitemap and has
no preferred-page URL tag. Vite's development fallback cannot prove HTTP status;
test this behavior with local Pages. `/release` and `/release/` are explicit 301
aliases to `/flutter-versions/`, not missing pages.

The frontend is a React 19 and Vite application using Wouter. SPA routes provide the interactive experience, including filtering, release expansion, theme switching, blog navigation, FAQ, and the Flutter/Dart compatibility checker.

Release loading uses `useReleases`; there is no React Query integration, Hono API
backend, Electron runtime, or separate provider context. Unused scaffolding and
its dependencies were removed. Keep current source and configured functionality
in the project rather than placeholders for unimplemented platforms.

Search-critical routes are also generated as complete static HTML by `scripts/generate-release-pages.js`. Their initial HTML contains headings, metadata, canonical links, release facts, and internal links without requiring JavaScript. The generated pages may still load the Vite application assets for progressive enhancement.

When static fallback content accompanies the React app, keep layout selectors
scoped to its container. The checker's fallback styles use `#static-seo` so
generic grid/navigation/table rules cannot override responsive React layouts.

Canonical release URLs use a trailing slash:

```text
/release/<version>/
```

The public `_redirects` file retains legacy aliases; the generator adds exact
release slash redirects in `dist/_redirects`. The generated Pages handler applies
these behaviors on Function routes. The old wildcard must not capture `.md` files.
Markdown alternates use `/release/<version>.md`; HTML remains canonical.

HTML URLs also support `Accept: text/markdown` through a scoped Pages Function.
The generator packages `_worker.js` with a route map and `_routes.json` in `dist/`.
The handler reads pre-generated files through `env.ASSETS`, without scraping HTML
or generating release facts. See [markdown-negotiation.md](markdown-negotiation.md)
for Accept handling, caching, Function quotas, and deployment validation.

## Data Ownership

Installed SDK guidance is shared through the `installed-sdk-versions` FAQ entry.
The interactive checker, generated checker HTML, compatibility Markdown, and FAQ
consume that entry. It explains local `flutter --version` output separately from
the website's published-release lookup; the website does not inspect local SDKs.

Analytics is separate from release-data ownership. The Minilytics script in
`packages/web/index.html` is copied by the full generator into every HTML head,
independently of optional GA4 injection. No analytics is injected into JSON,
Markdown, RSS, sitemap, or LLM files. Both normal and crawler deployments use the
same build/generator path, so new releases receive tracking automatically without
workflow or dataset changes. See [analytics.md](analytics.md) for goals and limits.

| Concern | Owning files |
|---|---|
| Release discovery and verification | `scripts/crawl-releases.js`, `docs/crawler.md` |
| Canonical release data | `packages/web/public/releases.json` |
| Shared generator selectors | `scripts/release-data-utils.js` |
| Frontend release normalization | `packages/web/src/web/hooks/useReleases.ts` |
| Flutter/Dart lookup behavior | `packages/web/src/web/lib/compatibility.ts` |
| Static routes and machine formats | `scripts/generate-release-pages.js` |
| Markdown negotiation | `scripts/markdown-negotiation.js`, generated `dist/_worker.js` |
| Lightweight committed feed/sitemap refresh | `scripts/generate-releases.js` |
| FAQ content | `packages/web/src/web/data/faq.json` |
| Blog index metadata | `packages/web/src/web/data/blog-posts.json` |
| Blog article content | `packages/web/src/web/content/blog/*.md` |
| Site changelog content | `packages/web/src/web/data/changelog.json` |
| Theme and shared UI | `packages/web/src/web/styles.css`, `components/`, `useDarkMode.ts` |
| Deployment and scheduled updates | `.github/workflows/` |

Public JSON fields are treated as a compatibility contract. Schema changes should be additive unless a coordinated migration is unavoidable.

## Build and Generation

The production pipeline has two stages:

1. `bun run build:web` creates `packages/web/dist/` and copies static files from `public/`.
2. `node scripts/generate-release-pages.js` reads the canonical data and writes the complete static production site into `dist/`.

The full generator creates release HTML and Markdown, the versions hub, compatibility checker, FAQ, blog output, homepage Markdown, sitemap, RSS/discovery files, and LLM orientation files. Selected shared discovery artifacts are also updated in `public/`; route-specific static output remains in `dist/`.

`scripts/generate-releases.js` is a smaller workflow generator. It refreshes the committed RSS feed, sitemap, and generation status after crawler or generator changes without requiring a Vite build. The deployment generator always produces the final files served from `dist/`.

Do not manually edit generated files such as `feed.xml`, `sitemap.xml`, `links.html`, `llms.txt`, `llms-full.txt`, generated Markdown, or generated route HTML.

The complete release index remains generated as `links.html` in public and dist.
Cloudflare Pages serves it at `/links`, so its canonical tag and generated internal
links use `/links`. The legacy `/links.html` alias retains Pages' redirect. This
helper stays outside the sitemap; crawler data, schedules and release URLs are
unchanged. `test:site-pages --base-url=...` verifies GET/HEAD delivery and the alias.

## Automated Release Flow

Workflows use version-pinned `actions/checkout@v7.0.1` and
`actions/setup-node@v7.1.0`, which support the Node 24 action runtime. Crawler
and lightweight generator jobs explicitly select Node 24 with package-manager
caching disabled because they run scripts without installing npm dependencies.
GitHub-hosted `ubuntu-latest` supplies the required runner; no local or
Cloudflare configuration is needed. Keep credential persistence and existing
write permissions intact for crawler/generator commits.

The daily schedule runs at 06:17 UTC (11:47 IST):

1. `crawl-releases.yml` runs the crawler for all channels.
2. If canonical release data changed, the workflow commits only `releases.json`.
3. The resulting push triggers validation, the lightweight feed/sitemap update, and the normal deployment workflow.
4. The crawler workflow also performs a release deployment when it created a data commit.
5. After deployment, high-value changed/current URLs are submitted to IndexNow.

The generators use dataset-derived selectors, so a newly crawled release automatically appears in the homepage data, release pages, version history, compatibility data, RSS, sitemap, Markdown, and LLM files on the next successful build. Contributors should not add a second update path for a new representation.

## Release Page Content

Release pages include a "Release timeline" section and archive file names under
Downloads. Every timeline fact (series position, gap from the previous release in
the channel, Dart change, first stable of the series, latest patch, newest release
in the channel, Git tag and revisions) is computed from `releases.json` in
`buildReleaseTimelineFacts`, and is shared by the HTML page and its Markdown
alternate. Facts whose inputs are missing are omitted.

## Provenance and Unknown Data

Published facts should be verified by an authoritative source or mechanically derived from authoritative structured data. Trusted sources are the Flutter SDK archive, Flutter documentation, the Flutter GitHub repository, and official Dart sources where available.

Missing information must remain missing. Do not infer system requirements, platform minimums, breaking changes, release summaries, or compatibility beyond the bundled Flutter-to-Dart mapping. Generated pages should omit unavailable sections rather than print guesses.

## Adding Functionality

The public JSON interface is described by `scripts/api-catalog.js`. The post-build
generator also derives homepage HTTP discovery links from the catalog definitions
and embeds them in the existing negotiation worker. This adds no runtime fetches,
new routes, dependencies, or changes to crawler/deployment workflows. See
[api-discovery.md](api-discovery.md) for relation semantics and HTTP validation.
The same generator publishes an RFC 9727 catalog, OpenAPI specification, and static API
documentation. Shared documentation copy lives in `data/api-docs.json` and is
also consumed by the React page. These are static assets outside the negotiation
worker and do not introduce a second database or API backend. Only the HTML docs
join the sitemap. See [api-discovery.md](api-discovery.md).

For a new page, add the SPA route when interaction is needed and add static generation when the page contains search-critical content. Reuse the existing header, footer, theme tokens, metadata conventions, and canonical URL rules.

For a new release field, establish its authoritative upstream source first, add it without breaking existing JSON consumers, update both frontend and generator normalization if necessary, and add a consistency check.

For a new machine-readable representation, generate it from `releases.json` or shared content files. Do not create another release database. Keep canonical HTML in the sitemap and advertise alternate formats from their corresponding HTML pages where appropriate.

For crawler changes, follow [crawler.md](crawler.md) and run the crawler-specific validation before regenerating the site.

## Crawler Content-Use Policy

`packages/web/public/robots.txt` is copied unchanged into the production build.
The global `User-agent: *` group retains `Allow: /` and the canonical sitemap,
and declares `Content-Signal: ai-train=no, search=yes, ai-input=yes`.
This permits search indexing and AI retrieval/grounding while declining model
training and fine-tuning. It applies equally to public HTML and machine-readable
representations; it does not change release data, update schedules, or routing.

These are usage preferences, not technical enforcement or a guarantee of legal
effect or crawler compliance. See [Content Signals](https://contentsignals.org/).
Do not introduce bot blocking or conflicting Cloudflare-managed robots policies
without separately reviewing the effect on search and agent access. The live
robots response had no injected Cloudflare policy when this was implemented.
`test:site-pages` validates the source/build match, directives, and crawl access.

## Validation Boundaries

Homepage latest-stable platform downloads consume canonical release data in
React, static HTML, and `/index.md`. Missing download URLs are omitted. The
complete release index retains its URL and links to the versions hub for grouped
history and older SDK downloads. No extra dataset or crawler workflow is needed.

### Legal Pages

Privacy Policy and Terms and Conditions use `data/legal.json` as shared content
for React and generated HTML at `/privacy-policy/` and
`/terms-and-conditions/`. Shared and static footers link both pages; both sitemap
generators include their canonical HTML URLs. They are HTML-only static routes,
outside Markdown negotiation. Revision dates are content dates, not build dates.

Review these drafts before publishing. Confirm operator jurisdiction, actual
provider retention settings, and applicable analytics consent requirements.
Adding a privacy notice does not implement consent or establish legal compliance.
Update this content whenever data practices change. No crawler schedule or
workflow changes are needed.

The core checks protect different layers:

- `bun run lint` checks JavaScript and TypeScript quality.
- `bun run typecheck` checks both application sources and Vite/plugin TypeScript
  using explicit project configs, not the empty reference-only root config.
- `bun run build:web` runs those type checks before the production Vite build,
  so deployment and crawler deployment reject application type errors.
- `generate-release-pages.js` checks full static generation.
- `test:site-pages` checks static knowledge pages and metadata.
- `test:api-catalog` checks catalog discovery, contract/data consistency, static
  documentation, and optional real GET/HEAD responses.
- `test:release-consistency` checks that generated representations agree with canonical data.
- `test:flutter-versions` checks the versions hub and release discovery.
- `test:flutter-version-checker` checks compatibility data and static checker output.
- `test:markdown-negotiation` checks format selection, redirects, headers, HEAD,
  validators, direct Markdown, and unchanged machine resources.

See [CONTRIBUTING.md](../CONTRIBUTING.md) for the complete pre-PR workflow.
