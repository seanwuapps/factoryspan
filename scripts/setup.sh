#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
dir=.cogs
if [ "${1:-}" = "--dev" ]; then dir=.cogs/dev; fi
mkdir -p "$dir/factories" "$dir/logs"
cd "$dir"
if [ ! -s master.key ]; then
  if [ -f pilot.sqlite ] || [ -f runtime.env ]; then
    echo "Restore the existing .cogs/master.key before proceeding." >&2
    exit 1
  fi
  openssl rand 32 > master.key
fi
if [ ! -f runtime.env ] && [ ! -f postgres.env ]; then
  password=$(openssl rand -hex 32)
  printf 'POSTGRES_PASSWORD=%s\nCOGS_DB_PASSWORD=%s\n' "$(openssl rand -hex 32)" "$password" >postgres.env
  printf 'PGUSER=cogs\nPGDATABASE=cogs\nPGPASSWORD=%s\n' "$password" >runtime.env
fi
test -s postgres.env && test -s runtime.env || { echo 'Incomplete database configuration' >&2; exit 1; }
chmod 600 master.key runtime.env postgres.env
printf 'COGS_UID=%s\nCOGS_GID=%s\n' "$(id -u)" "$(id -g)" >identity.env
