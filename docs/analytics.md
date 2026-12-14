# Analytics

## Minilytics

### Server-side crawler reporting

The generated Pages handler reports crawler GET/HEAD requests in the background
to Minilytics `/api/v1/bots`. Set the **production Pages secret**
`MINILYTICS_API_KEY` to the Flutter Releases site's API key from Minilytics
Settings & install → Bot analytics. Add it to your local `.env` (see
`.env.template`), and an ignored `.dev.vars` for local Pages runtime. Set it as a
production Pages secret and redeploy. The previous `MINILYTICS_SITE_API_KEY` is
accepted as a fallback so existing deployments keep reporting. Never put this key
in a Vite variable or generated assets. The secret persists across normal and
crawler deployments.

Reporting runs only on `flutterreleases.com` and its subdomains, uses
user-agent claims rather than verified identities, strips query strings, and
sends no IPs or cookies. It times out after three seconds, never retries, and
does not delay or fail the page response. Missing configuration disables it.
The handler covers existing negotiated pages plus direct Markdown, release JSON,
feeds, robots, LLM files, API docs, changelog, legal pages and the complete index.
Images and scripts stay static.
Each incoming GET or HEAD counts separately, including redirects. Requests blocked
by Cloudflare or outside the handler's routes are not counted, so counts differ
from Cloudflare analytics. Historical traffic is not imported.

Run `node scripts/validate-bot-reporting.js` and the Markdown negotiation checks.
Test the generated handler with `wrangler pages dev`; preview/localhost requests
must not report to production. Verify new live crawler requests in Minilytics.

### Checkout and user identity

This repository has no signup/login, pricing plans, or Dodo, Stripe, Polar or
Razorpay checkout creation. It only links to Buy Me a Coffee; `support_click`
measures that outbound click, not a completed payment. No attribution metadata,
return URL, user identity or signup-completion event can be added to a nonexistent
flow. The supplied Minilytics site currency is INR; do not infer revenue from
support clicks. Future checkout integrations must merge `ml_vid` and `ml_sid`
into provider metadata and preserve provider IDs on the return page.

The global TypeScript declaration is in
`packages/web/src/web/types/minilytics.d.ts`. Future browser calls must use optional
chaining, for example `window.minilytics?.('identify', { user_id, email, name })`.
No manual pageviews are required.

### Browser tracking

Minilytics runs alongside GA4, not as a replacement. The single source script tag
is in `packages/web/index.html`, between `flutterreleases-minilytics` markers:

```html
<script defer data-website-id="1d3z5p6r4c0h6x1r" src="https://minilytics.flutterreleases.workers.dev/js/script.js"></script>
```

The full generator copies this block into every generated HTML head exactly
once, including release pages, the complete index, tools, blog, FAQ, legal and
404 pages. This works without a GA4 measurement ID. JSON, Markdown, XML, and LLM
files do not execute analytics. SPA navigation is handled by the vendor script;
do not add manual pageviews. No CSP is currently configured in this repository;
if one is added, permit the Minilytics origin in script-src and connect-src.

Declarative `data-ml-goal` attributes track `download_sdk` on homepage/table and
generated release downloads, `open_compatibility_checker` on entry links, and
`support_click` on the existing Buy Me a Coffee links. These are clicks, not
completed downloads, completed checks, or paid support transactions. Existing
GA4 handlers remain independent; do not sum counts from the two services.

Minilytics is used only for visitor analytics: visits, landing pages, navigation,
referral sources and goal clicks. It does not identify account users or integrate
with payments. No custom Minilytics JavaScript calls or browser API types are
needed for the script and declarative goals.

Use the dashboard's referrer/source breakdown to investigate search, AI
assistants, Reddit and other social referrals. Classification depends on the
Minilytics service and the referrer or campaign information the browser provides;
missing referrers can appear as direct/unknown visits. Do not infer a source
when that evidence is missing. Use non-sensitive utm_source, utm_medium and
utm_campaign parameters on links you distribute when more reliable campaign
identification is needed. Do not put visitor identities in campaign parameters.

Verify a deployed browser visit sends a POST to
`https://minilytics.flutterreleases.workers.dev/api/event` returning 202 and appears
in the dashboard. Click a goal and check its event. The script ignores localhost;
local browser tests should intercept the script with a stub rather than sending
test visits to production. A temporary data-allow-localhost attribute must never
ship. `test:analytics` checks every HTML file for exactly one correct tag and
ensures machine-readable resources remain free of injected scripts. Dashboard
delivery and cookie/subdomain behavior still require live verification.

The Privacy Policy discloses Minilytics and its first-party cookies. Self-hosting
does not by itself remove consent obligations; this integration adds no consent
management and does not establish compliance.

FlutterReleases uses Google Analytics 4 because it has a free dashboard for
traffic sources, pages, search terms, downloads, outbound links, and custom
events. The GA script is injected by
`packages/web/vite/plugins/google-analytics-plugin.ts` only when a measurement
ID is configured.

UI code should add analytics through
`packages/web/src/web/lib/analytics.ts` so tracking failures cannot affect page
rendering, filtering, downloads, or navigation.

## Production Configuration

Create a free GA4 property and web data stream for `flutterreleases.com`, then
set this environment variable in GitHub Actions and Cloudflare Pages:

```sh
VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX
```

If the variable is missing, the site still builds and runs without analytics.

The build marks the injected GA4 bootstrap so the static generator can reuse it
on every generated HTML page. Static links outside the React root have delegated
release, download, release-note, and navigation tracking. React controls keep
their existing event handlers, avoiding duplicate click events.

Keep Enhanced Measurement page loads and browser-history page changes enabled.
These provide page views; the checker and homepage query deep links do not send
additional virtual page views. A query-selected release remains a homepage visit
with a `release_deep_link_viewed` event.

After building and generating the static site, run `bun run test:analytics`.
Both production deployment paths also run
`node scripts/validate-analytics.js --require-enabled` and the bot-reporting
checks after generation and before upload. This requires exactly one GA4 loader
with the same measurement ID on every HTML page, and one Minilytics script.
It prevents publishing a build with GA4 missing or inconsistent while retaining
local builds without GA4. The crawler's discovery, data commits and schedule
are unchanged; the additional check applies only to its deployment stage.
Use `node scripts/validate-analytics.js --require-enabled` for a build with a measurement ID
to check all HTML files and static click behavior. Builds without an ID should
contain no GA4 bootstrap. Use a test ID for local checks rather than sending
test traffic into the production property.

## Event Taxonomy

Homepage latest-stable downloads use `download_click` with
`location=homepage_latest_stable`; the older-version link uses `navigation_click`
with the same location. Static HTML retains its existing delegated tracking.

| Event | Purpose |
|---|---|
| `navigation_click` | Header, footer, hero, and internal page navigation |
| `outbound_click` | GitHub, X/contact, donate, and other external destinations |
| `hero_latest_click` | Latest stable/beta pills on the homepage |
| `versions_hub_latest_click` | Latest stable/beta/dev cards on `/flutter-versions/` |
| `versions_hub_release_click` | Release links from version-history tables |
| `release_page_click` | Links from the homepage release table to `/release/<version>/` |
| `release_expanded` / `release_collapsed` | Row expansion intent in the homepage table |
| `release_notes_click` | Full notes, framework, engine, and footer release-note links |
| `download_click` | SDK download clicks by version, channel, platform, and location |
| `filter_changed` | Channel filter usage |
| `release_search` | Debounced search usage and result count |
| `search_cleared` | Search reset intent |
| `release_deep_link_viewed` | SPA deep links such as `/?v=3.44.9#release` |
| `official_archive_click` | Fallback clicks to Flutter's official SDK archive |
| `theme_toggle` | Dark/light preference changes |
| `version_checker_viewed` | Visits to `/tools/flutter-version-checker/` |
| `version_checker_mode_changed` | Switches between Flutter → Dart and Dart → Flutter modes |
| `version_checker_channel_filter` | Channel filter usage in the checker |
| `version_checker_flutter_lookup` | Successful Flutter version selection and bundled Dart result |
| `version_checker_dart_lookup` | Successful Dart version lookup and matching Flutter result counts |
| `checker_compatibility_check` | User-initiated Flutter/Dart checks and compatible/incompatible outcomes |
| `checker_lookup_unmatched` | Unmatched Flutter/Dart input, with flags but no arbitrary input text |
| `checker_release_click` | Release-detail navigation from checker results |

Checker lookup events wait 700 ms after edits and do not count auto-filled defaults
as completed lookups. The compatibility event replaces the old overlength name,
which the event wrapper previously truncated; update any GA4 explorations using
that old name. Historical results cannot be corrected retroactively.

For the Flutter & Dart Version Compatibility Checker, register useful GA4 custom
dimensions/metrics for `mode`, `flutter_version`, `dart_version`,
`bundled_dart_version`, `channel`, `release_type`, `compatible`,
`result_count`, `stable_count`, `beta_count`, `prerelease_count`, and
`matching_flutter_count`.

Do not send secrets, email addresses, tokens, or raw stack traces in analytics
properties. Search text is sent only for version-like or known channel/type
queries and is capped to 80 characters. Other searches retain length and result
count only. Unmatched checker input is not sent as raw text.

## Funnel Definitions

- Release journey: homepage `page_view`, release-page `page_view`, then
  `download_click` or `release_notes_click`.
- Checker journey: checker `page_view`, `version_checker_flutter_lookup` or
  `version_checker_dart_lookup` or `checker_compatibility_check`, then
  `checker_release_click`, and optionally a release download/notes click.
- Blog journey: article `page_view`, navigation to a checker or release page,
  then a user-initiated lookup or release download/notes click.

Use open funnels when visitors may land directly on a release or checker.
Inspect page_location and event parameters in GA4 DebugView after deployment.
Register categorical fields as event-scoped custom dimensions and numeric
counts as custom metrics. Do not add automatic and custom download event counts
together: they can represent the same action. A download click does not prove a
binary finished downloading.

## Rules For Future Analytics Changes

- Reuse `trackEvent` and `trackView`; do not call `window.gtag` directly from UI components.
- Keep events tied to product intent: navigation, search, filters, downloads,
  release notes, theme, and deep links.
- Use stable property names: `version`, `flutter_version`, `dart_version`,
  `channel`, `platform`, `location`, `label`, `href`, and `result_count`.
- Keep crawler and release data as the source of truth. Analytics should observe
  behavior, not create or modify release facts.
- Verify `bun run typecheck`, `bun run lint`, and `bun run build:web` after UI
  analytics changes.
