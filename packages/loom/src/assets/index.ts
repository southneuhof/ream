import { hasInjectionContext, inject } from 'vue'
import type { UploadOperation } from '../contracts'
import { resourceRuntimeKey } from '../runtime'

export interface AssetValue {
  kind: 'file'
  id: string
  url: string
  name: string
  size?: number
  mimeType?: string
  updatedAt?: string
  metadata?: Record<string, unknown>
}

export interface AssetPreview {
  imageURL: string
  thumbnailURL: string
}

export interface AssetAdapter {
  read(value: unknown): AssetValue | null
  preview(value: AssetValue): AssetPreview
  upload: UploadOperation<AssetValue>
}

export function useAssetAdapter(): AssetAdapter
export function useAssetAdapter(options: { optional: true }): AssetAdapter | undefined
export function useAssetAdapter(options?: { optional?: boolean }): AssetAdapter | undefined {
  const adapter = hasInjectionContext() ? inject(resourceRuntimeKey, undefined)?.adapters.assets : undefined
  if (!adapter && !options?.optional) throw new Error('[loom] ASSET_ADAPTER_REQUIRED')
  return adapter
}
