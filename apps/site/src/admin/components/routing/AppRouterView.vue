<script setup lang="ts">
import { RouterView } from 'vue-router'
import { LoadingState } from '@southneuhof/loom'
</script>

<template>
  <RouterView v-slot="{ Component, route }">
    <Transition name="vfade" mode="out-in" appear>
      <div v-if="Component" :key="route.path" :class="{ 'editor-pane h-full min-h-0': route.meta.editorPane }">
        <Suspense :timeout="0">
          <component :is="Component" />
          <template #fallback>
            <LoadingState />
          </template>
        </Suspense>
        <slot name="after" :route="route" />
      </div>
      <div v-else-if="$slots.default" key="default">
        <slot />
      </div>
    </Transition>
  </RouterView>
</template>
