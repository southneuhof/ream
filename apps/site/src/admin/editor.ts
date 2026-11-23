import { adminPath } from '@carta/contracts'

export function editorRoute(path: string) {
  return { name: 'editor', query: { path } }
}

export function editorFrameUrl(path: unknown, origin: string) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return
  const url = new URL(origin)
  url.pathname = path
  if (url.pathname !== path) return
  if (url.pathname === adminPath || url.pathname.startsWith(adminPath + '/')) return

  url.searchParams.set('aposMode', 'draft')
  url.searchParams.set('cartaEdit', '1')
  url.searchParams.set('cartaFrame', '1')
  return url.href
}
