<script setup lang="ts">
import { ref, watch } from 'vue'
import { Checkbox as M3Checkbox } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { useFieldAttrs } from './useFieldAttrs'
import { commonProps } from './commonprops'

defineOptions({ inheritAttrs: false })

const props = defineProps({
  onToggle: { type: Function, default: () => {} },
  onActive: { type: Function, default: () => {} },
  onDeactive: { type: Function, default: () => {} },
  description: { type: String, default: '' },
  checked: { type: Boolean, default: false },
  static: { type: Boolean, default: false },
  ...commonProps,
})

const emit = defineEmits<{ (event: 'validation:touch'): void }>()
const modelValue = defineModel<boolean | 'Y' | 'N'>()
if (modelValue.value === 'Y') modelValue.value = true
else if (modelValue.value === 'N') modelValue.value = false
const inputValue = ref(modelValue.value === true)

if (props.static)
  watch(
    () => props.checked,
    () => {
      inputValue.value = props.checked
    },
    { immediate: true }
  )

function setChecked(value: boolean | 'indeterminate') {
  if (props.disabled || typeof value !== 'boolean') return
  inputValue.value = value
  props.onToggle(inputValue.value)
  if (inputValue.value) props.onActive()
  else props.onDeactive()
  modelValue.value = inputValue.value
}

watch(
  () => modelValue.value,
  (value) => (inputValue.value = value === true || value === 'Y')
)
const { fieldProps, nativeAttrs } = useFieldAttrs(props)

</script>

<template>
  <BaseInput
    v-bind="fieldProps()"
    v-slot="{ controlBindings }"
    @validation:touch="emit('validation:touch')"
  >
    <div class="flex w-fit items-center gap-2" @click.stop>
      <M3Checkbox
        v-bind="{ ...nativeAttrs(), ...controlBindings }"
        :model-value="inputValue || checked"
        :label="props.label ? undefined : props.description"
        :error="Boolean(error)"
        @update:model-value="setChecked"
      />
      <span v-if="props.label && props.description" class="text-sm text-on-surface-variant">{{ props.description }}</span>
    </div>
  </BaseInput>
</template>
