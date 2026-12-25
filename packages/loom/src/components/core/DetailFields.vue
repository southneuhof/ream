<script setup lang="ts" generic="TRecord extends object, TContext extends object">
import { computed } from 'vue'
import type { DetailDefinition, DetailFieldEntry } from '../../details'
import DisplayValue from '../../display/DisplayValue.vue'
import { useDisplayFormatters } from '../../display/formatters'
import { groupSections, resolveDisplayFields, resolveDisplayValue } from '../../display/resolveDisplay'

const props = defineProps<DetailDefinition<TRecord, Readonly<Record<string, DetailFieldEntry<TRecord, TContext>>>, TContext> & { record: TRecord }>()
const formatters = useDisplayFormatters()
const sectionedEntries = computed(() => {
  const fields = resolveDisplayFields({ surface: 'detail', formatters, entries: props.fields, labels: props.labels, record: props.record, context: props.context })
  return groupSections(fields.map(field => ({ field, value: resolveDisplayValue(props.record, field) })), entry => entry.field.key, props.sections)
})
const emphasisClass = (emphasis?: string) => emphasis === 'strong' ? 'font-semibold text-on-surface' : emphasis === 'muted' ? 'text-on-surface-variant' : 'text-on-surface'
</script>

<template>
  <table class="w-full border-collapse">
    <tbody>
      <template v-for="(group, groupIndex) in sectionedEntries" :key="group.key">
        <tr v-if="groupIndex > 0 && group.title" aria-hidden="true" class="is-detail-section-spacer"><td colspan="3" class="h-3 p-0" /></tr>
        <tr v-if="group.title" class="is-detail-section">
          <th colspan="3" scope="colgroup" class="text-left text-xs font-semibold uppercase tracking-wide text-on-surface-variant" :class="groupIndex === 0 ? 'pb-2 pt-0.5' : 'border-t border-outline-variant pb-2 pt-4'">
            <div>{{ group.title }}</div>
            <p v-if="group.description" class="mt-0.5 text-xs font-normal normal-case tracking-normal text-on-surface-variant">{{ group.description }}</p>
          </th>
        </tr>
        <tr v-for="entry in group.entries" :key="entry.field.key">
          <th scope="row" class="w-px whitespace-nowrap py-1 pe-3 text-left align-center text-sm font-normal text-on-surface">{{ entry.field.label }}</th>
          <td aria-hidden="true" class="w-px whitespace-nowrap py-1 pe-3 align-top text-on-surface-variant">:</td>
          <td class="min-w-0 break-words py-1 text-sm" :class="emphasisClass(entry.field.emphasis)">
            <slot v-if="$slots[`value:${entry.field.key}`]" :name="`value:${entry.field.key}`" :value="entry.value" :record="props.record" :field="entry.field" />
            <DisplayValue v-else :value="entry.value" :record="props.record" :field="entry.field" />
          </td>
        </tr>
      </template>
    </tbody>
  </table>
</template>
