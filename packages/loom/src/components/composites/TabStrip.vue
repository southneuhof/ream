<script setup lang="ts">
import { useEventListener, useResizeObserver } from '@vueuse/core'
import { ref, useTemplateRef } from 'vue'

const props = defineProps<{ active: number; compact?: boolean; vertical?: boolean; tonal?: boolean }>()
const strip = useTemplateRef<HTMLDivElement>('strip')
const overflow = ref(false)
const drag = ref<{ id: number; start: number; size: number; tabs: HTMLElement[]; index: number; position?: number }>()

useResizeObserver(() => [strip.value, strip.value?.querySelector<HTMLElement>(':scope > *')], () => {
  const el = strip.value
  overflow.value = !!el && (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight)
})

function press(event: PointerEvent) {
  if (drag.value || !event.isPrimary || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  const tab = (event.target as Element).closest<HTMLElement>('a[href], button:enabled')
  if (!tab?.parentElement || tab.parentElement !== strip.value?.firstElementChild) return
  event.preventDefault()
  strip.value?.setPointerCapture(event.pointerId)
  const tabs = Array.from(tab.parentElement.querySelectorAll<HTMLElement>(':scope > :is([role="tab"], a, [aria-disabled])'))
  const { width, height } = tab.getBoundingClientRect()
  const size = props.vertical ? height : tab.matches(':dir(rtl)') ? -width : width
  const start = props.vertical ? event.clientY : event.clientX
  drag.value = { id: event.pointerId, start, size, tabs, index: tabs.indexOf(tab) }
}

function move(event: PointerEvent) {
  const session = drag.value
  if (!session || session.id !== event.pointerId) return
  const delta = (props.vertical ? event.clientY : event.clientX) - session.start
  if (session.position === undefined && Math.abs(delta) < 4) return
  session.position = Math.max(0, Math.min(session.tabs.length - 1, session.index + delta / session.size))
}

function finish(event: PointerEvent) {
  const session = drag.value
  if (session?.id !== event.pointerId) return
  if (event.type === 'pointerup') move(event)
  drag.value = undefined
  if (event.type !== 'pointerup') return
  const tab = session.tabs[Math.round(session.position ?? session.index)]
  if (!tab?.matches('a[href], button:enabled')) return
  tab.focus({ focusVisible: false })
  tab.click()
}

useEventListener('blur', () => { drag.value = undefined })
useEventListener('keydown', event => { if (event.key === 'Escape') drag.value = undefined })
</script>

<template>
  <div
    ref="strip"
    class="tab-strip"
    :class="{ compact, vertical, tonal, overflow, pressed: drag, dragging: drag?.position !== undefined }"
    :style="{ '--index': drag?.position ?? drag?.index ?? active }"
    @pointerdown="press"
    @pointermove="move"
    @pointerup="finish"
    @pointercancel="finish"
    @lostpointercapture="finish"
  >
    <slot />
  </div>
</template>

<style scoped>
.tab-strip {
  --height: 36px;
  --pan: pan-y pinch-zoom;
  --tint: var(--md-sys-color-primary-container);
  width: fit-content;
  max-width: 100%;
  min-width: 0;
  overflow: auto;
  scrollbar-width: none;
  border-radius: calc(var(--height) / 2);
  touch-action: var(--pan);
  user-select: none;
}

.compact { --height: 28px }
.tonal { --tint: var(--md-sys-color-secondary-container) }
.vertical { width: 100%; --pan: pan-x pinch-zoom }
.overflow { touch-action: auto }
.overflow :deep(:is([aria-selected="true"], [data-state="active"])) { touch-action: var(--pan) }
.dragging { cursor: grabbing }

.tab-strip > :deep(*) {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  min-width: max-content;
  overflow: clip;
  border: 0;
  border-radius: inherit;
  background: var(--md-sys-color-surface-container);
}

.vertical > :deep(*) {
  grid-auto-flow: row;
  grid-auto-rows: var(--height);
  min-width: 0;
}

.tab-strip > :deep(*)::after {
  content: '';
  position: absolute;
  grid-area: 1 / 1 / 2 / 2;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  background: var(--tint);
  pointer-events: none;
  translate: calc(100% * var(--index)) 0;
}

.tab-strip:dir(rtl):not(.vertical) > :deep(*)::after { translate: calc(-100% * var(--index)) 0 }
.vertical > :deep(*)::after { translate: 0 calc(100% * var(--index)) }
.tab-strip :deep([data-slot="tabs-indicator"]) { display: none }

.tab-strip :deep([data-tab-label]) { text-align: center }
.tab-strip :deep([data-tab-label])::after {
  content: attr(data-tab-label);
  display: block;
  height: 0;
  overflow: hidden;
  visibility: hidden;
  font-weight: 600;
}

.tab-strip :deep(:is([role="tab"], a, [aria-disabled="true"])) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding-inline: 14px;
  min-height: var(--height);
  border-radius: 999px;
  white-space: nowrap;
  color: var(--md-sys-color-on-surface-variant);
  font: 500 14px/20px var(--md-ref-typeface-plain);
  cursor: pointer;
  outline-offset: -2px;
}

.compact :deep(:is([role="tab"], a, [aria-disabled="true"])) {
  padding-inline: 10px;
  gap: 4px;
  font-size: 12px;
}

.vertical :deep(:is([role="tab"], a, [aria-disabled="true"])) { justify-content: start }
.tab-strip :deep([aria-disabled="true"]) { cursor: default; opacity: .45 }
.tab-strip :deep(:is([aria-selected="true"], [data-state="active"])) {
  color: var(--md-sys-color-on-surface);
  font-weight: 600;
}

.tab-strip :deep(:focus-visible) {
  outline: 1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 55%, transparent);
}
.pressed :deep(:is(a, button))::before { opacity: 0 }

@media (prefers-reduced-motion: no-preference) {
  .tab-strip > :deep(*)::after {
    transition-property: translate, scale;
    transition-duration: var(--md-sys-motion-spring-fast-spatial-duration);
    transition-timing-function: var(--md-sys-motion-spring-fast-spatial);
  }
  .pressed > :deep(*)::after { scale: .96 .9 }
  .dragging > :deep(*)::after { transition-property: scale }
  .tab-strip :deep(:is([role="tab"], a)) {
    transition-property: color, font-weight;
    transition-duration: var(--md-sys-motion-spring-fast-effects-duration);
    transition-timing-function: var(--md-sys-motion-spring-fast-effects);
  }
}
</style>
