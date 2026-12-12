import { inject, type InjectionKey } from 'vue'
import type { FileManagerPluginOptions } from './contracts'

export const fileManagerKey: InjectionKey<FileManagerPluginOptions> = Symbol.for('loom-file-manager')

export const useOptionalFileManager = () => inject(fileManagerKey, undefined)

export function useFileManager(): FileManagerPluginOptions {
  const provider = useOptionalFileManager()
  if (!provider) throw new Error('[loom/file-manager] FileManagerPlugin is not installed.')
  return provider
}
