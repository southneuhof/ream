import apostrophe from 'apostrophe'

const baseUrl = new URL(process.env.CARTA_SITE_ORIGIN || 'http://localhost:4321').origin
const apiOrigin = new URL(process.env.CARTA_CMS_ORIGIN || 'http://localhost:3000')
const { APOS_EXTERNAL_FRONT_KEY, APOS_SESSION_SECRET } = process.env

if (!APOS_EXTERNAL_FRONT_KEY || !APOS_SESSION_SECRET) {
  throw new Error('Run pnpm setup:local or supply APOS_EXTERNAL_FRONT_KEY and APOS_SESSION_SECRET.')
}

process.env.APOS_DEFAULT_DB_ADAPTER ||= 'sqlite'
// Apostrophe gives APOS_BASE_URL precedence over the baseUrl option.
process.env.APOS_BASE_URL = baseUrl

apostrophe({
  root: import.meta,
  nestedModuleSubdirs: true,
  shortName: 'carta',
  baseUrl,
  modules: {
    '@apostrophecms/vite': {},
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
