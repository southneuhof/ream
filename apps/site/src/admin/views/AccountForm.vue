<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { accounts } from '../resources'

defineProps<{ id?: string }>()
</script>

<template>
  <FormView v-if="id" :resource="accounts" mode="edit" :id="id" title="Edit account" />
  <FormView v-else :resource="accounts" mode="create" title="Create account" />
</template>
