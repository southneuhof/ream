import { defineConfig } from 'astro/config'
import node from '@astrojs/node'
import apostrophe from '@apostrophecms/apostrophe-astro'

const site = new URL(process.env.CARTA_SITE_ORIGIN || 'http://localhost:4321')
const cms = process.env.CARTA_CMS_ORIGIN || 'http://localhost:3000'

export default defineConfig({
  site: site.origin,
  output: 'server',
  devToolbar: { enabled: false },
  adapter: node({ mode: 'standalone' }),
  server: { host: site.hostname, port: Number(site.port || 4321) },
  security: {
    allowedDomains: [{ protocol: site.protocol.slice(0, -1), hostname: site.hostname, port: site.port }],
  },
  integrations: [
    apostrophe({
      aposHost: cms,
      widgetsMapping: './src/widgets/index.js',
      templatesMapping: './src/templates/index.js',
      includeResponseHeaders: ['content-security-policy', 'cache-control', 'referrer-policy', 'x-frame-options'],
      excludeRequestHeaders: ['host'],
    }),
  ],
  vite: {
    ssr: { noExternal: ['@apostrophecms/apostrophe-astro', 'cookie'] },
  },
})
