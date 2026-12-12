<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { TextField } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { invalidNumber, localizedNumber } from './numericInput'
import { useFieldAttrs } from './useFieldAttrs'
import { commonProps } from './commonprops'
import Icon from '../base/Icon.vue'

defineOptions({ inheritAttrs: false })

const props = defineProps({
  suffix: { type: String, default: '' },
  prefix: { type: String, default: '' },
  icon: { type: String, default: '' },
  placeholder: { type: [String, Number], default: '' },
  min: { type: [Number, String], default: undefined },
  max: { type: [Number, String], default: undefined },
  step: { type: [Number, String], default: undefined },
  defaultValue: Number,
  locale: { type: String, default: 'en-US' },
  currency: { type: String, default: '' },
  ...commonProps,
})

const modelValue = defineModel<number | null | undefined>()
if (modelValue.value == null && props.defaultValue != null) modelValue.value = props.defaultValue
const emit = defineEmits<{
  (event: 'validation:error', message: string | undefined): void
  (event: 'validation:touch'): void
}>()
const { fieldProps, nativeAttrs } = useFieldAttrs(props)
const limits = computed(() => ({ min: props.min, max: props.max, step: props.step }))
const editing = ref(false)
const numberValue = ref('')
const invalidValue = ref(false)

const numberInput = computed(() => localizedNumber(props.locale))

function emitChange(event: Event) {
  const value = (event.target as HTMLInputElement).value
  numberValue.value = value
  const number = numberInput.value.parse(value)
  if (number !== null) {
    modelValue.value = number
    invalidValue.value = false
    emit('validation:error', undefined)
  } else {
    invalidValue.value = true
    emit('validation:error', invalidNumber)
  }
}

function formatValue() {
  if (invalidValue.value) return
  numberValue.value = modelValue.value == null || Number.isNaN(modelValue.value)
    ? ''
    : new Intl.NumberFormat(props.locale).format(modelValue.value)
}

watch(modelValue, (value, previous) => {
  if (invalidValue.value && !Object.is(value, previous)) {
    invalidValue.value = false
    numberValue.value = value == null ? '' : String(value)
    emit('validation:error', undefined)
  }
  if (!editing.value) formatValue()
}, { immediate: true })

function focus() {
  editing.value = true
  if (!invalidValue.value) numberValue.value = numberInput.value.edit(modelValue.value)
}

function blur() {
  editing.value = false
  if (!invalidValue.value) formatValue()
  emit('validation:touch')
}

const localizedPrefix = computed(() => {
  if (props.prefix) return props.prefix
  if (!props.currency) return ''

  return new Intl.NumberFormat(props.locale, {
    style: 'currency',
    currency: props.currency,
  })
    .formatToParts(0)
    .find((part) => part.type === 'currency')?.value ?? props.currency
})
</script>

<template>
  <BaseInput
    v-bind="fieldProps()"
  >
    <template #label v-if="$slots.label">
      <slot name="label"></slot>
    </template>
    <template #default="{ controlBindings: { disabled, required, ...controlBindings } }">
      <TextField
        v-bind="{ ...nativeAttrs(), ...controlBindings, ...limits }"
        :model-value="numberValue"
        :prefix="localizedPrefix || undefined"
        :suffix="props.suffix || undefined"
        :placeholder="String(placeholder)"
        :error="Boolean(error)"
        :disabled="disabled"
        :required="required"
        @beforeinput="numberInput.guard"
        @input="emitChange"
        @focus="focus"
        @blur="blur"
      >
        <template v-if="props.icon" #leading>
          <Icon :name="(props.icon as any)" />
        </template>
        <template v-if="$slots.action" #trailing>
          <slot name="action" />
        </template>
      </TextField>
    </template>
  </BaseInput>
</template>
