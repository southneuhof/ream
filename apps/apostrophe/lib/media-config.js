function required(env, key) {
  const value = env[key]
  if (!value || value !== value.trim()) throw new Error('Set ' + key + ' to configure MinIO media.')
  return value
}

export function readMediaLocation(env = process.env) {
  const endpoint = URL.parse(required(env, 'CARTA_MEDIA_ENDPOINT'))
  if (!endpoint || !['http:', 'https:'].includes(endpoint.protocol) ||
      endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) {
    throw new Error('CARTA_MEDIA_ENDPOINT must be the HTTP or HTTPS origin of the MinIO S3 API.')
  }
  const bucket = required(env, 'CARTA_MEDIA_BUCKET')
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) || bucket.includes('..')) {
    throw new Error('CARTA_MEDIA_BUCKET must be a valid S3 bucket name.')
  }
  const prefix = required(env, 'CARTA_MEDIA_PREFIX')
  if (!/^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*$/.test(prefix)) {
    throw new Error('CARTA_MEDIA_PREFIX must contain slash-separated storage path segments.')
  }
  return { endpoint: endpoint.origin, bucket, prefix }
}

export function readMediaConfig(env = process.env) {
  const location = readMediaLocation(env)
  const key = required(env, 'CARTA_MEDIA_ACCESS_KEY')
  const secret = required(env, 'CARTA_MEDIA_SECRET_KEY')
  return { ...location, key, secret, region: env.CARTA_MEDIA_REGION || 'us-east-1' }
}

export function mediaObjectKey(config, path) {
  const match = /^(attachments|hkr\/media)\/([^/\\\u0000-\u001f\u007f]+)$/u.exec(path)
  if (!match || match[2] === '.' || match[2] === '..') return null
  return config.prefix + '/' + path
}
