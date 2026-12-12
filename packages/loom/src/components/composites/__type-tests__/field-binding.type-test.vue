<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import Form from '../../core/Form.vue'
import DialogForm from '../DialogForm.vue'
import { pinForm, pins } from '../../../renderers/__type-tests__/field-binding.type-test'

</script>

<template>
  <Form v-bind="pinForm" />
  <FormView :resource="pins" mode="edit" id="harbor">
    <template #input:location="{ setValue }">
      <button type="button" @click="setValue(null)">Clear</button>
    </template>
  </FormView>
  <DialogForm v-bind="pinForm" />
</template>
