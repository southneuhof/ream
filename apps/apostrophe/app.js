import apostrophe from 'apostrophe'
import { fileURLToPath } from 'node:url'
import { readMediaConfig } from './lib/media-storage.js'

const baseUrl = new URL(process.env.CARTA_SITE_ORIGIN || 'http://localhost:4321').origin
const apiOrigin = new URL(process.env.CARTA_CMS_ORIGIN || 'http://localhost:3000')
const { APOS_EXTERNAL_FRONT_KEY, APOS_SESSION_SECRET } = process.env

if (!APOS_EXTERNAL_FRONT_KEY || !APOS_SESSION_SECRET) {
  throw new Error('Run pnpm setup:local or supply APOS_EXTERNAL_FRONT_KEY and APOS_SESSION_SECRET.')
}
if (process.env.APOS_S3_BUCKET || process.env.APOS_UPLOADFS_ASSETS) {
  throw new Error('Configure media with CARTA_MEDIA_* and unset APOS_S3_BUCKET and APOS_UPLOADFS_ASSETS.')
}

process.env.APOS_DEFAULT_DB_ADAPTER ||= 'sqlite'
// Apostrophe gives APOS_BASE_URL precedence over the baseUrl option.
process.env.APOS_BASE_URL = baseUrl

const assetBuild = process.argv[2] === '@apostrophecms/asset:build'
const media = assetBuild ? undefined : readMediaConfig()
const uploadsPath = fileURLToPath(new URL('data/temp/uploads', import.meta.url))
const uploadfs = media ? {
  storage: 's3',
  endpoint: media.endpoint,
  bucket: media.bucket,
  style: 'path',
  region: media.region,
  key: media.key,
  secret: media.secret,
  bucketObjectsACL: 'private',
  prefix: '/' + media.prefix,
  cdn: { url: baseUrl + '/uploads' },
  addNoGzipContentTypes: [
    'application/octet-stream', 'application/pdf', 'application/rtf', 'application/msword',
    'application/vnd.ms-excel', 'application/vnd.ms-powerpoint', 'text/csv', 'text/plain',
    'image/svg+xml', 'image/webp',
  ],
  contentTypes: { webp: 'image/webp' },
  uploadsPath,
} : { storage: 'local', uploadsPath }

apostrophe({
  root: import.meta,
  nestedModuleSubdirs: true,
  shortName: 'carta',
  baseUrl,
  modules: {
    '@apostrophecms/vite': {},
    '@apostrophecms/uploadfs': { options: { media, uploadfs } },
    '@apostrophecms/express': {
      options: {
        address: process.env.HOST || apiOrigin.hostname,
        port: Number(apiOrigin.port || 3000),
        session: { secret: APOS_SESSION_SECRET },
        csrf: { allowedOrigins: [baseUrl] },
      },
    },
    '@apostrophecms/image-widget': {},
    'standard-page': {},
    'hkr-page': {},
    'hkr-project-category': {},
    'hkr-project': {},
    'hkr-article-category': {},
    'hkr-article': {},
    'hkr-article-page': {},
    hkr: {},
    carta: {},
    'carta-analytics': {},
    'carta-mcp': {},
  },
})
