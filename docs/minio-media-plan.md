# Move Ream media to MinIO

Move Ream-managed media to MinIO in one runtime cutover. Apostrophe owns attachment metadata, permissions, image processing, and the media library. The Admin Panel's existing Loom adapter uses the Apostrophe attachment API. Astro serves stable, same-origin media URLs for public pages, the Editor, and the Admin Panel. Use a small HKR demo to prove the integration.

## What the audit found

| Surface | Current path | Cutover check |
| --- | --- | --- |
| Apostrophe Editor and media library | The native attachment API and the image and file pieces use Uploadfs. Apostrophe generates originals, sizes, crops, and archive thumbnails. | Upload, pick, crop, publish, archive, restore, and remove. Exercise the last-reference rule and saved versions. |
| Astro native widgets and HKR landing pages | The native image widget derives URLs from Apostrophe. HKR widgets also read imported URL fields and HTML. | Decode responsive images on a published page. Check hero video seeking and posters, CSS backgrounds, galleries, article covers and bodies, and project cards. |
| Public document links | HKR disclosures open a locale-specific preview page and link to downloads. The preview accepts same-origin `/hkr/media/` and `/uploads/` URLs. Apostrophe can also expose file-piece pretty URLs. | Open and download a local disclosure in both languages. Check PDF content type and byte ranges on the direct media URL. Exercise any enabled native file URL. |
| Loom | The Admin Panel installs the Apostrophe asset adapter. Loom file and image inputs and previews consume `AssetValue`. `AssetPicker` is a Vue component that uses the FileManager provider. | Upload and reopen an image and PDF through rendered Loom components. Exercise the existing adapter, including failed and forbidden operations. FileManager provider and picker integration are deferred. |
| Editorial MCP | The tools search and read native image and file pieces. They validate editorial media references. | Search and read a media piece after the switch. Place it in draft content and verify the published bytes. |
| Deploys, seeds, and verification | Releases link `public/uploads` to shared storage. HKR capture scripts write media into Astro's public tree. The verifier uses disposable local uploads. | Build, seed, and run the browser suites with disposable MinIO storage. Check that a production release serves media with both old runtime directories absent. |

The read-only production audit found zero attachment records, zero image or file pieces, and an empty shared uploads directory. The 791 imported HKR files and historical references are useful as fixture sources. Import only the files needed by the selected demo pages. Exercise a saved revision with an in-scope image as part of the demo.

Releases continue to serve compiled Editor and Admin Panel code, logos and flags bundled with the application, fonts, styles, favicons, and the Search Console verification file. CloudflareOS owns Wisp chat attachments. Maps, YouTube, virtual tours, and external document links keep their current providers. Current HKR inquiry and document-request forms store submission records. The handoff reserves access-checked storage for future confidential uploads.

## Storage and delivery

- Use one MinIO bucket namespace per environment. A Ream-only bucket is easiest to operate. An existing bucket is suitable when its policies and Ream's prefix can be scoped independently.
- Map `/uploads/attachments/<path>` to `ream/<environment>/attachments/<path>` and `/hkr/media/<path>` to `ream/<environment>/hkr/media/<path>`. Keep Apostrophe attachment IDs and the original filenames, including derivatives. Keep browser paths stable across the cutover.
- Configure path-style S3 addressing, the MinIO API endpoint, and the browser URL base in Ream's Uploadfs setup. Validate config at startup. Give the CMS scoped write and lifecycle credentials. Route browser GET and HEAD requests through fixed same-origin paths with read access to only those media prefixes. Preserve ranges, conditionals, content type, and content disposition. Serve errors explicitly when MinIO is unavailable.
- Use MinIO policy and an archive tag to govern public reads. Keep Uploadfs for transfers and replace its two ACL-based archive operations at the project module boundary. Keep the native archive thumbnail available. Require revalidation for CMS attachments so an earlier response cannot bypass archiving.
- Keep imported HKR URL fields and rich text valid through the existing paths. Store new reusable images and files through the native library. Editors can use a library URL in HKR fields that currently accept URLs. Treat a conversion of those fields to native pickers as a separate editorial change.

A throwaway probe used the pinned Uploadfs 1.28.2 and the installed MinIO binary in an isolated instance. The stock driver uploaded a PDF, but its default public ACL did not grant anonymous reads. Enabling the default public ACL returned HTTP 501. With a scoped read policy, archiving by tag returned HTTP 403 to anonymous requests and removing the tag restored the same URL and bytes. The probe also confirmed denied anonymous bucket listing and successful PDF range reads. The existing MinIO server can be used as configured. The implementation needs a scoped bucket policy and application credentials after the isolated integration check. [Uploadfs configuration](https://apostrophecms.com/docs/reference/modules/uploadfs.html) · [MinIO access policies](https://docs.min.io/aistor/administration/iam/access/)

## Landing order

PR 1 starts from trunk. PR 2 builds on PR 1 and proves the clean cut with the scoped demo. A production release uses the same MinIO-only setup with the intended set of published pages and media verified before the switch.

### PR 1. MinIO-backed Apostrophe and Loom media

- [ ] Work in `apps/apostrophe/app.js`, the project Uploadfs module and storage helpers, Astro media routing, the existing Ream Loom adapter if required, and the verifier. Document environment values in `.env.example`.
- [ ] Configure Uploadfs, stable same-origin delivery, and tag-based archive and restore. Preserve the image pipeline, server-side readback, permissions, and local temporary image processing. Keep compiled Editor bundles in the release.
- [ ] Reconcile object tags against the native attachment lifecycle. Apostrophe catches per-object lifecycle errors and can still record an attachment as archived. Make tagging idempotent and report failed or partial updates so reconciliation can retry them.
- [ ] Test URL-to-key mapping, identifier and path validation, missing configuration, and archive or restore retries. Force a tag failure, run reconciliation, and confirm the public bytes match the expected access state. Run middleware checks for allowed methods and scoped access.
- [ ] On disposable MinIO, drive native Editor image and PDF uploads. Verify originals, thumbnails, crops, and public rendering after publication. Archive and restore the last referencing doc, check the old URL and archive thumbnail, then exercise removal. Test repeat operations, MinIO restart, and denied anonymous upload, listing, and access outside the media paths.
- [ ] Drive the existing Loom file and image inputs through the verifier using the real attachment API. Confirm their `AssetValue` attachment IDs, saved URLs, and preview and download behavior. Exercise upload failure and viewer permission checks.
- [ ] Measure original and derivative time to first byte and Loom upload completion on trunk and MinIO. Investigate a median increase over the greater of 20 percent or 50 ms for reads and 20 percent or 250 ms for uploads.

### PR 2. Prove the clean cut with representative HKR pages

- [ ] Work in Astro media routing, HKR fixture import and verification, `ops/deploy.sh`, and the setup and deployment docs. Update `HANDOFF.md` when implementation and verification establish the new state.
- [ ] Use `/beranda` and `/en/beranda` for the hero video, poster, gallery, and project imagery. Use one article linked from the homepage for cover and body media. Use `/hubungan-investor/presentasi-perusahaan` for the local PDF and both languages of document preview. Include only the media dependencies of these scenarios.
- [ ] Record source files, destination keys, checksums, and content types in the fixture manifest. Treat conflicting bytes as an error and verify that a repeat import produces the same objects.
- [ ] Serve the demo from MinIO only. Exclude the legacy HKR media directory from its runtime public tree and remove the shared-upload symlink from the released MinIO configuration. Keep any original fixture files offline. Give development an isolated namespace on the existing MinIO server and automated verification a disposable bucket.
- [ ] Run the representative HKR browser scenarios and the combined Editor, Loom, and MCP checks. Restore a saved revision, seek in a hero video, and open and download the PDF. Confirm that missing media returns an error and a staging run succeeds with the old media directories absent.
- [ ] Measure landing hero first-byte latency and PDF and video range start against the same requests on the filesystem release. Investigate a median increase over the greater of 20 percent or 100 ms. Require HTTP 206 and a correctly bounded response for byte-range probes.
- [ ] For a production cutover, verify the release's intended page and media set before switching. Quiesce media writers and hold writes until the smoke checks pass. Keep an offline backup of the source files and database. Before writes resume, the previous release can be restored. After writes resume, use a bucket-compatible rollback release or reconcile the bucket delta before a return to the filesystem.
