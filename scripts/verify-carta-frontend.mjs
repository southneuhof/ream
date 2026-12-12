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

function localWebPath(file) {
  if (file === 'src/routes/(public)/public.layout.vue') return 'apps/site/src/admin/layouts/PublicLayout.vue'
  if (file.startsWith('src/')) return 'apps/site/src/admin/' + file.slice('src/'.length)
  return 'apps/site/public/admin/' + file.slice('public/'.length)
}

const refreshing = process.argv[2] === '--refresh'
if (refreshing) {
  const [, , , reference, revision] = process.argv
  if (!reference || !revision) throw new Error('Pass the reference Carta checkout and Git revision after --refresh.')
  const git = (...args) => execFileSync('git', ['-C', reference, ...args])
  lock.revision = git('rev-parse', '--verify', revision + '^{commit}').toString().trim()
  const source = file => git('show', lock.revision + ':' + file)
  const webSource = file => source('apps/web/' + file)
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
  if (sourcePath !== 'src/assets/main.css') return digest(bytes)
  const css = bytes.toString()
    .replace('@source "../";\n@source "../../pages/admin";', '@source "../../src";')
    .replace('../../../../../packages/', '../../../../packages/')
    .replace('../../../../../node_modules/', '../../node_modules/')
  return digest(css)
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
  const presentation = presentationOf(source)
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
