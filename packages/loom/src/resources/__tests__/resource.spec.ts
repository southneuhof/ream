import { createApp } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { FrameworkPlugin } from '../../adapters/plugin'
import { createFrameworkQueryClient } from '../../query/client'
import { collectionKey } from '../../query/keys'
import { createResourceRouteAccess } from '../access'
import { defineResource } from '../defineResource'
import { useResource } from '../useResource'

type Row = { id: string; allowedOperations?: string[] }

describe('resource commands', () => {
  it('combines route policy, argument permissions and server row grants', async () => {
    const granted = new Set(['records.open', 'records.assign'])
    const access = { allows: ({ permission }: { permission?: string | null }) => !permission || granted.has(permission) }
    const run = vi.fn(async (id: string, assigned: boolean) => ({ id, assigned }))
    const resource = defineResource({
      key: 'assignments',
      identity: (record: Row) => record.id,
      actions: {
        set: {
          permission: (_id: string, assigned: boolean) => assigned ? 'records.assign' : 'records.unassign',
          route: { name: 'assignments' },
          routePermission: 'records.open',
          run,
        },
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
    granted.delete('records.open')
    expect(evaluate('assignments', access)).toBe(false)
    expect(allowedRow.can('one', true)).toBe(true)
  })

  it('refreshes related data only after a confirmed write', async () => {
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
})
