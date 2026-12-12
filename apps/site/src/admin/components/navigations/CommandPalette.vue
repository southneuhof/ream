<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter, type RouteLocationRaw } from 'vue-router'
import { visibleNavigation, type NavigationIcon } from '@/manifest'
import { allows as allowsPermission } from '@/session'
import { Icon } from '@southneuhof/loom'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, IconButton } from '@southneuhof/loom-m3-vue'

type PaletteRoute = {
  name: string
  to: RouteLocationRaw
  title: string
  icon: NavigationIcon
  moduleTitle: string
  aliases: readonly string[]
}

const router = useRouter()
const open = ref(false)
const query = ref('')
const selectedIndex = ref(0)

function routeCode(to: RouteLocationRaw, fallback: string) {
  return (
    router
      .resolve(to)
      .path.split('/')
      .filter(Boolean)
      .at(-1) ?? fallback
  )
}

const routes = computed<PaletteRoute[]>(() => {
  const entries: PaletteRoute[] = []
  for (const module of visibleNavigation(allowsPermission)) {
    for (const entry of module.routes) {
      if ('separator' in entry) continue
      entries.push({ ...entry, aliases: [routeCode(entry.to, entry.name), ...(entry.aliases ?? [])], moduleTitle: module.title })
    }
  }
  return entries
})

const filteredRoutes = computed(() => {
  const value = query.value.trim().toLocaleLowerCase()
  if (!value) return routes.value
  return routes.value.filter((entry) => [entry.title, entry.moduleTitle, ...entry.aliases].join(' ').toLocaleLowerCase().includes(value))
})

const selectedRoute = computed(() => filteredRoutes.value[selectedIndex.value])

function optionId(entry: PaletteRoute) {
  return `command-palette-option-${entry.name}`
}

function setSelectedIndex(index: number) {
  const lastIndex = filteredRoutes.value.length - 1
  selectedIndex.value = lastIndex < 0 ? 0 : Math.min(Math.max(index, 0), lastIndex)
  void nextTick(() => {
    const entry = selectedRoute.value
    if (!entry) return
    document.getElementById(optionId(entry))?.scrollIntoView?.({ block: 'nearest' })
  })
}

function selectRoute(entry: PaletteRoute) {
  open.value = false
  void router.push(entry.to)
}

function onInputKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    setSelectedIndex(selectedIndex.value + 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    setSelectedIndex(selectedIndex.value - 1)
  } else if (event.key === 'Home') {
    event.preventDefault()
    setSelectedIndex(0)
  } else if (event.key === 'End') {
    event.preventDefault()
    setSelectedIndex(filteredRoutes.value.length - 1)
  } else if (event.key === 'Enter' && selectedRoute.value) {
    event.preventDefault()
    selectRoute(selectedRoute.value)
  }
}

function onGlobalKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    open.value = !open.value
  }
}

watch(open, () => {
  query.value = ''
  selectedIndex.value = 0
})

watch(filteredRoutes, () => setSelectedIndex(selectedIndex.value))

onMounted(() => document.addEventListener('keydown', onGlobalKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onGlobalKeydown))
</script>

<template>
  <Dialog v-model:open="open">
    <DialogTrigger as-child>
      <IconButton data-command-palette-trigger type="button" variant="standard" ariaLabel="Open navigation">
        <Icon name="search" size="lg" />
      </IconButton>
    </DialogTrigger>

    <DialogContent class="max-w-2xl p-0">
      <DialogTitle class="sr-only">Navigate to a page</DialogTitle>
      <DialogDescription class="sr-only">Search the pages available in the navigation menu.</DialogDescription>

      <div class="flex items-center gap-3 border-b border-outline-variant px-4">
        <Icon name="search" size="lg" class="shrink-0 text-primary" />
        <input
          v-model="query"
          v-bind="{ 'data-command-palette-input': true }"
          type="search"
          autocomplete="off"
          placeholder="Search navigation..."
          aria-label="Search navigation"
          aria-controls="command-palette-list"
          :aria-activedescendant="selectedRoute ? optionId(selectedRoute) : undefined"
          class="min-h-14 min-w-0 flex-1 bg-transparent text-base text-on-surface outline-hidden placeholder:text-on-surface-variant"
          @keydown="onInputKeydown"
        />
        <kbd class="hidden shrink-0 rounded-md bg-surface-container-highest px-2 py-1 text-xs font-medium text-on-surface-variant sm:inline">Esc</kbd>
      </div>

      <div
        v-if="filteredRoutes.length"
        id="command-palette-list"
        role="listbox"
        aria-label="Navigation pages"
        class="max-h-[min(28rem,calc(100vh-12rem))] overflow-y-auto p-1"
        data-slot="menu-viewport"
      >
        <template v-for="(entry, index) in filteredRoutes" :key="entry.name">
          <p v-if="index === 0 || filteredRoutes[index - 1]?.moduleTitle !== entry.moduleTitle" data-slot="menu-label">
            {{ entry.moduleTitle }}
          </p>
          <button
            :id="optionId(entry)"
            type="button"
            role="option"
            :aria-label="`${entry.title} — ${entry.moduleTitle}`"
            :aria-selected="selectedIndex === index"
            :data-highlighted="selectedIndex === index ? '' : undefined"
            class="text-left"
            data-slot="menu-item"
            @click="selectRoute(entry)"
            @mouseenter="setSelectedIndex(index)"
          >
            <span data-slot="menu-icon">
              <Icon :name="entry.icon" size="xl" />
            </span>
            <span class="min-w-0 flex-1 truncate">{{ entry.title }}</span>
            <span class="max-w-[35%] truncate text-xs text-on-surface-variant">{{ entry.moduleTitle }}</span>
          </button>
        </template>
      </div>
      <div v-else class="flex min-h-32 items-center justify-center px-6 text-center text-sm text-on-surface-variant">No navigation results</div>

      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-outline-variant px-4 py-3 text-xs text-on-surface-variant">
        <span>Navigate to a page</span>
        <span class="flex flex-wrap items-center gap-2">
          <span
            ><kbd class="rounded-md bg-surface-container-highest px-1.5 py-0.5 font-medium">↑</kbd
            ><kbd class="ml-1 rounded-md bg-surface-container-highest px-1.5 py-0.5 font-medium">↓</kbd> Select</span
          >
          <span><kbd class="rounded-md bg-surface-container-highest px-1.5 py-0.5 font-medium">Enter</kbd> Open</span>
          <span><kbd class="rounded-md bg-surface-container-highest px-1.5 py-0.5 font-medium">Esc</kbd> Close</span>
        </span>
      </div>
    </DialogContent>
  </Dialog>
</template>
