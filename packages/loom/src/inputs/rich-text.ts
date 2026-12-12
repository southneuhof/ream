import { defineAsyncComponent } from 'vue'
import { registerOutsideInteractionSelectors } from '../utilities/outside-interaction'

registerOutsideInteractionSelectors(['.tox', '.tox-tinymce-aux', '.tox-dialog', '[data-mce-bogus]'])

export const RichTextInput = defineAsyncComponent(() => import('../components/inputs/RichTextInput.vue'))

export const richTextRenderer = { 'rich-text': RichTextInput }

declare module '../renderers/formContracts' {
  interface FormRendererComponents {
    'rich-text': typeof RichTextInput
  }
}
