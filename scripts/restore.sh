#!/usr/bin/env bash
# Restore only trusted backups to an empty destination with the original master key.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
: "${COGS_BACKUP_PASSPHRASE_FILE:?Set the path to a private backup passphrase file}"
source_file=${1:?Supply a trusted .tar.gpg backup}
if [[ -n "$(find .cogs/factories -mindepth 1 -print -quit)" ]]; then
  echo 'Factory storage must be empty.' >&2
  exit 1
fi
if docker compose ps --status running --services | grep -Eq '^(api|worker)$'; then
  echo 'Stop the API and worker before restoring.' >&2
  exit 1
fi
count=$(docker compose exec -T db psql -U cogs -d cogs -Atc "SELECT count(*) FROM pg_tables WHERE schemaname='public'")
[[ "$count" = 0 ]] || { echo 'Destination database must be empty.' >&2; exit 1; }
tmp=$(mktemp -d .cogs/recovery.XXXXXXXX)
trap 'rm -f "$tmp/archive.tar"; rmdir "$tmp"' EXIT
gpg --batch --pinentry-mode loopback --passphrase-file "$COGS_BACKUP_PASSPHRASE_FILE" --output "$tmp/archive.tar" --decrypt "$source_file"
tar -xOf "$tmp/archive.tar" database.dump | docker compose exec -T db pg_restore -U cogs -d cogs --single-transaction --no-owner --no-acl
tar -xf "$tmp/archive.tar" -C .cogs --no-same-owner factories
echo 'Restored PostgreSQL and factory repositories. Confirm the original encryption key is configured before starting.'
