<script setup lang="ts">
import { ListView } from '@southneuhof/loom'
import { roles } from '../resources'
</script>

<template>
  <ListView :resource="roles" title="Roles" :export="false" />
</template>
