<script setup lang="ts">
import { RouterView } from 'vue-router'
import Spinner from '@southneuhof/loom/components/base/Spinner.vue'
</script>

<template>
  <RouterView v-slot="{ Component, route }">
    <Transition name="vfade" mode="out-in" appear>
      <div v-if="Component" :key="route.path" :class="{ 'editor-pane h-full min-h-0': route.name === 'editor' }">
        <Suspense :timeout="0">
          <component :is="Component" />
          <template #fallback>
            <div class="flex items-center justify-center">
              <Spinner />
            </div>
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
