export function analyticsConfig(page, env) {
  const origin = env.CARTA_ANALYTICS_ORIGIN
  const measurementId = env.CARTA_GA4_MEASUREMENT_ID
  if (!origin || !/^G-[A-Z0-9]+$/.test(measurementId || '')) return null
  let url
  try { url = new URL(origin) } catch { return null }
  if (url.origin !== origin || url.protocol !== 'https:' ||
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || page.origin !== origin ||
      !page.published || page.authenticated || page.error ||
      ['aposMode', 'aposRefresh', 'aposEdit', 'aposShareId', 'aposShareKey', 'cartaFrame', 'cartaEdit'].some(key => page.search.has(key))) return null
  return { measurementId, pageLocation: origin + page.pathname }
}
