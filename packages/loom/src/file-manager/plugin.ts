import { defineAsyncComponent, inject, type Plugin } from 'vue'
import { rendererRegistriesKey } from '../renderers/registry'
import type { FileManagerPluginOptions } from './contracts'
import { fileManagerKey } from './provider'
const fileManagerInput = defineAsyncComponent(() => import('../components/composites/form-inputs/FileManager/FileManagerInput.vue'))
declare module '../renderers/formContracts' {
  interface FormRendererComponents {
    'file-manager': typeof fileManagerInput
  }
}
export const FileManagerPlugin: Plugin<[options: FileManagerPluginOptions]> = {
  install(app, options) {
    const [registries, existing] = app.runWithContext(() => [inject(rendererRegistriesKey), inject(fileManagerKey)] as const)
    if (!registries) throw new Error('[loom/file-manager] Install FrameworkPlugin before FileManagerPlugin.')
    if (existing) throw new Error('[loom/file-manager] Only one provider may be installed per app.')
    app.provide(fileManagerKey, options)
    registries.form.register('file-manager', fileManagerInput)
  },
}
