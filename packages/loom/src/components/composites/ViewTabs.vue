<script setup lang="ts" generic="TValue extends string = string">
import { computed, inject, useId } from 'vue'
import { routeLocationKey, routerKey } from 'vue-router'
import { defaultAccessAdapter, resourceRuntimeKey } from '../../runtime'
import TabStrip from './TabStrip.vue'
import type { ViewTabsItem, ViewTabsProps } from './viewTabs'
export type { ViewTabsItem, RoutedTabItem, ViewTabsProps } from './viewTabs'

const props = defineProps<ViewTabsProps<TValue>>()
const emit = defineEmits<{ 'update:modelValue': [value: TValue] }>()
defineSlots<{ panel?(props: { item: ViewTabsItem<TValue> }): unknown }>()

const id = useId()
const router = inject(routerKey, null)
const route = inject(routeLocationKey, null)
const access = inject(resourceRuntimeKey, undefined)?.adapters.access ?? defaultAccessAdapter
const routed = computed(() => props.modelValue === undefined)
const sections = computed(() => props.items.filter((item): item is ViewTabsItem<TValue> => item.to === undefined))
const routes = computed(() => {
  if (!routed.value) return []
  if (!router || !route) throw new Error('[loom] Routed ViewTabs requires Vue Router.')
  const shared = Object.fromEntries(Object.entries(route.query).filter(([key]) => key.includes('.')))
  return props.items.flatMap((item) => {
    if (item.to === undefined || (item.permission && !access.allows({ operation: 'detail', permission: item.permission, record: props.record }))) return []
    const { path, query, hash } = router.resolve(item.to)
    const target = { path, query: { ...shared, ...query }, hash }
    return [{ ...item, key: path, target, href: router.resolve(target).href }]
  })
})
const tabs = computed(() => routed.value
  ? routes.value
  : sections.value.map((item, index) => ({ ...item, key: item.value, id: `${id}-tab-${index}`, controls: `${id}-panel-${index}` })))
const active = computed(() => !routed.value
  ? sections.value.findIndex((item) => item.value === props.modelValue)
  : routes.value.reduce((best, { key }, index, items) => {
      const matches = route?.path === key || route?.path.startsWith(`${key.replace(/\/$/, '')}/`)
      return matches && (best < 0 || key.length > items[best].key.length) ? index : best
    }, -1))

function select(index: number) {
  if (routed.value) return router?.push(routes.value[index].target)
  emit('update:modelValue', sections.value[index].value)
}
</script>

<template>
  <div v-if="!routed || tabs.length" class="min-w-0 max-w-full">
    <TabStrip :items="tabs" :label="label" :active="active" :select="select" :navigation="routed"
      :compact="compact" :vertical="orientation === 'vertical'" :tonal="variant === 'tonal'" />
    <template v-if="$slots.panel">
      <div v-for="(item, index) in sections" :id="`${id}-panel-${index}`" :key="item.value" role="tabpanel"
        data-slot="tabs-content" :aria-labelledby="`${id}-tab-${index}`" :hidden="index !== active" tabindex="0">
        <slot v-if="index === active" name="panel" :item="item" />
      </div>
    </template>
  </div>
</template>
