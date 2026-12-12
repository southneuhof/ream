<script setup lang="ts">
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@southneuhof/loom-m3-vue'
import { computed, inject } from 'vue'
import { RouterLink, routeLocationKey, routerKey } from 'vue-router'
import { defaultAccessAdapter, frameworkAdaptersKey } from '../../adapters/projectAdapters'
import Icon from '../base/Icon.vue'
import type { ViewTabsItem, ViewTabsProps } from './viewTabs'
export type { ViewTabsItem, RoutedTabItem, ViewTabsProps } from './viewTabs'

const props = defineProps<ViewTabsProps>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const router = inject(routerKey, null)
const route = inject(routeLocationKey, null)
const access = inject(frameworkAdaptersKey, null)?.access ?? defaultAccessAdapter
const localItems = computed(() => props.items.filter((item): item is ViewTabsItem => item.to === undefined))
defineSlots<{ panel?(props: { item: ViewTabsItem }): unknown }>()

function updateModelValue(value: string | number | undefined) {
  if (typeof value === 'string') emit('update:modelValue', value)
}
const routed = computed(() => props.modelValue === undefined)
const routes = computed(() => {
  if (!routed.value) return []
  if (!router || !route) throw new Error('[loom] Routed ViewTabs requires Vue Router.')
  return props.items.flatMap((item) => {
    if (item.to === undefined) return []
    if (item.permission && !access.allows({ operation: 'detail', permission: item.permission, record: props.record })) return []
    const target = router.resolve(item.to)
    const query = { ...Object.fromEntries(Object.entries(route.query).filter(([key]) => key.includes('.'))), ...target.query }
    return [{ ...item, target: { path: target.path, query, hash: target.hash } }]
  })
})
const activePath = computed(() =>
  routes.value.reduce<string | undefined>((active, item) => {
    const path = item.target.path
    const matches = route?.path === path || route?.path.startsWith(`${path.replace(/\/$/, '')}/`)
    return matches && (!active || path.length > active.length) ? path : active
  }, undefined)
)
const listClass = computed(() => ((props.variant ?? 'filled') === 'filled' ? 'rounded-xl border border-outline-variant bg-surface-container-low p-1' : 'rounded-lg bg-surface-container p-1'))
const triggerClass = computed(() =>
  (props.variant ?? 'filled') === 'filled'
    ? 'rounded-lg px-3 py-1.5 hover:bg-primary/10 hover:text-primary active:bg-primary/20 data-[state=active]:bg-primary data-[state=active]:text-on-primary data-[state=active]:hover:bg-primary/90 data-[state=active]:active:bg-primary/80'
    : 'rounded-md px-3 py-1.5 hover:bg-surface-container-high hover:text-on-surface data-[state=active]:bg-surface data-[state=active]:text-on-surface data-[state=active]:shadow-sm'
)
const orientationClass = computed(() => (props.orientation === 'vertical' ? 'w-full flex-col items-stretch overflow-y-auto' : 'w-fit flex-row items-center overflow-x-auto'))
const itemClass = computed(() => [
  triggerClass.value,
  'inline-flex items-center gap-1.5 text-sm font-medium leading-5 text-on-surface-variant outline-none transition-colors m3-state-layer m3-focus-ring motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
  props.orientation === 'vertical' ? 'w-full justify-start text-start' : 'min-w-max justify-center',
])
</script>

<template>
  <nav v-if="routed && routes.length" :aria-label="props.label" :class="[listClass, orientationClass]" class="flex max-w-full gap-1">
    <template v-for="item in routes" :key="item.target.path">
      <span v-if="item.disabled" :class="itemClass" aria-disabled="true">
        <Icon v-if="item.icon" :name="item.icon" size="base" />
        <span>{{ item.label }}</span>
      </span>
      <RouterLink
        v-else
        :to="item.target"
        :class="itemClass"
        v-bind="{ 'data-state': item.target.path === activePath ? 'active' : 'inactive', 'aria-current': item.target.path === activePath ? 'page' : undefined }"
      >
        <Icon v-if="item.icon" :name="item.icon" size="base" />
        <span>{{ item.label }}</span>
      </RouterLink>
    </template>
  </nav>
  <Tabs
    v-else-if="!routed"
    :model-value="props.modelValue ?? ''"
    :variant="props.variant === 'tonal' ? 'secondary' : 'primary'"
    :orientation="props.orientation ?? 'horizontal'"
    @update:model-value="updateModelValue"
  >
    <TabsList v-bind="{ 'aria-label': props.label }" :class="[listClass, orientationClass, 'max-w-full gap-1']">
      <TabsTrigger
        v-for="item in localItems"
        :key="item.value"
        :value="item.value"
        :disabled="item.disabled"
        :class="[itemClass, 'min-h-0']"
      >
        <Icon v-if="item.icon" :name="item.icon" size="base" />
        <span>{{ item.label }}</span>
      </TabsTrigger>
    </TabsList>
    <template v-if="$slots.panel">
      <TabsContent v-for="item in localItems" :key="item.value" :value="item.value">
        <slot name="panel" :item="item" />
      </TabsContent>
    </template>
  </Tabs>
</template>
