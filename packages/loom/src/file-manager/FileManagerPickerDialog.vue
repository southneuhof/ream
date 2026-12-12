<script setup lang="ts">
import { defineAsyncComponent, watch } from 'vue'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@southneuhof/loom-m3-vue'
import { useFileManager } from './provider'
import type { ManagedAsset } from './contracts'
import type { AssetValue } from '../assets/contracts'
import type { MaybePromise } from '../contracts/load'
const AssetPicker = defineAsyncComponent(() => import('./AssetPicker.vue'))
const props = defineProps<{
  title: string; disabled?: boolean; accept?: (asset: ManagedAsset) => boolean
  acquire: (read: () => MaybePromise<AssetValue>) => Promise<boolean>
}>()
const open = defineModel<boolean>('open', { default: false })
const provider = useFileManager()
let generation = 0
watch(open, () => { generation += 1 }, { flush: 'sync' })
async function select(asset: ManagedAsset) {
  const current = generation
  if (await props.acquire(() => provider.values.toModel(asset)) && current === generation) open.value = false
}
</script>
<template>
  <Dialog v-model:open="open">
    <DialogTrigger v-if="$slots.trigger" :disabled="disabled" as-child><slot name="trigger" /></DialogTrigger>
    <DialogContent :show-close="Boolean($slots.trigger)"
      :class="$slots.trigger ? 'w-full min-w-0 max-w-6xl max-h-[95vh]' : 'flex h-[60vh] w-full min-w-0 max-w-[60vw] flex-col'">
      <DialogTitle class="sr-only">{{ title }}</DialogTitle>
      <DialogDescription class="sr-only">Choose an asset from the file manager.</DialogDescription>
      <AssetPicker :accept="accept" @select="select" @cancel="open = false" />
    </DialogContent>
  </Dialog>
</template>
