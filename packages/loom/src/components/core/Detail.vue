<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>">
import { useSlots } from 'vue'
import type { DetailProps } from './contracts'
import DetailFields from './DetailFields.vue'
import LoadingState from '../base/LoadingState.vue'
import { useRecord } from './useRecord'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'

const props = defineProps<DetailProps<TRecord, TContext>>()
const uiDefaults = useFrameworkUiDefaults()
const slots = useSlots()
const valueSlotNames = () => Object.keys(slots).filter((name) => name.startsWith('value:'))
const { record, loading, error, refresh } = useRecord(() => props)
defineExpose({ refresh })
</script>

<template>
  <div class="is-detail">
    <slot v-if="loading && !record" name="loading"><LoadingState /></slot>
    <slot v-else-if="error && !record" name="error" :error="error">
      <p role="alert">{{ error.message }}</p>
    </slot>

    <slot v-else-if="!record" name="empty"><p>{{ uiDefaults.notFoundLabel }}</p></slot>
    <div v-else class="overflow-x-auto">
      <slot v-if="error" name="read-error" :error="error" :refresh="refresh">
        <p role="alert">{{ error.message }}</p>
      </slot>
      <DetailFields :record="record" :schema="props.schema" :fields="props.fields" :labels="props.labels" :sections="props.sections" :context="props.context">
        <template v-for="name in valueSlotNames()" :key="name" #[name]="scope">
          <slot :name="name" v-bind="scope ?? {}" />
        </template>
      </DetailFields>
    </div>
  </div>
</template>
