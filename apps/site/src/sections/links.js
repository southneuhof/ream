const webUrl = /^(?:https?:\/\/|\/(?!\/))/i
const official = 'https://hkrealtindo.com'
const siteHosts = new Set(['hkrealtindo.com', 'www.hkrealtindo.com'])

export function contentLanguage(languageTag = '') {
  return languageTag.split('-')[0] === 'en' ? 'en' : 'id'
}

export function asset(value = '') {
  return typeof value === 'string' && webUrl.test(value) ? value : undefined
}

export function linkFor({ locals, url: request }) {
  const destinations = locals.hkrNavigation?.destinations
  return (value = '') => {
    if (typeof value !== 'string') return undefined
    if (/^(?:#|tel:|mailto:)/i.test(value)) return value
    if (!webUrl.test(value)) return undefined
    const url = URL.parse(value, official)
    if (!url || !siteHosts.has(url.hostname)) return value
    const path = url.pathname === '/' ? '/beranda' : url.pathname.replace(/\/+$/, '')
    const href = destinations && Object.hasOwn(destinations, path) ? destinations[path] : undefined
    if (!href) return value
    const destination = new URL(href, request)
    destination.search = url.search
    destination.hash = url.hash
    return destination.origin === request.origin
      ? destination.pathname + destination.search + destination.hash
      : destination.href
  }
}

export function embed(value = '') {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && (
      (/^(?:www\.)?youtube(?:-nocookie)?\.com$/i.test(url.hostname) && url.pathname.startsWith('/embed/')) ||
      (url.hostname === 'www.google.com' && url.pathname.startsWith('/maps/embed')) ||
      (url.hostname === 'maps.google.com' && url.pathname === '/maps') ||
      (url.hostname === 'hkrdamar.viruma.id' && url.pathname === '/id/interactive')
    )) return url.href
  } catch {}
  return undefined
}

export function background(value = '') {
  const url = asset(value)
  return url ? 'url(' + JSON.stringify(url) + ')' : 'none'
}

export const actionClass = 'inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-on-primary transition-all'
