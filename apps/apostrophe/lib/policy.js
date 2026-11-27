import { adminPath, roles } from '@carta/contracts'

const read = ['pages.read']
const search = [...read, 'analytics.search.read']
const publish = [...search, 'pages.manage', 'pages.edit', 'pages.publish', 'masters.manage', 'analytics.acquisition.read']

export const policies = {
  administrator: { title: 'Administrator', cms: 'editor', permissions: [...publish, 'accounts.manage'] },
  publisher: { title: 'Publisher', cms: 'editor', permissions: publish },
  author: { title: 'Author', cms: 'contributor', permissions: [...search, 'pages.edit'] },
  viewer: { title: 'Viewer', cms: 'guest', permissions: read },
}

export const pageTypes = ['@apostrophecms/home-page', 'standard-page', 'hkr-page', 'hkr-article-page']
export const projectPieces = ['hkr-project', 'hkr-project-category', 'hkr-article', 'hkr-article-category']
export const reservedSlugs = new Set(['/archive', '/api', '/apos-frontend', '/uploads', '/hkr/media', adminPath, '/login', '/sitemap.xml'])

export function policyFor(user) {
  const parsed = roles.safeParse(user?.cartaRole)
  return parsed.success ? policies[parsed.data] : null
}

export function may(req, permission) {
  return policyFor(req.user)?.permissions.includes(permission) ?? false
}
