import ExcelJS from 'exceljs'
import { afterEach, expect, it, vi } from 'vitest'
import { discoverSheets, downloadXlsx, extractWorkbook, writeXlsx, type ExportDocument } from '../src'

const report: ExportDocument = {
  kind: 'table',
  title: 'Invoice report',
  sheetName: '1234567890123456789012345678901 Invoices',
  columns: [
    { id: 'code', label: 'Code' },
    { id: 'total', label: 'Total' },
    { id: 'paid', label: 'Paid' },
    { id: 'date', label: 'Date' },
    { id: 'formula', label: 'Double' },
    { id: 'link', label: 'Link' },
  ],
  rows: [{ cells: {
    code: { value: '00123' },
    total: { value: 125.5, numberFormat: '0.00', align: 'end' },
    paid: { value: false },
    date: { value: new Date('2026-03-04T00:00:00Z'), numberFormat: 'yyyy-mm-dd' },
    formula: { value: { formula: 'B2*2', result: 251 } },
    link: { value: 'INV-00123', text: 'Open invoice', hyperlink: 'https://example.test/invoices/00123' },
  } }],
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function reopen(report: ExportDocument) {
  const workbook = new ExcelJS.Workbook()
  const bytes = await writeXlsx(report, { orientation: 'landscape' })
  await workbook.xlsx.load(Uint8Array.from(bytes).buffer)
  return workbook.worksheets[0]!
}

it('writes a typed list as XLSX without a document or DOM parser', async () => {
  vi.stubGlobal('document', undefined)
  vi.stubGlobal('DOMParser', undefined)
  const sheet = await reopen(report)

  expect(sheet.name).toBe('1234567890123456789012345678901')
  expect(sheet.pageSetup.orientation).toBe('landscape')
  expect(sheet.getRow(1).values).toEqual([, 'Code', 'Total', 'Paid', 'Date', 'Double', 'Link'])
  expect(sheet.getCell('A2').value).toBe('00123')
  expect(sheet.getCell('B2').value).toBe(125.5)
  expect(sheet.getCell('B2').numFmt).toBe('0.00')
  expect(sheet.getCell('B2').alignment.horizontal).toBe('right')
  expect(sheet.getCell('C2').value).toBe(false)
  expect(sheet.getCell('D2').value).toEqual(new Date('2026-03-04T00:00:00Z'))
  expect(sheet.getCell('E2').value).toEqual({ formula: 'B2*2', result: 251 })
  expect(sheet.getCell('F2').value).toEqual({ text: 'Open invoice', hyperlink: 'https://example.test/invoices/00123' })
})

it('writes each detail field as a label and a typed value', async () => {
  const sheet = await reopen({ kind: 'fields', fields: [
    { id: 'note', label: 'Note', text: 'Due next week' },
    { id: 'count', label: 'Count', value: 0, text: 'None' },
  ] })

  expect(sheet.name).toBe('Detail')
  expect(sheet.getRow(1).values).toEqual([, 'Note', 'Due next week'])
  expect(sheet.getRow(2).values).toEqual([, 'Count', 0])
})

it('rejects an aborted write and suppresses a download aborted during generation', async () => {
  const reason = new Error('Export source changed')
  await expect(writeXlsx(report, { signal: AbortSignal.abort(reason) })).rejects.toBe(reason)

  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const controller = new AbortController()
  const download = downloadXlsx(report, { signal: controller.signal })
  queueMicrotask(() => controller.abort(reason))

  await expect(download).rejects.toBe(reason)
  expect(click).not.toHaveBeenCalled()
})

it('disposes the custom HTML export frame if preparation is aborted', async () => {
  const target = document.createElement('section')
  document.body.append(target)
  try {
    const controller = new AbortController()
    const reason = new Error('Export source changed')
    const download = downloadXlsx(target, { signal: controller.signal, styles: { mode: 'isolated', stylesheets: ['/pending.css'] } })
    expect(document.querySelector('iframe')).not.toBeNull()
    controller.abort(reason)

    await expect(download).rejects.toBe(reason)
    expect(document.querySelector('iframe')).toBeNull()
  } finally {
    target.remove()
  }
})

it('selects the same scoped sheet roots and order for discovery and HTML extraction', async () => {
  const wrapper = document.createElement('div')
  wrapper.setAttribute('data-xlsx-sheet', 'Outside target')
  wrapper.innerHTML = `
    <article>
      <section data-xlsx-sheet="First">
        <table><tr><td>First table</td></tr></table>
        <div data-xlsx-sheet="Nested"><table><tr><td>Nested content</td></tr></table></div>
      </section>
      <table><tr><td>Outside sheets</td></tr></table>
      <div><table data-xlsx-sheet=""><tr><td>Second table</td></tr></table></div>
    </article>
  `
  const target = wrapper.querySelector('article')!
  const first = target.querySelector('section')!
  const second = target.querySelector('table[data-xlsx-sheet]')!
  expect(discoverSheets(target)).toEqual([{ name: 'First', element: first }, { name: 'Sheet2', element: second }])
  const workbook = await extractWorkbook(target)
  expect(workbook.sheets.map(sheet => [sheet.name, sheet.cells.map(cell => cell.value)])).toEqual([
    ['First', ['First table', 'Nested content']],
    ['Sheet2', ['Second table']],
  ])
  expect(discoverSheets(first)).toEqual([{ name: 'First', element: first }])

  const unmarked = document.createElement('div')
  expect(discoverSheets(unmarked)).toEqual([{ name: 'Sheet1', element: unmarked }])
})
