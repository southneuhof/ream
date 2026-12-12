import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'astro/config'
import node from '@astrojs/node'
import vue from '@astrojs/vue'
import apostrophe from '@apostrophecms/apostrophe-astro'
import * as compiler from 'vue/compiler-sfc'
import ts from 'typescript'

compiler.registerTS(() => ts)

const site = new URL(process.env.CARTA_SITE_ORIGIN || 'http://localhost:4321')
const cms = process.env.CARTA_CMS_ORIGIN || 'http://localhost:3000'

export default defineConfig({
  site: site.origin,
  output: 'server',
  devToolbar: { enabled: false },
  adapter: node({ mode: 'standalone' }),
  server: { host: site.hostname, port: Number(site.port || 4321) },
  security: {
    allowedDomains: [{ protocol: site.protocol.slice(0, -1), hostname: site.hostname, port: site.port || (site.protocol === 'https:' ? '443' : '80') }],
  },
  integrations: [
    vue({ compiler, appEntrypoint: '/src/admin/vue-entry.ts' }),
    apostrophe({
      aposHost: cms,
      widgetsMapping: './src/widgets/index.js',
      templatesMapping: './src/templates/index.js',
      includeResponseHeaders: ['content-security-policy', 'cache-control', 'referrer-policy', 'x-frame-options'],
      excludeRequestHeaders: ['host'],
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    ssr: { noExternal: ['@apostrophecms/apostrophe-astro', 'cookie'] },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src/admin', import.meta.url)) },
      dedupe: ['vue', 'vue-router'],
    },
  },
})
