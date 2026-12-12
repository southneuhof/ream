# Spool

Spool exports mounted browser reports to native print (selectable PDF text)
and ExcelJS XLSX. Carta callers declare `@southneuhof/spool` as a direct
`workspace:^` dependency. Vue is optional for core users.

```ts
import { usePrint, useXlsx } from '@southneuhof/spool/vue'

const { print } = usePrint({ target: report })
const { download } = useXlsx({ target: report, filename: 'report.xlsx' })
```

Mount the authorized report in a connected element and finish loading before
export. Print accepts report HTML. XLSX uses typed data or HTML tables with the
[spreadsheet helpers](XLSX.md). The app owns data and the template.

## Preparation and output

The core exports `prepareDocument`, `preparePrint`, and `print`. The neutral
document snapshot is reusable. Print preparation adds pagination helpers.
Preparation copies DOM into an iframe and waits for stylesheets, images, and
fonts. Resource failure or timeout rejects the export.

`preparePrint({ target, styles?, title?, signal?, timeoutMs?, container? })`
returns `target`, `document`, `frame`, `print()`, and idempotent `dispose()`.
Supply a connected `container` for a visible preview. Moving the initialized
iframe reloads its document in Chromium. Dispose manually owned snapshots.
`usePrint` exposes `state`, `error`, `prepare`, `print`, and `dispose`, with
cleanup on scope disposal and print dialog close.

Default style inheritance keeps app stylesheets, ancestor selector context,
HTML/body attributes, scoped CSS, and theme variables. Print flattens ancestor
layout. Use `styles: { mode: 'isolated', stylesheets, css }` for explicit
styles plus structural helpers. Inline styles remain.

## Print and document components

Both `usePrint` and `useXlsx` accept `orientation: 'portrait' | 'landscape'`.
Print uses `@page` unless custom CSS overrides it. Excel uses worksheet print
setup. The native dialog owns paper, margins, scale, headers, and footers.
Clear **More settings → Headers and footers** to hide browser decorations.
Calling print opens the dialog without confirming a save or returning a Blob.

Use `PrintHeader repeat="once"` (default) or `every-page`, `PrintFooter`
with `repeat="every-page"`, `PrintPageBreak`, and `PrintKeepTogether`.
One repeating header and footer can reserve space. Print keeps headings
with content, avoids splitting rows/items/images/figures, and repeats table
headers. Groups taller than the page can still split. Print CSS can override
defaults.

`ExportTable` and `ExportFields` take `ExportTableDocument` and
`ExportFieldsDocument`. Slots `cell` and `value` receive
`{ row, column, cell, index }` and `{ field, index }`. Columns accept header
classes. Cells accept classes and logical alignment. `sheetName` defaults
to `Export` or `Detail`. Set typed `value` independently of display text.
For rendered text fallback, omit `value`. Put worksheet titles or notes in rows.

Run `pnpm --filter @southneuhof/spool build` and
`pnpm --filter @southneuhof/spool test`. See the
[Spool repository](https://github.com/southneuhof/spool) for standalone proof.
