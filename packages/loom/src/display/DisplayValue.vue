<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TContext extends object = {}">
import { computed } from 'vue'
import StatusChip from '../components/base/StatusChip.vue'
import { isPrimitiveArray, type ResolvedDisplayField } from './resolveDisplay'
import { useRendererRegistry } from '../renderers/registry'

const props = defineProps<{
  value: unknown
  record: TRecord
  field: ResolvedDisplayField<TRecord, TContext>
  index?: number
}>()

const renderers = useRendererRegistry('display')
const renderer = computed(() => (props.field.renderer ? renderers.require(props.field.renderer) : undefined))
const primitiveItems = computed(() => (isPrimitiveArray(props.value) ? props.value : undefined))
const isMultilineText = computed(() => typeof props.value === 'string' && props.value.includes('\n'))
</script>

<template>
  <component :is="renderer" v-if="renderer" v-bind="field.props" :value="value" :record="record" :field="field" :index="index" />
  <div v-else-if="primitiveItems?.length" class="flex flex-wrap gap-1">
    <StatusChip v-for="(item, idx) in primitiveItems" :key="idx" color="neutral" variant="tonal" :label="String(item)" />
  </div>
  <template v-else-if="primitiveItems">-</template>
  <span v-else-if="isMultilineText" class="whitespace-pre-line">{{ value }}</span>
  <template v-else>{{ value ?? '-' }}</template>
</template>
