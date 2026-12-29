#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
sh scripts/setup.sh
if [ -z "${DATABASE_URL:-}" ] && ! grep -qs '^DATABASE_URL=.' .env; then
 docker volume create "${COGS_VOLUME:-spinning-cogs-postgres}" >/dev/null
 docker compose -f compose.yaml -f compose.native.yaml up -d --wait db
fi
node scripts/migrate.js
