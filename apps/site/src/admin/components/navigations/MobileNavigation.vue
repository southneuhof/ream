<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { activeNavigationEntry, visibleNavigation } from '@/manifest'
import { allows as allowsPermission } from '@/session'
import { Button, Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger, IconButton } from '@southneuhof/loom-m3-vue'
import { Icon } from '@southneuhof/loom'
import ProfileSegment from './layouts/ProfileSegment.vue'
import Logo from '@/assets/corporate/common/Logo.vue'
import { routeBreadcrumbs } from './breadcrumbs'

const route = useRoute()
const router = useRouter()
const open = ref(false)
const navigation = computed(() => visibleNavigation(allowsPermission))
const current = computed(() => activeNavigationEntry(route.path, (to) => router.resolve(to), navigation.value))
const breadcrumbs = computed(() => routeBreadcrumbs(route, router, navigation.value))
const currentLabel = computed(() => current.value?.entry.title ?? breadcrumbs.value.at(-1)?.label ?? 'Navigation')
const currentIcon = computed(() => current.value?.entry.icon ?? 'menu')

watch(
  () => route.fullPath,
  () => {
    open.value = false
  }
)

watch(
  open,
  (value) => {
    if (!value) document.querySelector<HTMLButtonElement>('#mobile-navigation-controls button')?.focus({ preventScroll: true })
  },
  { flush: 'post' }
)

onBeforeUnmount(async () => {
  if (!open.value && !document.activeElement?.closest('#mobile-navigation-controls')) return
  await nextTick()
  document.querySelector<HTMLElement>('.authenticated-shell main')?.focus({ preventScroll: true })
})
</script>

<template>
  <Dialog v-model:open="open">
    <Teleport to="body">
      <Transition name="navigation-backdrop">
        <div v-if="open" class="navigation-backdrop fixed inset-0 z-[8] bg-scrim/[38%] lg:hidden" aria-hidden="true" />
      </Transition>
      <div class="mobile-navigation text-on-surface lg:hidden" :class="{ 'is-open': open }">
        <div class="navigation-surface bg-surface-container shadow-xl">
          <div class="navigation-label moving-navigation-label" aria-hidden="true">
            <Icon :name="currentIcon" class="shrink-0 text-on-surface-variant" /><span>{{ currentLabel }}</span>
          </div>
          <DialogContent variant="fullscreen" :teleport="false" :restore-focus-on-close="false" data-slot="mobile-navigation-content" as-child>
            <div class="navigation-content">
              <div class="window-body">
                <DialogTitle class="sr-only">Menu</DialogTitle>
                <DialogDescription class="sr-only">Menu links</DialogDescription>
                <div class="flex items-center border-b border-outline-variant px-6 pb-4 pt-6">
                  <Logo class="size-8 shrink-0" />
                  <span class="ml-3 truncate font-semibold">Admin Panel</span>
                </div>
                <nav aria-label="Mobile navigation" class="menu-list space-y-5 px-3 py-4">
                  <section v-for="module in navigation" :key="module.name">
                    <h3 class="mb-2 flex items-center gap-2 px-3 text-xs font-medium text-on-surface-variant">
                      <span aria-hidden="true" class="inline-flex"><Icon :name="module.icon" size="sm" /></span>{{ module.title }}
                    </h3>
                    <template v-for="entry in module.routes" :key="entry.name">
                      <p v-if="'separator' in entry" class="px-3 pb-1 pt-3 text-xs text-on-surface-variant">{{ entry.name }}</p>
                      <RouterLink v-else v-slot="{ href, navigate }" :to="entry.to" custom>
                        <Button
                          :href="href"
                          :variant="current?.entry.name === entry.name ? 'tonal' : 'text'"
                          v-bind="{ 'aria-current': current?.entry.name === entry.name ? (route.name === entry.name ? 'page' : 'location') : undefined }"
                          size="md"
                          class="w-full justify-start"
                          @click="
                            (event) => {
                              void navigate(event)
                              open = false
                            }
                          "
                        >
                          <template #leading><Icon :name="entry.icon" /></template>
                          <span class="min-w-0 flex-1 truncate text-left">{{ entry.title }}</span>
                          <template v-if="current?.entry.name === entry.name" #trailing><Icon name="check" /></template>
                        </Button>
                      </RouterLink>
                    </template>
                  </section>
                </nav>
                <div class="mx-3 mb-4 mt-auto border-t border-outline-variant pt-3"><ProfileSegment /></div>
              </div>
              <div class="window-footer border-t border-outline-variant">
                <span class="sr-only">Current menu: {{ currentLabel }}</span>
                <DialogClose as-child><IconButton variant="tonal" type="button" ariaLabel="Close navigation" class="h-12 w-12 min-w-12" /></DialogClose>
              </div>
            </div>
          </DialogContent>
        </div>
        <div id="mobile-navigation-controls" class="pill-controls" :aria-hidden="open" :inert="open">
          <span class="sr-only">Current menu: {{ currentLabel }}</span>
          <span class="navigation-label invisible" aria-hidden="true"
            ><Icon :name="currentIcon" class="shrink-0" /><span>{{ currentLabel }}</span></span
          >
          <DialogTrigger as-child>
            <IconButton variant="tonal" type="button" ariaLabel="Open navigation" class="h-12 w-12 min-w-12" />
          </DialogTrigger>
        </div>
        <span class="navigation-icon text-on-secondary-container" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" focusable="false">
            <path d="M 4 6 H 20" />
            <path d="M 4 12 H 20" />
            <path d="M 4 18 H 20" />
          </svg>
        </span>
      </div>
    </Teleport>
  </Dialog>
</template>

<style scoped>
@reference "../../assets/main.css";

.navigation-backdrop {
  transition: opacity 180ms ease;
}
.navigation-backdrop-enter-from,
.navigation-backdrop-leave-to {
  opacity: 0;
}
.mobile-navigation {
  --mobile-navigation-width: min(22.5rem, calc(100vw - 2rem));
  --mobile-navigation-height: min(39.75rem, calc(100dvh - 5rem - env(safe-area-inset-bottom) - env(safe-area-inset-top)));
  --mobile-navigation-easing: cubic-bezier(0.22, 1, 0.36, 1);
  position: fixed;
  z-index: 9;
  right: max(1rem, env(safe-area-inset-right));
  bottom: var(--mobile-navigation-bottom);
}
.navigation-surface {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 100%;
  height: var(--mobile-navigation-pill-height);
  overflow: hidden;
  border-radius: 28px;
  transition:
    width 360ms var(--mobile-navigation-easing),
    height 360ms var(--mobile-navigation-easing);
  pointer-events: none;
}
.is-open .navigation-surface {
  width: var(--mobile-navigation-width);
  height: var(--mobile-navigation-height);
}
.navigation-label {
  @apply flex items-center gap-2 pl-3 pr-4 text-sm font-medium;
  min-width: 0;
  white-space: nowrap;
  user-select: none;
}
.navigation-label > span {
  max-width: min(11.25rem, calc(100vw - 9rem));
  overflow: hidden;
  text-overflow: ellipsis;
}
.moving-navigation-label {
  position: absolute;
  bottom: 0;
  left: 4px;
  height: var(--mobile-navigation-pill-height);
}
.pill-controls {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: max-content;
  height: var(--mobile-navigation-pill-height);
  padding: 4px;
  pointer-events: auto;
}
.mobile-navigation.is-open .pill-controls {
  visibility: hidden;
}
.navigation-content {
  position: absolute;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  width: var(--mobile-navigation-width);
  height: var(--mobile-navigation-height);
  overflow: hidden;
  border-radius: 28px;
  outline: none;
  pointer-events: auto;
}
.mobile-navigation:not(.is-open) .navigation-content {
  pointer-events: none;
}
.window-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.window-body > * {
  flex-shrink: 0;
}
.window-body > .menu-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.window-footer {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: flex-end;
  min-height: var(--mobile-navigation-pill-height);
  padding: 4px;
}
.navigation-icon {
  position: absolute;
  right: 4px;
  bottom: 4px;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  pointer-events: none;
}
.navigation-icon svg {
  width: 24px;
  height: 24px;
}
.navigation-icon path {
  transform-box: fill-box;
  transform-origin: center;
  transition:
    transform 280ms var(--mobile-navigation-easing),
    opacity 280ms var(--mobile-navigation-easing);
}
.is-open .navigation-icon path:first-child {
  transform: translateY(6px) rotate(45deg);
}
.is-open .navigation-icon path:nth-child(2) {
  opacity: 0;
  transform: scaleX(0);
}
.is-open .navigation-icon path:last-child {
  transform: translateY(-6px) rotate(-45deg);
}
.navigation-surface :deep([data-slot='dialog-overlay']) {
  display: none;
}
.navigation-content[data-open] {
  animation: mobile-menu-content-in 140ms ease 110ms both;
}
.navigation-content[data-closed] {
  animation: mobile-menu-content-out 120ms ease both;
}
@keyframes mobile-menu-content-in {
  from {
    opacity: 0;
  }
}
@keyframes mobile-menu-content-out {
  to {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .navigation-backdrop,
  .navigation-surface,
  .navigation-icon path {
    transition-duration: 0ms;
  }
  .navigation-content[data-open],
  .navigation-content[data-closed] {
    animation: none;
  }
}
</style>
