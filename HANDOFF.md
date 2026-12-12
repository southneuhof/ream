# Ream with Apostrophe and Astro

This document records the user's decisions and the research context for the implementation agent. It is self-contained and does not require the original conversation.

## Current state and task boundary

The project root is `/Users/gamer/Documents/projects/ream`.

The workspace implements the local foundation in `apps/apostrophe` and `apps/site`. Astro serves the public website, Editor, and Vue Admin Panel. Run it with the commands in [README.md](README.md). The old bootstrap was deleted and its checks remain historical.

The user narrowed the foundation to Loom and Apostrophe integration. The sample Products, Projects, Project Categories, ranked product section, nested tabs, and Cases were removed from the application. The original capability examples below are design references for future projects. The cleanup removes code and routes. Existing local database records and uploaded files remain on disk.

The user requested poteto-mode during architecture and implementation. Its local skill is `/Users/gamer/.agents/skills/poteto-mode/SKILL.md`.

## Implemented local defaults

| Decision | Implementation |
| --- | --- |
| Dependencies | Apostrophe 4.34.1, its Astro integration 1.18.1, Astro 7.4.12, Node adapter 11.1.13, and Astro Vue integration 7.1.6. The lockfile fixes the full dependency graph. pnpm uses its hoisted linker so Apostrophe's generated editor source can resolve its dependencies. |
| Carta packages | The source check compares Loom, Spool, and Utilities to Carta `44c97b6` with the recorded local edits applied. Loom's inline table uses the button icon slots for its add, move, and remove controls. The standalone Loom `1db6342` and Spool `4e45d64` subtree revisions used for the initial implementation precede the trees embedded in that Carta revision. Utilities still matches `193308c`. Review future standalone subtree updates against the pinned Carta source. |
| Carta frontend | Astro builds the management app with `@astrojs/vue`. The panel at `apps/site/src/admin` uses Carta's app shell, layouts, login template, navigation, themes, icons, fonts, and styles. A client-only Vue root uses Pinia, Loom, Vue Tippy, page readiness, and Carta's route query adapter. Login, access, profile actions, and CMS assets use Apostrophe. |
| Interface names | **Admin Panel** is the management app. **Editor** is the visual editing interface on Astro. The frontend source check accounts for the local display labels when checking Carta's pinned templates. |
| Wisp chat | Local development uses patched Wisp 0.4.3. The Admin Panel mounts one Wisp host for administrators when Apostrophe has a CloudflareOS account configured. Its Wisp launcher uses the native button and a Remix Icon sparkle. Apostrophe authenticates the shared account and returns a native Wisp session from a CSRF-protected, non-cacheable endpoint. The browser clears its Wisp session on Ream sign-out. CloudflareOS owns chat history, workspaces, and models. |
| Editorial MCP | Apostrophe hosts 11 tools at `/api/v1/carta/mcp`. Search and read span registered editorial content and media. Three tools create, edit, and archive records across the four HKR piece types. Create and edit take schemas determined by the piece type and save drafts. The remaining tools manage pages, localization, and publication. |
| Persistence | Apostrophe uses its existing database interface for CMS content and user records. The migrated HKR checkout uses PostgreSQL over WireGuard. Fresh checkouts and the disposable verifier default to SQLite. |
| Account identity | Each Carta account is one internal Apostrophe user. Local setup records the initial username and a generated password in `.env` for `carta:bootstrap`. Apostrophe stores credentials in its password safe. Carta's login route verifies credentials with Apostrophe's throttled authentication primitives and creates an Apostrophe Passport session. Stock local login is disabled. |
| Application policy | Carta stores the application role on the internal user and maps it to a CMS role on every authenticated request. The stored native role is `guest`. Carta administrators and publishers map to `editor`, authors to `contributor`, and viewers to `guest`. |
| Local routing | Astro at `localhost:4321` serves the public site and Editor, and serves one Admin Panel shell for `/admin` and nested requests. Vue Router uses `/admin` as its history base. Apostrophe at `localhost:3000` handles CMS requests through the existing Astro integration. `CARTA_SITE_ORIGIN` sets both the Astro origin and Apostrophe's public base URL, including when a shared environment carries an older `APOS_BASE_URL`. Carta and native page writes reserve the `/admin` slug subtree. `/manage` is available to CMS content. |
| Editor entry | **Open Editor** opens the Vue route `/admin/editor`. Its same-origin iframe loads the Astro draft inside the Admin Panel's content pane. The page seeds Apostrophe's edit context when the backend grants edit access. The stock editor owns its advisory lock, media and relationship pickers, and compact toolbar. The Vue route asks the editor to release the lock before removing the iframe and blocks navigation during an active edit or save. |
| Page list | The Loom list renders Apostrophe's hierarchy as an expandable tree in native sibling order. Search keeps visible ancestors and title sorting applies within each level. The visual editor link uses the same eye icon as Loom's detail action. **Create** and the plus icon on a parent row open Loom `DialogForm` on the tree. The dialog shows the generated full URL in a read-only field. Apostrophe computes the path from the title and current parent under its page tree lock. |
| Management defaults | Accounts and Roles use Loom resource lists. Pages shows Open Editor, Edit, Delete, and Add child in that order. Delete uses Loom's confirmation and Apostrophe's archive tree operation. Confirming it removes the page and its descendants from the list and the public site. Home and parked pages are protected. |
| Media | The MinIO branch uses Apostrophe's native media library and Uploadfs S3 storage. Astro streams `/uploads/attachments/` and `/hkr/media/` from MinIO under stable site URLs. The deployed release still uses the earlier filesystem configuration. |
| Contracts | Custom Carta endpoints validate their wire inputs and outputs with `@carta/contracts`. The SDK validates its responses and custom write inputs. Native CMS calls use the endpoint shapes verified in the application. |
| Build | Apostrophe module entry points use ESM JavaScript. The SDK and contracts compile from TypeScript to ESM with declaration files. |
| Content | Standard pages use Apostrophe areas with text and the native image widget. Astro renders both. |
| Site presentation | The baseline uses Apostrophe's stock editor styles and browser defaults for public content. A new page starts with an empty body and keeps its title as metadata. Project-specific navbar, footer, theme, and per-page shell controls are future additions. |
| SEO | Carta page settings can edit the search description. Astro emits the description and canonical URL and marks draft pages for exclusion from indexing. |

The built-in role list is fixed in `apps/apostrophe/lib/policy.js`. Administrators manage accounts and role assignments. Publishers manage pages. Authors edit page content in drafts. Page settings, page management, and publication require publisher or administrator access through the direct CMS endpoints as well as through Carta. Viewers see public published content. The backend applies permissions to commands and record queries. The management interface uses session permissions to decide which controls to show.

The website frontend uses its own resource definitions and compatible locked npm versions. The media library runs in the native Apostrophe editor. Loom uploads use the Apostrophe asset adapter. Carta's optional Sprindle-backed file browser, app-specific display renderers, and dictionary require project configuration if a future screen needs them.

The theme store accepts both the plain-text values saved by early website builds and Carta's JSON-encoded preference. It writes Carta's format after loading. The browser verifier starts with a legacy preference and checks the rendered surface and outline colors before and after a theme change and reload.

## HK Realtindo website

The `hkr-proof-of-concept` branch builds on `004b417`. The existing bare page type still renders the baseline. HK Realtindo pages use the branded Astro layout, responsive navigation, footer, and 38 native widget instances across the seven requested routes. Imported article bodies use the native article show route. The fixture includes original text for 56 articles. The remaining seven source pages supplied no body, and their public listing cards link to the source pages. The seed fills empty versions of known imports independently and preserves authored bodies. Project finders and directories select shared Project records via Apostrophe relationships. The H City product and location widgets use nested arrays for cluster, tab, and travel-time content.

The fixtures come from the public site. `scripts/capture-hkr.mjs --website` reads the published page payload and collects public assets. The leadership directory uses rendered public content because its public page payload omits the profiles. The fixtures serve the seed. Apostrophe owns the page document, section composition, draft, and publication lifecycle after import. HKR's utility stylesheet, typefaces, icons, and theme values are scoped to the HKR layout. Astro owns the public interactions and applies page-level navbar and footer visibility.

The expanded fixture adds 53 pages to the original seven, with 31 substantive English translations. Menu groups required for the native page tree retain their public behavior. The expanded pages reuse the original article records, categories, and links.

Publishers and administrators manage Articles and Article Categories under Editorial, and Projects and Business Categories under Masters. The Articles index is in Pages. Articles uses a cover grid in Loom's `ListView` collection slot. Each card opens the native Apostrophe visual Editor at `/admin/editorial/articles/:id`. The Editor handles article metadata, body, localization, and publication. Draft opens the editable article, and Published shows the published article body. Switching back to Draft restores native editing and Add Content. Draft and Published share the public article layout, including the cover size, text spacing, and sharing links. The embedded Editor hides the site navigation, footer, and floating contact button. The existing Create form opens the Editor after saving the first draft. Saved article and article category links under `/admin/masters/` redirect with query parameters and fragments preserved. Projects and categories publish on save.

Publishers and administrators edit the title and excerpt in place through Apostrophe's string editor. Clicking the category line or cover opens the corresponding Apostrophe picker and saves through the document's draft history. New covers use an image relationship. Older articles display their existing cover URLs until a native image is selected. Chromium verified all four edits in a disposable draft and after publication. The hosted article returned all four controls in its authenticated edit response. An active advisory lock prevented opening a second editing session in Chromium.

Clicking the displayed date opens a calendar input. **Save date** updates the draft's display date using the same localized formatting as the published article. Chromium verified that the old date stays live until **Update** and that both modes share the layout.

The article seed and body backfill import fixture body images as native Apostrophe Image widgets. Editors can replace each image through its pencil button and the media library. The `hkr:migrate-article-images` task converts the old imported image paragraphs in existing drafts, published articles, and saved revisions. Chromium matched the article layout in Draft and Published and verified image replacement before and after publication on the disposable demo. The development database migration converted two current versions of Manajemen Walkthrough and one saved revision. A subsequent dry run reported zero changes. Chromium verified both body images in the hosted Draft, Published, and public views and opened the native image picker. [Migration instructions](README.md#hk-realtindo-website)

Contact, project inquiry, and document request submissions use a validated HKR endpoint in Apostrophe and are saved locally. The annual and quarterly report action opens the local request form with the report title prefilled. Disclosures with a public attachment open the local document preview. The reporting pages link to HKR's official reporting service. The maps, YouTube videos, and Damar virtual tour use their original embedded providers. A missing public attachment and a refused third-party sustainability image remain source limitations.

`pnpm verify:hkr` builds on the foundation checks with HTTP coverage for all imported pages, desktop and mobile captures, locale switching, project filters, nested tabs, leadership profiles, the mortgage calculator, charts, disclosure search and preview, document request and inquiry persistence, article category filtering and pagination, and draft publication through the native page and article Editor. It seeds a disposable database and leaves the working database alone.

## Shared content localization

Apostrophe owns localized page and piece identities, tree positions, copying, and per-locale drafts and publication. Pages uses Loom's language filter for its page hierarchy. Each Articles card represents one article family and opens the selected language in the Editor. A search that only matches a translation shows that version on the card. The native language menu switches existing translations, and the Localize wizard creates new drafts. The Admin Panel URL reflects the active `aposLocale`. Projects and categories use a Loom tree for language variants and create missing drafts with overwrite disabled. Carta's request-scoped `aposLocale` selects the record or relationship choices for individual operations. Operational accounts and submissions keep their existing single-record lifecycle.

The HKR seed associates English counterparts with their Indonesian source through Apostrophe’s native localization methods. The Astro shell and unbranded pages use one set of published, publicly accessible locale URLs for switching, canonical links, and hreflang. HKR's desktop menu stays centered across translated and single-language pages. Piece URLs resolve through the localized index page, and a translated article can have its own slug. The branded presentation uses the native public language metadata. Imported navigation and widget links resolve their original paths against the published variants of each document. They follow a new translated slug after publication. When a menu destination has no published English page, it opens the Indonesian page if available.

The default `en` storage key predates localization and contains Indonesian content. Keeping that key preserves the working database. The locale configuration maps it to Indonesian for presentation and assigns English its own prefix. The editor flow and integration contract are in [the localization guide](README.md#localize-content).

## Product purpose

Build a reusable website development platform under the Carta architecture. It combines a website builder, structured content management, and optional project-specific application features.

The old MJL framework used a Vue control panel and a SvelteKit website backend. The user found visual editing, nested content, reusable masters, and SEO integration difficult. MJL is a requirements reference. This project is a new system, with no requested migration of MJL code or data.

The user chose one Carta installation per website initially. A central installation that manages multiple clients or websites is outside the agreed initial architecture.

## Agreed application structure

Use the Carta workspace packages with `apps/apostrophe` as the backend and `apps/site` as the frontend. The Loom Admin Panel lives in `apps/site/src/admin` and ships in the Astro build.

The intended structure is:

```text
ream/
├── apps/
│   ├── apostrophe/
│   └── site/
├── packages/
│   ├── contracts/
│   ├── sdk/
│   ├── loom/
│   ├── spool/
│   └── utilities/
├── package.json
├── pnpm-workspace.yaml
└── turbo.json
```

Use pnpm workspaces and Turbo in the Carta style. Preserve Carta's established method for consuming or managing its shared packages. The tree does not require copying library source into a new fork.

The user permits `npx create-carta-app apostrophe-cmss` only if the generator helps. The extra `s` in that example is not a request to change the agreed project directory. Bootstrap directly or use the generator selectively. A full Sprindle scaffold is unnecessary if its backend and integration would immediately be replaced.

The earlier proposal to reuse the old Apostrophe bootstrap is obsolete because the user deleted it. A fresh official Apostrophe and Astro starter can supply equivalent integration code.

Carta's existing scripts and SDK explicitly reference the old API package, Hono, and Sprindle. Replacing that integration requires dependency, import, build, and script changes. Renaming the backend directory alone is insufficient.

## Ownership

Carta is the product and application framework we own. Apostrophe is its CMS and backend host. Our custom backend modules run within the Apostrophe application. Sprindle is not part of the agreed target backend.

| Part | Responsibility |
| --- | --- |
| `apps/apostrophe` | CMS configuration, piece and page definitions, widgets, custom application APIs, business logic, and backend authorization. |
| `apps/site` | Astro public and Editor pages, public application interfaces such as report submission and tracking, and the Vue and Loom Admin Panel at `/admin`. |
| `packages/contracts` | Browser-safe request and response schemas for APIs we own, with derived TypeScript types. |
| `packages/sdk` | Project API client using those contracts and verified CMS endpoint definitions. |
| Loom adapter | Conversion between Apostrophe API behavior and Loom conventions in `apps/site/src/admin/framework/apostrophe`. |
| Apostrophe core | CMS persistence behavior, areas, widgets, drafts, publishing, localization, media library, and actual visual editing controls. |

The adapter handles query encoding, record identities, collections, response envelopes, errors, access metadata, and assets. The SDK handles API calls. Keep those responsibilities clear without creating duplicate layers for individual operations.

One Astro frontend serves both experiences. Apostrophe runs as the private CMS backend. The production host and HTTPS configuration remain open.

## Management and visual editing

The user wants a custom Carta management experience with less visual noise. The foundation manages users, roles, and pages in Loom screens.

The actual visual editor remains Apostrophe's editor. Loom does not render or recreate that editor.

The intended flow is:

1. The user opens the page list in the Admin Panel.
2. The user selects **Open Editor**.
3. The Admin Panel opens the Astro-rendered draft inside its content pane with Apostrophe's editing interface active.
4. The user edits using Apostrophe's controls.
5. The user returns to the list through the Editor's Back arrow, the sidebar, or browser Back.

Vue Router keeps the Admin Panel shell mounted while Apostrophe renders the editor in a same-origin iframe. The pane shows a neutral loading indicator until Apostrophe finishes starting or opens a dialog that needs user input. During route transitions, the mounted view controls the pane's padding until it finishes fading out. The frame and panel share the Apostrophe session. Browser Back returns to the previous Pages or Articles list, including its filters.

Reduce unrelated Apostrophe navigation while preserving the controls and dialogs the editor requires. Image selection and relationship selection may still need Apostrophe components. Hiding a menu item does not enforce permissions or remove its API.

## Authentication and permissions

Carta owns the account-management experience and application RBAC policy. The backend enforces those rules on every relevant operation. Loom checks control presentation and do not grant backend access.

Apostrophe still needs an authenticated identity and CMS permissions for its stock visual editor. The proposed bridge maps the application identity to a minimal internal Apostrophe identity per person. This supports CMS attribution, editing locks, and permission checks.

The local foundation implements that bridge using Apostrophe Passport sessions. The local implementation resolves account storage, session handling, role mapping, and initial provisioning as described above. The decision to use a custom account interface does not imply that Apostrophe's internal user and permission modules can be removed.

Earlier source inspection found coarse built-in CMS roles and separate action checks and query filters. Custom application RBAC must map to both permitted actions and visible content. An unrestricted administrator identity for all editors would defeat that goal.

Disabling Apostrophe's local login does not remove its internal identity requirements. A shared administrator API key in the browser is not the authentication bridge.

## API contracts and types

Use HK Shield's API-adapter structure with shared API contracts for custom modules we own.

HK Shield's Loom frontend has its own Zod schemas and derives frontend types from them. Its actions validate outgoing requests and incoming responses. Its Laravel backend maintains separate PHP field definitions. The inspected implementation has no automatic compile-time linkage between those PHP definitions and frontend schemas.

Carta's current Sprindle integration derives a Hono client from backend route contracts and imports backend schemas into frontend code. That provides useful compile-time checks but couples the frontend to backend source structure.

For this project:

- Share explicit API input and output schemas through `packages/contracts`.
- Derive TypeScript types from those schemas. Zod fits the existing Loom applications.
- Validate custom API inputs and outputs against the contracts.
- Keep database tables, server modules, and secrets inside the backend.
- Let Loom consume typed actions through the Apostrophe adapter.
- Keep runtime validation even when frontend and backend share types.

Apostrophe's official open-source OpenAPI generator can generate a TypeScript client for CMS endpoints. Its output needs verification against the actual endpoints used. Source inspection showed that custom routes without a matching schema can receive generic object definitions. Route discovery does not infer arbitrary handler inputs and outputs.

There is no requirement to recreate Sprindle's full Hono RPC mechanism. There is also no requirement to add a Laravel backend because HK Shield supplies the integration reference.

## Backend and persistence

Apostrophe runs on Node.js and Express. Its core and module configuration are JavaScript-first. Custom services and shared contracts can use TypeScript with a compilation setup that supplies the JavaScript module entry points Apostrophe expects.

Research used Apostrophe 4.34.1 in the deleted bootstrap. Treat that version as research context, not a version pin for the new project. Select compatible current versions and verify the installation.

Apostrophe supports MongoDB, SQLite, and PostgreSQL. The HKR implementation uses SQLite for a fresh local setup. The migrated checkout and server proof of concept use the existing `carta_hkr` PostgreSQL database.

## Server deployment

The development tunnel at `cms-ream-dev.southneuhof.tech` serves the MinIO demo release from `.local/ream-dev-article-date.isaFGBiF`. The `70-article-date.conf` overrides select the release in the `ream-dev-cms` and `ream-dev-site` user services. Both services read the existing SQLite and MinIO configuration from `.local/minio-media.NdYRJ1h2/tunnel.env`. The tunnel forwards to Astro on port 15321.

The Vite development setup for this hostname uses the checkout-local `.local/dev-site.mjs` wrapper. Leave Vite's dependency discovery enabled there. Disabling it with a short allowlist served Wisp's transitive CommonJS dependencies directly, which caused the shared Admin Panel to crash when it loaded Wisp after sign-in.

Ream is hosted at `https://cms-ream.southneuhof.tech` on `kknkalongan_muslik`. The deployment directory is `~/app/ream`. Releases come from the pushed Ream source commit. The `current` symlink selects the release. Shared runtime settings and uploads live under `shared`. The service definitions are installed under the SSH account's user systemd manager.

The `ream-cms`, `ream-site`, `ream-mcp-gateway`, and `ream-tunnel` services run Apostrophe, Astro, the editorial MCP gateway, and Cloudflare Tunnel. Apostrophe connects to `carta_hkr` on the server's PostgreSQL loopback listener. The same named tunnel routes the site and the authenticated MCP path. CloudflareOS's connector rejects loopback endpoints under its current network policy, so it uses the site's HTTPS hostname for MCP. The public default MCP path returns 404.

The GitHub Actions deployment runs on the repository-scoped `ream-production` runner installed on the server. The workflow targets `main` and stages an immutable revision before switching the `current` symlink. Shared runtime configuration stays on the server. Failed health checks restore the previous release.

Production builds set `CARTA_WISP_PATCHED=1` to build Wisp 0.4.3 at `733fd80` with the approval mode, reasoning effort, and model picker patches in order. Wisp 0.4.3 carries the launcher and composer animation work.

The analytics rollout used Ream release `analytics-fixed.VRUZRdOx` at source commit `fc5fb13`. The current release is recorded by `readlink ~/app/ream/current`. The public Search Console ownership file and homepage returned HTTP 200 after the analytics rollout. All four user services are enabled at startup. Before the approval mode rollout, Chromium authenticated at the public Admin hostname and opened Wisp, a read-only call through the deployed `REAM_MCP` binding returned a published Indonesian article category from `carta_hkr`, and the management page-tree endpoint rejected anonymous requests with HTTP 401.

The approval and reasoning changes are deployed as Git patches against CloudflareOS `7f20c133` and Wisp `81c14cf` on `kknkalongan_muslik`. The CloudflareOS service override `95-reasoning-production.conf` starts `7f20c13-reasoning-dev.nEaKtaQv` under `~/app/cloudflare-os-releases` with the production Wrangler state. The original CloudflareOS and Wisp checkouts are clean. The preceding release `7f20c13-approval-result.nRJHH0Se` is recorded in `90-approval-mode.conf`. The approval integration tests exercised a Full Access write, a subsequent write pending approval, and a restricted-data write refusal. [CloudflareOS patch](patches/cloudflare-os-approval-mode.patch) and [Wisp patch](patches/wisp-approval-mode.patch)

When deploying a Git archive, write the release commit's short hash to `apps/apostrophe/release-id` before building its assets. Apostrophe uses that file to select the same asset version at build time and startup.

For the editorial release, the [article body backfill task](README.md#hk-realtindo-website) restores eligible draft and published versions independently. Take a database backup before applying it to an existing site.

Custom application entities do not have to be pieces. A normal Apostrophe module can expose custom CRUD endpoints and use custom persistence.

Two supported approaches were identified:

- Use custom collections through Apostrophe's document-oriented database interface.
- Initialize a separate driver or ORM connection inside an Apostrophe module for conventional SQL tables, schemas, and migrations.

Apostrophe's SQL compatibility layer is not a promise of arbitrary relational DDL or full MongoDB API equivalence. Choose the persistence approach before relying on specific query, transaction, or migration behavior.

Custom records do not automatically receive piece features such as drafts, publication, localization, CMS relationship fields, or CMS authorization. The custom module owns the capabilities its records require.

## Content model examples for future projects

The following cases motivated the architecture and are available as design references.

| Case | Intended model |
| --- | --- |
| Reusable products across pages | Product piece type with relationships from content. |
| Reusable projects | A separate project piece type when projects are website content. |
| Project categories | Category piece type referenced by project relationships. |
| Top-ten product section | A backend query with an explicit selection and sort rule, rather than ten separately maintained copies. |
| Tabs with nested subtabs and zero or more images | Nested array fields or structured areas, selected according to authoring needs. |
| Independently managed content reused in several places | Pieces and relationships rather than duplicated embedded definitions. |
| Operational cases and workflows | Custom records and APIs where publishing behavior adds no value. |

The example ranks products by descending rank, then by title and ID. The tabs example uses nested arrays with media relationships. Product and project masters are examples, not fixed global platform entities.

## Assets and SEO

Use Apostrophe's built-in media library for ordinary website images and files. The MinIO branch keeps Apostrophe's attachment IDs, image processing, and archive thumbnails. A scoped read policy hides archived objects by tag. `carta:reconcile-media` reapplies those tags if a storage outage interrupts an archive or restore. The existing Loom adapter uses the same attachment API. FileManager and AssetPicker integration are deferred.

The scoped HKR seed copies only media used by the two homepages, one article, and the company presentation page. Original HKR files are offline fixtures under `apps/site/fixtures/hkr/media`. The runtime serves both uploads and imported HKR files from MinIO. See [the MinIO setup guide](README.md#configure-minio-media) and [the cutover plan](docs/minio-media-plan.md).

Confidential operational uploads need private storage and checked delivery. Do not treat ordinary CMS media URLs as private evidence storage. A project can use the same storage provider with separate private access behavior.

The user plans to integrate their own agentic SEO solution. CMS SEO fields and supported APIs supply the content integration points. The earlier research distinguished standard open-source SEO capabilities from the paid SEO Assistant. The platform does not depend on that paid assistant. Confirm extension compatibility and licensing when choosing versions.

Astro emits title, description, canonical and draft robots metadata. A sitemap, structured data, and the custom SEO agent remain future integrations.

The Admin Panel implementation adds **Search Performance** at `/admin/dashboard/search` and **Acquisition & Conversions** at `/admin/dashboard/acquisition`. Administrators and publishers can read both. Authors can read Search Performance. Each route and its API check the existing role policy. A published page links to its search report, with a return to Editor for users who can edit it. The dashboard headers show a Loom range picker, the Page or Channel filter, and a More filters icon button. Selecting both dates refreshes the report. The Dashboard group sits at the top of the Admin Panel sidebar. The former analytics URLs redirect to the Dashboard routes.

The daily `carta-analytics:import` task stores Search Console and GA4 reports in the site database. The dashboards read those stored reports and surface a diagnostic when an integration needs attention. Acquisition also reads saved HKR contact forms, project inquiries and document requests. Those totals include visitors who decline analytics. A GA4 channel or landing page describes the measured session. Ream records the submission page and requested project separately. Consented email, phone and WhatsApp clicks have their own count. See [README.md](README.md#read-the-analytics-dashboards) for property configuration, the import task and timer installation.

The dashboards, scheduled import and form events are in `main`. The deployment described below runs the earlier page-view integration. The new provider read both live Google APIs for November 15–21 and November 19–25, 2026. Both returned empty daily reports. Comparison of populated daily totals remains open. The hosted GA4 property has no registered `project_id` event dimension. Saved Ream submissions retain their requested project independently.

The deployed source contains consent-based GA4 page views for anonymous published pages and serves the Search Console ownership file for `https://cms-ream.southneuhof.tech/`. The Google Analytics property `565766126` uses web stream `G-0CR2WVWTBK`, with Enhanced Measurement disabled. A consented visit appeared in the GA4 Realtime interface. An isolated test found the original tag initialization sent a duplicate page view with the browser URL, so collection was disabled while the initialization was corrected. The real-tag interception check now observes one page view with a sanitized URL and blocks all collection requests; the versioned corrected script is live and collection was re-enabled. Search Console verified the exact URL-prefix property using the HTML file. Google APIs Explorer returned HTTP 200 for `runRealtimeReport` with `page_view` events and for `searchAnalytics.query` on the exact URL-prefix property with no rows. Search Console was still processing the new property; comparison with populated reports remains pending. A staged server build and forwarded HTTPS request passed. The site configuration now specifies default HTTP and HTTPS ports explicitly so Astro can validate forwarded origins.

For unattended reporting, Google Cloud project `ream-analytics` has the Google Analytics Data API and Search Console API enabled. Service account `ream-analytics-reader@ream-analytics.iam.gserviceaccount.com` has Viewer on GA4 property `565766126` and Restricted access on `https://cms-ream.southneuhof.tech/`. On `kknkalongan_muslik`, its private key is stored outside the repository in `~/app/ream/shared/google/service-account.json` (mode 600, parent directory restricted). The shared `ream.env` supplies `GOOGLE_APPLICATION_CREDENTIALS`, `CARTA_GA4_PROPERTY_ID`, and `CARTA_SEARCH_CONSOLE_PROPERTY`; the `ream-cms` service loads that file at startup. An operational copy of `scripts/verify-google-connections.mjs` resides in the same restricted Google directory. On November 25, 2026, running it as the CMS host user with the service's Node binary and shared environment returned HTTP 200 for both the GA4 Realtime Data API and the exact Search Console URL-prefix Search Analytics query, independently of APIs Explorer. The CMS service was restarted and active, and the public site returned HTTP 200.

## Hiring and anonymous reporting examples

MJL's inspected hiring feature was simple. It included job and category data, job-linked forms, submissions, and a read flag. Advanced recruitment stages, interviews, and scheduling were not established requirements. Apostrophe can host custom hiring code without a separate Sprindle server.

The WBS example is an anonymous reporting workflow with these capabilities:

- An anonymous visitor submits a report and receives a tracking reference.
- The visitor returns to a custom tracking interface.
- The visitor adds documents after submission.
- An administrator requests additional documents.
- The system records status changes and the relevant interaction history.

The proposed model includes reports, document requests, private evidence, reporter-visible messages, internal notes, and events. These can be operational records with custom APIs rather than pieces.

Anonymous means the reporter needs no account. Access must still be limited to that report. An unguessable tracking credential can provide that access. A short sequential reference needs a separate secret or equivalent report-scoped access mechanism.

Tracking responses expose the reporter's status, messages, and requests. Internal staff notes stay separate. Evidence uploads and downloads require access checks for the owning report.

These are custom application capabilities that Apostrophe can host. They are not a stock reporting product supplied by its piece APIs or form builder. Neither a WBS implementation nor its detailed security design exists in this project yet.

## Open decisions

- Production hosting, HTTPS, and session and database configuration for Astro and the private Apostrophe backend.
- Production activation of MinIO for the intended published pages and private evidence storage for any operational project that needs it.
- OpenAPI generation once the native CMS endpoint set grows enough to need it. The current SDK uses a small set of parsed native responses and explicit schemas for custom routes.
- Sitemaps, structured data, and the custom SEO agent.
- Project-specific role policy, content types, and workflows.

## Original implementation sequence

These were the implementation gates defined in the original handoff. Items 5 and 6 describe the removed sample modules. Current runtime results are recorded below.

1. Establish the Carta workspace with `apps/web`, `apps/apostrophe`, and `apps/site`. Verify development and production builds for the fresh Apostrophe and Astro integration.
2. Connect one Loom resource through the Apostrophe adapter. Verify list queries, detail loading, writes, validation errors, and record identities against real HTTP responses.
3. Implement the application identity and editor bridge. Verify navigation from Loom to the Astro page, editing, persistence, return navigation, and access denial for a restricted user.
4. Verify the full content lifecycle. Save a draft, reload it, publish it with the appropriate permission, and observe the public Astro page.
5. Prove a reusable piece relationship, a query-driven section, and the required nested content shape with representative data.
6. Prove one small custom entity outside the piece model through the same Loom action boundary. Expand into hiring or WBS only when that project scope is requested.

Runtime proof must distinguish frontend presentation from backend enforcement. A successful build does not prove the visual editor works. A hidden button does not prove a forbidden API request is rejected.

## Runtime verification

The local workspace passed `pnpm type-check` and `pnpm build` on Node.js 26.9.0. `pnpm verify` exercises the built applications against a fresh SQLite and media directory. Its HTTP and Chromium checks cover:

- Carta startup and failure screens, animated sign-in, return to a requested authenticated URL, a corresponding Apostrophe identity, password-protected sessions, CSRF rejection, and effective role changes on existing sessions.
- Carta’s desktop rail and breadcrumbs, keyboard navigation search, profile theme and sign-out controls, and mobile menu focus and role filtering.
- Loaded date-picker and tooltip styles, the Geist font, a Loom table filter persisting across reload, and an Apostrophe upload round-tripping through Loom's asset adapter.
- Account creation and editing through Loom's default actions, with the edit form loading after a direct reload. Roles can be searched from its standard list.
- Top-level and child page creation dialogs with a read-only generated URL and focus restoration, an expandable page tree with path-aware search and nested page settings, and an author opening, editing, and reloading a draft on Astro. A competing session receives a lock conflict. The author returns to Carta, and a separate publisher publishes and returns to a tree that shows the published state. The verifier creates and opens a published child at `/test/test`.
- Open Editor from Pages and Articles, the compact toolbar inside the same Admin Panel shell, blocked navigation during unsaved widget edits, browser Back with advisory lock release, and image selection through the native media library.
- Viewers denied draft access, page writes, and account administration. Authors are also denied native page settings changes, deletion, draft sharing, and publication.
- The removed sample navigation is absent and the sample API endpoints return 404.
- Anonymous rendering, including an unstyled empty page, authored content, and canonical and description metadata after publication.

The proof script is [scripts/verify.mjs](scripts/verify.mjs). Local results are in `.local/verification.log`, and server logs and screenshots are under `.local/verify-*`. The decision trail is in `.local/decisions.tsv`.

The source check in [scripts/verify-carta-frontend.mjs](scripts/verify-carta-frontend.mjs) runs at build and verification time. It checks the source fingerprint, entry styles, and required stylesheet packages without needing a separate Carta checkout. In a disposable copy, it rejected a removed spinner rule, a missing font, an omitted tooltip stylesheet import, and an undeclared date-picker dependency. `pnpm verify:loom` passed 455 unit tests and 58 Chromium tests. Its standalone rich-text fixture emits a TinyMCE evaluation-mode warning.

The Vite build reports a size warning for the generated Loom rich-text chunk. These foundation checks used the local filesystem for media.

### MinIO media cutover

The scoped verifier passed against built Astro and Apostrophe, disposable SQLite, and disposable MinIO. Chromium uploaded and reopened a PNG and PDF through real Loom components and checked viewer denial. The native Editor placed and cropped an uploaded image and published it for anonymous rendering. The verifier checked archive thumbnails, restore at the original URL, permanent removal, MinIO restart, and tag reconciliation after an injected policy failure. Editorial MCP resolved the media to the same bytes.

The HKR seed imported 62 objects with matching checksums on repeat. Chromium exercised landing images, hero video posters and seeking, article media and revision restore, and bilingual PDF preview and download. The built demo served these paths with neither legacy media directory present. The MinIO service account on the existing development server also passed scope, archive, and restore checks. The production cutover has yet to run.

Both application builds passed directly. In this checkout, the full workspace build and type check stop at the existing `aria-hidden` typing errors in Loom's `TableInput.vue`. The same errors reproduced against the previous release.

### Astro-hosted Admin Panel

A read-only audit found no `/manage` or `/admin` URLs in the working PostgreSQL database or the local SQLite snapshot. `pnpm type-check`, `pnpm build`, `pnpm verify`, and `pnpm verify:hkr` passed. The browser suites ran with Astro and Apostrophe as the only servers. They opened the panel through Astro, signed in from a deep link, reloaded an edit form, and used the native Editor and media picker. They published `/manage` and confirmed that both Carta and native page writes reject reserved `/admin` slugs. A separate `pnpm dev` smoke check reached the Admin Panel and the CMS session endpoint on Astro's origin.

The login logo and background use explicit SVG URL imports in Vue. Browser checks decoded both images on the running dev server and from a production build. The login verifier now checks that both images decode.

### Wisp chat

The local checkout uses `https://cfos.southneuhof.tech/` and the capstone's shared CloudflareOS account. Apostrophe reads the credentials from the ignored `.env`. Administrators share the account's native workspaces and conversation history.

Wisp 0.4.0 renders reasoning, tool activity, action approvals, draft review, response errors, and assistant downloads in the Admin Panel. It uses native CloudflareOS operations for approvals and draft decisions. Connection setup and file reviews that require the native interface link to the same CloudflareOS conversation.

The approval mode patch adds **Ask for Approval** and **Full Access** to the Vue composer. Approval mode and Model share a Reka dropdown component. Full Access preapproves the next turn's actions on connected resources and records the initiating user in the action history. The composer returns to Ask for Approval after sending. CloudflareOS still enforces restricted-data rules and requires users to configure new connections and select the destination account for new resources. Earlier pending actions keep their original approval mode and position in the queue. Wisp's type checks and unit tests passed with the patch. Desktop and mobile Chromium checks verified the shared picker styles, keyboard navigation, and the reset after sending.

After deployment, Chromium loaded the production Ream assets and used a browser-only Ream session fixture. It sent Full Access over the real CloudflareOS WebSocket, received a model reply, and verified that the composer returned to Ask for Approval. The local Ream credentials were rejected by the production login, so the browser check did not cover production Ream authentication.

The approval result patch keeps the model waiting for an automatically approved MCP write to finish. CloudflareOS then tells the model the action was approved automatically and directs it to check the MCP result. The integration regression failed on the prior release and passed after the patch. The deployed Wisp composer, using a browser-only Ream session fixture, sent Full Access to Muse Spark 1.3 Contributor through the live Ream editorial connector. The model retrieved the result and confirmed the new draft without asking for approval. A separate MCP read verified that it was unpublished. The verification draft was archived, and the original Nature draft was verified to still exist.

The local source preview on port `4321` places Approval mode next to the attachment button and Model next to Send. Each approval option has an icon and a short explanation. The preview also summarizes connector inspection, formats MCP approval arguments as fields, and omits the private path from the displayed connector URL. The registry build still uses 0.4.0.

`pnpm dev` prepares Wisp at `733fd80` with the approval mode, reasoning effort, and model picker patches in that order. It installs Wisp's locked dependencies and reuses the checkout under `.local/wisp-patched` until the pinned revision or a patch changes. Astro uses its Vue compiler for Wisp components and applies Wisp's stylesheet pipeline to Wisp CSS. For editing Wisp directly, `pnpm dev:wisp` selects the separate `.local/wisp` worktree on branch `ream-wisp-dev`. `CARTA_WISP_SOURCE` can select another checkout. The production workflow builds the same pinned source and patches.

The local Wisp model picker opens to reasoning effort when the selected model supports it. The effort label and model name form one button that shows the model list inside the same popover. Back returns to effort, and models without reasoning controls open directly to the list. In Vue and React, **Use default** clears the per-turn override and leaves the slider without a selected stop. The slider shows only supported effort levels, and its thumb and fill follow the pointer between stops. Clicking the track or releasing a drag commits the nearest effort level, even if the slider loses pointer capture before release. Keyboard input continues to move by level, and the release animation respects reduced motion. [Wisp model picker patch](patches/wisp-model-picker.patch)

The reasoning effort patches layer after the corresponding approval mode patch on CloudflareOS `7f20c133` and Wisp `81c14cf`. CloudflareOS advertises the reasoning controls supported by the model and provider route. The native Workshop uses Kumo in the composer and reuses the Gateway reasoning-level field in Add/Edit Model. Wisp uses its own menu and slider primitives in both Vue and React. The composer offers supported effort levels or On and Off for models with boolean thinking. With Default selected, Wisp omits the per-turn reasoning override and CloudflareOS uses the configured route’s normal behavior. Auto Router and models without verified controls use Default.

Set the supported levels for a custom direct connection in **Providers → Add/Edit Model → Advanced settings**. A native Ollama endpoint can report its controls through **Detect reasoning controls**. For the Muse Spark 1.3 Contributor proxy, declare Minimal, Low, Medium, High, and Extra high. The settings determine the available choices. The composer sends the selected override with the turn and CloudflareOS carries it across an approval wait or server restart. [CloudflareOS reasoning patch](patches/cloudflare-os-reasoning-effort.patch) and [Wisp reasoning patch](patches/wisp-reasoning-effort.patch)

CloudflareOS verification ran in a separate checkout on `kknkalongan_muslik`. The development and Ream build services set `MemoryMax=1500M`, `MemorySwapMax=128M`, and a two-CPU quota. Provider request, configuration, approval, restart, model form, and Chromium picker tests passed. Both TypeScript checks, the RPC validator build, and the production frontend build passed. Wisp used desktop and mobile browser fixtures for both composers. After deployment, Chromium signed in to CloudflareOS and verified the live slider. Chromium opened the production Ream composer with a browser-only Ream sign-in fixture, sent Low over the live CloudflareOS WebSocket, and received a live Muse Spark reply.

The server has copies of the patch series and clean-base application checkouts at `~/app/ream/shared/reasoning-effort/stage.JLipdJH3`. The isolated preview and its fixture were stopped before production was switched. Production CloudflareOS uses its existing service and storage. Muse Spark 1.3 Contributor advertises Minimal, Low, Medium, High, and Extra high.

Chromium tested the 0.4.0 registry build with a disposable SQLite database. It signed in through the live CloudflareOS instance, loaded a model, rendered an existing conversation, kept the launcher across Admin Panel routes, and checked clearance above mobile navigation. The endpoint denied anonymous and publisher requests. Ream sign-out and a signed-out reload cleared the native session in the tab. The browser bundle check confirmed that it omitted the shared password. Wisp's protocol and browser tests cover approvals and draft review with fixtures. Live generation remains unverified.

### Editorial MCP

The MCP module shares native Apostrophe validation and permissions with the Admin Panel. Draft mutations check the expected revision while holding the native write lock and respect the Editor's advisory lock. Ream runs tools as a configured Carta account and checks its current role on every request. The connection can require a bearer token or signed OAuth access token. The opt-in proof-of-concept mode accepts requests without caller credentials, following the capstone's direct connector setup. Use a disposable database when exposing its write tools.

`pnpm verify:mcp` calls all 11 tools over Streamable HTTP against a disposable SQLite database. `pnpm verify --mcp-anonymous --hkr` runs the same MCP checks without caller credentials and seeds HKR content. The verifier checks each of the four piece types through the shared create, edit, and archive tools, plus account permissions, draft and published state, attribution, media relationships, localization, page tree changes, and rendered output. A local HTTPS OAuth probe checked resource discovery, signed access tokens, and rejection of expired tokens and tokens for another account or audience. The [connection guide](README.md#connect-the-editorial-mcp-server) describes the demo and OAuth setup.

The temporary **Ream MCP Demo** CloudflareOS workspace grants all 11 named tools. Its Quick Tunnel forwards only the MCP route into a separately seeded SQLite instance. Open the demo Admin Panel at `http://localhost:5321/admin` to inspect its drafts. The working Admin Panel at port `4321` reads the working database. Demo sign-in details are in the ignored `.local/wisp-mcp-demo/demo-sign-in.txt`. The live model found the published Cemara promotion and created an unpublished article category after approval. The installed Wisp client found the workspace and reopened the verified read conversation. That demo write was approved in the native CloudflareOS workspace. Demo process state and proof are under `.local/wisp-mcp-demo`. The tunnel depends on the local process staying up.

**Ream MCP Demo** now uses the protected MCP route at `cms-ream.southneuhof.tech`. The earlier Mac-hosted `ream-mcp` tunnel, its dedicated DNS record, and its local gateway and listener were retired after verifying the live binding and checking for pending approvals tied to the old tunnel. The earlier configuration and proof are in the ignored `.local/wisp-mcp-demo/permanent` directory.

Previous approvals can reference earlier endpoints. The configured locale key `en` is Bahasa Indonesia in this deployment. Deployment verification only read content and existing action history.

### PostgreSQL migration

The HKR development checkout moved to the dedicated `carta_hkr` database on PostgreSQL 18.6. The `carta_hkr` login owns the database and uses SCRAM authentication. The server's `carta-postgres-wg.socket` and `carta-postgres-wg.service` units accept connections at `10.8.69.69:5432` from `10.8.69.70` on the WireGuard interface and relay to the existing loopback listener. The checkout uses the WireGuard address directly. The shared PostgreSQL cluster continued running during setup. [systemd socket proxy](https://www.freedesktop.org/software/systemd/man/latest/systemd-socket-proxyd.html)

Apostrophe's dump and restore tools copied the SQLite snapshot to PostgreSQL. The cutover used a new snapshot after stopping the development stack. Exporting PostgreSQL back out matched all 970 documents across 13 collections by ID and canonical SHA-256, including 588 CMS documents and 310 version records. All 30 logical index definitions matched. [Apostrophe's database migration guide](https://apostrophecms.com/docs/guide/using-sqlite-and-postgres.html)

The rehearsal passed Chromium sign-in, draft creation, native Editor publication, anonymous Astro rendering after publication, and return to the Admin Panel. After switching the running app, four existing public routes rendered across both languages, the management API returned HTTP 401 to an anonymous request, and Chromium passed sign-in and the Editor round trip on the migrated homepage. PostgreSQL reported active app connections to `carta_hkr`. Connections to the separate `carta_hkr_verify` rehearsal database are disabled.

The original SQLite database remains under `apps/apostrophe/data`. The restricted directory `.local/postgres-migration` contains the cutover snapshot `final.sqlite`, the comparison log `final-compare.log`, and the pre-cutover `sqlite.env`. To return to that pre-cutover state, stop the local stack before restoring `sqlite.env` as `.env`. Preserve any subsequent PostgreSQL writes before reverting. Apostrophe media files are stored alongside the checkout and were outside the database transfer.

## Source projects and research references

The handoff is the authority for the agreed target design. Reference repositories explain existing implementation patterns. Read their applicable instructions before using their code.

| Source | Useful material |
| --- | --- |
| `/Users/gamer/Documents/projects/carta` | Standard workspace, Loom management app, package management, existing Hono SDK coupling. |
| `/Users/gamer/Documents/projects/hk-shield-ads/produksi/website` | API adapter, operation schemas, request and response parsing, Loom resource composition. |
| `/Users/gamer/Documents/projects/hk-shield-ads/produksi/backend` | Separate Laravel contracts and field metadata. Reference only, not a target runtime dependency. |
| `/Users/gamer/Documents/projects/mjl-landing` | Legacy capability examples. No migration requested. |

Specific source locations inspected during the discussion include:

- Carta `packages/loom/src/adapters/projectAdapters.ts`.
- Carta `packages/sdk/src/client.ts`.
- Carta `apps/web/src/framework/hono/actions.ts`.
- HK Shield `produksi/website/src/framework/data/actions.ts`.
- HK Shield `produksi/website/src/framework/laravel/envelopes.ts`.
- HK Shield `produksi/website/src/resources/sop-categories.ts`.
- HK Shield `produksi/backend/app/Models/Uom.php`.

Official references used during the research are:

- [Apostrophe module configuration and custom APIs](https://apostrophecms.com/docs/reference/module-api/module-overview.html).
- [Direct database access and custom database connections](https://apostrophecms.com/docs/guide/database-access.html).
- [Apostrophe Express module](https://apostrophecms.com/docs/reference/modules/express.html).
- [OpenAPI generator](https://apostrophecms.com/extensions/openapi-generator).
- [OpenAPI generator request and response implementation](https://github.com/apostrophecms/apostrophe/blob/main/packages/openapi-generator/lib/spec-merger.js).
- [Uploadfs storage configuration](https://apostrophecms.com/docs/reference/modules/uploadfs.html).

Recheck current dependency behavior during implementation. Source-level feasibility findings in this document are not a substitute for proof against the new application.

## Widget organization and type migration

Custom widgets live under `apps/apostrophe/modules/widgets`, discovered through Apostrophe's `nestedModuleSubdirs` and the local `modules.js`. Each widget owns its schema and Astro entry point; components shared by several widgets live in `widgets/shared`, with common site presentation helpers under `apps/site/src/hkr`. Astro maps widget types directly to their entry points. Widget types no longer carry the `hkr-` prefix; page and piece types retain it. The seed and page allowlist use the new widget types.

Existing databases require an explicit one-time content migration before serving the renamed modules. Stop all application writers and take a database backup first. From `apps/apostrophe`, run `node --env-file-if-exists=../../.env app.js hkr:migrate-widget-types` to report changes, then run the same command with `--apply`. It walks areas in every current document, including locales and draft/published variants, and rewrites unpacked history through Apostrophe's version API. The migration is idempotent and defaults to a dry run. Restart the applications only after applying it. A copied SQLite cutover snapshot reported 182 documents, 91 versions and 1,242 widgets, matched on apply, and reported zero on a second apply. The working PostgreSQL database was backed up under `.local/widget-type-migration/` before cutover. The migration updated 182 current documents and 92 saved revisions, renaming 1,254 widget instances. A final dry run found zero legacy types. After restart, the live Pages and Masters APIs, both public homepages, and native editing of the Indonesian homepage draft passed.
