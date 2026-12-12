<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { ManagedAsset } from './contracts'
import { useFileManager } from './provider'
import { Button } from '@southneuhof/loom-m3-vue'
import { useFrameworkUiDefaults } from '../defaults/uiDefaults'
import LoadingState from '../components/base/LoadingState.vue'
const props = withDefaults(defineProps<{ accept?: (asset: ManagedAsset) => boolean }>(), {
  accept: (asset: ManagedAsset) => asset.kind === 'file',
})
const emit = defineEmits<{ select: [asset: ManagedAsset]; cancel: [] }>()
const provider = useFileManager()
const uiDefaults = useFrameworkUiDefaults()
const result = ref<ManagedAsset[] | string>()
let parent: string | null = provider.root
let active: AbortController | undefined
async function openFolder(parentId: string | null) {
  parent = parentId
  active?.abort()
  const { signal } = active = new AbortController()
  result.value = undefined
  try {
    const { data } = await provider.operations.list({ parentId, signal })
    if (!signal.aborted) result.value = data
  } catch (cause) {
    if (!signal.aborted) result.value = cause instanceof Error ? cause.message : String(cause)
  }
}
onMounted(() => openFolder(parent))
onBeforeUnmount(() => active?.abort())
</script>
<template>
  <div class="flex min-h-64 flex-col gap-3">
    <LoadingState v-if="result === undefined" :label="uiDefaults.loadingLabel" />
    <p v-else-if="typeof result === 'string'" role="alert">{{ result }} <button type="button" @click="openFolder(parent)">{{ uiDefaults.retryLabel }}</button></p>
    <button v-for="asset in Array.isArray(result) ? result : []" :key="asset.id" type="button"
      class="rounded-lg p-3 text-left outline outline-1 outline-outline/[24%]" @click="asset.kind === 'folder' ? openFolder(asset.id) : props.accept(asset) && emit('select', asset)">
      {{ asset.name }}
    </button>
    <Button variant="text" type="button" @click="emit('cancel')">{{ uiDefaults.cancelLabel }}</Button>
  </div>
</template>
