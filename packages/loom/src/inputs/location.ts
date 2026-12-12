import { defineAsyncComponent } from 'vue'

export const LocationInput = defineAsyncComponent(() => import('../components/composites/form-inputs/LocationInput.vue'))
export const MultiLocationInput = defineAsyncComponent(() => import('../components/composites/form-inputs/MultiLocationInput.vue'))

export const locationRenderers = { location: LocationInput, 'multi-location': MultiLocationInput }

declare module '../renderers/formContracts' {
  interface FormRendererComponents {
    location: typeof LocationInput
    'multi-location': typeof MultiLocationInput
  }
}
