<script setup lang="ts">
import { computed, ref, watch, type PropType } from 'vue'
import type { FieldVariant } from '@southneuhof/loom-m3-core'
import { TextField } from '@southneuhof/loom-m3-vue'
import Icon, { type RemixIconName } from '../base/Icon.vue'
import BaseInput from './BaseInput.vue'
import { commonProps, type ValidationEvents } from './commonprops'
import { fieldControlAttrs, fieldLabel, nativeAttrs } from './fieldAttrs'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  variant: { type: String as PropType<FieldVariant>, default: 'outlined' },
  suffix: { type: String, default: '' }, prefix: { type: String, default: '' }, icon: { type: String as PropType<RemixIconName>, default: undefined },
  placeholder: { type: [String, Number], default: '' }, min: [Number, String], max: [Number, String], step: [Number, String],
  defaultValue: Number, locale: { type: String, default: 'en-US' }, currency: { type: String, default: '' },
  ...commonProps,
})
defineSlots<{ label?: () => unknown; trailing?: () => unknown }>()

const signedDecimal = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/
const finite = (v: string | undefined) => v === '' ? undefined : (Number.isFinite(Number(v)) ? Number(v) : null)
const modelValue = defineModel<number | null | undefined>()
if (modelValue.value == null && props.defaultValue != null) modelValue.value = props.defaultValue
const emit = defineEmits<ValidationEvents>()
const editing = ref(false), numberValue = ref(''), invalidValue = ref(false)

const numberInput = computed(() => {
  const formatter = new Intl.NumberFormat(props.locale)
  const parts = formatter.formatToParts(1234567890123.5)
  const group = parts.find((p) => p.type === 'group')?.value
  const decimal = parts.find((p) => p.type === 'decimal')?.value ?? '.'
  const groups = parts.filter((p) => p.type === 'integer')
  const primary = groups.at(-1)?.value.length, secondary = groups.at(-2)?.value.length ?? primary
  const esc = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const int = group && primary && secondary ? `(?:\\d+|\\d{1,${secondary}}(?:${esc(group)}\\d{${secondary}})*${esc(group)}\\d{${primary}})` : '\\d+'
  const localized = new RegExp(`^-?(?:${int}(?:${esc(decimal)}\\d*)?|${esc(decimal)}\\d+)$`)
  return {
    format: (v: number | null | undefined) => (v == null || Number.isNaN(v) ? '' : formatter.format(v)),
    edit: (v: number | null | undefined) => (v == null ? '' : String(v).replace('.', decimal)),
    guard(e: Event) {
      if ('inputType' in e && e.inputType === 'insertText' && 'data' in e && typeof e.data === 'string'
        && ![...e.data].every((c) => /[\d.\-]/.test(c) || c === decimal || c === group)) e.preventDefault()
    },
    parse: (v: string) => localized.test(v)
      ? finite((group ? v.split(group).join('') : v).replace(decimal, '.'))
      : finite(v === '' || signedDecimal.test(v) ? v : undefined),
  }
})

const formatValue = () => { if (!invalidValue.value) numberValue.value = numberInput.value.format(modelValue.value) }
function emitChange(event: Event) {
  numberValue.value = (event.target as HTMLInputElement).value
  const number = numberInput.value.parse(numberValue.value)
  if (number !== null) modelValue.value = number
  invalidValue.value = number === null
  emit('validation:error', invalidValue.value ? 'Enter a valid number.' : undefined)
}
watch(modelValue, (value, previous) => {
  if (invalidValue.value && !Object.is(value, previous)) {
    invalidValue.value = false; numberValue.value = value == null ? '' : String(value); emit('validation:error', undefined)
  }
  if (!editing.value) formatValue()
}, { immediate: true })

const focus = () => { editing.value = true; if (!invalidValue.value) numberValue.value = numberInput.value.edit(modelValue.value) }
const blur = () => { editing.value = false; formatValue(); emit('validation:touch') }
const localizedPrefix = computed(() => props.prefix || (props.currency
  ? new Intl.NumberFormat(props.locale, { style: 'currency', currency: props.currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? props.currency : ''))
</script>

<template>
  <BaseInput v-bind="fieldControlAttrs(props, $attrs)">
    <template v-if="$slots.label" #label><slot name="label" /></template>
    <template #default="{ controlBindings }">
      <TextField v-bind="{ ...nativeAttrs($attrs, controlBindings), min, max, step }"
        :variant="props.variant"
        :label="$slots.label ? undefined : fieldLabel(props.label, props.required)" :model-value="numberValue"
        :supporting-text="props.helperMessage" :error-text="props.error"
        :prefix="localizedPrefix || undefined" :suffix="props.suffix || undefined" :placeholder="String(placeholder)"
        @beforeinput="numberInput.guard" @input="emitChange" @focus="focus" @blur="blur">
        <template v-if="props.icon" #leading><Icon :name="props.icon" /></template>
        <template v-if="$slots.trailing" #trailing><slot name="trailing" /></template>
      </TextField>
    </template>
  </BaseInput>
</template>
