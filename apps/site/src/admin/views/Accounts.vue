<script setup lang="ts">
import { ListView } from '@southneuhof/loom'
import { accounts } from '../resources'
</script>

<template>
  <ListView :resource="accounts" title="Accounts" :export="false" />
</template>
