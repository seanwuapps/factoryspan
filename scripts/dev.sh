#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
sh scripts/setup.sh --dev
docker compose --env-file /dev/null -p spinning-cogs-dev -f compose.dev.yaml up -d --wait db

# Keep installation database, key, authentication and tunnel overrides out of dev.
dev() {
  env -i HOME="$HOME" PATH="$PATH" ${WSL_INTEROP:+"WSL_INTEROP=$WSL_INTEROP"} \
    ${COGS_CODEX_BIN:+"COGS_CODEX_BIN=$COGS_CODEX_BIN"} COGS_DEV=1 SERVE_CONSOLE=false "$@"
}
dev node scripts/migrate.js
dev concurrently -k -n api,worker,web \
  "node --watch apps/api/server.js" \
  "node --watch apps/api/worker.js" \
  "pnpm --filter @cogs/web run dev --port 5173"
