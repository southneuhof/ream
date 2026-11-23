<script setup lang="ts">
import { RouterLink } from 'vue-router'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import { editorRoute } from '../editor'

defineProps<{ path: string, icon?: 'eye' | 'edit-box' }>()
</script>

<template>
  <RouterLink v-slot="{ href, navigate }" :to="editorRoute(path)" custom>
    <Button
      :href="href"
      kind="icon"
      variant="standard"
      aria-label="Open Editor"
      title="Open Editor"
      @click.stop="navigate"
    >
      <template #icon><Icon :name="icon || 'eye'" size="base" /></template>
    </Button>
  </RouterLink>
</template>
