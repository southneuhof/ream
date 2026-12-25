<script setup lang="ts">
import { computed, watch, type PropType } from 'vue'
import { Checkbox as M3Checkbox, Chip } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { fieldAttrs, nativeAttrs } from './fieldAttrs'
import { commonProps, type TouchValidationEvents } from './commonprops'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  variant: { type: String as PropType<'native' | 'chip'>, default: 'native' },
  onToggle: { type: Function, default: () => {} },
  onActive: { type: Function, default: () => {} },
  onDeactive: { type: Function, default: () => {} },
  description: { type: String, default: '' },
  checked: Boolean,
  static: Boolean,
  ...commonProps,
})
const emit = defineEmits<TouchValidationEvents>()
const modelValue = defineModel<boolean | 'Y' | 'N'>()
if (modelValue.value === 'Y' || modelValue.value === 'N') modelValue.value = modelValue.value === 'Y'
if (props.static) watch(() => props.checked, (checked) => { modelValue.value = checked }, { immediate: true })
const isChecked = computed(() => Boolean(props.checked || modelValue.value === true || modelValue.value === 'Y'))

function setChecked(value: boolean | 'indeterminate') {
  if (props.disabled || typeof value !== 'boolean') return
  modelValue.value = value
  props.onToggle(value)
  ;(value ? props.onActive : props.onDeactive)()
}
</script>

<template>
  <BaseInput v-bind="fieldAttrs({ ...props, label: undefined }, $attrs)" v-slot="{ controlBindings }" @validation:touch="emit('validation:touch')">
    <Chip v-if="variant === 'chip'" v-bind="{ ...nativeAttrs($attrs), id: controlBindings.id, 'aria-describedby': controlBindings['aria-describedby'], 'aria-invalid': controlBindings['aria-invalid'] }"
      variant="filter" :selected="isChecked" :disabled="props.disabled" @update:selected="setChecked">{{ props.description || props.label }}</Chip>
    <div v-else class="w-fit" @click.stop>
      <M3Checkbox v-bind="nativeAttrs($attrs, controlBindings)" :model-value="isChecked" :error="Boolean(error)" @update:model-value="setChecked">
        <template v-if="props.label || props.description" #default>
          <span class="flex flex-col">
            <span v-if="props.label">{{ props.label }}<span v-if="props.required" class="text-error" aria-hidden="true">*</span></span>
            <span v-if="props.description" :class="props.label ? 'text-sm text-on-surface-variant' : undefined">{{ props.description }}</span>
          </span>
        </template>
      </M3Checkbox>
    </div>
  </BaseInput>
</template>
