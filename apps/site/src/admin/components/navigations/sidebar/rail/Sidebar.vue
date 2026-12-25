<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { activeNavigationEntry, visibleNavigation, type VisibleNavigationRoute } from '@/manifest'
import { allows as allowsPermission } from '@/session'
import { Icon } from '@southneuhof/loom'
import { Button } from '@southneuhof/loom-m3-vue'
import ProfileSegment from '../../layouts/ProfileSegment.vue'
import NavigationLink from '../../NavigationLink.vue'

const route = useRoute()
const router = useRouter()
const navigation = computed(() => visibleNavigation(allowsPermission).map(module => ({
  ...module, routes: module.routes.filter((entry): entry is VisibleNavigationRoute => !('separator' in entry)),
})))
const current = computed(() => activeNavigationEntry(route.path, (to) => router.resolve(to), navigation.value))
const openGroups = ref(new Set<string>())

function toggleGroup(name: string) {
  if (openGroups.value.has(name)) openGroups.value.delete(name)
  else openGroups.value.add(name)
}

function isActiveRoute(entry: VisibleNavigationRoute) {
  return route.name === entry.name || current.value?.entry === entry
}

function measureGroup(element: Element) {
  const group = element as HTMLElement
  const content = group.firstElementChild
  if (content) group.style.setProperty('--sidebar-group-height', `${content.getBoundingClientRect().height}px`)
}

watch(
  navigation,
  (modules) => {
    for (const module of modules) openGroups.value.add(module.name)
  },
  { immediate: true }
)

watch(
  () => current.value?.module.name,
  (name) => {
    if (name) openGroups.value.add(name)
  }
)
</script>

<template>
  <aside class="hidden h-full min-h-0 w-full flex-col text-on-surface lg:flex">
    <nav aria-label="Main navigation" class="flex-1 overflow-y-auto px-3 pt-16 pb-2">
      <section v-for="module in navigation" :key="module.name" class="mb-2">
        <NavigationLink v-if="module.routes.length === 1" :entry="module.routes[0]" :active="isActiveRoute(module.routes[0])" class="w-full" />
        <template v-else>
          <Button
            variant="text"
            class="w-full justify-start"
            v-bind="{ 'aria-expanded': openGroups.has(module.name), 'aria-controls': `sidebar-group-${module.name}` }"
            @click="toggleGroup(module.name)"
          >
            <template #leading><Icon :name="module.icon" /></template>
            <span class="min-w-0 flex-1 truncate text-left">{{ module.title }}</span>
            <template #trailing><Icon :name="openGroups.has(module.name) ? 'arrow-up-s' : 'arrow-down-s'" /></template>
          </Button>
          <Transition name="sidebar-collapse" @enter="measureGroup" @before-leave="measureGroup">
            <div v-if="openGroups.has(module.name)" :id="`sidebar-group-${module.name}`" class="overflow-hidden">
              <div class="space-y-1">
                <div class="h-1"></div>
                <NavigationLink v-for="entry in module.routes" :key="entry.name" :entry="entry" :active="isActiveRoute(entry)" class="ml-3 w-[calc(100%-0.75rem)]" />
              </div>
            </div>
          </Transition>
        </template>
      </section>
    </nav>
    <div class="shrink-0 p-4 pt-2">
      <ProfileSegment />
    </div>
  </aside>
</template>

<style scoped>
.sidebar-collapse-enter-active,
.sidebar-collapse-leave-active {
  transition: height 120ms ease-in-out;
}

.sidebar-collapse-enter-to,
.sidebar-collapse-leave-from {
  height: var(--sidebar-group-height);
}

.sidebar-collapse-enter-from,
.sidebar-collapse-leave-to {
  height: 0;
}

@media (prefers-reduced-motion: reduce) {
  .sidebar-collapse-enter-active,
  .sidebar-collapse-leave-active {
    transition: none;
  }
}
</style>
