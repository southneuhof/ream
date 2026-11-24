import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const lockPath = new URL('./carta-frontend-lock.json', import.meta.url)
const lock = JSON.parse(readFileSync(lockPath, 'utf8'))
const mismatches = []

const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const lines = output => output.split('\0').filter(Boolean)
const stylesheetImports = source => [...source.matchAll(/^import ['"]([^'"]+\.css)['"]/gm)].map(([, style]) => style)
const presentationOf = source => source.includes('</script>') ? source.split('</script>', 2)[1] : ''
const packageDigest = entries => digest(JSON.stringify(entries.sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)))

const sourceAliases = {
  'tailwind.config.cjs': 'tailwind.config.js',
  'postcss.config.cjs': 'postcss.config.js',
  'src/layouts/AuthenticatedLayout.vue': 'src/routes/(authenticated)/authenticated.layout.vue',
  'src/layouts/PublicLayout.vue': 'src/routes/(public)/public.layout.vue',
  'src/views/Login.vue': 'src/routes/(public)/auth/login/index.route.vue',
}

const localEdits = {
  'packages/loom/src/components/composites/form-inputs/TableInput.vue': [
    ...['arrow-up', 'arrow-down'].map(name => [
      `><template #icon><Icon name="${name}" aria-hidden="true" /></template>\n          </Button>`,
      `><Icon name="${name}"\n          /></Button>`,
    ]),
    ...['delete-bin', 'add'].map(name => [
      `<template #icon><Icon name="${name}" aria-hidden="true" /></template>`,
      `<Icon name="${name}" />`,
    ]),
  ],
  'packages/loom/src/components/inputs/DateRangeInput.vue': [
    ['  format: String,\n  autoApply: Boolean,\n  withTimePicker: { type: Boolean, default: true },\n', ''],
    [`:range="unit === 'arbitrary' && (autoApply ? { partialRange: false } : true)"`, `:range="unit === 'arbitrary'"`],
    [`      :format="format || displayFormatter"
      :auto-apply="autoApply"
      :enable-time-picker="withTimePicker"`, '      :format="displayFormatter"'],
  ],
  'index.html': [
    ['    <title>Admin Panel</title>\n', ''],
    ['    <meta name="robots" content="noindex">\n', ''],
    ['      <AdminPanel client:only="vue">\n        <div slot="fallback"', '      <div'],
    ['      </AdminPanel>\n', ''],
    ['  </body>', '    <script type="module" src="/src/main.ts"></script>\n  </body>'],
  ],
  'public/site.webmanifest': [
    ['"name": "Admin Panel"', '"name": "MyWebSite"'],
    ['"short_name": "Admin Panel"', '"short_name": "MySite"'],
    ['"src": "./web-app-manifest-192x192.png"', '"src": "/web-app-manifest-192x192.png"'],
    ['"src": "./web-app-manifest-512x512.png"', '"src": "/web-app-manifest-512x512.png"'],
  ],
  'tailwind.config.cjs': [
    ["'./src/pages/admin/**/*.astro', './src/admin/**/*.{vue,js,ts}'", "'./index.html', './src/**/*.{vue,js,ts}'"],
  ],
  'src/assets/main.css': [["url('./fonts/", "url('/src/assets/fonts/"]],
  'src/assets/corporate/common/Logo.vue': [["app-logo.svg?url'", "app-logo.svg'"]],
  'src/App.vue': [[
    '      <WispHost\n        v-if="wispConnection && !error && !identityFailed"\n        :key="`${wispConnection.accountId}:${wispConnection.url}`"\n        v-bind="wispConnection"\n      />\n',
    '',
  ]],
  'src/layouts/AuthenticatedLayout.vue': [
    ['>Admin Panel<', '>Information System<'],
    [' has-[>.editor-pane]:h-full has-[>.editor-pane]:overflow-hidden has-[>.editor-pane]:px-0 has-[>.editor-pane]:pt-0 has-[>.editor-pane]:pb-[var(--mobile-navigation-clearance)] lg:has-[>.editor-pane]:h-auto lg:has-[>.editor-pane]:pb-0', ''],
    ['<template #after="{ route }">', '<template #after>'],
    [`<div v-if="!route.meta.editorPane" aria-hidden="true"`, '<div aria-hidden="true"'],
  ],
  'src/components/routing/AppRouterView.vue': [
    ['v-slot="{ Component, route }"', 'v-slot="{ Component }"'],
    [` :class="{ 'editor-pane h-full min-h-0': route.meta.editorPane }"`, ''],
    ['<slot name="after" :route="route" />', '<slot name="after" />'],
  ],
  'src/layouts/PublicLayout.vue': [
    ["login-background.svg?url'", "login-background.svg'"],
    ["url('${LoginBackground}')", 'url(${LoginBackground})'],
  ],
  'src/components/navigations/MobileNavigation.vue': [['>Admin Panel<', '>Information System<']],
  'src/views/Login.vue': [['>Admin Panel<', '>Demo App<']],
}

function localWebPath(file) {
  if (file === 'index.html') return 'apps/site/src/pages/admin/[...path].astro'
  if (file.startsWith('src/')) return 'apps/site/src/admin/' + file.slice('src/'.length)
  if (file.startsWith('public/')) return 'apps/site/public/admin/' + file.slice('public/'.length)
  return 'apps/site/' + file
}

function upstreamSource(file, source) {
  if (file === 'index.html') {
    const document = source.indexOf('<!DOCTYPE html>')
    if (document === -1) return ''
    source = source.slice(document).replaceAll('href="/admin/', 'href="/')
  }
  for (const [current, original] of localEdits[file] ?? []) {
    if (!source.includes(current)) return ''
    source = source.replaceAll(current, original)
  }
  return source
}

const refreshing = process.argv[2] === '--refresh'
if (refreshing) {
  const [, , , reference, revision] = process.argv
  if (!reference || !revision) throw new Error('Pass the reference Carta checkout and Git revision after --refresh.')
  const git = (...args) => execFileSync('git', ['-C', reference, ...args])
  lock.revision = git('rev-parse', '--verify', revision + '^{commit}').toString().trim()
  const source = file => git('show', lock.revision + ':' + file)
  const webSource = file => source('apps/web/' + (sourceAliases[file] ?? file))
  for (const directory of Object.keys(lock.packages)) {
    const paths = lines(git('ls-tree', '-rz', '--name-only', lock.revision, '--', directory).toString())
    lock.packages[directory] = packageDigest(paths.map(path => [path, digest(source(path))]))
  }
  for (const file of Object.keys(lock.copies)) lock.copies[file] = digest(webSource(file))
  for (const file of Object.keys(lock.presentation)) lock.presentation[file] = digest(presentationOf(webSource(file).toString()))
  lock.stylesheets = stylesheetImports(webSource('src/main.ts').toString())
}

function fileDigest(path, sourcePath = path) {
  const filename = join(root, path)
  if (!existsSync(filename)) return null
  const bytes = readFileSync(filename)
  return digest(localEdits[sourcePath] ? upstreamSource(sourcePath, bytes.toString()) : bytes)
}

for (const [directory, expected] of Object.entries(lock.packages)) {
  const paths = execFileSync('git', ['ls-files', '-ocz', '--exclude-standard', '--', directory], { cwd: root, encoding: 'utf8' })
  const entries = [...new Set(lines(paths))]
    .map(path => [path, fileDigest(path)])
    .filter(([, sha]) => sha !== null)
  if (packageDigest(entries) !== expected) mismatches.push(directory)
}

for (const [file, expected] of Object.entries(lock.copies)) {
  const path = localWebPath(file)
  if (fileDigest(path, file) !== expected) mismatches.push(path)
}

for (const [file, expected] of Object.entries(lock.presentation)) {
  const path = localWebPath(file)
  const filename = join(root, path)
  const source = existsSync(filename) ? readFileSync(filename, 'utf8') : ''
  let presentation = upstreamSource(file, presentationOf(source))
  if (file === 'src/views/Login.vue') presentation = presentation.replace(' role="alert"', '')
  if (file === 'src/components/navigations/sidebar/rail/Sidebar.vue') presentation = presentation.replaceAll('<Icon aria-hidden="true"', '<Icon')
  if (file === 'src/components/routing/AppRouterView.vue') presentation = presentation.replace(':key="route.path"', ':key="routeViewKey"')
  if (digest(presentation) !== expected) mismatches.push(path)
}

const webEntry = 'apps/site/src/admin/styles.ts'
const { dependencies } = JSON.parse(readFileSync(join(root, 'apps/site/package.json'), 'utf8'))
const styles = stylesheetImports(readFileSync(join(root, webEntry), 'utf8'))
for (const style of lock.stylesheets) {
  if (!styles.includes(style)) mismatches.push(`${webEntry} is missing ${style}`)
  if (style.startsWith('.')) continue
  const dependency = style.split('/').slice(0, style.startsWith('@') ? 2 : 1).join('/')
  if (!Object.hasOwn(dependencies, dependency)) mismatches.push(`apps/site/package.json must declare ${dependency}`)
}

if (mismatches.length) {
  throw new Error(`Carta frontend differs from the pinned source ${lock.revision}:\n${mismatches.map(path => '  ' + path).join('\n')}\nReview the differences against Carta before updating the frontend lock.`)
}
if (refreshing) writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n')
console.log(`Carta frontend source matches ${lock.revision.slice(0, 7)}.`)
