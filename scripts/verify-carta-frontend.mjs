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

const displayLabelChanges = {
  'index.html': [['    <title>Admin Panel</title>\n', '']],
  'public/site.webmanifest': [
    ['"name": "Admin Panel"', '"name": "MyWebSite"'],
    ['"short_name": "Admin Panel"', '"short_name": "MySite"'],
  ],
  'src/layouts/AuthenticatedLayout.vue': [['>Admin Panel<', '>Information System<']],
  'src/components/navigations/MobileNavigation.vue': [['>Admin Panel<', '>Information System<']],
  'src/views/Login.vue': [['>Admin Panel<', '>Demo App<']],
}

function pinnedLabels(file, source) {
  for (const [current, original] of displayLabelChanges[file] ?? []) {
    if (!source.includes(current)) return ''
    source = source.replace(current, original)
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

function fileDigest(path) {
  const filename = join(root, path)
  return existsSync(filename) ? digest(readFileSync(filename)) : null
}

for (const [directory, expected] of Object.entries(lock.packages)) {
  const paths = execFileSync('git', ['ls-files', '-ocz', '--exclude-standard', '--', directory], { cwd: root, encoding: 'utf8' })
  const entries = [...new Set(lines(paths))]
    .map(path => [path, fileDigest(path)])
    .filter(([, sha]) => sha !== null)
  if (packageDigest(entries) !== expected) mismatches.push(directory)
}

for (const [file, expected] of Object.entries(lock.copies)) {
  const path = 'apps/web/' + file
  const filename = join(root, path)
  const actual = displayLabelChanges[file] && existsSync(filename)
    ? digest(pinnedLabels(file, readFileSync(filename, 'utf8')))
    : fileDigest(path)
  if (actual !== expected) mismatches.push(path)
}

for (const [file, expected] of Object.entries(lock.presentation)) {
  const path = 'apps/web/' + file
  const filename = join(root, path)
  const source = existsSync(filename) ? readFileSync(filename, 'utf8') : ''
  let presentation = pinnedLabels(file, presentationOf(source))
  if (file === 'src/views/Login.vue') presentation = presentation.replace(' role="alert"', '')
  if (file === 'src/components/navigations/sidebar/rail/Sidebar.vue') presentation = presentation.replaceAll('<Icon aria-hidden="true"', '<Icon')
  if (file === 'src/components/routing/AppRouterView.vue') presentation = presentation.replace(':key="route.path"', ':key="routeViewKey"')
  if (digest(presentation) !== expected) mismatches.push(path)
}

const webEntry = 'apps/web/src/main.ts'
const { dependencies } = JSON.parse(readFileSync(join(root, 'apps/web/package.json'), 'utf8'))
const styles = stylesheetImports(readFileSync(join(root, webEntry), 'utf8'))
for (const style of lock.stylesheets) {
  if (!styles.includes(style)) mismatches.push(`${webEntry} is missing ${style}`)
  if (style.startsWith('.')) continue
  const dependency = style.split('/').slice(0, style.startsWith('@') ? 2 : 1).join('/')
  if (!Object.hasOwn(dependencies, dependency)) mismatches.push(`apps/web/package.json must declare ${dependency}`)
}

if (mismatches.length) {
  throw new Error(`Carta frontend differs from the pinned source ${lock.revision}:\n${mismatches.map(path => '  ' + path).join('\n')}\nReview the differences against Carta before updating the frontend lock.`)
}
if (refreshing) writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n')
console.log(`Carta frontend source matches ${lock.revision.slice(0, 7)}.`)
