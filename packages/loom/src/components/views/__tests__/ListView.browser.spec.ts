import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { page } from 'vitest/browser'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { z } from 'zod'
import ListView from '../ListView.vue'
import TextInput from '../../inputs/TextInput.vue'
import { FrameworkPlugin } from '../../../adapters/plugin'
import { createFrameworkQueryClient } from '../../../query/client'
import type { CollectionLoadContext, CollectionResult } from '../../../contracts'
import type { CollectionSlotProps, TableProps } from '../../core/contracts'
import type { QueryLocationAdapter, QueryValues } from '../../../query/contracts'
import type { ExportControls } from '../../../exports/contracts'
import type { ListFilterField, ListViewActions } from '../contracts'
import toolbarStyles from '../../../test/tailwind.browser.css?inline'

type Role = { name: string }
type RoleQuery = { page?: number; pageSize?: number } & Record<string, unknown>

const apps: Array<ReturnType<typeof createApp>> = []

async function frame(times = 4) {
  for (let attempt = 0; attempt < times; attempt += 1) {
    await Promise.resolve()
    await nextTick()
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    await nextTick()
  }
}

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount())
  document.body.innerHTML = ''
})

describe('ListView collection presentation', () => {
  it('keeps wide actions from covering the first cell in narrow tables', async () => {
    const host = document.createElement('div')
    const style = document.createElement('style')
    style.textContent = toolbarStyles
    host.style.width = '300px'
    host.style.setProperty('--md-sys-color-shadow', '#000')
    document.body.append(style, host)
    const app = createApp(defineComponent({
      setup: () => () => h(ListView, {
        table: {
          schema: z.object({ name: z.string(), status: z.string() }),
          columns: { name: {}, status: {} },
          data: [{ name: 'Administrator', status: 'Active' }],
        },
      }, { 'row-actions': () => h('button', { style: 'width: 210px' }, 'Manage account') }),
    }))
    app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }] }))
    app.use(FrameworkPlugin)
    app.mount(host)
    apps.push(app)
    await frame()
    const row = host.querySelector('tbody tr')!
    const actions = row.lastElementChild!
    expect(actions.getBoundingClientRect().left).toBeGreaterThanOrEqual(row.firstElementChild!.getBoundingClientRect().right)
    const scroll = host.querySelector('table')!.parentElement!
    expect(getComputedStyle(scroll).boxShadow).not.toBe('none')
    scroll.scrollLeft = scroll.scrollWidth
    await frame()
    expect(actions.getBoundingClientRect().right).toBeLessThanOrEqual(scroll.getBoundingClientRect().right + 1)
    host.style.width = '700px'
    await frame()
    expect(getComputedStyle(actions).position).toBe('sticky')
  })

  it('aligns toolbar actions and inline filters at desktop and mobile widths', async () => {
    const viewport = { width: window.innerWidth, height: window.innerHeight }
    onTestFinished(() => page.viewport(viewport.width, viewport.height))
    const host = document.createElement('div')
    const style = document.createElement('style')
    style.textContent = toolbarStyles
    document.body.append(style, host)
    const table: TableProps<Role, RoleQuery> = {
      namespace: 'browser-list-view-toolbar',
      schema: z.object({ name: z.string() }),
      columns: { name: { label: 'Name' } },
      data: [{ name: 'Administrator' }],
    }
    const app = createApp(defineComponent({
      setup: () => () => h(ListView, {
        title: 'Roles',
        table,
        export: { formats: ['xlsx'] },
        filters: {
          schema: z.object({ status: z.string().optional(), owner: z.string().optional(), depot: z.string().optional() }),
          fields: {
            status: { label: 'Status', renderer: 'text' },
            owner: { label: 'Owner', renderer: 'text' },
            depot: { label: 'Depot', renderer: 'text' },
          },
          inlineKeys: ['status', 'owner'],
          queryKeys: ['status', 'owner', 'depot'],
          toDraft: () => ({}),
        },
      }, {
        'inline-filters': ({ field }: { field: (key: 'status' | 'owner') => ListFilterField<string> }) => [
          h(TextInput, { ...field('status').input, class: 'w-32' }),
          h(TextInput, { ...field('owner').input, class: 'w-32' }),
        ],
      }),
    }))
    app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }] }))
    app.use(FrameworkPlugin)
    app.mount(host)
    apps.push(app)

    for (const width of [1280, 390]) {
      await page.viewport(width, 720)
      const search = page.getByRole('search').element().getBoundingClientRect()
      expect(search.height).toBe(56)
      let right = search.right
      for (const name of ['Filter', 'Columns', 'Export']) {
        const button = (await page.getByRole('button', { name, exact: true }).findElement()).getBoundingClientRect()
        expect(button.left, `${name} at ${width}px`).toBeGreaterThanOrEqual(right)
        expect(button.y + button.height / 2, `${name} at ${width}px`).toBeCloseTo(search.y + search.height / 2)
        right = button.right
      }
      expect(right).toBeLessThanOrEqual(width)

      const status = (await page.getByRole('textbox', { name: 'Status' }).findElement()).getBoundingClientRect()
      const owner = (await page.getByRole('textbox', { name: 'Owner' }).findElement()).getBoundingClientRect()
      expect(owner.left).toBeGreaterThan(status.right)
      expect(owner.y + owner.height / 2).toBeCloseTo(status.y + status.height / 2)
      expect(owner.right).toBeLessThanOrEqual(width)
    }
  })

  it('previews a complete first page without another request and renders separate keyed totals', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const load = vi.fn(async () => ({ data: [{ name: 'Administrator' }], meta: { page: 1, total: 1 } }))
    const app = createApp({
      render: () => h(ListView, {
        table: {
          schema: z.object({ name: z.string() }),
          columns: { name: { label: 'Name' } },
          load,
          footerRows: [{ key: 'total', cells: { name: { text: 'One role' } } }],
        },
        export: { formats: ['xlsx'], filename: 'roles.xlsx' },
      }, {
        'export-action': ({ exportControls }: { exportControls: ExportControls }) =>
          h('button', { onClick: exportControls.openPreview }, 'Review workbook'),
      }),
    })
    app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }] }))
    app.use(FrameworkPlugin, { uiDefaults: { exportPreviewLabel: 'Workbook preview', exportXlsxLabel: 'Save workbook' } })
    app.mount(host)
    apps.push(app)

    await expect.element(page.getByRole('cell', { name: 'One role' })).toBeVisible()
    await page.getByRole('button', { name: 'Review workbook' }).click()
    await expect.element(page.getByRole('heading', { name: 'Workbook preview' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Save workbook' })).toBeEnabled()
    const frames = document.querySelectorAll<HTMLIFrameElement>('iframe[title="Workbook preview"]')
    expect(frames).toHaveLength(1)
    expect(frames[0].contentDocument?.body.textContent).toContain('Administrator')
    expect(load).toHaveBeenCalledOnce()

    const exportFrames: Node[] = []
    const observer = new MutationObserver(records => {
      for (const record of records) {
        exportFrames.push(...Array.from(record.addedNodes).filter(node => node instanceof HTMLIFrameElement))
      }
    })
    observer.observe(document.body, { childList: true, subtree: true })
    let filename: string | undefined
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      filename = this.download
    })
    try {
      await page.getByRole('button', { name: 'Save workbook' }).click()
      await vi.waitFor(() => expect(filename).toBe('roles.xlsx'))
      expect(exportFrames).toHaveLength(0)
    } finally {
      download.mockRestore()
      observer.disconnect()
    }
  })

  it('renders its custom empty slot when loading returns no records', async () => {
    const table: TableProps<Role, RoleQuery> = {
      namespace: 'browser-list-view-empty-slot',
      schema: z.object({ name: z.string() }),
      columns: { name: { label: 'Name' } },
      load: async () => ({ data: [] }),
    }
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp(defineComponent({
      setup: () => () => h(ListView, { title: 'Roles', table }, {
        empty: () => h('p', { 'data-empty-message': '' }, 'No roles match your search.'),
      }),
    }))
    app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }] }))
    app.use(FrameworkPlugin, { queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }) })
    app.mount(host)
    apps.push(app)
    await frame(6)

    expect(host.querySelector('[data-empty-message]')?.textContent).toBe('No roles match your search.')
    expect(host.querySelector('table')).toBeNull()
  })

  it('keeps one loader, query, and records when switching table and custom views', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const calls: Record<string, unknown>[] = []
    const presentation = ref<'table' | 'custom'>('table')
    const initialQuery = { page: 1, pageSize: 10 }
    const query = ref<RoleQuery>({ ...initialQuery })
    const updates: QueryValues[] = []
    let customState: (CollectionSlotProps<Role, RoleQuery> & { actions?: ListViewActions<Role> }) | undefined
    const table: TableProps<Role, RoleQuery> = {
      namespace: 'browser-custom-list',
      schema: z.object({ name: z.string() }),
      columns: { name: { label: 'Name' } },
      load: ({ query: currentQuery }: CollectionLoadContext<RoleQuery>): CollectionResult<Role> => {
        calls.push({ ...currentQuery })
        const page = Number(currentQuery.page ?? 1)
        return { data: [{ name: `Role ${page}` }], meta: { total: 2, totalPage: 2 } }
      },
    }

    const app = createApp({
      setup: () => () => {
        const slots = presentation.value === 'custom'
          ? {
              collection: (state: CollectionSlotProps<Role, RoleQuery> & { actions?: ListViewActions<Role> }) => {
                customState = state
                return h('div', [
                  h('p', { 'data-custom-record': '' }, String(state.records[0]?.name ?? '')),
                  h('button', { 'data-next-page': '', onClick: () => state.updateQuery({ page: 2 }) }, 'Next page'),
                ])
              },
            }
          : undefined
        return h(
          ListView,
          {
            title: 'Roles',
            table: { ...table, query: query.value },
            'onUpdate:query': (values: QueryValues) => {
              updates.push(values)
              query.value = { ...values }
            },
          },
          slots,
        )
      },
    })
    app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }] }))
    app.use(FrameworkPlugin, { queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }) })
    app.mount(host)
    apps.push(app)

    await frame()
    expect(calls).toHaveLength(1)
    expect(host.querySelector('table')).not.toBeNull()

    presentation.value = 'custom'
    await frame()
    expect(calls).toHaveLength(1)
    expect(host.querySelector('[data-custom-record]')?.textContent).toBe('Role 1')

    host.querySelector<HTMLButtonElement>('[data-next-page]')!.click()
    await frame()
    expect(calls).toHaveLength(2)
    expect(calls[1]).toMatchObject({ page: 2, pageSize: 10 })
    expect(updates).toEqual([{ page: 2, pageSize: 10 }])
    expect(initialQuery).toEqual({ page: 1, pageSize: 10 })
    expect(query.value).toEqual({ page: 2, pageSize: 10 })
    expect(host.querySelector('[data-custom-record]')?.textContent).toBe('Role 2')

    await customState!.refresh()
    await frame()
    expect(calls).toHaveLength(3)
    expect(updates).toHaveLength(1)

    presentation.value = 'table'
    await frame()
    expect(calls).toHaveLength(3)
    expect(host.querySelector('table')).not.toBeNull()
  })

  it('keeps query ownership across namespace and controlled mode changes', async () => {
    const values = new Map<string, QueryValues>([
      ['roles-primary', { page: 2, pageSize: 10, search: 'primary' }],
      ['roles-archive', { page: 4, pageSize: 10, search: 'archive' }],
    ])
    const listeners = new Map<string, Set<(query: QueryValues) => void>>()
    const writes: Array<{ namespace: string; query: QueryValues }> = []
    const restore = (namespace: string, query: QueryValues) => {
      values.set(namespace, { ...query })
      listeners.get(namespace)?.forEach((listener) => listener({ ...query }))
    }
    const queryAdapter: QueryLocationAdapter = {
      read: (namespace) => ({ ...(values.get(namespace) ?? {}) }),
      write: (namespace, query) => {
        values.set(namespace, { ...query })
        writes.push({ namespace, query: { ...query } })
        listeners.get(namespace)?.forEach((listener) => listener({ ...query }))
      },
      watch: (namespace, listener) => {
        const group = listeners.get(namespace) ?? new Set()
        group.add(listener)
        listeners.set(namespace, group)
        return () => group.delete(listener)
      },
    }
    const namespace = ref('roles-primary')
    const controlled = ref(false)
    const parentQuery = ref<RoleQuery>({ page: 8, pageSize: 10, search: 'controlled' })
    const updates: QueryValues[] = []
    const loads: QueryValues[] = []
    let collectionState: CollectionSlotProps<Role, RoleQuery> | undefined
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp(defineComponent({
      setup: () => () => {
        const table: TableProps<Role, RoleQuery> = {
          namespace: namespace.value,
          schema: z.object({ name: z.string() }),
          columns: { name: { label: 'Name' } },
          load: ({ query }: CollectionLoadContext<RoleQuery>) => {
            loads.push({ ...query })
            return { data: [{ name: `Role ${query.page}` }] }
          },
        }
        if (controlled.value) table.query = parentQuery.value
        return h(ListView, {
          title: 'Roles',
          table,
          'onUpdate:query': (query: QueryValues) => {
            updates.push(query)
            if (controlled.value) parentQuery.value = { ...query }
          },
        }, {
          collection: (state: CollectionSlotProps<Role, RoleQuery>) => {
            collectionState = state
            return h('div', [
              h('p', { 'data-query-page': '' }, String(state.query.page)),
              h('button', { 'data-increment-page': '', onClick: () => state.updateQuery({ page: Number(state.query.page) + 1 }) }, 'Next page'),
            ])
          },
        })
      },
    }))
    app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }] }))
    app.use(FrameworkPlugin, {
      adapters: { query: queryAdapter },
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })
    app.mount(host)
    apps.push(app)

    await frame()
    expect(loads).toHaveLength(1)
    expect(loads[0]).toMatchObject({ page: 2, search: 'primary' })
    host.querySelector<HTMLButtonElement>('[data-increment-page]')!.click()
    await frame()
    expect(loads).toHaveLength(2)
    expect(loads[1]).toMatchObject({ page: 3, search: 'primary' })
    expect(writes).toEqual([{ namespace: 'roles-primary', query: { page: 3, pageSize: 10, search: 'primary' } }])
    expect(updates).toEqual([{ page: 3, pageSize: 10, search: 'primary' }])

    namespace.value = 'roles-archive'
    await frame()
    expect(loads).toHaveLength(3)
    expect(loads[2]).toMatchObject({ page: 4, search: 'archive' })
    expect(collectionState?.query.page).toBe(4)

    host.querySelector<HTMLButtonElement>('[data-increment-page]')!.click()
    await frame()
    expect(loads).toHaveLength(4)
    expect(loads[3]).toMatchObject({ page: 5, search: 'archive' })
    expect(writes.at(-1)).toEqual({ namespace: 'roles-archive', query: { page: 5, pageSize: 10, search: 'archive' } })

    controlled.value = true
    await frame()
    expect(loads).toHaveLength(5)
    expect(loads[4]).toMatchObject({ page: 8, search: 'controlled' })
    host.querySelector<HTMLButtonElement>('[data-increment-page]')!.click()
    await frame()
    expect(loads).toHaveLength(6)
    expect(loads[5]).toMatchObject({ page: 9, search: 'controlled' })
    expect(parentQuery.value).toMatchObject({ page: 9, search: 'controlled' })
    expect(writes).toHaveLength(2)
    expect(updates.at(-1)).toEqual({ page: 9, pageSize: 10, search: 'controlled' })

    controlled.value = false
    await frame()
    expect(loads).toHaveLength(7)
    expect(loads[6]).toMatchObject({ page: 5, search: 'archive' })
    expect(updates).toHaveLength(3)

    restore('roles-archive', { page: 6, pageSize: 10, search: 'back' })
    await frame()
    expect(loads).toHaveLength(8)
    expect(loads[7]).toMatchObject({ page: 6, search: 'back' })
    expect(updates.at(-1)).toEqual({ page: 6, pageSize: 10, search: 'back' })
    expect(writes).toHaveLength(2)
    expect(host.querySelector<HTMLInputElement>('header input')?.value).toBe('back')
  })
})
