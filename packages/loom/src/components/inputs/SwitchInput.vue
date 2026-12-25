<script setup lang="ts">
import type { PropType } from 'vue'
import { Switch as M3Switch } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { commonProps, type TouchValidationEvents } from './commonprops'
import { fieldAttrs, nativeAttrs } from './fieldAttrs'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  onToggle: { type: Function as PropType<(value: boolean) => void>, default: () => {} },
  onActive: { type: Function, default: () => {} },
  onDeactive: { type: Function, default: () => {} },
  description: { type: String, default: '' },
  showIcons: Boolean,
  ...commonProps,
})
const emit = defineEmits<TouchValidationEvents>()
const modelValue = defineModel<boolean>({ default: false })

function setChecked(next: boolean) {
  if (props.disabled) return
  modelValue.value = next
  props.onToggle(next)
  ;(next ? props.onActive : props.onDeactive)()
}
</script>

<template>
  <BaseInput v-bind="fieldAttrs({ ...props, label: undefined }, $attrs)" v-slot="{ controlBindings }" @validation:touch="emit('validation:touch')">
    <M3Switch v-bind="nativeAttrs($attrs, controlBindings)" :model-value="modelValue" :show-icons="props.showIcons" @update:model-value="setChecked">
      <template v-if="props.label || props.description" #default>
        <span class="flex flex-col">
          <span v-if="props.label">{{ props.label }}<span v-if="props.required" class="text-error" aria-hidden="true">*</span></span>
          <span v-if="props.description" :class="props.label ? 'text-sm text-on-surface-variant' : undefined">{{ props.description }}</span>
        </span>
      </template>
    </M3Switch>
  </BaseInput>
</template>
