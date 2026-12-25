<script setup lang="ts">
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@southneuhof/loom-m3-vue'
import Icon, { type RemixIconName } from '../base/Icon.vue'

defineProps<{
  triggerDisabled?: boolean
  canChoose: boolean
  actions: readonly { label: string; icon: RemixIconName; select: () => void }[]
}>()
</script>

<template>
  <Menu>
    <MenuTrigger as-child :disabled="triggerDisabled ?? !canChoose"><slot /></MenuTrigger>
    <MenuContent align="start" :side-offset="4">
      <MenuItem v-for="action in actions" :key="action.icon" :disabled="!canChoose" @select="action.select">
        <template #leading><Icon :name="action.icon" size="sm" /></template>{{ action.label }}
      </MenuItem>
    </MenuContent>
  </Menu>
</template>
