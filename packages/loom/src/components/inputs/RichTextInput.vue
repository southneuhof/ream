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
import { commonProps } from './commonprops'
import BaseInput from './BaseInput.vue'
import LoadingState from '../base/LoadingState.vue'
import { onBeforeUnmount, ref } from 'vue'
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
import RichTextEditorControl from './RichTextEditorControl.vue'

const props = defineProps({
  height: {
    type: Number,
    default: 400,
  },
  ...commonProps,
})

const modelValue = defineModel<string>()

const init = {
  plugins: [
    'advlist',
    'autolink',
    'lists',
    'link',
    'image',
    'charmap',
    'preview',
    'anchor',
    'searchreplace',
    'visualblocks',
    'code',
    'fullscreen',
    'insertdatetime',
    'media',
    'table',
  ],
  elementpath: false,
  file_picker_types: 'image',
  toolbar: 'undo redo | blocks | bold italic backcolor | alignleft aligncenter alignright alignjustify | bullist numlist outdent indent | removeformat',
  content_css: false,
  skin: false,
  height: props.height || undefined,
  content_style: ".mce-content-body {font-family: -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Oxygen,Ubuntu,Cantarell,'Open Sans','Helvetica Neue',sans-serif;}",
}

const shouldMount = ref(false)

const mountEditor = () => {
  shouldMount.value = true
}

function finishMount() {
  if (initializingEditor !== mountEditor) return
  initializingEditor = undefined
  processEditorQueue()
}

editorMountQueue.push(mountEditor)
processEditorQueue()

onBeforeUnmount(() => {
  const index = editorMountQueue.indexOf(mountEditor)
  if (index !== -1) editorMountQueue.splice(index, 1)
  finishMount()
})
</script>

<template>
  <BaseInput v-bind="props">
    <template #default="{ controlBindings }">
      <RichTextEditorControl v-if="shouldMount" v-model="modelValue" :control-bindings="controlBindings" :init="init" @ready="finishMount" />
      <LoadingState v-else label="Loading editor…" class="editor-placeholder min-h-0 flex-none" :style="{ height: `${props.height}px` }" />
    </template>
  </BaseInput>
</template>

<style scoped>
.editor-placeholder {
  border: 1px solid #ccc;
  border-radius: 4px;
  background-color: #f5f5f5;
}
</style>
