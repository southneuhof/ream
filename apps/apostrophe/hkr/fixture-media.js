import { GetObjectCommand, HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mediaObjectKey, readMediaConfig } from '../lib/media-config.js'
import { createMediaClient } from '../lib/media-storage.js'

const defaultSource = fileURLToPath(new URL('../../site/fixtures/hkr/media/', import.meta.url))
export const hkrFixtureMediaSource = () => process.env.CARTA_HKR_MEDIA_SOURCE || defaultSource
const contentTypes = new Map([
  ['.gif', 'image/gif'], ['.jpeg', 'image/jpeg'], ['.jpg', 'image/jpeg'],
  ['.png', 'image/png'], ['.webp', 'image/webp'], ['.avif', 'image/avif'], ['.svg', 'image/svg+xml'],
  ['.mp4', 'video/mp4'], ['.webm', 'video/webm'], ['.pdf', 'application/pdf'],
])
const mediaPath = /\/hkr\/media\/([a-z0-9][a-z0-9.-]*)/g

async function demoFiles(apos, ids) {
  const docs = await apos.doc.db.find({ aposDocId: { $in: ids }, aposMode: 'published', archived: { $ne: true } }).toArray()
  const names = new Set()
  for (const doc of docs) {
    for (const [, name] of JSON.stringify(doc).matchAll(mediaPath)) {
      names.add(name)
      if (['.mp4', '.webm'].includes(extname(name))) names.add(name + '-poster.webp')
    }
  }
  return [...names].sort()
}

async function matchesObject(client, Bucket, entry) {
  const options = { Bucket, Key: entry.key }
  const current = await client.send(new HeadObjectCommand({ ...options, ChecksumMode: 'ENABLED' })).catch(error => {
    if (error.$metadata?.httpStatusCode === 404) return null
    throw error
  })
  if (!current) return false
  let sha256 = current.ChecksumSHA256 && Buffer.from(current.ChecksumSHA256, 'base64').toString('hex')
  if (!sha256) {
    const { Body } = await client.send(new GetObjectCommand(options))
    const hash = createHash('sha256')
    for await (const chunk of Body) hash.update(chunk)
    sha256 = hash.digest('hex')
  }
  if (current.ContentType !== entry.contentType || current.ContentLength !== entry.bytes || sha256 !== entry.sha256) {
    throw new Error(`Conflicting HKR fixture object ${entry.key}.`)
  }
  return true
}

export async function importHkrFixtureMedia(apos, { demoIds, manifestFile } = {}) {
  const config = readMediaConfig(process.env)
  const source = hkrFixtureMediaSource()
  const names = demoIds ? await demoFiles(apos, demoIds) : (await readdir(source, { withFileTypes: true }))
    .filter(entry => entry.isFile() && contentTypes.has(extname(entry.name)))
    .map(entry => entry.name).sort()
  if (!names.length) throw new Error('The HKR fixture has no media files.')

  const client = createMediaClient(config)
  const manifest = []
  let uploaded = 0
  try {
    for (const name of names) {
      const contentType = contentTypes.get(extname(name))
      if (!/^[a-z0-9][a-z0-9.-]*$/.test(name) || !contentType) throw new Error(`Invalid HKR fixture filename ${name}.`)
      const file = join(source, name)
      const bytes = await readFile(file)
      const key = mediaObjectKey(config, 'hkr/media/' + name)
      const hash = createHash('sha256').update(bytes).digest()
      const entry = { file: name, key, sha256: hash.toString('hex'), contentType, bytes: bytes.length }
      if (!await matchesObject(client, config.bucket, entry)) {
        try {
          await client.send(new PutObjectCommand({
            Bucket: config.bucket, Key: key, Body: bytes, ContentType: contentType,
            ChecksumSHA256: hash.toString('base64'), IfNoneMatch: '*',
          }))
          uploaded++
        } catch (error) {
          if (error.$metadata?.httpStatusCode !== 412 || !await matchesObject(client, config.bucket, entry)) throw error
        }
      }
      manifest.push(entry)
    }
  } finally {
    client.destroy()
  }
  if (manifestFile) await writeFile(manifestFile, JSON.stringify(manifest, null, 2) + '\n')
  return { files: manifest.length, uploaded, matched: manifest.length - uploaded }
}
