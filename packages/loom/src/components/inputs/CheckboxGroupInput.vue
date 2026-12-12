<script setup lang="ts">
import type { PropType } from 'vue'
import type { OptionReadSource } from './useOptionSource'
import type { OptionLoad } from '../../contracts/load'
import type { QueryNamespace } from '../../query/contracts'
import LoadingState from '../base/LoadingState.vue'
import { commonProps } from './commonprops'
import BaseInput from './BaseInput.vue'
import Checkbox from './CheckboxInput.vue'
import { sameOptionKeys, sameOptionSourceContext, useOptionSelection, useOptionSource } from './useOptionSource'

type Option = Record<string, unknown>
type ModelValue = Array<string | number | Record<string, unknown>>
type SelectionContext = ReturnType<typeof readContext>

const props = defineProps({
  pick: { type: String, default: 'id' },
  view: { type: String, default: 'name' },
  searchParameters: { type: Object as PropType<Record<string, unknown>>, default: () => ({}) },
  data: Array as PropType<readonly Option[]>,
  load: Function as PropType<OptionLoad<Option>>,
  source: Object as PropType<OptionReadSource<Option>>,
  resource: String as PropType<string>,
  namespace: String as PropType<QueryNamespace>,
  uniqueIDAs: String,
  ...commonProps,
})
const modelValue = defineModel<ModelValue>({ default: () => [] })
const source = useOptionSource(props, (options) => options.map((item) => item[props.pick]))
const { options: data, loading, error, refresh } = source

function identity(value: unknown, pick = props.pick, uniqueIDAs = props.uniqueIDAs): unknown {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  const item = value as Record<string, unknown>
  return uniqueIDAs && item[pick] === undefined ? item[uniqueIDAs] : item[pick]
}

function readContext() {
  return {
    source: source.externalContext.value,
    pick: props.pick,
    uniqueIDAs: props.uniqueIDAs,
  }
}

const { setModelValue, watchSelection } = useOptionSelection({
  model: modelValue,
  readContext,
  sameContext: (left, right) => left.pick === right.pick && left.uniqueIDAs === right.uniqueIDAs
    && sameOptionSourceContext(left.source, right.source),
  isStatic: (context) => context.source.mode === 'data',
  identify: (value, { pick, uniqueIDAs }: SelectionContext) => (value ?? []).flatMap((item) => [typeof item, identity(item, pick, uniqueIDAs)]),
  sameIdentity: sameOptionKeys,
})

function reconcileStaticValues(): void {
  const current = modelValue.value ?? []
  const surviving = current.filter((value) => (props.data ?? []).some((item) => (
    Object.is(item[props.pick], identity(value))
  )))
  if (surviving.length !== current.length) setModelValue(surviving)
}

watchSelection(({ change }) => {
  if (change === 'static') reconcileStaticValues()
  else if (change === 'stale') setModelValue([])
})

function handleItemClick(item: Option): void {
  if (props.disabled) return
  const current = modelValue.value ?? []
  const itemIdentity = item[props.pick]
  if (current.some((value) => Object.is(identity(value), itemIdentity))) {
    setModelValue(current.filter((value) => !Object.is(identity(value), itemIdentity)))
  } else {
    const value = props.uniqueIDAs
      ? Object.fromEntries(Object.entries(item).filter(([key]) => key !== props.pick).concat([[props.uniqueIDAs, itemIdentity]]))
      : item
    setModelValue([...current, value])
  }
}
</script>

<template>
  <BaseInput v-bind="props" group-label v-slot="{ controlBindings }">
    <LoadingState v-if="loading" size="sm" label="Loading options…" />
    <p v-else-if="error" class="text-error">{{ error.message }} <button type="button" @click="refresh">Try again</button></p>
    <div v-else role="group" :aria-labelledby="typeof $attrs['aria-labelledby'] === 'string' ? $attrs['aria-labelledby'] : label ? `${controlBindings.id}-label` : undefined" :aria-describedby="controlBindings['aria-describedby']" class="grid gap-4 grid-dynamic-[250px]" :aria-required="controlBindings['aria-required']" :aria-invalid="controlBindings['aria-invalid']">
      <template v-for="(item, index) in data">
        <Checkbox
          v-bind="{ ...controlBindings, id: index === 0 ? controlBindings.id : undefined, required: false }"
          :description="String(item[view] ?? '')"
          :onToggle="() => handleItemClick(item)"
          :model-value="modelValue.some((value) => Object.is(identity(value), item[pick]))"
        />
      </template>
    </div>
  </BaseInput>
</template>
