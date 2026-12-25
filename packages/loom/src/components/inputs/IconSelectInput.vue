<script setup lang="ts">
import { computed, ref, type PropType } from 'vue'
import type { FieldVariant } from '@southneuhof/loom-m3-core'
import { useMediaQuery, useVirtualList } from '@vueuse/core'
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, IconButton, TextField } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import BaseInput from './BaseInput.vue'
import SearchBox from './SearchBox.vue'
import { commonProps, type TouchValidationEvents } from './commonprops'
import { fieldControlAttrs, fieldLabel, nativeAttrs } from './fieldAttrs'

defineOptions({ inheritAttrs: false })
const ROW_HEIGHT = 44
const iconPattern = /\.((?:ri-[a-z0-9-]+-(?:line|fill)))::before\b/gi
const props = defineProps({
  variant: { type: String as PropType<FieldVariant>, default: 'outlined' },
  placeholder: { type: String, default: 'Select icon' },
  ...commonProps,
})
const emit = defineEmits<TouchValidationEvents>()
const modelValue = defineModel<string>()
const open = ref(false)
const query = ref(''), allIcons = ref<string[]>([])

function collectIcons(rule: CSSRule, out: Set<string>) {
  const selector = (rule as CSSStyleRule).selectorText
  if (typeof selector === 'string') for (const m of selector.matchAll(iconPattern)) out.add(m[1])
  const nested = (rule as CSSGroupingRule).cssRules
  if (nested) for (const child of Array.from(nested)) collectIcons(child, out)
}
function openPicker() {
  if (props.disabled) return
  open.value = true
  if (allIcons.value.length) return
  const icons = new Set<string>()
  for (const sheet of Array.from(document.styleSheets)) try { for (const rule of Array.from(sheet.cssRules)) collectIcons(rule, icons) } catch {}
  allIcons.value = Array.from(icons).sort((a, b) => a.localeCompare(b))
}

const selectedClass = computed(() => { const t = modelValue.value?.trim() ?? ''; return /^ri-[a-z0-9-]+-(line|fill)$/.test(t) ? t : '' })
const filteredIcons = computed(() => { const t = query.value.trim().toLowerCase(); return t ? allIcons.value.filter((i) => i.toLowerCase().includes(t)) : allIcons.value })
const widePicker = useMediaQuery('(min-width: 640px)')
const columns = computed(() => widePicker.value ? 12 : 5)
const iconRows = computed(() => Array.from({ length: Math.ceil(filteredIcons.value.length / columns.value) }, (_, i) => filteredIcons.value.slice(i * columns.value, (i + 1) * columns.value)))
const { list: virtualRows, containerProps, wrapperProps } = useVirtualList(iconRows, { itemHeight: ROW_HEIGHT, overscan: 8 })
const pickIcon = (iconClass: string) => { modelValue.value = iconClass; emit('validation:touch') }
</script>

<template>
  <BaseInput v-bind="fieldControlAttrs(props, $attrs)" v-slot="{ controlBindings }">
    <Dialog v-model:open="open">
      <TextField v-bind="{ ...nativeAttrs($attrs, controlBindings), inputmode: 'none', 'aria-haspopup': controlBindings.disabled ? undefined : 'dialog', 'aria-expanded': open }"
        :variant="props.variant" :label="fieldLabel(props.label, props.required)" :model-value="selectedClass"
        :placeholder="props.label ? undefined : props.placeholder" :supporting-text="props.helperMessage" :error-text="props.error" readonly
        @click="openPicker" @keydown.enter.prevent="openPicker" @keydown.space.prevent="openPicker">
        <template v-if="selectedClass" #leading><i :class="selectedClass" class="text-xl" /></template>
        <template #trailing>
          <DialogTrigger as-child>
            <IconButton type="button" variant="standard" size="sm" :disabled="controlBindings.disabled" ariaLabel="Select icon" @click="openPicker">
              <Icon name="apps" />
            </IconButton>
          </DialogTrigger>
        </template>
      </TextField>
      <DialogContent v-if="!disabled" show-close class="w-[calc(100%-1.5rem)] min-w-0 max-w-6xl max-h-[95vh]">
        <DialogHeader class="flex-row items-center gap-2 border-b border-outline-variant pb-4 sm:gap-3">
          <DialogTitle class="sr-only">Select icon</DialogTitle>
          <DialogDescription class="sr-only">Search for an icon or choose one from the list.</DialogDescription>
          <SearchBox v-model="query" :debounced="false" placeholder="Search icons..." class="min-w-0 flex-1" />
          <Button type="button" variant="outlined" :disabled="disabled || !selectedClass" @click="pickIcon('')">Clear</Button>
        </DialogHeader>
        <div v-if="!filteredIcons.length" class="flex h-full items-center justify-center text-sm text-muted">No icons found.</div>
        <div v-else v-bind="containerProps" class="h-[60vh] overflow-y-auto">
          <div v-bind="wrapperProps">
            <div v-for="row in virtualRows" :key="row.index" class="grid justify-items-center gap-1"
              :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, height: `${ROW_HEIGHT}px` }">
              <IconButton v-for="iconClass in row.data" :key="iconClass" :variant="selectedClass === iconClass ? 'outlined' : 'standard'"
                type="button" :ariaLabel="iconClass" v-bind="{ title: iconClass }" @click="pickIcon(iconClass)">
                <i :class="iconClass" class="text-xl" />
              </IconButton>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </BaseInput>
</template>
