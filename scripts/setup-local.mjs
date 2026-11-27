import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const env = new URL('../.env', import.meta.url)
try {
  writeFileSync(env, readFileSync(new URL('../.env.example', import.meta.url), 'utf8')
    .replace('APOS_EXTERNAL_FRONT_KEY=', 'APOS_EXTERNAL_FRONT_KEY=' + randomBytes(32).toString('hex'))
    .replace('APOS_SESSION_SECRET=', 'APOS_SESSION_SECRET=' + randomBytes(32).toString('hex'))
    .replace('CARTA_BOOTSTRAP_PASSWORD=', 'CARTA_BOOTSTRAP_PASSWORD=' + randomBytes(24).toString('base64url')),
  { flag: 'wx', mode: 0o600 })
} catch (error) {
  if (error.code !== 'EEXIST') throw error
}

if (process.argv.includes('--env-only')) {
  console.log('Set the MinIO media values in .env, then run pnpm setup:local.')
  process.exit(0)
}

for (const [command, args, cwd] of [
  ['pnpm', ['--filter', '@carta/contracts', 'build']],
  [process.execPath, ['--env-file=../../.env', 'app.js', 'carta:bootstrap'], new URL('../apps/apostrophe/', import.meta.url)],
]) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
console.log('Sign in with CARTA_BOOTSTRAP_USERNAME and CARTA_BOOTSTRAP_PASSWORD from .env.')
