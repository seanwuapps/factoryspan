#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
sh scripts/setup.sh
set -a
. .cogs/identity.env
set +a
docker volume create "${COGS_VOLUME:-spinning-cogs-postgres}" >/dev/null
docker compose build api
docker compose up --no-build -d --wait
docker compose ps
