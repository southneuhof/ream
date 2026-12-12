import { defineAsyncComponent } from 'vue'

export const ColorInput = defineAsyncComponent(() => import('../components/inputs/ColorInput.vue'))
export const DrawingCanvas = defineAsyncComponent(() => import('../components/inputs/DrawingCanvas.vue'))
export const IconSelectInput = defineAsyncComponent(() => import('../components/inputs/IconSelectInput.vue'))
export const CameraInput = defineAsyncComponent(() => import('../components/inputs/CameraInput.vue'))

export const mediaRenderers = { color: ColorInput, canvas: DrawingCanvas, 'icon-select': IconSelectInput }

declare module '../renderers/formContracts' {
  interface FormRendererComponents {
    color: typeof ColorInput
    canvas: typeof DrawingCanvas
    'icon-select': typeof IconSelectInput
  }
}
