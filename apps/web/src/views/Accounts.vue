<script setup lang="ts">
import { ListView } from '@southneuhof/loom'
import { accounts } from '../resources'
</script>

<template>
  <ListView v-bind="accounts.list()" title="Accounts" :export="false" />
</template>
