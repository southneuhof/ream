# Ream

## Run locally

1. Install Node.js 22.23.4 or later and pnpm 12.5.1.
2. Run `pnpm install --frozen-lockfile`.
3. Run `pnpm setup:local --env-only` to generate `.env`. Configure MinIO as described below, then run `pnpm setup:local` to provision the initial administrator.
4. Run `pnpm dev` and wait for Astro and Apostrophe to report their listening addresses.
5. Open the [Admin Panel](http://localhost:4321/admin). Enter `CARTA_BOOTSTRAP_USERNAME` from `.env` in the Email/Username field and use `CARTA_BOOTSTRAP_PASSWORD` as the password. The generated username is `admin`, which can also sign in as `admin@carta.test`.
6. Select the **Open Editor** eye icon next to **Home**, or create a draft page first. Edit and publish from Apostrophe's toolbar inside the Admin Panel. Select the toolbar's **Back to Admin Panel** arrow to return to the page tree.

Select **Create** for a top-level page or the **+** icon on a parent row for a child page. Both forms open in a dialog on the page tree. Enter a title to see the generated read-only URL.

[Astro](http://localhost:4321) serves the public site, Editor, and Vue Admin Panel on one origin. Astro handles direct requests to `/admin` and its subpaths, and Vue Router handles navigation inside the panel. `/admin` is reserved for the panel. The Apostrophe integration forwards CMS API and Editor bundle requests to the [Apostrophe backend](http://localhost:3000). Astro streams media from MinIO.

`carta:bootstrap` reads the username and initial password from `.env`. It creates a missing account and keeps an existing account's password. Older `.env` files without a username default to `admin`. Fresh checkouts use SQLite under `apps/apostrophe/data` by default.

## Configure MinIO media

Create a Ream bucket or reserve a Ream namespace in an existing bucket. Set `CARTA_MEDIA_ENDPOINT` to the S3 API origin and fill in `CARTA_MEDIA_BUCKET` and `CARTA_MEDIA_PREFIX`. The default region is `us-east-1`.

Run the following from the repository root to generate policies for the configured namespace.

```sh
node --env-file=.env scripts/minio-media-policy.mjs read > ream-media-read.json
node --env-file=.env scripts/minio-media-policy.mjs write > ream-media-write.json
```

Apply the read policy to a dedicated bucket. For a shared bucket, merge its two statements with the existing bucket policy and check for any broader grants. The read policy scopes object access to the media prefixes and denies access to archived attachments. Create a MinIO service account limited to the write policy and put its credentials in `CARTA_MEDIA_ACCESS_KEY` and `CARTA_MEDIA_SECRET_KEY`. Keep the MinIO API reachable from the Ream processes. Browsers use Ream's own media URLs. [MinIO access policies](https://docs.min.io/aistor/administration/iam/access/)

Apostrophe manages uploads, image derivatives, archive, and restore. If a storage outage interrupted an archive or restore, pause media edits and run the following from the repository root. The task reapplies tags using Apostrophe's current attachment records.

```sh
cd apps/apostrophe
node --env-file=../../.env app.js carta:reconcile-media
```

## Enable Wisp chat

Set `CLOUDFLARE_OS_URL` to the HTTPS origin of your CloudflareOS instance. Set `CLOUDFLARE_OS_USERNAME` and `CLOUDFLARE_OS_PASSWORD` to the shared account in the server's `.env`, then restart Apostrophe. The instance must accept WebSocket connections from the Admin Panel's browser origin.

Sign in to the Admin Panel as an administrator and select **Wisp**. Wisp signs in through Apostrophe and shows the workspaces and conversations available to the shared CloudflareOS account. Signing out of Ream clears Wisp's session in that tab.

`pnpm dev` fetches the pinned Wisp source on the first run. It applies the [approval mode](patches/wisp-approval-mode.patch), [reasoning effort](patches/wisp-reasoning-effort.patch), and [model picker](patches/wisp-model-picker.patch) patches in order, then installs Wisp's locked dependencies under `.local/wisp-patched`. Later starts reuse that checkout.

### Develop Wisp in Ream

Create a Wisp worktree from a sibling Wisp checkout if `.local/wisp` does not exist yet. Run these commands from the Ream root.

```sh
git -C ../wisp worktree add -b ream-wisp-dev "$PWD/.local/wisp" origin/main
pnpm --dir .local/wisp install --frozen-lockfile
```

Start Ream with `CARTA_WISP_SOURCE=.local/wisp pnpm dev` to use that editable worktree. `pnpm dev:wisp` is a shortcut for this command. Vite serves the local core, Vue bindings, and Vue UI, and hot-reloads Vue templates and styles. If Apostrophe is already running, start just the frontend with `pnpm --filter @carta/site dev`. Set `CARTA_WISP_SOURCE` to an absolute checkout path to use another worktree.

Commit Wisp changes on `ream-wisp-dev`. The worktree shares Wisp's Git repository, so you can open a PR from that branch or fast-forward Wisp's `main` locally with `git -C ../wisp merge --ff-only ream-wisp-dev` when `main` is checked out there. Run `pnpm release:prepare` from Wisp to check the release packages, then follow its version and tag workflow to publish. The production workflow sets `CARTA_WISP_PATCHED=1` and builds the pinned source with all three patches. [Publishing Wisp](https://github.com/southneuhof/wisp/blob/main/docs/publishing.md)

## Deploy Ream

The [deployment workflow](.github/workflows/deploy.yml) runs on pushes to `main` and supports manual runs from `main`. It uses the repository-scoped `ream-production` runner on `kknkalongan_muslik`, managed by the [runner service](ops/systemd/ream-deploy-runner.service).

The [deployment script](ops/deploy.sh) builds the revision in a new release directory, switches `~/app/ream/current`, and verifies the live Admin Panel and editor asset. A failed check restores the previous release. Add the MinIO variables to `~/app/ream/shared/ream.env` before deploying the bucket-backed release. Verify that the bucket contains the intended pages' media and any existing Apostrophe attachments, including their derivatives and archive state. The runtime uses the existing `carta_hkr` database. The production tunnel serves [cms-ream.southneuhof.tech](https://cms-ream.southneuhof.tech).

The Vue UI dependency pins the Wisp 0.4.3 GitHub release tarball because npm's tarball URL returned HTTP 404 after publication. Its integrity matches the npm release metadata.

## Connect the editorial MCP server

Ream serves 11 tools over Streamable HTTP at `/api/v1/carta/mcp`. They search and read content and media, manage pieces and pages, create translations, and publish reviewed drafts.

`ream_create_piece_draft`, `ream_edit_piece_draft`, and `ream_archive_piece` work across articles, article categories, projects, and business categories. Create and edit take `piece.type` and that type's `piece.fields`. Archive takes the document ID. Changes to existing content take the revision returned by `ream_get_content` in draft mode. Publish, move, and archive can change the public site.

### Proof of concept without caller credentials

Run `pnpm build` and `pnpm verify --mcp-anonymous --hkr` to test all 11 tools with a disposable seeded database. The verifier starts and stops its own servers. Use free local ports for the verifier.

For a Wisp demo, run Ream with a disposable database and create a dedicated Publisher in the Admin Panel. Set `CARTA_MCP_USERNAME` to that account and `CARTA_MCP_ALLOW_ANONYMOUS=true` in the demo server's environment. Set `CARTA_MCP_PUBLIC_URL` to the HTTPS URL CloudflareOS can reach, ending in `/api/v1/carta/mcp`. After restarting Apostrophe, connect that URL in the CloudflareOS workspace you use in Wisp. This mode gives anyone who can reach the endpoint the configured account's tool access. [CloudflareOS direct connector](https://github.com/cloudflare/cloudflare-os/blob/main/packages/gatekeeper-mcp/README.md#how-the-connect-flow-works)

### Connect with OAuth

1. Create a dedicated Publisher in the Admin Panel. Set its username as `CARTA_MCP_USERNAME` in Apostrophe's environment. Ream checks this account's current permissions on each request and records it in version history.
2. Set `CARTA_MCP_PUBLIC_URL` to the HTTPS URL ending in `/api/v1/carta/mcp`. Forward that route and `/.well-known/oauth-protected-resource/api/v1/carta/mcp` to Apostrophe.
3. For the CloudflareOS direct MCP connector, set `CARTA_MCP_OAUTH_ISSUER`, `CARTA_MCP_OAUTH_JWKS_URL`, and `CARTA_MCP_OAUTH_SUBJECT`. The authorization server needs OAuth discovery, dynamic client registration, and authorization code with PKCE and resource indicators. It must issue a signed JWT access token with the MCP URL as its audience and the configured subject as its `sub` claim. [CloudflareOS connector flow](https://github.com/cloudflare/cloudflare-os/tree/main/packages/gatekeeper-mcp#how-the-connect-flow-works)
4. Connect the MCP URL in a dedicated Ream CloudflareOS workspace. Grant the tools that workspace needs. Approve writes in CloudflareOS.

For a local MCP client, set `CARTA_MCP_USERNAME` and a random `CARTA_MCP_TOKEN` of at least 32 characters. Send it as an `Authorization: Bearer` header to `http://localhost:3000/api/v1/carta/mcp`. Choose one authorization mode and restart Apostrophe after configuring it.

Run `pnpm build` and `pnpm verify:mcp` to call all 11 tools against a disposable database. The [HKR evaluation prompts](scripts/evaluations/ream-editorial.xml) target the content installed by `pnpm seed:hkr`.

## PostgreSQL over WireGuard

The migrated HKR checkout uses the `carta_hkr` database on `kknkalongan`. With WireGuard connected, run `pnpm dev` as usual. Apostrophe reads `APOS_DB_URI=postgres://carta_hkr@10.8.69.69:5432/carta_hkr` and a private `PGPASSWORD` from the checkout's `.env`. The server currently allows database connections from the workstation's WireGuard address, `10.8.69.70`. The connection follows Apostrophe's PostgreSQL adapter configuration. [Apostrophe's database setup guide](https://apostrophecms.com/docs/guide/using-sqlite-and-postgres.html)

The original SQLite database and pre-cutover environment are available locally. See the [migration record](HANDOFF.md#postgresql-migration) before rolling back a checkout that has received PostgreSQL writes.

## HK Realtindo website

On a fresh demo database and MinIO namespace, run `pnpm seed:hkr:media` and start `pnpm dev`. The scoped seed loads the Indonesian and English homepages, one article, and the company presentation page. It imports the referenced files from the repository's offline HKR fixture into MinIO. Rerunning it checks the stored checksums and copies missing files. Open [Beranda](http://localhost:4321/beranda), or use **Open Editor** in the Admin Panel page tree.

Use `pnpm seed:hkr` on a fresh fixture environment to load the original proof of concept. This seed supplies 60 Indonesian pages, 31 English translations under `/en`, and the associated records and fixture media. Rerunning it adds missing records and preserves existing drafts and published content.

Manage **Articles** and **Article Categories** under **Editorial**. Manage **Projects** and **Business Categories** under **Masters**. The Articles index is in **Pages**. Project and category changes publish on save. Select an article card to open the visual Editor. Use **Draft** in the Editor to edit the article and **Published** to read the live version. Change languages and publish from the Editor toolbar.

In **Draft**, click the title or excerpt to edit the text. Click the date, categories, or cover image to open its picker. Click a body image, then its pencil button, to replace it. To add a body image, choose **Add Content**, then **Image**. Click **Update** to publish your changes.

The Pages tree uses Loom's delete confirmation. Confirming Delete archives the selected page and its descendants and removes their public routes. Home is protected. The HKR page settings can hide the navigation and footer independently. Contact, project, and document requests are stored in Apostrophe. The public reporting pages link to HKR's official reporting service.

Run `node scripts/capture-hkr.mjs --article-bodies` to refresh the original article bodies in the fixture. The seed fills missing imported bodies in each version and preserves existing article copy.

For an existing site, run `node app.js hkr:backfill-article-bodies` from `apps/apostrophe` with the CMS environment loaded. It counts empty versions of known imports with a captured body. Pass `--apply` to restore those versions without reseeding the site.

To make existing imported body images editable, run `node app.js hkr:migrate-article-images` from `apps/apostrophe` with the CMS environment loaded. It reports changes to drafts, published articles, and saved revisions. Stop CMS writers and back up the database before running it with `--apply`. The task reads the original image files from `apps/site/fixtures/hkr/media` or the directory in `CARTA_HKR_MEDIA_SOURCE`.

Install the `minio` server executable locally, then run `pnpm build` and `pnpm verify:media` on free local ports. If you set `CARTA_SITE_ORIGIN` and `CARTA_CMS_ORIGIN` for the verifier, use the same values when building Astro. The verifier starts disposable MinIO and SQLite instances. It checks native Editor and Loom uploads, archive repair, public media, and editorial MCP on the scoped demo.

Use `pnpm verify:hkr` for the full HKR fixture suite. Use `node scripts/capture-hkr-references.mjs --website` to refresh the live desktop and mobile comparison images under `.local/hkr/full/reference`.

## Localize content

HK Realtindo serves Bahasa Indonesia at the root and English under `/en`. In **Pages**, **Content language** selects the page tree you are working in. Open an article to switch between its language versions in the Editor. Project and category lists group language versions in expandable rows. The default locale anchors each group when available, and a record that exists only in another locale stays visible under its existing title.

1. To translate an existing page or article, open its source version in the **Editor** and choose **More Options → Localize…**. Publishers and administrators can start translations. For a nested page, localize the parent first.
2. Select the target language. Include related documents when you need images, projects, or categories available in that language. Choose **only new** related documents to preserve existing translations. Running Localize again on the primary document can replace its target draft.
3. Open the target language in the Editor or select it in Carta. Change the title, URL, search description, and body as needed. Authors can edit an existing draft’s body. Publish the target when it is ready.
4. For projects and categories, use **Create draft** on a missing language row to copy the source piece. Use **Edit** on an existing version. Those records publish from their form.

Visitors can switch between published versions of the same document even if their URLs differ. The visitor control appears when a public counterpart exists. [Apostrophe’s editorial guide](https://apostrophecms.com/docs/guide/localization/dynamic.html)

For integrations, `client.locales()` returns the configured storage keys, labels, and URL prefixes. Pass the selected `aposLocale` to content reads and writes. A Carta record ID identifies a family of translations. The native document’s language and draft/published mode identify the version. Use a record’s returned `urlPath` to open it. In the [Apostrophe locale configuration](apps/apostrophe/modules/@apostrophecms/i18n/index.js), HKR retains its historical storage key `en` for Indonesian records and `en-US` for English. `intlMapping` supplies the public language tags `id` and `en`. New sites can choose matching keys and language tags before importing content.

## Configure public analytics

Set `CARTA_ANALYTICS_ORIGIN` to the exact public HTTPS origin, without a trailing slash, and `CARTA_GA4_MEASUREMENT_ID` to the web stream's measurement ID in the Astro runtime environment. Disable Enhanced Measurement in the Google Analytics web stream. Ream sends one page view after a visitor allows analytics. It omits query strings and referrers from that event. Visitors can change their choice through **Analytics preferences**.

The prompt and tag appear only on anonymous published pages at the configured origin. They are disabled for local traffic, errors, editing sessions, and preview requests. With consent, HKR also sends one completion for each saved contact form, project inquiry, or document request, and records email, phone, and WhatsApp link clicks separately. Saved submission totals come from Apostrophe and include visitors who decline analytics. Run `node scripts/verify-analytics.mjs` to check eligibility and the browser consent flow with a simulated Google tag. Set `CARTA_GA4_MEASUREMENT_ID` and run `node scripts/verify-analytics-google.mjs` to check the real Google tag. That check blocks collection requests before they leave the browser.

## Read the analytics dashboards

Open **Dashboard → Search Performance** to compare search clicks, impressions, click-through rate, and average position across periods. Select a page to see its disclosed queries. In **Pages**, **View analytics** opens the report for that published page and language.

Open **Dashboard → Acquisition & Conversions** to compare GA4 sessions and observed outcomes by session channel and landing page. Saved submissions use the form submission page and requested project when known. A visitor can land on a promotion and submit a form on a property page. The channel filter applies to GA4. The saved totals cover all channels.

Administrators and publishers can read both dashboards. Authors can read Search Performance. The viewer role has no analytics permission. Change role defaults in `apps/apostrophe/lib/policy.js`. The CMS enforces the same permissions on the reporting endpoints.

The CMS needs `CARTA_GA4_PROPERTY_ID`, `CARTA_SEARCH_CONSOLE_PROPERTY`, and `GOOGLE_APPLICATION_CREDENTIALS` for report imports. The last setting is the server-side path to the service account credential. The account needs **Viewer** on the GA4 property and **Restricted** on the Search Console property. Set `CARTA_GA4_REPORT_ORIGIN` when reporting on a different site. `CARTA_ANALYTICS_SUBMISSIONS_TIMEZONE` defaults to `Asia/Jakarta` for HKR. Configure a numeric `CARTA_GA4_STREAM_ID` when using a property shared by multiple web streams. If the property has a registered event-scoped custom dimension for `project_id`, set `CARTA_GA4_PROJECT_DIMENSION=customEvent:project_id` to import that breakdown.

Run the connection check and first import from the workspace root with the CMS environment loaded.

```sh
cd apps/apostrophe
node app.js carta-analytics:check
node app.js carta-analytics:import
```

The import fills missing days and revisits recent dates. To refresh a range for one source, pass `--source=ga4` or `--source=search` with `--start-date=YYYY-MM-DD --end-date=YYYY-MM-DD`. Dashboard requests read the database. Each report shows the source status and dates available after an import.

The [systemd user timer](ops/systemd/ream-analytics.timer) and [service](ops/systemd/ream-analytics.service) use the hosted release at `~/app/ream/current` and its shared `ream.env`. At deployment, install both files under `~/.config/systemd/user/`, run `systemctl --user daemon-reload`, then `systemctl --user enable --now ream-analytics.timer`. Use `systemctl --user start ream-analytics.service` for an immediate import and `journalctl --user -u ream-analytics.service` to inspect the result.

## Verify a local build

Run the checks from the workspace root. Stop both development servers before running the browser verification.

```sh
export CARTA_CMS_ORIGIN=http://localhost:3000
export CARTA_SITE_ORIGIN=http://localhost:4321
pnpm type-check
pnpm build
pnpm exec playwright install chromium
pnpm verify --hkr
```

The verifier starts the built applications and provisions a disposable SQLite database and media directory. It writes server logs and browser captures under `.local/verify-*`.

## Verify the Carta frontend

`pnpm build` and `pnpm verify` both check the imported Carta source against the pinned revision. The check covers the Loom, Spool, and Utilities trees, the startup styles, theme store, public layout, login background, shared navigation templates, route query adapter, stylesheets and their package declarations, and fonts. Ream owns the Astro shell, authentication, branding, and Editor integration. `pnpm verify:frontend` runs that check by itself from a Git checkout. `pnpm verify:loom` runs Loom's unit and Chromium suites with the workspace's Vue compiler.

The Admin Panel uses Tailwind 4 and Loom M3. Its stylesheet at `apps/site/src/admin/assets/main.css` adjusts the Carta source paths for the Astro workspace. When updating Carta, bring over the affected files and runtime dependencies together. Refresh the source lock with `node scripts/verify-carta-frontend.mjs --refresh ../carta <revision>`, then run the build and both browser suites.

See [HANDOFF.md](HANDOFF.md) for the package provenance, project-owned integrations, role policy, and remaining production decisions.
