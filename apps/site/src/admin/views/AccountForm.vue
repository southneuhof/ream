<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { accounts } from '../resources'

defineProps<{ id?: string }>()
</script>

<template>
  <FormView v-if="id" v-bind="accounts.update({ id })" title="Edit account" />
  <FormView v-else v-bind="accounts.create()" title="Create account" />
</template>
