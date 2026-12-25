<script setup lang="ts">
import { ref } from 'vue'
import { IconButton } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import TextInput from './TextInput.vue'
import type { ValidationEvents } from './commonprops'
import type { PasswordInputProps } from './textInput.types'

const props = defineProps<PasswordInputProps>()
defineSlots<{ label?: () => unknown }>()
const emit = defineEmits<ValidationEvents>()
const modelValue = defineModel<string | undefined>()
const showPassword = ref(false)
</script>

<template>
  <TextInput v-bind="props" :model-value="modelValue" :type="showPassword ? 'text' : 'password'"
    @update:model-value="modelValue = $event === undefined ? undefined : String($event)"
    @validation:touch="emit('validation:touch')" @validation:error="emit('validation:error', $event)">
    <template v-if="$slots.label" #label><slot name="label" /></template>
    <template #trailing>
      <IconButton type="button" variant="standard" :ariaLabel="showPassword ? 'Hide password' : 'Show password'" @click="showPassword = !showPassword">
        <Icon :name="showPassword ? 'eye-off' : 'eye'" />
      </IconButton>
    </template>
  </TextInput>
</template>
