import { ref, watch } from 'vue'
import type { AssetValue } from '../../assets/contracts'
import { useAssetAdapter } from '../../assets/provider'

export type ImageSource = { url: string; thumbnail?: string; alt?: string }
export type PreviewImage = Partial<ImageSource> & { invalid?: boolean }

export function useImagePreviewSource() {
  const adapter = useAssetAdapter({ optional: true })

  return (assets: readonly (AssetValue | null)[] | undefined, images: readonly PreviewImage[] | undefined): readonly PreviewImage[] => {
    if (assets === undefined) return images ?? []
    if (images !== undefined) throw new Error('[loom] ASSET_PREVIEW_SOURCE_CONFLICT')
    if (!adapter) throw new Error('[loom] ASSET_ADAPTER_REQUIRED')
    return assets.map((value) => {
      if (value === null) return {}
      const asset = adapter.read(value)
      if (!asset) return { invalid: true }
      const preview = adapter.preview(asset)
      return { url: preview.imageURL, thumbnail: preview.thumbnailURL, alt: asset.name }
    })
  }
}

export function useImagePreviewOpen(isOpen: () => boolean) {
  const open = ref(isOpen())
  watch(isOpen, (value) => { open.value = value })
  return open
}
