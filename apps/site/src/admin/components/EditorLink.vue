<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { Icon } from '@southneuhof/loom'
import { IconButton } from '@southneuhof/loom-m3-vue'
import { editorRoute } from '../editor'

defineProps<{ path: string, icon?: 'eye' | 'edit-box' }>()
</script>

<template>
  <RouterLink v-slot="{ href, navigate }" :to="editorRoute(path)" custom>
    <IconButton as="a" :href="href" ariaLabel="Open Editor" title="Open Editor" @click.stop="navigate">
      <Icon :name="icon || 'eye'" size="base" />
    </IconButton>
  </RouterLink>
</template>
