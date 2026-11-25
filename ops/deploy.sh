#!/usr/bin/env bash
set -euo pipefail
umask 077

root="$HOME/app/ream"
shared="$root/shared"
env_file="$shared/ream.env"
revision=$(git rev-parse HEAD)
short=$(git rev-parse --short HEAD)
release="$root/releases/actions-$revision"
site_origin=https://cms-ream.southneuhof.tech
version_assets="apps/apostrophe/public/apos-frontend/releases/$short/default"
services=(ream-cms ream-site ream-mcp-gateway ream-tunnel)

exec 9>"$root/.deploy.lock"
flock -n 9
previous=$(readlink "$root/current")
test -d "$previous"
test -d "$shared/uploads"

node --env-file="$env_file" --input-type=module - "$site_origin" <<'NODE'
import assert from 'node:assert/strict'
assert.equal(process.env.CARTA_SITE_ORIGIN, process.argv[2], 'Unexpected production site origin')
assert(URL.canParse(process.env.APOS_DB_URI), 'Missing production database configuration')
const database = new URL(process.env.APOS_DB_URI)
assert(['postgres:', 'postgresql:'].includes(database.protocol), 'Production requires PostgreSQL')
assert(['localhost', '127.0.0.1', '[::1]'].includes(database.hostname), 'Production uses the local PostgreSQL listener')
assert.equal(database.pathname, '/carta_hkr', 'Unexpected production database name')
NODE

build_release() (
  stage=$(mktemp -d "$root/releases/.actions-$short.XXXXXXXX")
  trap 'rm -rf -- "$stage"' EXIT
  git archive "$revision" | tar -x -C "$stage"
  node scripts/verify-carta-frontend.mjs

  cd "$stage"
  export npm_config_manage_package_manager_versions=false
  pnpm install --frozen-lockfile --prefer-offline
  pnpm --filter @carta/sdk... build
  printf '%s\n' "$short" > apps/apostrophe/release-id
  (
    cd apps/apostrophe
    APOS_DB_URI="sqlite://$stage/.asset-build.sqlite" APOS_DEFAULT_DB_ADAPTER=sqlite NODE_ENV=production \
      node --env-file="$env_file" app.js @apostrophecms/asset:build
    if test -d public/uploads; then rmdir public/uploads; fi
    ln -s "$shared/uploads" public/uploads
  )
  (
    cd apps/site
    CARTA_WISP_PATCHED=1 NODE_ENV=production node --env-file="$env_file" astro-task.mjs build
  )
  test -s apps/site/dist/server/entry.mjs
  test -s "$version_assets/apos-module-bundle.js"
  printf '%s\n' "$revision" > .ready
  mv -T "$stage" "$release"
)

if ! test -d "$release"; then build_release; fi
test "$(cat "$release/.ready")" = "$revision"

switch_release() {
  local destination=$1
  local next="$root/.current-$short-$$"
  ln -s "$destination" "$next"
  mv -Tf "$next" "$root/current"
}

rollback() {
  local status=$?
  if (( status != 0 )); then
    printf 'Deployment check failed. Restoring %s\n' "$previous" >&2
    switch_release "$previous"
    systemctl --user restart "${services[@]}" || true
  fi
  exit "$status"
}

wait_for() {
  local url=$1
  for attempt in {1..30}; do
    if curl -fsS --max-time 4 --output /dev/null "$url"; then return; fi
    sleep 1
  done
  return 1
}

trap rollback EXIT
switch_release "$release"
systemctl --user restart "${services[@]}"
wait_for http://127.0.0.1:14300/api/v1/carta/session
wait_for http://127.0.0.1:14321/admin
wait_for "$site_origin/admin"
wait_for "$site_origin/${version_assets#apps/apostrophe/public/}/apos-module-bundle.js"
for service in "${services[@]}"; do systemctl --user is-active --quiet "$service"; done
trap - EXIT
printf 'Deployed %s to %s\n' "$revision" "$site_origin"
