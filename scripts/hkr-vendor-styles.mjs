import { mkdir, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import postcss from 'postcss'
import selectorParser from 'postcss-selector-parser'

const origin = 'https://hkrealtindo.com'
const paths = [
  '/beranda', '/tentang-kami/sejarah-perusahaan', '/bisnis-kami',
  '/bisnis-kami/perumahan/h-city-sawangan', '/hubungan-investor/laporan-tahunan',
  '/media/promosi', '/kontak/kontak-kami', '/article/promo-cluster-cemara-tahap-1-h-city-sawangan',
]
const output = new URL('../apps/site/public/hkr/', import.meta.url)
const fontUserAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'

async function download(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(25000) })
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return response
}

function scope(rule) {
  for (let parent = rule.parent; parent?.type !== 'root'; parent = parent?.parent) {
    if (parent?.type === 'rule' || parent?.name?.endsWith('keyframes')) return
  }
  const selectors = new Set()
  selectorParser(tree => {
    tree.each(selector => {
      const first = selector.first
      const documentRoot = (first?.type === 'tag' && ['html', 'body'].includes(first.value))
        || (first?.type === 'pseudo' && [':root', ':host'].includes(first.value))
      if (documentRoot) {
        first.replaceWith(selectorParser.className({ value: 'page-sections' }))
        selectors.add(selector.toString().trim())
      } else {
        selectors.add(`:where(.page-sections) ${selector.toString().trim()}`)
      }
    })
  }).processSync(rule.selector)
  rule.selector = [...selectors].join(',')
}

const stylesheetUrls = (await Promise.all(paths.map(async path => {
  const page = new URL(path, origin)
  const html = await (await download(page)).text()
  return [...html.matchAll(/<link[^>]+>/g)].flatMap(([tag]) => {
    const href = /href=["']([^"']+)/.exec(tag)?.[1]
    return href && /rel=["']stylesheet["']/.test(tag) ? [new URL(href, page).href] : []
  })
}))).flat()
const cssUrls = [...new Set(stylesheetUrls)].filter(url => new URL(url).origin === origin)
const fonts = new Map()
const addFont = (raw, base) => {
  const url = new URL(raw, base)
  const file = basename(url.pathname)
  fonts.set(file, url.href)
  return `/hkr/styles/${file}${url.hash}`
}

function rebaseUrls(css, base) {
  return css.replace(/url\(\s*("[^"]*"|'[^']*'|[^)\s]+)\s*\)/g, (original, value) => {
    const raw = value.replace(/^["']|["']$/g, '')
    if (!/\.woff2(?:[?#]|$)/i.test(raw)) return original
    return `url("${addFont(raw, base)}")`
  })
}

const bundles = []
for (const url of cssUrls) {
  const css = postcss.parse(await (await download(url)).text(), { from: url })
  for (const imported of css.nodes.filter(node => node.type === 'atrule' && node.name === 'import')) {
    const fontUrl = imported.params.match(/https:\/\/fonts\.googleapis\.com\/[^"']+/)?.[0]
    if (fontUrl) {
      const content = await (await download(fontUrl, { headers: { 'user-agent': fontUserAgent } })).text()
      bundles.push(rebaseUrls(content, fontUrl))
    }
    imported.remove()
  }
  css.walkAtRules('font-face', rule => {
    if (!rule.nodes.some(node => node.prop === 'font-family' && node.value === 'remixicon')) return
    const modern = rule.nodes.flatMap(node => node.prop === 'src' ? [node.value.match(/url\([^)]*\.woff2[^)]*\)\s*format\([^)]*\)/)?.[0]] : []).find(Boolean)
    if (!modern) throw new Error('The Remix Icon stylesheet has no WOFF2 font.')
    rule.walkDecls('src', declaration => declaration.remove())
    rule.append({ prop: 'src', value: modern })
  })
  css.walkRules(scope)
  bundles.push(rebaseUrls(css.toString(), url))
}

await mkdir(new URL('styles/', output), { recursive: true })
await Promise.all([...fonts].map(async ([file, url]) => {
  await writeFile(new URL(`styles/${file}`, output), new Uint8Array(await (await download(url)).arrayBuffer()))
}))
await writeFile(new URL('reference.css', output), bundles.join('\n'))

const branding = {
  'hkr.svg': '/assets/logo/hkr.svg',
  'hkr-w.svg': '/assets/logo/hkr-w.svg',
  'hkr-sil.svg': '/assets/logo/hkr-sil.svg',
  'danantara.png': '/assets/logo/danantara.png',
  'id.svg': '/assets/i18n/flags/id.svg',
}
await mkdir(new URL('branding/', output), { recursive: true })
await Promise.all(Object.entries(branding).map(async ([file, path]) => {
  await writeFile(new URL(`branding/${file}`, output), new Uint8Array(await (await download(new URL(path, origin))).arrayBuffer()))
}))
console.log(`Collected ${cssUrls.length} stylesheets, ${fonts.size} fonts and ${Object.keys(branding).length} brand assets.`)
