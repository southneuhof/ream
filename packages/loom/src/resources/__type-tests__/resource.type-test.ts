import { z } from 'zod'
import { defineDetail, defineResource, defineTable, useResource } from '../../index'
import type { AccessAdapter, Source, CollectionLoadContext, CollectionResult } from '../../index'

type Row = { id: number; name: string }
type Equal<L, R> = (<T>() => T extends L ? 1 : 2) extends (<T>() => T extends R ? 1 : 2) ? true : false
type Assert<T extends true> = T
const schema = z.object({ name: z.string() })
const table = defineTable<Row>({ columns: { name: { read: row => row.name } } })
const detail = defineDetail<Row>({ fields: { name: { read: row => row.name } } })
export const source: Source<CollectionLoadContext, CollectionResult<Row>> = {
  key: 'rows',
  operation: 'directory',
  load: () => ({ data: [{ id: 1, name: 'One' }] }),
}

const rows = defineResource({
  key: source.key,
  identity: (row: Row) => row.id,
  fields: { name: { label: 'Name', input: { renderer: 'text' } } },
  list: { permission: null, ...table, load: source.load },
  detail: { permission: null, ...detail, load: ({ id }) => ({ id, name: 'One' }) },
  update: {
    permission: null,
    schema,
    fields: ['name'],
    load: ({ id }) => ({ id, name: 'One' }),
    submit: (input: z.output<typeof schema>, { id }) => ({ id, ...input }),
  },
  actions: {
    rename: {
      permission: 'rows:rename',
      visible: ({ record, access }) => {
        type RecordType = Assert<Equal<typeof record, Row | undefined>>
        type AccessType = Assert<Equal<typeof access, AccessAdapter>>
        return record?.name !== undefined && access.allows({ operation: 'rename', permission: 'rows:rename', record })
      },
      run: (id: number, name: string) => ({ id, name }),
    },
    clear: {
      permission: (id: number) => id > 0 ? 'rows:clear' : null,
      route: { name: 'clear-row', params: (id) => ({ id }) },
      routePermission: 'rows:open',
      run: async (id: number) => id > 0,
    },
    directory: source,
  },
})

type ActionKeys = Assert<Equal<keyof NonNullable<typeof rows.actions>, 'rename' | 'clear' | 'directory'>>
type Clear = NonNullable<typeof rows.actions>['clear']
type ClearRoute = Assert<Equal<Clear['route']['name'], 'clear-row'>>
type ClearRoutePermission = Assert<Equal<Clear['routePermission'], 'rows:open'>>
type ClearPermissionArgs = Assert<Equal<Parameters<Clear['permission']>, [id: number]>>
type ReadAction = Assert<Equal<NonNullable<typeof rows.actions>['directory'], typeof source>>

defineResource({
  key: 'rows',
  identity: (row: Row) => row.id,
  actions: {
    // @ts-expect-error A command permission must be a policy or a callback.
    rename: { permission: true, run: (id: number) => id },
  },
})

defineResource({
  key: 'rows',
  identity: (row: Row) => row.id,
  actions: {
    // @ts-expect-error A routed command with a callback needs a route permission.
    clear: { permission: (id: number) => id > 0 ? 'rows:clear' : null, route: { name: 'clear-row' }, run: (id: number) => id },
  },
})

export function verifyResourceTypes() {
  const { commands, deleteRecord, invalidate } = useResource(rows)
  type CommandKeys = Assert<Equal<keyof typeof commands, 'rename' | 'clear'>>
  type RenameArgs = Assert<Equal<Parameters<typeof commands.rename.run>, [id: number, name: string]>>
  type RenameResult = Assert<Equal<ReturnType<typeof commands.rename.run>, Promise<Row>>>
  type ClearResult = Assert<Equal<ReturnType<typeof commands.clear.run>, Promise<boolean>>>
  void deleteRecord({ id: 1, name: 'One' })
  void invalidate(1)
}
