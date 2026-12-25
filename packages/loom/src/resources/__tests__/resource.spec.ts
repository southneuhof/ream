import { createApp } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { FrameworkPlugin } from '../../plugin'
import { collectionKey, createFrameworkQueryClient } from '../../query/client'
import { createResourceRouteAccess, defineResource } from '../define'
import { useResource } from '../useResource'

type Row = { id: string; allowedOperations?: string[] }

describe('resource commands', () => {
  it('enforces route policy, argument permissions, multi-grants, vetoes, and server row grants', async () => {
    const granted = new Set(['records.open', 'records.assign', 'read'])
    const access = { allows: ({ permission }: { permission?: string | null }) => granted.has(permission ?? '') }
    const run = vi.fn(async (id: string, assigned: boolean) => ({ id, assigned }))
    const resource = defineResource({
      key: 'assignments',
      identity: (record: Row) => record.id,
      actions: {
        set: {
          permission: (_id: string, assigned: boolean) => (assigned ? 'records.assign' : 'records.unassign'),
          route: { name: 'assignments' },
          routePermission: 'records.open',
          run,
        },
        inspect: { route: { name: 'inspection' }, permission: ['audit', 'read'], run: async () => undefined },
        preview: { route: { name: 'preview' }, permission: null, run: async () => undefined },
      },
    })
    const app = createApp({}).use(FrameworkPlugin, { adapters: { access } })
    const { commands } = app.runWithContext(() => useResource(resource))
    const evaluate = createResourceRouteAccess([resource])
    const deniedRow = commands.set.withContext({ record: { id: 'one', allowedOperations: ['detail'] } })
    const allowedRow = commands.set.withContext({ record: { id: 'one', allowedOperations: ['set'] } })

    expect(evaluate('assignments', access)).toBe(true)
    await expect(deniedRow.run('one', true)).rejects.toThrow('not allowed')
    await expect(allowedRow.run('one', false)).rejects.toThrow('not allowed')
    expect(run).not.toHaveBeenCalled()
    await expect(allowedRow.run('one', true)).resolves.toEqual({ id: 'one', assigned: true })

    expect(evaluate('inspection', access)).toBe(false)
    granted.add('audit')
    expect(evaluate('inspection', access)).toBe(true)
    expect(evaluate('preview', access)).toBe(false)
    expect(evaluate('preview', { allows: ({ operation, permission }) => operation === 'preview' && permission === null })).toBe(true)
  })

  it('invalidates related queries only after a confirmed write', async () => {
    const client = createFrameworkQueryClient({ staleTime: Infinity })
    const queryKey = collectionKey({ resource: 'totals' })
    let total = 5
    const read = () => client.fetchQuery({ queryKey, queryFn: () => total })
    const resource = defineResource({
      key: 'entries',
      identity: (record: Row) => record.id,
      actions: {
        add: {
          permission: null,
          invalidates: ['totals'],
          run: (value: number) => {
            if (value < 0) throw new Error('Value rejected')
            total += value
          },
        },
      },
    })
    const app = createApp({}).use(FrameworkPlugin, { queryClient: client })
    const { commands } = app.runWithContext(() => useResource(resource))

    await expect(read()).resolves.toBe(5)
    await expect(commands.add.run(-1)).rejects.toThrow('Value rejected')
    expect(client.getQueryState(queryKey)?.isInvalidated).toBe(false)
    await commands.add.run(3)
    await expect(read()).resolves.toBe(8)
    client.clear()
  })

  it('saves partial create rows and void update results while invalidating by record identity', async () => {
    type Enriched = { id: string; name: string; count: number }
    const client = createFrameworkQueryClient({ staleTime: Infinity })
    const listKey = collectionKey({ resource: 'zones' })
    let version = 1
    const readList = () => client.fetchQuery({ queryKey: listKey, queryFn: () => version })
    const resource = defineResource({
      key: 'zones',
      identity: (record: Enriched) => record.id,
      create: { permission: null, schema: z.object({}), fields: [], submit: async () => ({ id: 'z2', name: 'Bay 2' }) },
      update: { permission: null, schema: z.object({}), fields: [], load: async () => ({ id: 'z1', name: 'Bay 1', count: 2 }), submit: async () => {} },
    })
    const app = createApp({}).use(FrameworkPlugin, { queryClient: client })
    const api = app.runWithContext(() => useResource(resource))

    await expect(readList()).resolves.toBe(1)
    version = 2
    await expect(api.save('create', () => ({ id: 'z2', name: 'Bay 2' }))).resolves.toEqual({ id: 'z2', name: 'Bay 2' })
    await expect(readList()).resolves.toBe(2)

    version = 3
    await expect(api.save('update', () => undefined, 'z1', { id: 'z1', name: 'Bay 1', count: 2 })).resolves.toBeUndefined()
    await expect(readList()).resolves.toBe(3)
    client.clear()
  })
})
