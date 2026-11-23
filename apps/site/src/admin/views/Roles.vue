<script setup lang="ts">
import { ListView } from '@southneuhof/loom'
import { roles } from '../resources'
</script>

<template>
  <ListView v-bind="roles.list()" title="Roles" :export="false" />
</template>
