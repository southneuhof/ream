<script setup lang="ts">
import { installRipple } from '@southneuhof/loom-m3-core'
import { useEventListener, useMutationObserver, useResizeObserver } from '@vueuse/core'
import { computed, onMounted, ref, shallowRef, useTemplateRef } from 'vue'
import Icon, { type RemixIconName } from '../base/Icon.vue'

interface Tab {
  key: string
  label: string
  icon?: RemixIconName
  disabled?: boolean
  href?: string
  id?: string
  controls?: string
}

const props = defineProps<{
  items: readonly Tab[]
  label: string
  active: number
  select: (index: number) => void | Promise<unknown>
  navigation?: boolean
  compact?: boolean
  vertical?: boolean
  tonal?: boolean
}>()
const pending = shallowRef<{ key: string }>()
const selected = computed(() => {
  const key = pending.value?.key
  return key === undefined ? props.active : props.items.findIndex(item => item.key === key)
})
const track = useTemplateRef<HTMLElement>('track')
const head = useTemplateRef<HTMLSpanElement>('head')
const strip = useTemplateRef<HTMLDivElement>('strip')
const overflow = ref(false)
const drag = ref<{ id: number; start: number; size: number; tabs: HTMLElement[]; index: number; position?: number }>()

const position = computed(() => drag.value?.position ?? drag.value?.index ?? selected.value)

onMounted(() => installRipple(document))

useMutationObserver(track, mutations => {
  for (const { target, addedNodes } of mutations) {
    if (target === head.value) continue
    for (const node of addedNodes) {
      if (node instanceof HTMLElement && node.matches('[data-slot="ripple"]')) head.value?.append(node)
    }
  }
}, { childList: true, subtree: true })

useResizeObserver([strip, track], () => {
  const el = strip.value
  overflow.value = !!el && (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight)
})

function modified(event: MouseEvent) {
  return event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
}

async function activate(index: number, event?: MouseEvent) {
  const item = props.items[index]
  if (item.disabled || event?.defaultPrevented || (event && props.navigation && modified(event))) return
  event?.preventDefault()
  const request = { key: item.key }
  pending.value = request
  try {
    await props.select(index)
  } finally {
    if (pending.value === request) pending.value = undefined
  }
}

function navigate(event: KeyboardEvent) {
  if (props.navigation || !track.value) return
  const buttons = Array.from(track.value.querySelectorAll<HTMLButtonElement>('button:enabled'))
  const current = buttons.indexOf(event.target as HTMLButtonElement)
  if (current < 0) return
  const rtl = track.value.matches(':dir(rtl)')
  const previous = props.vertical ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft'
  const next = props.vertical ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight'
  let index: number
  if (event.key === previous) index = (current + buttons.length - 1) % buttons.length
  else if (event.key === next) index = (current + 1) % buttons.length
  else if (event.key === 'Home') index = 0
  else if (event.key === 'End') index = buttons.length - 1
  else return
  event.preventDefault()
  buttons[index].focus()
  buttons[index].click()
}

function press(event: PointerEvent) {
  if (drag.value || !event.isPrimary || modified(event)) return
  const tab = (event.target as Element).closest<HTMLElement>('a[href], button:enabled')
  if (!tab?.parentElement || tab.parentElement !== track.value) return
  event.preventDefault()
  strip.value?.setPointerCapture(event.pointerId)
  const tabs = Array.from(tab.parentElement.querySelectorAll<HTMLElement>(':scope > [data-slot="tabs-trigger"]'))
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
  const index = Math.round(session.position ?? session.index)
  const tab = session.tabs[index]
  if (!tab?.matches('a[href], button:enabled')) return
  tab.focus({ focusVisible: false })
  return activate(index)
}

function revealTab(event: FocusEvent) {
  const tab = event.target
  if (overflow.value && tab instanceof HTMLElement && tab.parentElement === track.value) {
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}

useEventListener('blur', () => { drag.value = undefined })
useEventListener('keydown', event => { if (event.key === 'Escape') drag.value = undefined })
</script>

<template>
  <div
    ref="strip"
    class="tab-strip"
    :class="{ compact, vertical, tonal, overflow, pressed: drag, dragging: drag?.position !== undefined }"
    :style="{ '--index': position }"
    @keydown="navigate"
    @focusin="revealTab"
    @pointerdown="press"
    @pointermove="move"
    @pointerup="finish"
    @pointercancel="finish"
    @lostpointercapture="finish"
  >
    <component
      :is="navigation ? 'nav' : 'div'"
      ref="track"
      class="track"
      :aria-label="label"
      :role="navigation ? undefined : 'tablist'"
      :aria-orientation="navigation ? undefined : vertical ? 'vertical' : 'horizontal'"
    >
      <span ref="head" class="head" aria-hidden="true" :hidden="position < 0" />
      <component
        :is="navigation ? 'a' : 'button'"
        v-for="(item, index) in items"
        :id="item.id"
        :key="item.key"
        data-slot="tabs-trigger"
        :data-state="index === selected ? 'active' : 'inactive'"
        :href="item.disabled ? undefined : item.href"
        :draggable="false"
        :aria-current="navigation && index === active ? 'page' : undefined"
        :aria-disabled="item.disabled || undefined"
        :type="navigation ? undefined : 'button'"
        :disabled="navigation ? undefined : item.disabled"
        :role="navigation ? undefined : 'tab'"
        :aria-selected="navigation ? undefined : index === active"
        :aria-controls="item.controls"
        :tabindex="navigation ? undefined : index === active ? 0 : -1"
        @click="activate(index, $event)"
      >
        <Icon v-if="item.icon" :name="item.icon" :size="compact ? 'sm' : 'base'" />
        <span :data-tab-label="item.label">{{ item.label }}</span>
      </component>
    </component>
  </div>
</template>

<style scoped>
.tab-strip {
  --height: 36px;
  --inset: 3px;
  --track-radius: calc(var(--height) / 2 + var(--inset) + 1px);
  --pan: pan-y pinch-zoom;
  --fill: var(--md-sys-color-surface-bright);
  --ink: var(--md-sys-color-primary);
  --edge: var(--md-sys-color-outline-variant);
  width: fit-content;
  max-width: 100%;
  min-width: 0;
  overflow: auto;
  scrollbar-width: thin;
  border-radius: var(--track-radius);
  touch-action: var(--pan);
  user-select: none;
}

.compact { --height: 28px }
.tonal { --fill: var(--md-sys-color-secondary-container); --ink: var(--md-sys-color-on-secondary-container) }
.vertical { width: 100%; --track-radius: var(--md-sys-shape-corner-large); --pan: pan-x pinch-zoom }
.overflow { border-radius: 0; touch-action: auto }
.overflow [data-state="active"] { touch-action: var(--pan) }
.dragging { cursor: grabbing }

.tab-strip .track {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  min-width: max-content;
  padding: var(--inset);
  overflow: clip;
  border: 1px solid var(--edge);
  border-radius: var(--track-radius);
  background: var(--md-sys-color-surface-container-high);
}

.vertical .track {
  grid-auto-flow: row;
  grid-auto-rows: var(--height);
  min-width: 0;
}

.tab-strip .head {
  --md-state-layer-color: var(--ink);
  position: absolute;
  grid-area: 1 / 1 / 2 / 2;
  inset: 0;
  z-index: -1;
  border-radius: var(--md-sys-shape-corner-full);
  background: var(--fill);
  box-shadow: inset 0 0 0 1px var(--edge), 0 1px 2px color-mix(in srgb, var(--md-sys-color-shadow) 18%, transparent);
  pointer-events: none;
  translate: calc(100% * var(--index)) 0;
}

.tab-strip:dir(rtl):not(.vertical) .head { translate: calc(-100% * var(--index)) 0 }
.vertical .head { translate: 0 calc(100% * var(--index)) }

.head::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--ink);
  opacity: 0;
}

.tab-strip [data-slot="tabs-trigger"]::before { content: none }
.track:where(:has(> [data-state="active"]:hover)) .head::before { opacity: .08 }
.track:where(:has(> [data-state="active"]:focus-visible)) .head::before { opacity: .10 }
.pressed .head::before { opacity: var(--m3-pressed-state-opacity) }
.dragging .head::before { opacity: .16 }

.tab-strip [data-tab-label] { text-align: center }
.tab-strip [data-tab-label]::after {
  content: attr(data-tab-label);
  display: block;
  height: 0;
  overflow: hidden;
  visibility: hidden;
  font-weight: 600;
}

.tab-strip [data-slot="tabs-trigger"] {
  gap: 6px;
  padding-inline: 14px;
  min-height: var(--height);
  border-radius: var(--md-sys-shape-corner-full);
  outline-offset: -3px;
}

.compact [data-slot="tabs-trigger"] {
  padding-inline: 10px;
  gap: 4px;
  font-size: 12px;
}

.vertical [data-slot="tabs-trigger"] { justify-content: start }
.tab-strip [data-state="active"] {
  color: var(--ink);
  font-weight: 600;
}

@media (prefers-reduced-motion: no-preference) {
  .tab-strip .head {
    transition-property: translate, scale;
    transition-duration: var(--md-sys-motion-spring-fast-spatial-duration);
    transition-timing-function: var(--md-sys-motion-spring-default-spatial);
  }
  .head::before {
    transition: opacity var(--md-sys-motion-spring-fast-effects-duration) var(--md-sys-motion-spring-fast-effects);
  }
  .pressed .head { scale: .96 .9 }
  .dragging .head { transition-property: scale }
  .tab-strip [data-slot="tabs-trigger"] {
    transition-property: color, font-weight;
    transition-duration: var(--md-sys-motion-spring-fast-effects-duration);
    transition-timing-function: var(--md-sys-motion-spring-fast-effects);
  }
}
</style>
