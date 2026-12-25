import { describe, expect, it, vi } from 'vitest'
import { h, ref, type Component } from 'vue'
import { z } from 'zod'
import { flush, mountCore } from '../../core/__tests__/harness'
import { createResourceRuntime } from '../../../runtime'
import type { FrameworkPluginOptions } from '../../../plugin'
import { createFrameworkQueryClient } from '../../../query/client'
import type { CollectionLoadContext } from '../../../contracts'
import { defineResource } from '../../../resources/define'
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
const mount = (render: () => ReturnType<typeof h>, options: Pick<FrameworkPluginOptions, 'adapters'> = {}) =>
  mountCore({ render }, {}, { runtime: createResourceRuntime({ adapters: options.adapters, queryClient: createFrameworkQueryClient({ retry: 0, staleTime: Infinity }) }) })

describe('resource cache ownership', () => {
  it('shares normalized requests and partitions cache by operation, scope, and principal', async () => {
    const principal = ref('first')
    const normalized = z.object({ search: z.string().trim().toLowerCase(), pageSize: z.number() })
    const load = vi.fn(({ query, searchParameters }: CollectionLoadContext<{ search: string }>) => ({
      data: [{ id: 1, name: `${principal.value}: ${searchParameters?.team}/${query.search}` }],
    }))
    const make = (key: string, operation: string, team: string, search: string) => ({
      key, columns: { name: {} }, query: { search, pageSize: 25 },
      source: { key: 'directory', operation, scope: { team }, load, querySchema: normalized },
    })
    const view = mount(() => h('div', [
      h(Table, make('trimmed', 'list', 'north', ' Ada ')), h(Table, make('normalized', 'list', 'north', 'ada')),
      h(Table, make('scope', 'list', 'south', 'ada')), h(Table, make('operation', 'archived', 'north', 'ada')),
    ]), { adapters: { principalKey: () => principal.value } })
    await vi.waitFor(() => expect(view.host.textContent?.match(/first: north\/ada/g)).toHaveLength(3))
    expect(load).toHaveBeenCalledTimes(3)
    principal.value = 'second'
    await vi.waitFor(() => expect(view.host.textContent?.match(/second: north\/ada/g)).toHaveLength(3))
  })

  it('invalidates affected detail and list views on update while keeping unrelated records and drafts intact', async () => {
    let stored = 'Initial'
    const readRecord = vi.fn(async ({ id }: { id: number }) => ({ id, name: id === 1 ? stored : `Other ${id}` }))
    const readOther = vi.fn(async ({ id }: { id: number }) => ({ id, name: `Foreign ${id}` }))
    const listCalls: number[] = []
    const resource = defineResource({
      key: 'documents', identity: (r: RecordRow) => r.id,
      list: { permission: null, schema: rowSchema, columns: displayFields, load: async ({ query }) => { listCalls.push(Number(query.page)); return { data: [{ id: 1, name: `${stored}-${query.page}` }] } } },
      detail: { permission: null, schema: rowSchema, fields: displayFields, load: readRecord },
      update: { permission: null, load: readRecord, schema: draftSchema, fields: formFields, submit: async (d: Draft, { id }) => { stored = d.name; return { id, name: stored } } },
    })
    const other = defineResource({ key: 'other-resource', identity: (r: RecordRow) => r.id, detail: { permission: null, schema: rowSchema, fields: displayFields, load: readOther } })
    const view = mount(() => h('div', [
      h(ListView as Component, { resource, namespace: 'p1', query: { page: 1 }, key: 'p1' }),
      h(DetailView, { resource, id: 1, key: 'd1' }), h(DetailView, { resource, id: 2, key: 'd2' }),
      h(DetailView, { resource: other, id: 1, key: 'o1' }), h(FormView, { resource, mode: 'edit', id: 1, defaultTo: false, key: 'f1' }),
    ]))
    await vi.waitFor(() => {
      expect(view.host.textContent).toContain('Initial-1')
      expect(view.host.querySelector<HTMLInputElement>('form input')?.value).toBe('Initial')
    })
    const input = view.host.querySelector<HTMLInputElement>('form input')!
    input.value = 'Unsaved draft'
    input.dispatchEvent(new Event('input'))
    stored = 'Updated'
    await view.app.runWithContext(() => useResource(resource)).save('update', () => ({ id: 1, name: stored }), 1)
    await vi.waitFor(() => { expect(view.host.textContent).toContain('Updated-1'); expect(listCalls).toEqual([1, 1]) })
    expect(readOther).toHaveBeenCalledOnce()
    expect(readRecord.mock.calls.filter(([ctx]) => ctx.id === 2)).toHaveLength(1)
    expect(input.value).toBe('Unsaved draft')
  })

  it('skips invalidation on failed write and evicts removed record cache on delete', async () => {
    let stored: RecordRow | undefined = { id: 1, name: 'Value' }
    const read = vi.fn(async () => stored)
    const resource = defineResource({
      key: 'eviction', identity: (r: RecordRow) => r.id,
      detail: { permission: null, schema: rowSchema, fields: displayFields, load: read },
      update: { permission: null, load: read, schema: draftSchema, fields: formFields, submit: async (d: Draft, { id }) => ({ id, ...d }) },
      delete: { permission: null, run: async () => { stored = undefined } },
    })
    const visible = ref(true)
    const view = mount(() => (visible.value ? h(DetailView, { resource, id: 1 }) : h('div')))
    await vi.waitFor(() => expect(view.text()).toContain('Value'))
    await expect(view.app.runWithContext(() => useResource(resource)).save('update', () => { throw new Error('No') }, 1)).rejects.toThrow('No')
    await flush()
    expect(read).toHaveBeenCalledOnce()
    await view.app.runWithContext(() => useResource(resource)).deleteRecord({ id: 1, name: 'Value' })
    expect(view.runtime.queryClient.getQueriesData({ queryKey: ['resource', resource.key, 'detail', 1] })).toEqual([])
    visible.value = false; await flush(); visible.value = true
    await vi.waitFor(() => expect(view.text()).toContain('Record not found.'))
  })
})
