import { createApp, h, ref } from 'vue'
import VueTippy from 'vue-tippy'
import { FrameworkPlugin } from '@southneuhof/loom/adapters/plugin.ts'
import FileInput from '@southneuhof/loom/components/inputs/FileInput.vue'
import ImageInput from '@southneuhof/loom/components/inputs/ImageInput.vue'
import { api } from '../../apps/site/src/admin/framework/apostrophe/actions.ts'
import { createAssetAdapter } from '../../apps/site/src/admin/framework/apostrophe/assets.ts'

const assets = createAssetAdapter(api.assets)
const fields = [
  { name: 'image', view: ImageInput, accept: ['image/png'] },
  { name: 'file', view: FileInput, accept: ['application/pdf'] },
].map(field => ({
  ...field,
  model: ref(assets.read(JSON.parse(localStorage.getItem('verify-media-' + field.name)))),
}))

createApp({
  render() {
    return h('main', fields.map(({ name, view, accept, model }) => h('section', { id: name }, [
      h(view, {
        label: name,
        accept,
        modelValue: model.value,
        'onUpdate:modelValue': value => {
          model.value = value
          localStorage.setItem('verify-media-' + name, JSON.stringify(value))
        },
      }),
      h('output', JSON.stringify(model.value)),
    ])))
  },
}).use(FrameworkPlugin, { adapters: { assets } })
  .use(VueTippy, { defaultProps: { placement: 'top' } })
  .mount('#app')
