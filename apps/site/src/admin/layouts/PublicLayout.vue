<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import LoginBackground from '@/assets/app/login/login-background.webp?inline'
import AppRouterView from '@/components/routing/AppRouterView.vue'

const route = useRoute()
const isAuthPage = computed(() => route.name === 'auth-login' || route.name === 'auth-setup')
</script>

<template>
  <div
    class="flex min-h-[var(--app-content-height)] w-full items-center justify-center p-8"
    :class="isAuthPage ? 'bg-cover' : 'bg-surface-container-low text-on-surface'"
    :style="isAuthPage ? { backgroundImage: `url(${LoginBackground})` } : undefined"
  >
    <div v-bind="{ 'data-public-layout-content': true }" class="w-full max-w-screen-sm"><AppRouterView /></div>
  </div>
</template>
