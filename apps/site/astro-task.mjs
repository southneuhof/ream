import { setTimeout as delay } from 'node:timers/promises'
import { build, dev } from 'astro'

async function waitForApostrophe() {
  const cms = process.env.APOS_HOST || process.env.CARTA_CMS_ORIGIN || 'http://localhost:3000'
  const sessionUrl = new URL('/api/v1/carta/session', cms)
  const deadline = Date.now() + 45_000
  while (Date.now() < deadline) {
    const response = await fetch(sessionUrl, { signal: AbortSignal.timeout(1500) }).catch(() => null)
    if (response?.ok) return
    await delay(250)
  }
  throw new Error(`Apostrophe did not start at ${sessionUrl.origin}. Check the backend log.`)
}

const task = process.argv[2]
const source = process.env.CARTA_WISP_SOURCE
let options = {}
if (task === 'dev' || source) {
  const { prepareWispSource, wispDevConfig } = await import('./wisp-dev.mjs')
  options = { vite: wispDevConfig(source || prepareWispSource()) }
}
if (task === 'build') {
  await build(options)
} else if (task === 'dev') {
  await waitForApostrophe()
  await dev(options)
} else {
  throw new Error('Use the dev or build task.')
}
