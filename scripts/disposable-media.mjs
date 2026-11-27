import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { createServer, request } from 'node:http'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createMediaClient, mediaReadPolicy, readMediaConfig } from '../apps/apostrophe/lib/media-storage.js'

const require = createRequire(new URL('../apps/apostrophe/package.json', import.meta.url))
export const { CreateBucketCommand, GetObjectCommand, GetObjectTaggingCommand, HeadObjectCommand, PutBucketPolicyCommand, PutObjectCommand } =
  require('@aws-sdk/client-s3')

const host = '127.0.0.1'

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, host, resolve)
  })
  return server.address().port
}

const close = server => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))

export async function startDisposableMedia(output) {
  const api = createServer()
  const consoleSocket = createServer()
  const [port, consolePort] = await Promise.all([listen(api), listen(consoleSocket)])
  await Promise.all([close(api), close(consoleSocket)])

  let rejectedTagPath
  const proxy = createServer((req, res) => {
    const url = new URL(req.url, 'http://minio.test')
    if (rejectedTagPath && req.method === 'PUT' && url.searchParams.has('tagging') &&
      url.pathname.endsWith(rejectedTagPath)) {
      res.writeHead(403, { 'content-type': 'application/xml' })
      res.end('<Error><Code>AccessDenied</Code><Message>Verification denied tag update</Message></Error>')
      return
    }
    const upstream = request({ host, port, method: req.method, path: req.url, headers: req.headers }, response => {
      res.writeHead(response.statusCode, response.headers)
      response.pipe(res)
    })
    upstream.on('error', () => {
      if (res.headersSent) return res.destroy()
      res.writeHead(503).end()
    })
    res.on('close', () => upstream.destroy())
    req.pipe(upstream)
  })
  const proxyPort = await listen(proxy)
  const env = {
    CARTA_MEDIA_ENDPOINT: `http://${host}:${proxyPort}`,
    CARTA_MEDIA_BUCKET: 'ream-verification',
    CARTA_MEDIA_PREFIX: 'ream/verification',
    CARTA_MEDIA_ACCESS_KEY: randomBytes(16).toString('hex'),
    CARTA_MEDIA_SECRET_KEY: randomBytes(24).toString('hex'),
    CARTA_MEDIA_REGION: 'us-east-1',
  }
  const config = readMediaConfig(env)
  const client = createMediaClient(config)
  const logPath = join(output, 'minio.log')
  let processState
  async function start() {
    const log = createWriteStream(logPath, { flags: 'a' })
    const child = spawn('minio', [
      'server', '--address', `${host}:${port}`, '--console-address', `${host}:${consolePort}`, join(output, 'minio'),
    ], {
      env: {
        PATH: process.env.PATH,
        MINIO_ROOT_USER: env.CARTA_MEDIA_ACCESS_KEY,
        MINIO_ROOT_PASSWORD: env.CARTA_MEDIA_SECRET_KEY,
        MINIO_BROWSER: 'off',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    child.stdout.pipe(log, { end: false })
    child.stderr.pipe(log, { end: false })
    let failure
    const done = new Promise(resolve => {
      child.once('error', error => { failure = error; resolve() })
      child.once('close', () => { log.end(); resolve() })
    })
    processState = { child, done }
    for (let attempt = 0; attempt < 100 && !failure && child.exitCode === null; attempt++) {
      const result = await fetch(`http://${host}:${port}/minio/health/ready`, { signal: AbortSignal.timeout(500) }).catch(() => null)
      if (result?.ok) return
      await delay(100)
    }
    throw new Error(`Disposable MinIO failed to start. See ${logPath}.`, { cause: failure })
  }

  async function stop() {
    if (!processState) return
    const { child, done } = processState
    if (child.exitCode === null && child.signalCode === null) child.kill()
    await done
  }

  async function dispose() {
    client.destroy()
    await stop()
    await close(proxy)
  }

  try {
    await start()
    await client.send(new CreateBucketCommand({ Bucket: config.bucket }))
    await client.send(new PutBucketPolicyCommand({
      Bucket: config.bucket,
      Policy: JSON.stringify(mediaReadPolicy(config)),
    }))
  } catch (error) {
    await dispose()
    throw error
  }

  return {
    env,
    config,
    client,
    denyTagUpdates(key) {
      rejectedTagPath = key && '/' + key.split('/').map(encodeURIComponent).join('/')
    },
    async restart() { await stop(); await start() },
    dispose,
  }
}
