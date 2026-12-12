import { describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref, type Component } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { z } from 'zod'
import { FrameworkPlugin } from '../../../adapters/plugin'
import { createResourceRuntime, type ResourceRuntime } from '../../../adapters/resourceRuntime'
import type { FrameworkPluginOptions } from '../../../adapters/plugin'
import type { DetailViewReadyProps } from '../contracts'
import { createFrameworkQueryClient } from '../../../query/client'
import type { CollectionLoadContext } from '../../../contracts'
import { defineResource } from '../../../resources/defineResource'
import { useResource } from '../../../resources/useResource'
import DetailView from '../DetailView.vue'
import FormView from '../FormView.vue'
import ListView from '../ListView.vue'
import Table from '../../core/Table.vue'

type RecordRow = { id: number; name: string }
type Draft = { name: string }
const rowSchema = z.object({ id: z.number(), name: z.string() })
const draftSchema = z.object({ name: z.string() })
const displayFields = { name: { label: 'Name' } }
const formFields = { name: { renderer: 'text' } }


async function flush() {
  for (let count = 0; count < 8; count += 1) {
    await Promise.resolve()
    await nextTick()
  }
}

function mount(render: (runtime: ResourceRuntime) => ReturnType<typeof h>, options: Pick<FrameworkPluginOptions, 'adapters' | 'renderers'> = {}) {
  const queryClient = createFrameworkQueryClient({ retry: 0, staleTime: Infinity })
  const host = document.createElement('div')
  document.body.appendChild(host)
  const runtime = createResourceRuntime({ adapters: options.adapters, queryClient })
  const app = createApp(defineComponent({ setup: () => () => render(runtime) }))
  app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/', name: 'dashboard', component: { render: () => null } }] }))
  app.use(FrameworkPlugin, { runtime, renderers: options.renderers })
  app.mount(host)
  return { host, runtime, app, unmount: () => { app.unmount(); host.remove(); queryClient.clear() } }
}

function typeName(host: HTMLElement, value: string) {
  const input = host.querySelector<HTMLInputElement>('input')!
  input.value = value
  input.dispatchEvent(new Event('input'))
}

function save(view: ReturnType<typeof mount>, resource: ReturnType<typeof defineResource<RecordRow, number>>, draft: Draft) {
  return view.app.runWithContext(() => useResource(resource)).save('update', () => ({ id: 1, ...draft }), 1)
}

describe('resource cache ownership', () => {
  it('shares normalized requests and separates operations, scopes and principals', async () => {
    const principal = ref('first')
    const query = { search: ' Ada ', pageSize: 25 }
    const normalized = z.object({ search: z.string().trim().toLowerCase(), pageSize: z.number() })
    const load = vi.fn(({ query, searchParameters }: CollectionLoadContext<{ search: string }>) => ({
      data: [{ id: 1, name: `${principal.value}: ${searchParameters?.team}/${query.search}` }],
    }))
    const make = (key: string, operation: string, team: string, search: string) => ({
      key,
      columns: { name: {} },
      query: { ...query, search },
      source: { key: 'directory', operation, scope: { team, blank: '' }, load, querySchema: normalized },
    })
    const view = mount(() => h('div', [
      h(Table, make('trimmed', 'list', 'north', ' Ada ')),
      h(Table, make('normalized', 'list', 'north', 'ada')),
      h(Table, make('scope', 'list', 'south', 'ada')),
      h(Table, make('operation', 'archived', 'north', 'ada')),
    ]), { adapters: { principalKey: () => principal.value } })

    await vi.waitFor(() => expect(view.host.textContent?.match(/first: north\/ada/g)).toHaveLength(3))
    expect(load).toHaveBeenCalledTimes(3)
    expect(view.host.textContent).toContain('first: south/ada')
    principal.value = 'second'
    await vi.waitFor(() => expect(view.host.textContent?.match(/second: north\/ada/g)).toHaveLength(3))
    expect(view.host.textContent).toContain('second: south/ada')
    view.unmount()
  })

  it('refetches a mounted detail after a standard update', async () => {
    let name = 'Tax ID'
    const read = vi.fn(async () => ({ id: 1, name }))
    const records = defineResource({
      key: 'document-types',
      identity: (record: RecordRow) => record.id,
      detail: {
        permission: null,
        schema: rowSchema,
        fields: displayFields,
        load: async () => read(),
      },
      update: {
        permission: null,
        load: read,
        schema: draftSchema,
        fields: formFields,
        submit: async (draft: Draft, { id }) => ({ id, ...draft }),
      },
    })
    const view = mount((runtime) => h(DetailView, { resource: records, id: 1 }))

    await vi.waitFor(() => expect(view.host.textContent).toContain('Tax ID'))
    name = 'Tax ID Card'
    await save(view, records, { name })
    await vi.waitFor(() => {
      expect(read).toHaveBeenCalledTimes(2)
      expect(view.host.textContent).toContain('Tax ID Card')
    })
    view.unmount()
  })

  it('shares a cached detail read with body content and sibling panels', async () => {
    const read = vi.fn(async () => ({ id: 1, name: 'Cached user' }))
    const resource = defineResource({
      key: 'cached-detail-body',
      identity: (record: RecordRow) => record.id,
      detail: { permission: null, schema: rowSchema, fields: displayFields, load: read },
    })
    const visible = ref(true)
    const body = ({ record, detail }: DetailViewReadyProps<RecordRow>) => h('section', [
      h('p', { class: 'main-record' }, record.name),
      h('aside', { class: 'sibling-panel' }, detail.data.name),
    ])
    const view = mount((runtime) => visible.value
      ? h(DetailView as Component, { resource: resource, id: 1 }, { body })
      : h('p', { class: 'detail-unmounted' }, 'Detail hidden'))

    await vi.waitFor(() => {
      expect(view.host.querySelector('.main-record')?.textContent).toBe('Cached user')
      expect(view.host.querySelector('.sibling-panel')?.textContent).toBe('Cached user')
    })
    expect(read).toHaveBeenCalledOnce()

    visible.value = false
    await vi.waitFor(() => expect(view.host.querySelector('.detail-unmounted')).not.toBeNull())

    visible.value = true
    await vi.waitFor(() => {
      expect(view.host.querySelector('.main-record')?.textContent).toBe('Cached user')
      expect(view.host.querySelector('.sibling-panel')?.textContent).toBe('Cached user')
    })
    expect(read).toHaveBeenCalledOnce()
    view.unmount()
  })

  it('refreshes inactive detail and reopened form data while preserving a mounted draft', async () => {
    let name = 'Tax ID'
    const read = vi.fn(async () => ({ id: 1, name }))
    const records = defineResource({
      key: 'documents',
      identity: (record: RecordRow) => record.id,
      detail: {
        permission: null,
        schema: rowSchema,
        fields: displayFields,
        load: read,
      },
      update: {
        permission: null,
        load: read,
        schema: draftSchema,
        fields: formFields,
        submit: async (draft: Draft, { id }) => { name = draft.name; return { id, name } },
      },
    })
    const surface = ref<'detail' | 'form' | 'empty'>('detail')
    const component = (runtime: ResourceRuntime) => surface.value === 'detail'
      ? h(DetailView, { resource: records, id: 1 })
      : surface.value === 'form' ? h(FormView, { resource: records, mode: 'edit', id: 1, defaultTo: false }) : h('div')
    const view = mount(component)

    await vi.waitFor(() => expect(view.host.textContent).toContain('Tax ID'))
    surface.value = 'form'
    await vi.waitFor(() => expect(view.host.querySelector<HTMLInputElement>('input')?.value).toBe('Tax ID'))
    typeName(view.host, 'Tax ID Card')
    view.host.querySelector('form')!.dispatchEvent(new Event('submit'))
    await vi.waitFor(() => expect(name).toBe('Tax ID Card'))
    surface.value = 'detail'
    await vi.waitFor(() => expect(view.host.textContent).toContain('Tax ID Card'))
    expect(read).toHaveBeenCalledTimes(3)

    surface.value = 'form'
    await vi.waitFor(() => expect(view.host.querySelector<HTMLInputElement>('input')?.value).toBe('Tax ID Card'))
    surface.value = 'empty'
    await flush()
    name = 'Tax ID Document'
    await save(view, records, { name })
    surface.value = 'form'
    await vi.waitFor(() => expect(view.host.querySelector<HTMLInputElement>('input')?.value).toBe('Tax ID Document'))
    typeName(view.host, 'Unsaved name')
    const readsBeforeWrite = read.mock.calls.length
    name = 'Server name'
    await save(view, records, { name })
    expect(read).toHaveBeenCalledTimes(readsBeforeWrite)
    expect(view.host.querySelector<HTMLInputElement>('input')?.value).toBe('Unsaved name')
    view.unmount()
  })

  it('refetches two custom lists and keeps their query values separate', async () => {
    const calls: number[] = []
    const records = defineResource({
      key: 'list-records',
      identity: (record: RecordRow) => record.id,
      list: {
        permission: null,
        schema: rowSchema,
        columns: displayFields,
        load: async ({ query }) => { calls.push(Number(query.page)); return { data: [{ id: 1, name: `Page ${query.page}` }] } },
      },
      update: {
        permission: null,
        load: async () => ({ id: 1, name: 'Changed' }),
        schema: draftSchema,
        fields: formFields,
        submit: async (draft: Draft, { id }) => ({ id, ...draft }),
      },
    })
    const view = mount((runtime) => h('div', [
      h(ListView as Component, { resource: records, namespace: 'first', query: { page: 1 }, key: 'first' }),
      h(ListView as Component, { resource: records, namespace: 'second', query: { page: 2 }, key: 'second' }),
    ]))
    await vi.waitFor(() => {
      expect(calls).toEqual([1, 2])
      expect(view.host.textContent).toContain('Page 1')
      expect(view.host.textContent).toContain('Page 2')
    })
    await save(view, records, { name: 'Changed' })
    await vi.waitFor(() => expect(calls).toEqual([1, 2, 1, 2]))
    view.unmount()
  })

  it('isolates record and resource invalidation', async () => {
    const first = vi.fn(async ({ id }: { id: number }) => ({ id, name: `First ${id}` }))
    const second = vi.fn(async ({ id }: { id: number }) => ({ id, name: `Second ${id}` }))
    const resource = defineResource({
      key: 'first',
      identity: (record: RecordRow) => record.id,
      detail: { permission: null, schema: rowSchema, fields: displayFields, load: first },
      update: { permission: null, load: async () => ({ id: 1, name: 'Changed' }), schema: draftSchema, fields: formFields, submit: async (draft: Draft, { id }) => ({ id, ...draft }) },
    })
    const other = defineResource({
      key: 'second',
      identity: (record: RecordRow) => record.id,
      detail: { permission: null, schema: rowSchema, fields: displayFields, load: second },
    })
    const view = mount((runtime) => h('div', [
      h(DetailView, { resource: resource, id: 1, key: 'first-1' }),
      h(DetailView, { resource: resource, id: 2, key: 'first-2' }),
      h(DetailView, { resource: other, id: 1, key: 'second-1' }),
    ]))
    await vi.waitFor(() => {
      expect(first).toHaveBeenCalledTimes(2)
      expect(second).toHaveBeenCalledTimes(1)
      expect(view.host.textContent).toContain('First 1')
      expect(view.host.textContent).toContain('First 2')
      expect(view.host.textContent).toContain('Second 1')
    })
    await save(view, resource, { name: 'Changed' })
    await vi.waitFor(() => expect(first).toHaveBeenCalledTimes(3))
    expect(second).toHaveBeenCalledTimes(1)
    expect(first.mock.calls.filter(([context]) => context.id === 2)).toHaveLength(1)
    view.unmount()
  })

  it('keeps display and form variants separate and applies write invalidation rules', async () => {
    let stored: RecordRow | undefined = { id: 1, name: 'Value' }
    const read = vi.fn(async () => stored)
    const variantFields = { name: { label: 'Name', renderer: 'detail-token' } }
    const records = defineResource({
      key: 'variants',
      identity: (record: RecordRow) => record.id,
      detail: { permission: null, schema: rowSchema, fields: variantFields, load: read },
      update: {
        permission: null,
        load: read,
        schema: draftSchema,
        fields: formFields,
        submit: async (draft: Draft, { id }) => ({ id, ...draft }),
      },
      delete: { permission: null, run: async () => { stored = undefined } },
    })
    const Token = defineComponent({ props: { value: null }, setup: (props) => () => h('span', { 'data-token': '' }, String(props.value)) })
    const visible = ref(true)
    const view = mount(
      () => visible.value ? h('div', [h(DetailView, { resource: records, id: 1 }), h(FormView, { resource: records, mode: 'edit', id: 1, defaultTo: false })]) : h('div'),
      {
        renderers: { display: { 'detail-token': Token } },
      },
    )
    await vi.waitFor(() => {
      expect(read).toHaveBeenCalledTimes(2)
      expect(view.host.querySelector('[data-token]')?.textContent).toBe('Value')
      expect(view.host.querySelector<HTMLInputElement>('input')?.value).toBe('Value')
    })
    await expect(view.app.runWithContext(() => useResource(records)).save('update', () => { throw new Error('No') }, 1)).rejects.toThrow('No')
    await flush()
    expect(read).toHaveBeenCalledTimes(2)
    await view.app.runWithContext(() => useResource(records)).deleteRecord({ id: 1, name: 'Value' })
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    expect(view.runtime.queryClient.getQueriesData({ queryKey: ['resource', records.key, 'detail', 1] })).toEqual([])
    visible.value = false
    await flush()
    visible.value = true
    await vi.waitFor(() => expect(view.host.textContent).toContain('Record not found.'))
    expect(view.host.querySelector('[data-token]')).toBeNull()
    expect(view.host.querySelector('input')).toBeNull()
    view.unmount()
  })
})
