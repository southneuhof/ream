import { wispOrigin, wispSession } from '@carta/contracts'
import { newWebSocketRpcSession } from 'capnweb'
import { argon2id } from 'hash-wasm'
import { RequestError } from './http.js'

const origin = wispOrigin.safeParse(process.env.CLOUDFLARE_OS_URL)
const username = process.env.CLOUDFLARE_OS_USERNAME
const password = process.env.CLOUDFLARE_OS_PASSWORD
export const wispUrl = origin.success && username && password ? origin.data : undefined

let cachedSession
let pendingSession

async function connect(url) {
  const endpoint = new URL('/api', url)
  endpoint.protocol = 'wss:'
  const api = newWebSocketRpcSession(endpoint.href)
  const timer = setTimeout(() => api[Symbol.dispose](), 15_000)
  try {
    if (cachedSession) {
      try {
        const profile = await api.authenticate(cachedSession.token).whoami()
        if (profile?.id === cachedSession.accountId) return cachedSession
      } catch {
        cachedSession = undefined
      }
    }

    const saltPrefix = Buffer.from([0xd9, 0x4e, 0x54, 0x1d, 0x29, 0xc1, 0x03, 0x74, 0x73, 0x7e, 0xb3, 0xe3, 0x34, 0x6d, 0x8f, 0x21])
    const salt = Buffer.concat([saltPrefix, Buffer.from(username)])
    const hash = await argon2id({ password, salt, parallelism: 1, iterations: 3, memorySize: 65536, hashLength: 32, outputType: 'binary' })
    const token = wispSession.shape.token.parse(await api.login(username, hash))
    const profile = await api.authenticate(token).whoami()
    cachedSession = wispSession.parse({ token, accountId: profile?.id })
    return cachedSession
  } finally {
    clearTimeout(timer)
    api[Symbol.dispose]()
  }
}

export function getWispSession() {
  if (!wispUrl) throw new RequestError(404, 'wisp-disabled', 'Wisp is unavailable.')
  pendingSession ??= connect(wispUrl).catch(() => {
    throw new RequestError(502, 'wisp-unavailable', 'Could not connect to CloudflareOS. Try again.')
  }).finally(() => { pendingSession = undefined })
  return pendingSession
}
