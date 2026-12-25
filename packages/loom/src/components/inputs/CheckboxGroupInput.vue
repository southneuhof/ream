<script setup lang="ts">
import { computed, type PropType } from 'vue'
import { Button, Chip, ChipGroup } from '@southneuhof/loom-m3-vue'
import { isRecord } from '../../contracts'
import LoadingState from '../base/LoadingState.vue'
import { commonProps } from './commonprops'
import BaseInput from './BaseInput.vue'
import Checkbox from './CheckboxInput.vue'
import { optionProps, useOptionSelection, useOptionSource } from './useOptionSource'

const props = defineProps({
  variant: { type: String as PropType<'native' | 'chip'>, default: 'native' },
  ...optionProps, ...commonProps,
})
const modelValue = defineModel<Array<string | number | Record<string, unknown>>>({ default: () => [] })
const source = useOptionSource(props)
const { options: data, staticKeys, loading, error, refresh } = source
const identity = (value: unknown, pick = props.pick) => isRecord(value) ? value[pick] : value
const { setModelValue, watchSelection } = useOptionSelection(modelValue, () => source.context(), (value, { pick }) => (value ?? []).flatMap((item) => [typeof item, identity(item, pick)]))
const selectedIds = computed(() => modelValue.value.map((value) => identity(value)))
const selectedIndexes = computed(() => data.value.flatMap((item, index) => (selectedIds.value.some((id) => Object.is(id, item[props.pick])) ? [String(index)] : [])))

watchSelection(({ change, model }) => {
  if (change === 'static') setModelValue((model ?? []).filter((value) => staticKeys.value?.some((key) => Object.is(key, identity(value)))))
  else if (change === 'stale') setModelValue([])
})

function toggle(item: Record<string, unknown>) {
  if (props.disabled) return
  const current = modelValue.value ?? []
  const remaining = current.filter((value) => !Object.is(identity(value), item[props.pick]))
  setModelValue(remaining.length !== current.length ? remaining : [...current, item])
}

function selectIndexes(values: string | string[] | undefined) {
  if (props.disabled) return
  const next = new Set(Array.isArray(values) ? values : values ? [values] : [])
  const currentById = new Map((modelValue.value ?? []).map((value) => [identity(value), value]))
  setModelValue(data.value.flatMap((item, index) => (next.has(String(index)) ? [currentById.get(item[props.pick]) ?? item] : [])))
}
</script>

<template>
  <BaseInput v-bind="props" group-label v-slot="{ controlBindings }">
    <LoadingState v-if="loading" size="sm" label="Loading options…" />
    <p v-else-if="error" class="flex items-center gap-2 text-sm text-error"><span>{{ error.message }}</span><Button type="button" variant="text" @click="refresh">Try again</Button></p>
    <ChipGroup v-else-if="variant === 'chip'" selection="multiple" :model-value="selectedIndexes" :disabled="props.disabled"
      v-bind="{ 'aria-label': typeof $attrs['aria-label'] === 'string' ? $attrs['aria-label'] : undefined, 'aria-labelledby': typeof $attrs['aria-labelledby'] === 'string' ? $attrs['aria-labelledby'] : label ? `${controlBindings.id}-label` : undefined, 'aria-describedby': controlBindings['aria-describedby'], 'aria-invalid': controlBindings['aria-invalid'] }"
      @update:model-value="selectIndexes">
      <Chip v-for="(item, index) in data" :key="index" variant="filter" :value="String(index)">{{ String(item[view] ?? '') }}</Chip>
    </ChipGroup>
    <div v-else role="group" :aria-labelledby="typeof $attrs['aria-labelledby'] === 'string' ? $attrs['aria-labelledby'] : label ? `${controlBindings.id}-label` : undefined"
      :aria-describedby="controlBindings['aria-describedby']" :aria-required="controlBindings['aria-required']" :aria-invalid="controlBindings['aria-invalid']"
      class="grid gap-4 grid-dynamic-[250px]">
      <Checkbox v-for="(item, index) in data" :key="index" v-bind="{ ...controlBindings, id: index === 0 ? controlBindings.id : undefined, required: false }"
        :description="String(item[view] ?? '')" :on-toggle="() => toggle(item)" :model-value="selectedIds.some((id) => Object.is(id, item[pick]))" />
    </div>
  </BaseInput>
</template>
