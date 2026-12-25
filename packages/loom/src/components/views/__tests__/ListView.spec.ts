import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { z } from 'zod'
import type { CollectionLoadContext, CollectionResult } from '../../../contracts'
import type { CollectionSlotProps, TableProps } from '../../core/contracts'
import type { ListFilterField, ListViewSlotActions } from '../contracts'
import type { QueryValues } from '../../../query/client'
import { defineResource } from '../../../resources/define'
import ListView from '../ListView.vue'
import ListFilterPopover from '../ListFilterPopover.vue'
import StatusChip from '../../base/StatusChip.vue'
import CheckboxInput from '../../inputs/CheckboxInput.vue'
import RadioGroupInput from '../../inputs/RadioGroupInput.vue'
import SearchBox from '../../inputs/SearchBox.vue'
import SelectInput from '../../inputs/SelectInput.vue'
import { flush, mountCore } from '../../core/__tests__/harness'

const tableProps = {
  schema: z.object({ name: z.string() }),
  columns: { name: { label: 'Name', read: (r: { name: string }) => r.name } },
  data: [{ name: 'Admin' }],
}

function mountControlled(props: Record<string, unknown>) {
  const table = props.table as Record<string, unknown>
  const query = ref<QueryValues>({ ...(table.query as QueryValues) })
  const contexts: QueryValues[] = []
  const updates: QueryValues[] = []
  const load = ({ query: q }: { query: QueryValues }) => { contexts.push({ ...q }); return { data: tableProps.data } }
  const Host = defineComponent({
    setup: () => () => h(ListView, {
      ...props,
      table: { schema: tableProps.schema, columns: tableProps.columns, load, ...table, query: query.value },
      'onUpdate:query': (v: QueryValues) => { updates.push({ ...v }); query.value = { ...v } },
    }),
  })
  return { view: mountCore(Host, {}), query, updates, contexts }
}

const button = (label: string) => [...document.querySelectorAll('button')].find((n) => n.textContent === label)!
const field = (key: string) => document.querySelector<HTMLInputElement>(`[id$="-field-${key}"]`)!
const type = async (input: HTMLInputElement, value: string) => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); await flush() }
const click = async (el: HTMLElement) => { el.click(); await flush() }

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('ListView', () => {
  it('opens matching tree branches on search and allows manual collapse', async () => {
    const { view, query } = mountControlled({
      table: { query: {}, load: async () => ({ data: [{ name: 'Group' }] }) },
      tree: { rowKey: 'name', treeColumn: 'name', expandOnSearch: true, children: (r: { name: string }) => (r.name === 'Group' ? [{ name: 'Admin' }] : []) },
    })
    await flush()
    expect(view.all('tbody tr')).toHaveLength(1)
    query.value = { search: 'Admin' }
    await flush()
    expect(view.all('tbody tr')).toHaveLength(2)
    await click(view.find<HTMLButtonElement>('button[aria-expanded="true"]')!)
    expect(view.all('tbody tr')).toHaveLength(1)
  })

  it('renders heading, custom slots, plain body variant, and empty state', async () => {
    const view = mountCore(ListView, { title: 'Role', table: tableProps, bodyVariant: 'plain' }, {
      slots: { 'above-body': () => h('div', 'Summary'), 'cell:name': (s) => h('strong', String((s as { value: unknown }).value)) },
    })
    await flush()
    expect(view.find('h1')?.textContent).toBe('Role')
    expect(view.find('strong')?.textContent).toBe('Admin')
    expect(view.find('.is-list-view-body')?.classList.contains('bg-surface-container')).toBe(false)

    const replaced = mountCore(ListView, { title: 'Role', table: tableProps }, {
      slots: { header: () => h('h2', 'Custom header'), body: () => h('p', 'Custom body') },
    })
    await flush()
    expect(replaced.find('h1')).toBeNull()
    expect(replaced.find('table')).toBeNull()
    expect(replaced.find('[aria-label="Columns"]')).toBeNull()

    const empty = mountCore(ListView, { table: { columns: tableProps.columns, load: () => ({ data: [] }) } }, {
      slots: { empty: () => h('p', 'No roles found.') },
    })
    await vi.waitFor(() => expect(empty.text()).toContain('No roles found.'))
    expect(empty.find('table')).toBeNull()
  })

  it('toggles, persists, and resets column visibility', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const values = new Map<string, string>()
    const setItem = vi.fn((k: string, v: string) => values.set(k, v))
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => values.get(k) ?? null, setItem, removeItem: (k: string) => values.delete(k), get length() { return values.size },
    })
    const key = 'is-framework:roles:table:visible-columns'
    const view = mountCore(ListView, {
      table: {
        namespace: 'roles', schema: z.object({ name: z.string(), status: z.string() }),
        columns: { name: { label: 'Name' }, status: { label: 'Status' } },
        data: [{ name: 'Admin', status: 'active' }],
        footerRows: [{ key: 'summary', cells: { status: { text: 'One active' } } }],
      },
    })
    await flush()
    await click(view.find('[aria-label="Columns"]')!)
    await vi.advanceTimersByTimeAsync(0)
    await click(document.querySelectorAll<HTMLElement>('[role="dialog"] [role="switch"]')[1]!)
    expect(view.all('th').map((c) => c.textContent)).toEqual(['Name'])
    expect(view.all('tfoot td').map((c) => c.textContent)).toEqual([''])
    await vi.advanceTimersByTimeAsync(200)
    expect(setItem).toHaveBeenCalledExactlyOnceWith(key, JSON.stringify({ known: ['name', 'status'], visible: ['name'] }))
    await click(button('Reset columns'))
    await vi.advanceTimersByTimeAsync(200)
    expect(values.has(key)).toBe(false)
  })

  it('shares one loader across table and custom collection views and exposes actions', async () => {
    const calls: Record<string, unknown>[] = []
    const presentation = ref<'table' | 'custom'>('table')
    const query = ref<QueryValues>({ page: 1, pageSize: 10 })
    const table: TableProps<{ id: string; name: string }, QueryValues> = {
      schema: z.object({ id: z.string(), name: z.string() }),
      columns: { name: { label: 'Name' } },
      load: ({ query: q }: CollectionLoadContext<QueryValues>): CollectionResult<{ id: string; name: string }> => {
        calls.push({ ...q })
        const page = Number(q.page ?? 1)
        return { data: [{ id: String(page), name: `Role ${page}` }], meta: { total: 2, totalPage: 2 } }
      },
    }
    const { host } = mountCore({
      render: () => h(ListView, {
        table: { ...table, query: query.value },
        detailRoute: ({ id }: { id: string }) => `/records/${id}`,
        can: (op: string, row?: { id: string }) => op === 'delete' && row?.id === '1',
        'onUpdate:query': (next: QueryValues) => { query.value = { ...next } },
      }, presentation.value === 'custom' ? {
        collection: ({ records, updateQuery, actions }: CollectionSlotProps<{ id: string; name: string }> & { actions: ListViewSlotActions<{ id: string; name: string }> }) => h('div', [
          h('a', { href: actions.detailRoute?.(records[0]!) }, records[0]?.name),
          actions.can?.('delete', records[0]) && h('span', 'Can delete'),
          h('button', { 'data-next': '', onClick: () => updateQuery({ page: 2 }) }, 'Next'),
        ]),
      } : undefined),
    }, {})
    await flush(10)
    expect(calls).toHaveLength(1)
    presentation.value = 'custom'
    await flush(10)
    expect(calls).toHaveLength(1)
    expect(host.querySelector('a[href="/records/1"]')?.textContent).toBe('Role 1')
    host.querySelector<HTMLButtonElement>('[data-next]')!.click()
    await flush(10)
    expect(calls).toHaveLength(2)
    expect(query.value).toEqual({ page: 2, pageSize: 10 })
  })

  it('resets pagination on search, applies transformed and inline filters, rejects invalid or reserved keys, and resets defaults', async () => {
    const { view, query, updates, contexts } = mountControlled({
      table: { query: { pageSize: 25, page: 3, retained: 'value' } },
      filters: {
        schema: z.object({ selection: z.string() })
          .superRefine(({ selection }, ctx) => { if (selection === 'invalid') ctx.addIssue({ code: 'custom', message: 'Invalid.' }) })
          .transform(({ selection }) => (selection.trim() ? { status: selection.trim() } : {})),
        fields: { selection: { label: 'Status', renderer: 'text' } },
        defaults: { selection: 'default' },
        queryKeys: ['status'],
        toDraft: (q: Readonly<Record<string, unknown>>) => (typeof q.status === 'string' ? { selection: q.status } : {}),
      },
    })
    await flush()
    await type(view.find<HTMLInputElement>('header input')!, 'admin')
    await vi.waitFor(() => expect(contexts.at(-1)).toMatchObject({ search: 'admin', page: 1, pageSize: 25 }))
    await click(view.find<HTMLButtonElement>('[aria-label="Filter"]')!)
    await type(field('selection'), ' active ')
    expect(contexts.at(-1)).toMatchObject({ status: 'active', retained: 'value', page: 1 })
    const beforeInvalid = updates.length
    await type(field('selection'), 'invalid')
    expect(updates).toHaveLength(beforeInvalid)
    expect(query.value).toMatchObject({ status: 'active' })
    await click(button('Reset filter'))
    expect(contexts.at(-1)).toMatchObject({ status: 'default', retained: 'value', page: 1 })
    view.unmount()

    expect(() => mountCore(ListView, {
      table: tableProps,
      filters: { schema: z.object({ page: z.number().optional() }), fields: { page: { renderer: 'number' } }, queryKeys: ['page'], toDraft: () => ({}) },
    })).toThrow(/filters\.queryKeys.*page/)

    const inlineUpdates: QueryValues[] = []
    const inline = mountCore(ListView, {
      table: tableProps,
      filterControls: 'slot',
      filters: {
        schema: z.object({ status: z.string().optional() }),
        fields: { status: { label: 'Status', renderer: 'select', props: { data: [{ id: 'closed', name: 'Closed' }] } } },
        queryKeys: ['status'], toDraft: (q: Readonly<QueryValues>) => q,
      },
      'onUpdate:query': (next: QueryValues) => inlineUpdates.push(next),
    }, {
      slots: {
        'inline-filters': ({ field: get }: { field: (k: 'status') => ListFilterField<string> }) => {
          const s = get('status')
          return h('div', [h(SelectInput, s.input), h('button', { type: 'button', 'data-chip': 'closed', onClick: () => s.setValue('closed') }, 'Closed')])
        },
      },
    })
    await flush()
    expect(inline.find('[aria-label="Filter"]')).toBeNull()
    await click(inline.find<HTMLButtonElement>('[data-chip="closed"]')!)
    expect(inlineUpdates.at(-1)).toMatchObject({ status: 'closed', page: 1 })
  })

  it('runs export downloads with current filters, surfaces errors, and aborts when access revokes', async () => {
    const pending = Promise.withResolvers<void>()
    const run = vi.fn(async (_ctx: { signal: AbortSignal }) => {})
    const view = mountCore(ListView, {
      table: { ...tableProps, query: { status: 'reported', search: 'valve', page: 3, pageSize: 20 } },
      export: { formats: [], downloads: [{ label: 'Export CSV', run }] },
    })
    await flush()
    const download = '[aria-label="Export CSV"]'
    await click(view.find(download)!)
    expect(run).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ query: { status: 'reported', search: 'valve' }, signal: expect.any(AbortSignal) }))
    run.mockRejectedValueOnce(new Error('CSV export failed.'))
    await click(view.find(download)!)
    expect(view.find('[role="alert"]')?.textContent).toContain('CSV export failed.')
    run.mockReturnValueOnce(pending.promise)
    await click(view.find(download)!)
    const signal = run.mock.lastCall?.[0].signal
    await view.setProps({ exportAccess: () => false })
    expect(signal?.aborted).toBe(true)
    expect(view.find(download)).toBeNull()
    pending.reject(new Error('Stale export failed.'))
    await flush()
    expect(view.find('[role="alert"]')).toBeNull()
  })

  it('renders #row-actions before built-in delete, applies custom delete copy, and displays primitive arrays', async () => {
    const row = { id: 'z1', name: 'Freezer A', tags: ['probe-a', 'door-reed'] }
    const resource = defineResource({
      key: 'zones-order',
      identity: (record: typeof row) => record.id,
      fields: { name: { label: 'Name' }, tags: { label: 'Tags' } },
      list: { permission: null, columns: ['name', 'tags'], load: async () => ({ data: [row] }) },
      delete: {
        permission: null,
        confirmTitle: (r) => `Delete ${r.name}?`,
        confirmMessage: (r) => `Remove ${r.id} permanently.`,
        run: async () => {},
      },
    })
    const view = mountCore(
      ListView,
      { resource },
      { slots: { 'row-actions': () => h('button', { type: 'button', 'aria-label': 'Edit zone' }, 'Edit') } },
    )
    await flush()
    expect(view.text()).toContain('probe-a')
    expect(view.text()).toContain('door-reed')
    const bar = view.find('[aria-label="Row actions"]')!
    const labels = [...bar.querySelectorAll('button')].map((btn) => btn.getAttribute('aria-label'))
    expect(labels).toEqual(['Edit zone', 'Delete'])
    await click(bar.querySelector<HTMLButtonElement>('button[aria-label="Delete"]')!)
    expect(document.body.textContent).toContain('Delete Freezer A?')
    expect(document.body.textContent).toContain('Remove z1 permanently.')
  })

  it('runs standalone FilterPopover with ListFilters and renders StatusChip from options catalog', async () => {
    const query = ref<QueryValues>({ severity: 'critical', retained: 'yes' })
    const Host = defineComponent({
      setup: () => () => h('div', [
        h(ListFilterPopover, {
          query: query.value,
          filters: {
            queryKeys: ['severity'],
            schema: z.object({ severity: z.string().optional() }),
            toDraft: (raw: Readonly<QueryValues>) => ({ severity: typeof raw.severity === 'string' ? raw.severity : undefined }),
            fields: { severity: { label: 'Severity', renderer: 'text' } },
          },
          'onUpdate:query': (next: QueryValues) => { query.value = { ...next } },
        }),
        h(StatusChip, {
          value: 'converted',
          variant: 'tonal',
          options: {
            new: { color: 'primary', label: 'New' },
            converted: { color: 'success', label: 'Converted' },
          },
        }),
        h(StatusChip, { value: null, options: { new: { color: 'primary', label: 'New' } } }),
      ]),
    })
    const view = mountCore(Host, {})
    await flush()
    expect(view.text()).toContain('Converted')
    expect(view.text()).toContain('-')
    expect(view.find('.bg-success-container')).not.toBeNull()

    await click(view.find<HTMLButtonElement>('[aria-label="Filter"]')!)
    expect(document.body.textContent).toContain('1 active')
    await type(field('severity'), 'advisory')
    expect(query.value).toMatchObject({ severity: 'advisory', retained: 'yes', page: 1 })
    await click(button('Reset filter'))
    expect(query.value).toEqual({ retained: 'yes', page: 1 })

    const defaultSearch = mountCore(SearchBox, {})
    expect(defaultSearch.find('[data-slot="search-bar"]')?.className).toContain('sm:w-72')
    const wideSearch = mountCore(SearchBox, { class: 'sm:w-96' })
    expect(wideSearch.find('[data-slot="search-bar"]')?.className).toContain('sm:w-96')
    expect(wideSearch.find('[data-slot="search-bar"]')?.className).not.toContain('sm:w-72')
  })

  it('binds inline chip inputs via field().input and surfaces inline filter validation alerts', async () => {
    const query = ref<QueryValues>({})
    const Host = defineComponent({
      setup: () => () => h(ListView, {
        table: { ...tableProps, query: query.value },
        filters: {
          schema: z.object({
            status: z.enum(['active', 'voided']).optional(),
            excursionOnly: z.boolean().optional(),
          }),
          queryKeys: ['status', 'excursionOnly'],
          inlineKeys: ['status', 'excursionOnly'],
          toDraft: (raw: Readonly<QueryValues>) => ({
            status: raw.status === 'active' || raw.status === 'voided' ? raw.status : undefined,
            excursionOnly: raw.excursionOnly === true ? true : undefined,
          }),
          fields: {
            status: {
              label: 'Status',
              renderer: 'radio',
              props: {
                variant: 'chip',
                data: [
                  { value: 'active', label: 'Active' },
                  { value: 'voided', label: 'Voided' },
                ],
                pick: 'value',
                view: 'label',
              },
            },
            excursionOnly: {
              label: 'Excursions Only',
              renderer: 'checkbox',
              props: { variant: 'chip' },
            },
          },
        },
        'onUpdate:query': (next: QueryValues) => { query.value = { ...next } },
      }, {
        'inline-filters': ({ field: get }: { field: (key: 'status' | 'excursionOnly') => ListFilterField<unknown> }) => [
          h(RadioGroupInput, get('status').input),
          h(CheckboxInput, get('excursionOnly').input),
        ],
      }),
    })
    const view = mountCore(Host, {})
    await flush()
    expect(view.find('[aria-label="Filter"]')).toBeNull()
    expect(view.find('label')).toBeNull()

    const chipByText = (text: string) => view.all<HTMLButtonElement>('[data-slot="chip"]').find((n) => n.textContent?.trim() === text)!
    await click(chipByText('Active'))
    expect(query.value).toMatchObject({ status: 'active', page: 1 })
    expect(chipByText('Active').getAttribute('data-state')).toBe('checked')

    await click(chipByText('Active'))
    expect(query.value.status).toBeUndefined()
    expect(chipByText('Active').getAttribute('data-state')).toBe('unchecked')

    await click(chipByText('Excursions Only'))
    expect(query.value).toMatchObject({ excursionOnly: true, page: 1 })
    expect(chipByText('Excursions Only').getAttribute('data-state')).toBe('checked')

    await click(chipByText('Excursions Only'))
    expect(query.value).toMatchObject({ excursionOnly: false, page: 1 })
    expect(chipByText('Excursions Only').getAttribute('data-state')).toBe('unchecked')
    view.unmount()

    const alertQuery = ref<QueryValues>({})
    const InvalidHost = defineComponent({
      setup: () => () => h(ListView, {
        table: { ...tableProps, query: alertQuery.value },
        filters: {
          schema: z.object({ status: z.enum(['online', 'retired']).optional() }),
          queryKeys: ['status'],
          inlineKeys: ['status'],
          toDraft: (raw: Readonly<QueryValues>) => ({ status: typeof raw.status === 'string' ? raw.status : undefined }),
          fields: {},
        },
        'onUpdate:query': (next: QueryValues) => { alertQuery.value = { ...next } },
      }, {
        'inline-filters': ({ setValue }: { setValue: (key: 'status', value: string | undefined) => void }) => [
          h('button', { type: 'button', 'data-bad': '', onClick: () => setValue('status', 'o') }, 'Bad'),
          h('button', { type: 'button', 'data-good': '', onClick: () => setValue('status', 'online') }, 'Good'),
        ],
      }),
    })
    const invalidView = mountCore(InvalidHost, {})
    await flush()
    await click(invalidView.find<HTMLButtonElement>('[data-bad]')!)
    expect(alertQuery.value.status).toBeUndefined()
    expect(invalidView.find('[role="alert"]')?.textContent).toContain('status:')

    await click(invalidView.find<HTMLButtonElement>('[data-good]')!)
    expect(alertQuery.value).toMatchObject({ status: 'online', page: 1 })
    expect(invalidView.find('[role="alert"]')).toBeNull()
  })
})
