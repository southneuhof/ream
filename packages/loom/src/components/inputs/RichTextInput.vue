<script lang="ts">
const editorMountQueue: (() => void)[] = []
let initializingEditor: (() => void) | undefined

function processEditorQueue() {
  if (initializingEditor) return
  initializingEditor = editorMountQueue.shift()
  initializingEditor?.()
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import type { Editor as TinyMCEEditor, RawEditorOptions } from 'tinymce'
import Editor from '@tinymce/tinymce-vue'
import 'tinymce/tinymce'
import 'tinymce/skins/ui/oxide/skin.css'
import 'tinymce/skins/ui/oxide/content.css'
import 'tinymce/themes/silver'
import 'tinymce/icons/default'
import 'tinymce/models/dom/model'
import 'tinymce/plugins/advlist/plugin.js'
import 'tinymce/plugins/autolink/plugin.js'
import 'tinymce/plugins/lists/plugin.js'
import 'tinymce/plugins/link/plugin.js'
import 'tinymce/plugins/image/plugin.js'
import 'tinymce/plugins/charmap/plugin.js'
import 'tinymce/plugins/preview/plugin.js'
import 'tinymce/plugins/anchor/plugin.js'
import 'tinymce/plugins/searchreplace/plugin.js'
import 'tinymce/plugins/visualblocks/plugin.js'
import 'tinymce/plugins/code/plugin.js'
import 'tinymce/plugins/fullscreen/plugin.js'
import 'tinymce/plugins/insertdatetime/plugin.js'
import 'tinymce/plugins/media/plugin.js'
import 'tinymce/plugins/table/plugin.js'
import type { BaseInputControlBindings } from '../../forms/contracts'
import LoadingState from '../base/LoadingState.vue'
import BaseInput from './BaseInput.vue'
import { commonProps } from './commonprops'

const props = defineProps({ height: { type: Number, default: 400 }, ...commonProps })
const modelValue = defineModel<string>()
const shouldMount = ref(false)
let editor: TinyMCEEditor | null = null
let initialized = false
let latestBindings: BaseInputControlBindings | undefined

const mountEditor = () => { shouldMount.value = true }
function finishMount() {
  if (initializingEditor !== mountEditor) return
  initializingEditor = undefined
  processEditorQueue()
}
function iframeAttrs(bindings: BaseInputControlBindings | undefined) {
  return {
    'aria-describedby': bindings?.['aria-describedby'] ?? null,
    'aria-invalid': bindings?.['aria-invalid'] == null ? null : String(bindings['aria-invalid']),
    'aria-required': bindings?.['aria-required'] == null ? null : String(bindings['aria-required']),
  }
}
function syncIframe() {
  if (!initialized || !latestBindings || !editor?.iframeElement) return
  editor.dom.setAttribs(editor.iframeElement, iframeAttrs(latestBindings))
}
function editorInit(bindings: BaseInputControlBindings) {
  latestBindings = bindings
  if (!init.iframe_attrs) {
    init.iframe_attrs = Object.fromEntries(Object.entries(iframeAttrs(bindings)).filter((entry): entry is [string, string] => entry[1] !== null))
  }
  return init
}
const vSyncAria = {
  mounted: (_el: Element, { value }: { value: BaseInputControlBindings }) => { latestBindings = value; syncIframe() },
  updated: (_el: Element, { value }: { value: BaseInputControlBindings }) => { latestBindings = value; syncIframe() },
}

const init: RawEditorOptions = {
  plugins: 'advlist autolink lists link image charmap preview anchor searchreplace visualblocks code fullscreen insertdatetime media table',
  elementpath: false, file_picker_types: 'image', content_css: false, skin: false,
  toolbar: 'undo redo | blocks | bold italic backcolor | alignleft aligncenter alignright alignjustify | bullist numlist outdent indent | removeformat',
  height: props.height || undefined,
  content_style: ".mce-content-body {font-family: -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Oxygen,Ubuntu,Cantarell,'Open Sans','Helvetica Neue',sans-serif;}",
  setup(instance) {
    editor = instance
    instance.on('PostRender', () => {
      if (instance.iframeElement && latestBindings) instance.dom.setAttribs(instance.iframeElement, iframeAttrs(latestBindings))
    })
    instance.on('init', () => { initialized = true; syncIframe(); finishMount() })
    instance.on('remove', () => { if (editor === instance) { editor = null; initialized = false } })
  },
}

editorMountQueue.push(mountEditor)
processEditorQueue()
onBeforeUnmount(() => {
  const index = editorMountQueue.indexOf(mountEditor)
  if (index !== -1) editorMountQueue.splice(index, 1)
  finishMount()
  editor = null
  initialized = false
})
</script>

<template>
  <BaseInput v-bind="props" v-slot="{ controlBindings }">
    <div v-if="shouldMount" v-sync-aria="controlBindings">
      <Editor v-model="modelValue" :id="controlBindings.id" :disabled="controlBindings.disabled" api-key="no-api-key" :init="editorInit(controlBindings)" />
    </div>
    <LoadingState v-else label="Loading editor…" class="min-h-0 flex-none rounded border border-[#ccc] bg-[#f5f5f5]" :style="{ height: `${props.height}px` }" />
  </BaseInput>
</template>
