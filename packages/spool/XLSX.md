# Spreadsheet templates

Use HTML tables for spreadsheet extraction, preview, and print. Include notes
and titles in cells when they belong in Excel.

| Vue helper (`@southneuhof/spool/vue`) | Options and behavior |
|---|---|
| `XlsxSheet` | `name`, `frozenRows`, `frozenColumns`. Use outermost markers, or one sheet for all tables without markers. Names must be valid and unique after truncation to 31 characters. Sibling tables have a blank separator. All sheets export and start a new print page. |
| `XlsxCell` | `value` supports string, finite number, boolean, Date, null, and `{ formula, result? }`. Set `numberFormat` with an Excel code. Plain text preserves leading zeroes and `=`. |
| `XlsxColumn` | `width`, `minWidth`, `maxWidth` in Excel characters. Auto widths and wrapped row heights use browser layout. |
| `XlsxTable` | `name` creates an Excel table with filters. Headers must be unique and nonempty. Use ordinary HTML for `rowspan` or `colspan`. |

Computed fonts, color, fills, alignment, wrapping, and borders map to Excel.
Check `WorkbookDocument.diagnostics` for unsupported transforms, images used
as backgrounds, and shadows. Anchors become hyperlinks. In-cell PNG, JPEG,
and GIF need accessible bytes and CORS for remote sources. Unsupported
formats and nested tables reject export.

HTML attributes `data-xlsx-sheet`, `data-xlsx-value`, `data-xlsx-format`,
and `data-xlsx-link` work without Vue. Encode values as JSON. Dates use
`{ "date": "2026-11-04T00:00:00.000Z" }`. Use `serializeXlsxValue` or the
Vue components to serialize safely.

Prepare a connected report with `prepareDocument`. Read
`extractWorkbook(prepared.target)`, inspect diagnostics, then call
`writeXlsx(model, options?)` for bytes. Dispose manually prepared snapshots.
`writeXlsx(document, options?)` also takes a typed `ExportDocument`.
`downloadXlsx(target, options)` handles preparation and cleanup with a
1024px measurement viewport. `downloadXlsx(document, options)` takes either
document model. Options include `signal` and `orientation` for worksheet
print metadata. The Vue `useXlsx` also accepts `orientation`.

In the standalone Spool checkout, serve the fixture through Vite on port
5184 and run `node tests/browser-xlsx/verify.cjs` for Chromium and ExcelJS proof.
