<script setup lang="ts" generic="T extends object">
import { computed, ref, watch } from 'vue'
import { TableContent, type TableColumn, type QueryValues } from '@southneuhof/loom'

const props = defineProps<{
  title: string
  note?: string
  columns: Record<string, TableColumn<NoInfer<T>>>
  rows: readonly T[]
  rowKey: (row: T) => string
  empty: string
}>()
const slots = defineSlots<{
  [name: string]: (scope: { record: T }) => unknown
}>()

const defaultPageSize = 10
const query = ref({ page: 1, pageSize: defaultPageSize })
const records = computed(() => {
  const { page, pageSize } = query.value
  return props.rows.slice((page - 1) * pageSize, page * pageSize)
})
watch(() => props.rows, () => { query.value.page = 1 })

function updateQuery({ page, pageSize }: QueryValues) {
  query.value = { page: Number(page), pageSize: Number(pageSize) }
}
</script>

<template>
  <section class="min-w-0" :aria-label="title">
    <p v-if="note" class="py-2 text-xs text-on-surface-variant">{{ note }}</p>
    <TableContent
      :columns="columns"
      :records="records"
      :row-key="rowKey"
      :empty="!rows.length"
      :loading="false"
      :query="query"
      :meta="{ total: rows.length, totalPage: Math.ceil(rows.length / query.pageSize) }"
      :pagination="rows.length > defaultPageSize ? 'always' : false"
      @update:query="updateQuery"
    >
      <template #empty><p>{{ empty }}</p></template>
      <template v-for="(_, name) in slots" #[name]="{ record }">
        <slot :name="name" :record="record" />
      </template>
    </TableContent>
  </section>
</template>
