import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'

const root = fileURLToPath(new URL('../../', import.meta.url))
const require = createRequire(import.meta.url)
const wispRepository = 'https://github.com/southneuhof/wisp.git'
const wispRevision = '733fd80592e10dd600f197cca17dc4c183220510'
const wispPatches = [
  'wisp-approval-mode.patch',
  'wisp-reasoning-effort.patch',
  'wisp-model-picker.patch',
]

export function prepareWispSource({ useCorepack = false } = {}) {
  const patches = wispPatches.map(name => resolve(root, 'patches', name))
  const hash = createHash('sha256')
  for (const patch of patches) hash.update(createHash('sha256').update(readFileSync(patch)).digest())
  const patchHash = hash.digest('hex').slice(0, 16)
  const cache = resolve(root, '.local/wisp-patched')
  const checkout = resolve(cache, `${wispRevision}-${patchHash}`)
  if (existsSync(checkout)) return checkout

  console.log('Preparing patched Wisp source.')
  mkdirSync(cache, { recursive: true })
  const staging = mkdtempSync(resolve(cache, '.prepare-'))
  const run = (command, args) => execFileSync(command, args, { cwd: staging, stdio: 'inherit' })
  try {
    run('git', ['init', '--quiet'])
    run('git', ['fetch', '--quiet', '--depth=1', wispRepository, wispRevision])
    run('git', ['checkout', '--quiet', '--detach', 'FETCH_HEAD'])
    for (const patch of patches) run('git', ['apply', patch])
    const install = ['install', '--frozen-lockfile', '--filter', '@southneuhof/wisp-vue-ui...']
    if (useCorepack) run('corepack', ['pnpm', ...install])
    else run('pnpm', install)

    try {
      // Publish only after the patch and dependency install have finished.
      renameSync(staging, checkout)
    } catch (error) {
      // A second dev process may have finished preparing the same checkout first.
      if (!['EEXIST', 'ENOTEMPTY'].includes(error.code) || !existsSync(checkout)) throw error
    }
    return checkout
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

export function wispDevConfig(source) {
  const checkout = resolve(root, source)
  const ui = resolve(checkout, 'packages/vue-ui')
  if (!existsSync(resolve(ui, 'src/index.ts')) || !existsSync(resolve(ui, 'node_modules/tailwindcss'))) {
    throw new Error('CARTA_WISP_SOURCE needs a Wisp checkout with dependencies installed. See the Ream README.')
  }
  const wisp = realpathSync(checkout)
  const cssFile = resolve(wisp, 'packages/vue-ui/src/style.css')
  const fromWisp = createRequire(resolve(wisp, 'packages/vue-ui/package.json'))
  const tailwind = fromWisp('./tailwind.config.cjs')
  const wispCss = postcss([
    fromWisp('tailwindcss')({
      ...tailwind,
      content: tailwind.content.map(glob => resolve(wisp, 'packages/vue-ui', glob)),
    }),
    ...fromWisp('./postcss.config.cjs').plugins.filter(plugin => plugin.postcssPlugin !== 'tailwindcss'),
  ])
  const siteCss = postcss(Object.entries(require('./postcss.config.cjs').plugins).map(([name, options]) => require(name)(options)))

  return {
    cacheDir: 'node_modules/.vite-wisp',
    resolve: {
      alias: [
        { find: '@southneuhof/wisp-vue-ui/style.css', replacement: cssFile },
        ...['core', 'vue', 'vue-ui'].map(name => ({ find: `@southneuhof/wisp-${name}`, replacement: resolve(wisp, `packages/${name}/src/index.ts`) })),
        { find: /^react\/compiler-runtime$/, replacement: fromWisp.resolve('@assistant-ui/tap/standalone-shim/compiler-runtime') },
        { find: /^react$/, replacement: fromWisp.resolve('@assistant-ui/tap/standalone-shim') },
      ],
    },
    server: { fs: { allow: ['apps', 'packages', 'node_modules'].map(dir => resolve(root, dir)).concat(wisp) } },
    css: {
      postcss: {
        plugins: [{
          postcssPlugin: 'ream-wisp-development-styles',
          async Once(css, { result }) {
            const processor = result.opts.from === cssFile ? wispCss : siteCss
            const processed = await processor.process(css, { ...result.opts })
            result.messages.push(...processed.messages)
          },
        }],
      },
    },
  }
}
