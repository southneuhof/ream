<script setup lang="ts">
import { ref } from 'vue'
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'

withDefaults(defineProps<{ url: string; title?: string }>(), { title: 'Preview' })
defineSlots<{
  trigger?: (props: { setOpen: (value: boolean) => void }) => unknown
  title?: (props: { setOpen: (value: boolean) => void }) => unknown
}>()
const open = ref(false)
const setOpen = (value: boolean) => { open.value = value }
</script>

<template>
  <Dialog v-model:open="open">
    <DialogTrigger as-child><slot name="trigger" :set-open="setOpen" /></DialogTrigger>
    <DialogContent class="flex w-full min-w-0 max-h-[95vh] max-w-6xl flex-col p-0" :class="$attrs.class">
      <DialogHeader class="sticky top-0 z-10 border-b-[1px] border-outline-variant bg-surface-container px-6 py-6">
        <DialogClose class="absolute right-4 top-4 rounded-full p-1 m3-state-layer m3-focus-ring">
          <Icon name="close" /><span class="sr-only">Close</span>
        </DialogClose>
        <DialogTitle><slot name="title" :set-open="setOpen">{{ title }}</slot></DialogTitle>
      </DialogHeader>
      <div class="h-[80vh] w-full"><iframe :src="url" class="h-full w-full border-0" title="Preview" /></div>
    </DialogContent>
  </Dialog>
</template>
