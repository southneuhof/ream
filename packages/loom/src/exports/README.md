# Resource exports

Loom uses [Spool](../../../spool/README.md) for native PDF and XLSX.
List exports are enabled by default. Disable with resource `exports.list: false`
or ListView `:export="false"`. Detail needs `exports.detail` or the view's `export` prop.

- List defaults to XLSX and PDF, landscape. Detail defaults to PDF, portrait.
  Set `formats` and `orientation`. Preview selects sheets and downloads XLSX.
- Export config inherits the effective view's labels, context, query, and
  search params. `table.columns` or `detail.fields` replaces its field map.
  Otherwise lists use visible columns.
- List options include `pageSize`, `sheetName`, `filename({ query })`,
  `mapValue({ record, field, value })`, and `load` (complete array or result).
  `table.load` uses normal paged loading. Default exports collect every page
  with active filters and sort. Set `recordIdentity` for custom or composite
  keys. The collector tries the row key or scalar `id`, then checks metadata
  and repeated references. It rejects incomplete, overlapping, or excess pages.
- Field `xlsx` options are `value({ record, context, value })`, `numberFormat`,
  and `hyperlink`. Preview and print use display renderers. Set `component`
  for a Vue report receiving `{ rows, record, document, context, config }`.
  Its rendered HTML tables supply XLSX. `styles` selects inherited or isolated
  styling. Built-in reports use isolated styles.

## Controls

ListView exposes `exportControls` in `header`, `toolbar`, `resource-action`,
`body`, `collection`, `footer`, and `export-action`. DetailView exposes it in
`header`, `controls`, `body`, and `export-action`.

Controls include `available`, `disabled`, `pending`, `error`, `formats`,
`openPreview()`, `printPdf()`, and `downloadXlsx()`. An empty `export-action`
hides the default action. Commands use the prepared snapshot. Source changes
cancel preparation and update an open preview.

## Access

Bound exports recheck permission and detail identity. Alternate loaders,
data, and queries need a `sourceGuard` with synchronous `beforeLoad(context)`
and `record(record)` checks. Readers and exports enforce it.
`composeSourceGuards` adds restrictions without removing resource access.
For standalone exports use `usePrint` or `useXlsx` from `@southneuhof/spool/vue`
with an authorized mounted report.
