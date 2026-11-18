<script setup lang="ts">
import { RouterView, useRoute } from 'vue-router'
import Spinner from '@southneuhof/loom/components/base/Spinner.vue'

const route = useRoute()
</script>

<template>
  <RouterView v-slot="{ Component }">
    <Transition name="vfade" mode="out-in" appear>
      <div v-if="Component" :key="route.path">
        <Suspense :timeout="0">
          <component :is="Component" />
          <template #fallback>
            <div class="flex items-center justify-center">
              <Spinner />
            </div>
          </template>
        </Suspense>
        <slot name="after" />
      </div>
      <div v-else-if="$slots.default" key="default">
        <slot />
      </div>
    </Transition>
  </RouterView>
</template>
