# Carta website

## Run locally

1. Install Node.js 22.23.4 or later and pnpm 12.5.1.
2. Run `pnpm install --frozen-lockfile`.
3. Run `pnpm setup:local`. The command generates `.env` and provisions the initial administrator.
4. Run `pnpm dev` and wait for all three servers to report their listening addresses.
5. Open the [Admin Panel](http://localhost:5173/pages). Enter `admin@carta.test` in the Email field with the value of `CARTA_BOOTSTRAP_PASSWORD` in `.env`.
6. Select the **Open Editor** eye icon next to **Home**, or create a draft page first. Edit and publish from Apostrophe's controls. Select the **Back to Admin Panel** arrow in the Editor toolbar to return to the page tree.

Select **Create** for a top-level page or the **+** icon on a parent row for a child page. Both forms open in a dialog on the page tree. Enter a title to see the generated read-only URL.

Use `localhost` in both frontends so the browser shares the session cookie between ports. [Astro](http://localhost:4321) serves the public site and proxies its editor requests to [Apostrophe](http://localhost:3000). Vite proxies Carta's API requests to Apostrophe.

The initial account command can be rerun. It creates a missing account and keeps an existing account's password. Fresh checkouts use SQLite under `apps/apostrophe/data` by default. Local media lives under `apps/apostrophe/public/uploads`.

## PostgreSQL over WireGuard

The migrated HKR checkout uses the `carta_hkr` database on `kknkalongan`. With WireGuard connected, run `pnpm dev` as usual. Apostrophe reads `APOS_DB_URI=postgres://carta_hkr@10.8.69.69:5432/carta_hkr` and a private `PGPASSWORD` from the checkout's `.env`. The server currently allows database connections from the workstation's WireGuard address, `10.8.69.70`. The connection follows Apostrophe's PostgreSQL adapter configuration. [Apostrophe's database setup guide](https://apostrophecms.com/docs/guide/using-sqlite-and-postgres.html)

The original SQLite database and pre-cutover environment are available locally. See the [migration record](HANDOFF.md#postgresql-migration) before rolling back a checkout that has received PostgreSQL writes.

## HK Realtindo website

After local setup, run `pnpm seed:hkr` and start `pnpm dev`. Open [Beranda](http://localhost:4321/beranda), or use **Open Editor** in the Admin Panel page tree. The seed supplies 60 Indonesian pages, 31 English translations under `/en`, and the article, project, and category records from the original proof of concept. Rerunning it adds missing records and preserves existing drafts and published content.

Manage Projects, Business Categories, Articles, and Article Categories under **Masters** in the Admin Panel. Project and category changes publish on save. Article metadata saves to the draft and **Open Editor** opens the article body for editing and publication. The Editor offers the HKR sections and in-context media and relationship pickers.

The Pages tree uses Loom's delete confirmation. Confirming Delete archives the selected page and its descendants and removes their public routes. Home is protected. The HKR page settings can hide the navigation and footer independently. Contact, project, and document requests are stored in Apostrophe. The public reporting pages link to HKR's official reporting service.

Run `pnpm build` followed by `pnpm verify:hkr` with the development servers stopped. The verifier seeds a disposable database and exercises the public pages and Editor. Use `node scripts/capture-hkr-references.mjs --website` to refresh the live desktop and mobile comparison images under `.local/hkr/full/reference`.

## Localize content

HK Realtindo serves Bahasa Indonesia at the root and English under `/en`. In **Pages**, **Content language** selects the page tree you are working in. In **Masters**, expand a piece to see its locale versions and their publication status. The default locale anchors the group when available. A piece that exists only in another locale stays visible under its existing title. **Create** starts in the default locale. **Detail** opens the selected version in a dialog, and **Open Editor** opens its visual editor when available.

1. To translate an existing page or article, open its source version in the **Editor** and choose **More Options → Localize…**. Publishers and administrators can start translations. For a nested page, localize the parent first.
2. Select the target language. Include related documents when you need images, projects, or categories available in that language. Choose **only new** related documents to preserve existing translations. Running Localize again on the primary document can replace its target draft.
3. Open the target language in the Editor or select it in Carta. Change the title, URL, search description, and body as needed. Authors can edit an existing draft’s body. Publish the target when it is ready.
4. In Masters, use **Create draft** on a missing language row to copy the source piece. Use **Edit** on an existing version. For an article with related content to copy, use the Editor's **Localize…** wizard. Standalone projects and categories publish from their form, while articles publish from the Editor.

Visitors can switch between published versions of the same document even if their URLs differ. The visitor control appears when a public counterpart exists. [Apostrophe’s editorial guide](https://apostrophecms.com/docs/guide/localization/dynamic.html)

For integrations, `client.locales()` returns the configured storage keys, labels, and URL prefixes. Pass the selected `aposLocale` to content reads and writes. A Carta record ID identifies a family of translations. The native document’s language and draft/published mode identify the version. Use a record’s returned `urlPath` to open it. In the [Apostrophe locale configuration](apps/apostrophe/modules/@apostrophecms/i18n/index.js), HKR retains its historical storage key `en` for Indonesian records and `en-US` for English. `intlMapping` supplies the public language tags `id` and `en`. New sites can choose matching keys and language tags before importing content.

## Verify a local build

Run the checks from the workspace root. Stop the three development servers before running the browser verification.

```sh
pnpm type-check
pnpm build
pnpm exec playwright install chromium
pnpm verify
```

The verifier starts the built applications and provisions a disposable SQLite database and media directory. It writes server logs and browser captures under `.local/verify-*`.

## Verify the Carta frontend

`pnpm build` and `pnpm verify` both check the imported Carta source against the pinned revision. The check covers the Loom, Spool, and Utilities trees, shared templates, stylesheets and their package declarations, fonts, icons, and startup HTML. `pnpm verify:frontend` runs that check by itself from a Git checkout. `pnpm verify:loom` runs Loom's unit and Chromium suites with the workspace's Vue compiler.

The complete Carta stylesheet lives at `apps/web/src/assets/main.css`. Website management styles live in `apps/web/src/styles/management.css`. When updating Carta, bring over the affected files and runtime dependencies together. Refresh the source lock with `node scripts/verify-carta-frontend.mjs --refresh ../carta <revision>`, then run the build and both browser suites.

See [HANDOFF.md](HANDOFF.md) for the package provenance, project-owned integrations, role policy, and remaining production decisions.
