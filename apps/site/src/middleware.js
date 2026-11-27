import { defineMiddleware } from 'astro:middleware'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { Readable } from 'node:stream'
import { mediaObjectKey, readMediaLocation } from '../../apostrophe/lib/media-config.js'

const requestHeaders = ['range', 'if-match', 'if-none-match', 'if-modified-since', 'if-unmodified-since']
const responseHeaders = [
  'accept-ranges', 'content-disposition', 'content-encoding', 'content-length', 'content-range',
  'content-type', 'etag', 'last-modified',
]

let media

export const onRequest = defineMiddleware(async ({ url, request }, next) => {
  const path = url.pathname
  const attachment = /^\/uploads(?:\/|$)/.test(path)
  const hkr = /^\/hkr\/media(?:\/|$)/.test(path)
  if (!attachment && !hkr) return next()

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  }

  const encoded = attachment ? path.slice('/uploads/'.length) : path.slice(1)
  const prefix = attachment ? 'attachments/' : 'hkr/media/'
  if (!encoded.startsWith(prefix)) return unavailable(404)
  let objectPath
  try {
    objectPath = prefix + decodeURIComponent(encoded.slice(prefix.length))
  } catch {
    return unavailable(404)
  }

  media ??= readMediaLocation()
  const key = mediaObjectKey(media, objectPath)
  if (!key) return unavailable(404)
  const upstreamUrl = new URL('/' + media.bucket + '/' + key.split('/').map(encodeURIComponent).join('/'), media.endpoint)
  const upstream = await readObject(request, upstreamUrl).catch(error => {
    if (!request.signal.aborted) console.error('MinIO media request failed.', error.code || error.name)
  })
  if (!upstream) return unavailable(503)

  const status = upstream.statusCode
  if (status === 403 || status === 404) {
    upstream.resume()
    return unavailable(404)
  }
  if (![200, 206, 304, 412, 416].includes(status)) {
    upstream.resume()
    return unavailable(503)
  }

  const headers = new Headers({
    'cache-control': status === 412 || status === 416 ? 'no-store' : 'public, no-cache',
    'x-content-type-options': 'nosniff',
  })
  for (const header of responseHeaders) {
    const value = upstream.headers[header]
    if (typeof value === 'string') headers.set(header, value)
  }
  if (headers.get('content-type')?.startsWith('image/svg+xml')) {
    headers.set('content-security-policy', "sandbox; default-src 'none'")
  }
  if (request.method === 'HEAD' || status === 304) {
    upstream.resume()
    return new Response(null, { status, headers })
  }
  return new Response(Readable.toWeb(upstream), { status, headers })
})

function unavailable(status) {
  return new Response(null, { status, headers: { 'cache-control': 'no-store' } })
}

async function readObject(request, url) {
  const { method, signal } = request
  const headers = Object.fromEntries(requestHeaders
    .filter(header => request.headers.has(header))
    .map(header => [header, request.headers.get(header)]))
  const ifRange = request.headers.get('if-range')
  if (method === 'GET' && headers.range && ifRange) {
    const object = await sendRequest(url, { method: 'HEAD', signal })
    object.resume()
    if (object.statusCode !== 200) return object
    const matches = ifRange.startsWith('"')
      ? ifRange === object.headers.etag
      : Date.parse(ifRange) === Date.parse(object.headers['last-modified'])
    if (!matches) delete headers.range
  }
  const object = await sendRequest(url, { method, signal, headers })
  if (object.statusCode === 206 && object.headers['content-encoding'] &&
      object.headers['content-encoding'] !== 'identity') {
    object.resume()
    delete headers.range
    return sendRequest(url, { method, signal, headers })
  }
  return object
}

function sendRequest(url, options) {
  return new Promise((resolve, reject) => {
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest
    const upstream = send(url, { ...options, timeout: 15_000 }, resolve)
    upstream.on('timeout', () => upstream.destroy(new Error('MinIO request timed out.')))
    upstream.on('error', reject)
    upstream.end()
  })
}
