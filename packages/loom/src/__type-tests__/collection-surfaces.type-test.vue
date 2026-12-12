<script setup lang="ts">
import { z } from 'zod/v4'
import { defineForm, defineResource, ListView, TreeTable } from '../index'
import type { CollectionLoadContext, ListFilters, QueryValues } from '../index'

interface Node {
  id: string
  children: Node[]
}

const nodes: Node[] = [{ id: 'root', children: [{ id: 'child', children: [] }] }]
const columns = { id: {} }
const load = async (_context?: CollectionLoadContext<object>) => ({ data: nodes })
const identity = (node: Node) => node.id
const resource = defineResource({
  key: 'nodes',
  identity,
  list: { permission: null, columns, load },
})
resource.list?.load({ query: {} })

const querySchema = z.object({ minimum: z.number().optional() })
type FilterQuery = z.output<typeof querySchema>
const resourceWithQuery = defineResource({
  key: 'nodes-with-query',
  identity,
  list: { permission: null, columns, load, querySchema },
})

const filters: ListFilters<FilterQuery> = {
  ...defineForm({ schema: querySchema, fields: { minimum: { renderer: 'number' } } }),
  queryKeys: ['minimum'],
  toDraft: ({ minimum }) => ({ minimum: typeof minimum === 'number' ? minimum : undefined }),
}

const transformedFilters = {
  ...defineForm({
    schema: z.object({ minimum: z.string() }).transform(({ minimum }) => ({ minimum: Number(minimum) })),
    fields: { minimum: { renderer: 'text' } },
  }),
  queryKeys: ['minimum'] as const,
  toDraft: ({ minimum }: Readonly<QueryValues>) => ({ minimum: typeof minimum === 'number' ? String(minimum) : '' }),
}
</script>

<template>
  <TreeTable
    :data="nodes"
    :columns="columns"
    tree-column="id"
    :children="record => record.children"
    :row-key="record => record.id.toUpperCase()"
    :subtree-footer-rows="({ record }) => [{ key: record.id, cells: { id: { text: record.children.length } } }]"
  >
    <template #cell:id="{ record }">{{ identity(record) }}</template>
  </TreeTable>
  <ListView :resource="resource" :filters="filters" />
  <ListView :resource="resource" :filters="transformedFilters" />
  <ListView :resource="resourceWithQuery" :filters="filters" />
  <ListView :resource="resourceWithQuery" :filters="transformedFilters" />
</template>
