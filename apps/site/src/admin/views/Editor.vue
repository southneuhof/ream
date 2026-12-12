<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { Loader, useResource } from '@southneuhof/loom'
import { editorFrameUrl } from '../editor'
import { masters } from '../master-resources'
import { pages } from '../resources'

declare global {
  interface Window {
    cartaEditor?: { leave(): Promise<boolean> }
    apos?: { adminBar?: { context?: { aposDocId?: string; aposLocale?: string } } }
  }
}

const props = defineProps<{ article?: { id: string; path: string } }>()
const emit = defineEmits<{ locale: [name: string] }>()
const route = useRoute()
const router = useRouter()
const pageData = useResource(pages)
const articleData = useResource(masters.articles)
const frame = ref<HTMLIFrameElement>()
const src = computed(() => editorFrameUrl(props.article?.path ?? route.query.path, window.location.origin))
const state = ref<'loading' | 'ready' | 'error'>('loading')

watch(src, (url, _, onCleanup) => {
  state.value = 'loading'
  if (!url) return
  const timeout = window.setTimeout(() => {
    if (state.value === 'loading') state.value = 'error'
  }, 30_000)
  onCleanup(() => window.clearTimeout(timeout))
}, { immediate: true })

function checkFrame() {
  if (state.value !== 'loading') return
  const document = frame.value?.contentDocument
  if (document?.URL === 'about:blank') return
  if (!document?.body?.hasAttribute('data-apos-generated')) state.value = 'error'
}

function ready() {
  state.value = 'ready'
  if (!props.article) return
  const context = frame.value?.contentWindow?.apos?.adminBar?.context
  if (context?.aposDocId === props.article.id && context.aposLocale) {
    emit('locale', context.aposLocale.split(':')[0])
  }
}

function returnToList(event: Event) {
  const previous = router.options.history.state.back
  if (typeof previous === 'string') {
    const { name } = router.resolve(previous)
    if (name === 'pages' || name === 'articles') {
      void router.replace(previous)
      return
    }
  }
  const article = props.article || ('detail' in event && event.detail === 'hkr-article')
  void router.replace(article ? { name: 'articles', query: { ...route.query, aposLocale: undefined, path: undefined } } : { name: 'pages' })
}

async function leave() {
  const child = frame.value?.contentWindow
  let editor: Window['cartaEditor']
  try {
    editor = child?.cartaEditor
  } catch (error) {
    if (error instanceof DOMException && error.name === 'SecurityError') return true
    throw error
  }
  if (!editor) return true
  try {
    if (await editor.leave()) {
      void Promise.allSettled([pageData.invalidate(), articleData.invalidate()])
      return true
    }
  } catch {}
  toast.error('Finish or close the active edit before leaving the Editor.', { id: 'editor-exit' })
  return false
}

onBeforeRouteLeave(leave)
onBeforeRouteUpdate((to, from) => to.query.path === from.query.path || leave())
</script>

<template>
  <div class="relative flex h-full min-h-0 flex-col">
    <template v-if="src">
      <iframe
        :key="src"
        ref="frame"
        :src="src"
        title="Visual Editor"
        class="vfade-enter-active block min-h-0 w-full flex-1 border-0"
        :class="state === 'ready' ? 'vfade-enter-to' : 'invisible vfade-enter-from'"
        style="transition-property: opacity, transform"
        @load="checkFrame"
        @carta-editor-ready="ready"
        @carta-editor-error="state = 'error'"
        @carta-editor-back="returnToList"
      />
      <div v-if="state === 'loading'" role="status" class="absolute inset-0 grid place-items-center bg-surface-container-lowest text-on-surface-variant">
        <div class="flex flex-col items-center gap-3 text-sm font-medium">
          <Loader />
          <span>Opening Editor…</span>
        </div>
      </div>
      <div v-else-if="state === 'error'" role="alert" class="absolute inset-0 grid place-items-center bg-surface-container-lowest p-4 text-center text-sm">
        The Editor couldn’t open. Reload the page to try again.
      </div>
    </template>
    <p v-else role="alert" class="p-4">This Editor link is invalid.</p>
  </div>
</template>
