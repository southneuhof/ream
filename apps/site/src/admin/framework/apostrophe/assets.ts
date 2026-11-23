import { attachment, id } from '@carta/contracts'
import type { createClient } from '@carta/sdk'
import type { AssetAdapter, AssetValue } from '@southneuhof/loom'
import { z } from 'zod'

const assetValue = z.object({
  kind: z.literal('file'),
  id,
  url: z.string().min(1),
  name: z.string().min(1),
  size: z.number().finite().optional(),
  mimeType: z.string().optional(),
  updatedAt: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
})

function read(value: unknown): AssetValue | null {
  const model = assetValue.safeParse(value)
  if (model.success) return model.data

  const result = attachment.safeParse(value)
  if (!result.success) return null
  const asset = result.data
  const url = asset._url || asset._urls?.original
  if (!url) return null

  const name = asset.title || asset.name || asset._id
  const extension = asset.extension ? '.' + asset.extension : ''
  return {
    kind: 'file',
    id: asset._id,
    url,
    name: name.toLowerCase().endsWith(extension.toLowerCase()) ? name : name + extension,
  }
}

export function createAssetAdapter(api: ReturnType<typeof createClient>['assets']): AssetAdapter {
  return {
    read,
    preview: asset => ({ imageURL: asset.url, thumbnailURL: asset.url }),
    async upload(blob, context) {
      if (!(blob instanceof File)) throw new Error('Choose a file to upload.')
      const uploaded = read(await api.upload(blob, context.signal))
      if (!uploaded) throw new Error('The uploaded file could not be displayed.')
      return { ...uploaded, name: blob.name, size: blob.size, mimeType: blob.type || undefined }
    },
  }
}
