<script setup lang="ts">
import { type PropType } from 'vue'
import { Switch as M3Switch } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { useFieldAttrs } from './useFieldAttrs'

const props = defineProps({
  onToggle: { type: Function as PropType<(value: boolean) => void>, default: () => {} },
  onActive: { type: Function, default: () => {} },
  onDeactive: { type: Function, default: () => {} },
  label: String,
  description: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  field: { type: String, default: '' },
  helperMessage: { type: String, default: '' },
  error: { type: String, default: '' },
  required: { type: Boolean, default: false },
})

defineOptions({ inheritAttrs: false })

const emit = defineEmits<{ (event: 'validation:touch'): void }>()
const modelValue = defineModel<boolean>({ default: false })
const { fieldProps, nativeAttrs } = useFieldAttrs(props)

function setChecked(nextValue: boolean) {
  if (props.disabled) return
  modelValue.value = nextValue
  props.onToggle(nextValue)
  if (nextValue) props.onActive()
  else props.onDeactive()
}

</script>

<template>
  <BaseInput
    v-bind="fieldProps()"
    v-slot="{ controlBindings }"
    @validation:touch="emit('validation:touch')"
  >
    <div class="flex items-center gap-2">
      <M3Switch
        v-bind="{ ...nativeAttrs(), ...controlBindings }"
        :model-value="modelValue"
        :label="props.label ? undefined : props.description"
        @update:model-value="setChecked"
      />
      <span v-if="props.label && props.description" class="text-sm text-on-surface-variant">{{ props.description }}</span>
    </div>
  </BaseInput>
</template>
