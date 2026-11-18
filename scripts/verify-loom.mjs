import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const loomRequire = createRequire(new URL('../packages/loom/package.json', import.meta.url))
loomRequire('vue/compiler-sfc').registerTS(() => loomRequire('typescript'))

const filename = fileURLToPath(import.meta.url)
if (process.argv[1] === filename) {
  const env = {
    ...process.env,
    NODE_OPTIONS: [process.env.NODE_OPTIONS, '--import=' + JSON.stringify(filename)].filter(Boolean).join(' '),
  }
  for (const script of ['test', 'test:browser']) {
    const result = spawnSync('pnpm', ['--filter', '@southneuhof/loom', script], { env, stdio: 'inherit' })
    if (result.error) throw result.error
    if (result.status !== 0) process.exit(result.status ?? 1)
  }
}
