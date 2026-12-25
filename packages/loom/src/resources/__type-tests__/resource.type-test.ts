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

type ComplexRow = { id: number; name: string; tags: string[]; createdAt: Date; meta: { region: string }; items: { sku: string }[] }

defineTable<ComplexRow>({
  columns: {
    name: {},
    tags: {},
    createdAt: { format: 'date' },
    meta: { read: (row) => row.meta.region },
    items: { read: (row) => String(row.items.length) },
  },
})

defineTable<ComplexRow>({
  columns: {
    // @ts-expect-error Date column without format, read, renderer, or cell must fail at compile time.
    createdAt: {},
    // @ts-expect-error Object column without format, read, renderer, or cell must fail at compile time.
    meta: {},
    // @ts-expect-error Object array column without format, read, renderer, or cell must fail at compile time.
    items: {},
  },
})

defineDetail<ComplexRow>({
  fields: {
    name: {},
    tags: {},
    // @ts-expect-error Object field without format, read, or renderer must fail at compile time.
    meta: {},
  },
})

defineResource({
  key: 'complex-ok',
  identity: (row: ComplexRow) => row.id,
  fields: {
    createdAt: { display: { format: 'date' } },
    meta: { display: { read: (row) => row.meta.region } },
  },
  detail: {
    permission: null,
    load: ({ id }) => ({ id, name: 'A', tags: ['x'], createdAt: new Date(), meta: { region: 'us' }, items: [], extraObj: { a: 1 } }),
    fields: ['name', 'tags', 'createdAt', 'meta'],
  },
})

defineResource({
  key: 'complex-bad',
  identity: (row: ComplexRow) => row.id,
  detail: {
    permission: null,
    load: ({ id }) => ({ id, name: 'A', tags: ['x'], createdAt: new Date(), meta: { region: 'us' }, items: [], extraObj: { a: 1 } }),
    // @ts-expect-error Unconfigured object field from detail.load must fail at compile time.
    fields: ['name', 'extraObj'],
  },
})

type JoinedListRow = { id: number; name: string; joinedCount: number }
type JoinedDetailRow = JoinedListRow & { notes: string }

defineResource({
  key: 'joined-writes',
  identity: (row: JoinedListRow) => row.id,
  fields: { name: { label: 'Name', input: { renderer: 'text' } } },
  list: { permission: null, columns: ['name'], load: () => ({ data: [{ id: 1, name: 'A', joinedCount: 3 }] }) },
  detail: {
    permission: null,
    load: ({ id }): JoinedDetailRow => ({ id, name: 'A', joinedCount: 3, notes: 'detail note' }),
    fields: ['name', 'notes'],
  },
  create: {
    permission: null,
    schema,
    fields: ['name'],
    submit: (input: z.output<typeof schema>) => ({ id: 2, name: input.name }),
  },
  update: {
    permission: null,
    schema,
    fields: ['name'],
    load: ({ id }): JoinedDetailRow => ({ id, name: 'A', joinedCount: 3, notes: 'detail note' }),
    toDraft: (record) => ({ name: `${record.name}:${record.notes}` }),
    submit: async () => {},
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
