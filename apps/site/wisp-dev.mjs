import { existsSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'

const root = fileURLToPath(new URL('../../', import.meta.url))
const require = createRequire(import.meta.url)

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
