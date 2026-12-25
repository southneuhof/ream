<script setup lang="ts">
import { computed, ref, watch, type PropType } from 'vue'
import type { FieldVariant } from '@southneuhof/loom-m3-core'
import { IconButton, Popover, PopoverAnchor, PopoverContent, PopoverTrigger, Slider, TextField } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import BaseInput from './BaseInput.vue'
import { commonProps, type TouchValidationEvents } from './commonprops'
import { fieldControlAttrs, fieldLabel, nativeAttrs } from './fieldAttrs'

type PresetColor = { id: string; label?: string; value: string }
defineOptions({ inheritAttrs: false })
const props = defineProps({
  variant: { type: String as PropType<FieldVariant>, default: 'outlined' },
  presetColors: { type: Array as PropType<PresetColor[]>, default: () => [] },
  placeholder: { type: String, default: 'Select color' },
  ...commonProps,
})
const emit = defineEmits<TouchValidationEvents>()
const model = defineModel<string>({ default: '' })
const open = ref(false)

const clamp = (n: number) => Math.min(100, Math.max(0, n))
const toHexAlpha = (n: number) => Math.round(clamp(n) / 100 * 255).toString(16).padStart(2, '0').toUpperCase()
const normalizeHex = (v: string) => { const h = v.trim().toUpperCase(); return /^#[0-9A-F]{6}$/.test(h) ? `${h}FF` : /^#[0-9A-F]{8}$/.test(h) ? h : '' }

const color = computed(() => normalizeHex(model.value))
const rgb = computed(() => color.value.slice(0, 7) || '#FFFFFF')
const alpha = computed(() => color.value.slice(7) || 'FF')
const opacity = computed(() => Math.round(Number.parseInt(alpha.value || 'FF', 16) / 255 * 100))
const hexText = ref('')
const alphaText = ref('')
const displayColor = computed(() => color.value ? `${rgb.value} · ${opacity.value}%` : '')

const resetDraft = () => { hexText.value = rgb.value.slice(1); alphaText.value = String(opacity.value) }
watch(color, resetDraft, { immediate: true })

const commit = (value: string) => { model.value = value; resetDraft(); emit('validation:touch') }
const setHex = () => hexText.value.length === 6 ? commit(`#${hexText.value}${alpha.value}`) : resetDraft()
const setAlpha = () => alphaText.value ? commit(`${rgb.value}${toHexAlpha(Number(alphaText.value))}`) : resetDraft()
const val = (event: Event) => (event.target as HTMLInputElement).value
const toggleOpen = () => { if (!props.disabled) open.value = !open.value }
</script>

<template>
  <BaseInput v-bind="fieldControlAttrs(props, $attrs)" v-slot="{ controlBindings }">
    <Popover v-model:open="open">
      <PopoverAnchor as-child>
        <div>
          <TextField v-bind="{ ...nativeAttrs($attrs, controlBindings), inputmode: 'none', 'aria-haspopup': controlBindings.disabled ? undefined : 'dialog', 'aria-expanded': open }"
            :variant="props.variant" :label="fieldLabel(props.label, props.required)" :model-value="displayColor"
            :placeholder="props.label ? undefined : placeholder" :supporting-text="props.helperMessage" :error-text="props.error" readonly
            @click="toggleOpen" @keydown.enter.prevent="toggleOpen" @keydown.space.prevent="toggleOpen">
            <template #leading>
              <span class="swatch size-6 rounded-md border border-outline-variant"><span :style="{ backgroundColor: color || rgb }" /></span>
            </template>
            <template #trailing>
              <div class="flex items-center gap-0.5">
                <IconButton v-if="color && !disabled" variant="standard" size="sm" ariaLabel="Clear color" type="button" @click.stop="commit('')"><Icon name="close" size="sm" /></IconButton>
                <PopoverTrigger as-child>
                  <IconButton variant="standard" size="sm" :disabled="controlBindings.disabled" ariaLabel="Choose color" type="button"><Icon name="arrow-down-s" /></IconButton>
                </PopoverTrigger>
              </div>
            </template>
          </TextField>
        </div>
      </PopoverAnchor>
      <PopoverContent v-if="!disabled" align="start" :side-offset="4" class="w-80 max-w-[calc(100vw-32px)] space-y-4">
        <label class="flex items-center justify-between gap-3 text-sm text-on-surface">
          <span>Color</span>
          <input type="color" :value="rgb" class="h-9 w-20 cursor-pointer rounded border border-outline-variant bg-transparent" @input="commit(`${val($event).toUpperCase()}${alpha}`)" />
        </label>
        <div class="flex flex-col gap-1">
          <div class="flex items-center justify-between text-sm text-on-surface"><span>Opacity</span><span>{{ opacity }}%</span></div>
          <Slider :model-value="[opacity]" :min="0" :max="100" ariaLabel="Opacity" @update:model-value="(next) => next?.[0] != null && commit(`${rgb}${toHexAlpha(next[0])}`)" />
        </div>
        <div class="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2">
          <TextField variant="outlined" label="Hex" prefix="#" :model-value="hexText"
            @update:model-value="(next) => { hexText = next.replace(/[^0-9a-f]/gi, '').slice(0, 6).toUpperCase() }"
            @blur="setHex" @keydown.enter.prevent="setHex" />
          <TextField variant="outlined" label="Alpha" suffix="%" :model-value="alphaText" v-bind="{ inputmode: 'numeric' }"
            @update:model-value="(next) => { const d = next.replace(/\D/g, ''); alphaText = d ? String(clamp(Number(d))) : '' }"
            @blur="setAlpha" @keydown.enter.prevent="setAlpha" />
        </div>
        <div v-if="presetColors.length" class="grid grid-cols-5 gap-2" role="group" aria-label="Preset colors">
          <button v-for="preset in presetColors" :key="preset.id" type="button" :aria-label="preset.label || preset.id"
            :aria-pressed="color === normalizeHex(preset.value)"
            class="swatch h-9 rounded-md border border-outline-variant aria-pressed:ring-2 aria-pressed:ring-primary"
            @click="normalizeHex(preset.value) && commit(normalizeHex(preset.value))">
            <span :style="{ backgroundColor: normalizeHex(preset.value) }" />
          </button>
        </div>
      </PopoverContent>
    </Popover>
  </BaseInput>
</template>

<style scoped>
.swatch { overflow: hidden; background: conic-gradient(#ddd 25%, white 0 50%, #ddd 0 75%, white 0) 0 0 / 10px 10px; }
.swatch > span { display: block; height: 100%; }
</style>
