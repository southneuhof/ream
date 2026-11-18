import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import * as compiler from 'vue/compiler-sfc'
import ts from 'typescript'

compiler.registerTS(() => ts)

const root = fileURLToPath(new URL('../..', import.meta.url))

async function waitForApostrophe(origin: string) {
  const sessionUrl = new URL('/api/v1/carta/session', origin)
  const deadline = Date.now() + 45_000
  while (Date.now() < deadline) {
    const response = await fetch(sessionUrl, { signal: AbortSignal.timeout(1500) }).catch(() => null)
    if (response?.ok) return
    await delay(250)
  }
  throw new Error(`Apostrophe did not start at ${sessionUrl.origin}. Check the backend log.`)
}

export default defineConfig(async ({ command, isPreview, mode }) => {
  const env = { ...loadEnv(mode, root, ''), ...process.env }
  const web = new URL(env.CARTA_WEB_ORIGIN || 'http://localhost:5173')
  const cms = env.CARTA_CMS_ORIGIN || 'http://localhost:3000'
  if (command === 'serve' && !isPreview) await waitForApostrophe(cms)

  const proxy = { '/api/v1': cms, '/uploads': cms }
  const server = { host: web.hostname, port: Number(web.port || 5173), strictPort: true, proxy }

  return {
    plugins: [vue({ compiler })],
    server,
    preview: server,
    define: { 'import.meta.env.CARTA_SITE_ORIGIN': JSON.stringify(env.CARTA_SITE_ORIGIN || 'http://localhost:4321') },
    resolve: { dedupe: ['vue', 'vue-router'], alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  }
})
