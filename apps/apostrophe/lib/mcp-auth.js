import { createHash, timingSafeEqual } from 'node:crypto'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { username } from '@carta/contracts'

export const mcpPath = '/api/v1/carta/mcp'
export const mcpMetadataPath = '/.well-known/oauth-protected-resource' + mcpPath

function httpsUrl(value, name) {
  const url = URL.parse(value ?? '')
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error(`${name} must be an HTTPS URL without credentials, a query, or a fragment.`)
  }
  return url
}

export function editorialMcpAuth(env) {
  const token = env.CARTA_MCP_TOKEN
  const issuer = env.CARTA_MCP_OAUTH_ISSUER
  const subject = env.CARTA_MCP_OAUTH_SUBJECT
  const jwksUrl = env.CARTA_MCP_OAUTH_JWKS_URL
  const name = env.CARTA_MCP_USERNAME
  const anonymous = env.CARTA_MCP_ALLOW_ANONYMOUS === 'true'
  const oauth = !!(issuer || subject || jwksUrl)
  if (!anonymous && !token && !name && !oauth) return null
  const actor = username.safeParse(name)
  if (!actor.success) throw new Error('Set CARTA_MCP_USERNAME to an existing Carta account.')
  if ([anonymous, !!token, oauth].filter(Boolean).length !== 1 || (token && token.length < 32)) {
    throw new Error('Choose one MCP access mode: CARTA_MCP_ALLOW_ANONYMOUS=true, a CARTA_MCP_TOKEN of at least 32 characters, or OAuth.')
  }
  const cms = new URL(env.CARTA_CMS_ORIGIN || 'http://localhost:3000')
  const resource = oauth || env.CARTA_MCP_PUBLIC_URL ? httpsUrl(env.CARTA_MCP_PUBLIC_URL, 'CARTA_MCP_PUBLIC_URL') : null
  if (resource && resource.pathname !== mcpPath) throw new Error(`CARTA_MCP_PUBLIC_URL must end in ${mcpPath}.`)

  const allowed = resource ? [cms, resource] : [cms]
  const accepts = req => allowed.some(url => req.get('host')?.toLowerCase() === url.host) &&
    (!req.get('origin') || allowed.some(url => req.get('origin') === url.origin))
  const base = { username: actor.data, accepts }
  if (anonymous) return base
  if (!oauth) {
    const hash = value => createHash('sha256').update(value).digest()
    const expected = hash(token)
    return {
      ...base,
      challenge: 'Bearer realm="ream-editorial"',
      verify: presented => timingSafeEqual(expected, hash(presented)),
    }
  }

  httpsUrl(issuer, 'CARTA_MCP_OAUTH_ISSUER')
  if (!subject?.trim()) throw new Error('Set CARTA_MCP_OAUTH_SUBJECT to the connector account subject.')
  const keys = createRemoteJWKSet(httpsUrl(jwksUrl, 'CARTA_MCP_OAUTH_JWKS_URL'))
  const options = {
    issuer,
    audience: resource.href,
    subject,
    algorithms: ['RS256', 'PS256', 'ES256'],
    requiredClaims: ['exp'],
  }
  return {
    ...base,
    challenge: `Bearer resource_metadata="${new URL(mcpMetadataPath, resource).href}"`,
    metadata: { resource: resource.href, authorization_servers: [issuer], bearer_methods_supported: ['header'] },
    async verify(presented) {
      try {
        await jwtVerify(presented, keys, options)
        return true
      } catch {
        return false
      }
    },
  }
}
