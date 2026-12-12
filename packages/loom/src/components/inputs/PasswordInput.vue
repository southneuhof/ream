<script setup lang="ts">
import { ref } from 'vue'
import TextInput from './TextInput.vue'
import { IconButton } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import type { PasswordInputProps } from './textInput.types'

const props = defineProps<PasswordInputProps>()
const emit = defineEmits<{
  (event: 'validation:touch'): void
  (event: 'validation:error', message: string | undefined): void
}>()

const modelValue = defineModel<string | undefined>()
const showPassword = ref<boolean>(false)
</script>

<template>
  <TextInput
    v-bind="props"
    :model-value="modelValue"
    @update:model-value="(value) => (modelValue = value === undefined ? undefined : String(value))"
    :type="showPassword ? 'text' : 'password'"
    @validation:touch="emit('validation:touch')"
    @validation:error="emit('validation:error', $event)"
  >
    <template v-if="$slots.label" #label><slot name="label" /></template>
    <template #action>
      <IconButton type="button" variant="standard" :ariaLabel="showPassword ? 'Hide password' : 'Show password'" @click="showPassword = !showPassword">
        <Icon :name="showPassword ? 'eye-off' : 'eye'" />
      </IconButton>
    </template>
  </TextInput>
</template>
