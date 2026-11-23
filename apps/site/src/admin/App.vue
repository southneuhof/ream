<script setup lang="ts">
import { RouterView, useRouter } from 'vue-router'
import { useScreenStore } from '@/stores/screen'
import { debounce } from '@southneuhof/utilities/object'
import { computed, defineAsyncComponent, onMounted, onBeforeUnmount, onErrorCaptured, ref, watch } from 'vue'
import { useColorPreference } from './stores/colorpreference'
import { Toaster } from 'vue-sonner'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import Spinner from '@southneuhof/loom/components/base/Spinner.vue'
import { reloadPage } from './reload'
import { session, sessionError } from './session'
import { wispOrigin } from '@carta/contracts'
import { setPageReadinessError } from '@southneuhof/loom'

const error = ref<Error | null>(null)
const identityFailed = computed(() => !!sessionError.value)
const displayedError = computed(() => {
  if (error.value) return error.value.message
  return 'Please reload the page and try again.'
})
const router = useRouter()
const WispHost = defineAsyncComponent(() => import('./components/WispHost.vue'))
const wispConnection = computed(() => {
  const current = session.value
  if (current?.account && current.wispUrl) {
    return { accountId: current.account.id, url: current.wispUrl }
  }
})
const wispOriginKey = 'carta:wisp-origin'

watch(() => wispConnection.value?.url, async url => {
  try {
    const previous = wispOrigin.safeParse(sessionStorage.getItem(wispOriginKey))
    if (url) sessionStorage.setItem(wispOriginKey, url)
    if (!previous.success || previous.data === url) return

    const { createWispChat } = await import('@southneuhof/wisp-core')
    if (previous.data === wispConnection.value?.url) return
    const client = createWispChat({ url: previous.data })
    client.auth.signOut()
    client.dispose()
    if (sessionStorage.getItem(wispOriginKey) === previous.data) sessionStorage.removeItem(wispOriginKey)
  } catch {}
}, { immediate: true })

watch(
  identityFailed,
  (failed) => {
    if (failed) setPageReadinessError()
  },
  { immediate: true }
)

function goBack() {
  const removeAfterEach = router.afterEach((_to, _from, failure) => {
    removeAfterEach()
    if (!failure) error.value = null
  })
  router.back()
}

onErrorCaptured((err, instance, info) => {
  console.error('App error:', err, instance, info)
  error.value = err
  setPageReadinessError(err)
  return false
})

const handleResize = debounce(useScreenStore().handleResize, 300)

onMounted(() => {
  window.addEventListener('resize', handleResize)
  useScreenStore().handleResize()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
})
</script>

<template>
  <div class="text-black-text transition-colors">
    <Toaster position="bottom-center" richColors :theme="useColorPreference().value" />
    <div class="min-h-[var(--app-content-height)] w-full">
      <main v-if="error || identityFailed" class="flex min-h-[var(--app-content-height)] w-full items-center justify-center bg-background p-8 text-on-surface">
        <div class="flex flex-col items-center gap-4 text-center" role="alert" aria-live="assertive">
          <h1 class="text-3xl font-semibold">Something went wrong.</h1>
          <p class="max-w-2xl break-words text-muted">{{ displayedError }}</p>
          <div class="flex flex-row items-center gap-2">
            <Button type="button" @click="goBack" variant="text">
              Go Back
              <template #icon>
                <Icon name="arrow-left" class="ml-2" />
              </template>
            </Button>
            <Button type="button" @click="reloadPage">
              Reload
              <template #icon>
                <Icon name="refresh" class="ml-2" />
              </template>
            </Button>
          </div>
        </div>
      </main>
      <Suspense v-else :timeout="0">
        <RouterView />
        <template #fallback>
          <div class="flex min-h-[var(--app-content-height)] items-center justify-center">
            <Spinner />
          </div>
        </template>
      </Suspense>
      <WispHost
        v-if="wispConnection && !error && !identityFailed"
        :key="`${wispConnection.accountId}:${wispConnection.url}`"
        v-bind="wispConnection"
      />
    </div>
  </div>
</template>
