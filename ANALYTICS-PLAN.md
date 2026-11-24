# Ship analytics in Ream

Ship two Admin Panel dashboards with separate URLs and sidebar links. Search Performance helps editors and IT identify pages to improve. Acquisition & Conversions helps product teams see which channels and landing pages lead to inquiries. Both Google integrations ship with Ream. Each installation uses the site owner's properties. The role policy controls access and site code defines outcomes.

## Implementation status

The feature branch combines the four planned slices below into one review. Both dashboards use the site's normal role policy. The reporting tasks, daily timer definition and public form events are implemented. [HANDOFF.md](HANDOFF.md#assets-and-seo) records the release currently deployed and the Google properties used for verification.

SQLite and PostgreSQL fixtures exercise populated data, retries and source outages. The new provider successfully queried the hosted properties, which returned empty daily reports. Populated comparisons against the Google interfaces and an actual received completion in a designated GA4 stream remain open. The consented form verification uses the real Google tag with collection intercepted. Deployment includes installing the timer and running the initial import.

## Original delivery order

| Proposed PR | Start from | Main files or directories |
| --- | --- | --- |
| 1. Google connections and report permissions | Current main | Apostrophe application config, a new analytics module, `apps/apostrophe/lib/policy.js`, `packages/contracts/src`, installation settings and README |
| 2. Public GA4 measurement | Current main, independent of PR 1 | Astro public route, form widget, HKR inquiry module, HKR form schemas and browser verification |
| 3. Search Performance | PR 1 | Analytics module, scheduled task and deployment scripts, contracts, SDK, Admin Panel router, navigation, Pages view and new search dashboard |
| 4. Acquisition & Conversions | PRs 1–3 | Analytics module and scheduled task, contracts, SDK, Admin Panel router, navigation, both dashboards and verification scripts |

Land in numbered order. Start with live API reads from a property the team controls or already has permission to use. Enable collection separately when a Ream site has its own destination. Build and verify the two dashboards separately. Review the public form interaction in PR 2 and the screens in PRs 3 and 4 before merge.

## Planned slice 1. Connect the properties and enforce RBAC

- Configure the numeric GA4 property ID and exact Search Console property identifier for reports. Configure the browser measurement ID and collection origin separately in PR 2. Give a server-side identity read access to both properties. Keep credentials in deployment secrets.
- Extend the existing permission schema and role map with read access for each dashboard. Set the role matrix in site policy during implementation. Guard report routes with the same permission the Admin Panel reads from the session.
- Add an Apostrophe task that checks each connection independently. Distinguish missing configuration, denied access, an empty result, and a successful read.
- Verify the role matrix and connection states with fixtures. With authorized test properties, read a known date range from both APIs. Call a protected route directly as an allowed role, a denied role, and anonymously.
- Record the current outbound Google request count during Admin Panel sign-in. Repeat with connections configured. Fail if sign-in adds any Google request.

## Planned slice 2. Measure published pages and saved submissions

- In the shared public Astro route, enable measurement for the configured production origin and published content according to the site's consent settings. Exclude Admin, Editor, previews, errors, and local traffic. Check for duplicate page views and automatic form events when configuring the GA4 stream.
- Define outcomes in site code. Start with contact, project inquiry, and document request. Count successful submissions from stored records. Record contact-link clicks separately. Send only approved event fields, such as form type and a public project identifier. Check automatically collected URLs and parameters for personal information too.
- Preserve the existing spam-trap response. Choose the GA4 completion trigger at the persistence boundary. Verify exactly one observed completion for one saved submission in a consented session, including repeat handling of its success response. Keep the form usable if Google is unavailable.
- Exercise a published page, a draft, an invalid form, the spam trap, a contact link, and a valid inquiry in the disposable HKR verifier. Compare stored records to observed browser requests. Verify a consented completion in a designated GA4 test stream and verify the site's denied-consent behavior.
- Measure synchronous external requests in the existing form-save path before the change. Repeat with the Google endpoint unreachable. Fail if a single Google request must finish for the form to return its receipt.

## Planned slice 3. Ship Search Performance

- Run a daily Apostrophe import through the deployment scheduler. Store aggregate rows in the site's database. Backfill available history, refresh recent dates, and replace each successful date slice on retry. Keep the last successful report when Google is unavailable.
- Import site totals, page totals, and disclosed queries at their own levels of detail. Preserve each source date. Compute period click-through rate from clicks and impressions and weight average position by impressions at the same aggregation level. [Google Search Console reporting guidance](https://developers.google.com/webmaster-tools/v1/how-tos/all-your-data)
- Resolve canonical URLs to published Apostrophe document identities and locales. Preserve dated URL mappings across slug changes and retain unmatched URLs. Use the configured language metadata for display.
- Serve the dashboard at the proposed path `/admin/analytics/search`. Show period comparisons, pages gaining or losing clicks, impressions, click-through rate, position, and query detail. Show the last available date and connection state. Add **View analytics** to Pages. Offer **Open Editor** when the viewer has edit permission.
- Verify separate totals and query rows, a repeated import, a failed refresh, a published slug change, and Indonesian and English variants. Open a page from the dashboard and verify the Editor destination. Compare totals for a settled date range with the same property, search type, and filters in Search Console.
- Record outbound Google requests on an ordinary Admin page on main. Trace a dashboard open and filter change against imported data. Fail if either interaction issues a live Google request.

## Planned slice 4. Ship Acquisition & Conversions

- Import GA4 sessions by session channel and landing page. Fetch observed completion counts separately by event name and supported dimensions. Check field compatibility on the test property, including a registered custom dimension if the site uses a public project identifier. Preserve missing attribution. [GA4 reporting dimensions and metrics](https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema)
- Read all-channel submission totals from the existing saved records, including older records. Keep the project requested, the submission page, and the session landing page distinct. Apply a channel filter only to metrics that have channel data. Label each source's date range and reporting timezone.
- Serve the dashboard at the proposed path `/admin/analytics/acquisition`. Show received submissions by form type, GA4-observed completions by channel and landing page, and contact clicks separately. Carry compatible page, language, and date filters across dashboard links. Check permission before displaying a cross-dashboard link.
- In the verifier, start at a promotion page and submit a project inquiry on another page. Check that the product dashboard can report the promotion as the landing page and the property as the requested project. Repeat with tracking blocked. The saved total should rise while the observed count can remain unchanged.
- Verify daily reimports, missing connections, direct-route access, and reports with zero events. Compare the same settled dates and session dimensions in the GA4 property. Check both dashboards on desktop and mobile. Record a successful run on local SQLite and the supported PostgreSQL path before release.
- Capture the outbound Google request count on main for an ordinary Admin page. Fail if opening or filtering a cached acquisition report adds any Google request. Inspect the submissions query with representative records and fail if a date-bounded lookup scans the entire collection after indexing.

## First live connection

For same-night testing without a third-party grant, use a small public test page under team control. Connect a dedicated standard GA4 property and web stream. Trigger a named event in the browser and read its count with the GA4 Data API’s `runRealtimeReport`. Verify the exact public URL prefix in Search Console and call `searchAnalytics.query`. A successful empty response verifies access. Record comparison of populated search reports as pending until Google reports organic impressions. A new property's GA4 daily acquisition report can also lag behind Realtime. [GA4 Realtime API](https://developers.google.com/analytics/devguides/reporting/data/v1/realtime-basics) and [Search Console verification](https://support.google.com/webmasters/answer/9008080).

For validation against existing traffic, use the following steps.

1. Choose a site whose owner authorizes development access and whose Google properties already show traffic. Record its numeric GA4 property ID and exact Search Console identifier, such as `sc-domain:example.com` or `https://www.example.com/`.
2. In a Ream Google Cloud project, enable the Google Analytics Data API and Google Search Console API. Create a dedicated service account. Send its email address to the site's property administrators.
3. In GA4 **Admin → Property access management**, grant the service account **Viewer** on the selected property. In Search Console **Settings → Users and permissions**, grant it **Restricted** on the selected property. Use the analytics and webmasters read-only OAuth scopes in the backend.
4. For keyless local access, enable the IAM Service Account Credentials API and grant the developer Service Account Token Creator on this service account. Use short-lived impersonated credentials. Keep browser collection disabled for the borrowed property.
5. Query a settled seven-day period. Use Search Analytics to read Google web search clicks and impressions. Use GA4 runReport to read sessions by session channel. Match each result to its own Google report with the same property, date range, and filters. If GA4 covers several sites, select the agreed web stream or hostname. Use the events the property already collects for the conversion breakdown.
6. Keep this source identified as the external site. Show external URLs as such and keep unrelated local submissions out of its dashboard. Test Ream-generated completion events later against a separate test stream. Use fixtures for repeatable error and edge cases.

Setup references include [GA4 API access](https://developers.google.com/analytics/devguides/reporting/data/v1/quickstart), [Search Console permissions](https://support.google.com/webmasters/answer/7687615), and [service account impersonation](https://cloud.google.com/docs/authentication/use-service-account-impersonation).
