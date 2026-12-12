<script setup lang="ts">
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@southneuhof/loom-m3-vue'
import { computed, inject } from 'vue'
import { RouterLink, routeLocationKey, routerKey } from 'vue-router'
import { defaultAccessAdapter, frameworkAdaptersKey } from '../../adapters/projectAdapters'
import Icon from '../base/Icon.vue'
import TabStrip from './TabStrip.vue'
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
const appearance = computed(() => ({ compact: props.compact, vertical: props.orientation === 'vertical', tonal: props.variant === 'tonal' }))
const iconSize = computed(() => props.compact ? 'sm' : 'base')
</script>

<template>
  <TabStrip v-if="routed && routes.length" v-bind="appearance" :active="routes.findIndex(item => item.target.path === activePath)">
    <nav :aria-label="props.label">
      <template v-for="item in routes" :key="item.target.path">
        <span v-if="item.disabled" aria-disabled="true">
          <Icon v-if="item.icon" :name="item.icon" :size="iconSize" />
          <span :data-tab-label="item.label">{{ item.label }}</span>
        </span>
        <RouterLink
          v-else
          :to="item.target"
          draggable="false"
          class="m3-state-layer"
          v-bind="{ 'data-state': item.target.path === activePath ? 'active' : 'inactive', 'aria-current': item.target.path === activePath ? 'page' : undefined }"
        >
          <Icon v-if="item.icon" :name="item.icon" :size="iconSize" />
          <span :data-tab-label="item.label">{{ item.label }}</span>
        </RouterLink>
      </template>
    </nav>
  </TabStrip>
  <Tabs
    v-else-if="!routed"
    :model-value="props.modelValue ?? ''"
    :variant="props.variant === 'tonal' ? 'secondary' : 'primary'"
    :orientation="props.orientation ?? 'horizontal'"
    class="min-w-0 max-w-full"
    @update:model-value="updateModelValue"
  >
    <TabStrip v-bind="appearance" :active="localItems.findIndex(item => item.value === props.modelValue)">
      <TabsList v-bind="{ 'aria-label': props.label }">
        <TabsTrigger v-for="item in localItems" :key="item.value" :value="item.value" :disabled="item.disabled" data-ripple="off">
          <Icon v-if="item.icon" :name="item.icon" :size="iconSize" />
          <span :data-tab-label="item.label">{{ item.label }}</span>
        </TabsTrigger>
      </TabsList>
    </TabStrip>
    <template v-if="$slots.panel">
      <TabsContent v-for="item in localItems" :key="item.value" :value="item.value">
        <slot name="panel" :item="item" />
      </TabsContent>
    </template>
  </Tabs>
</template>
