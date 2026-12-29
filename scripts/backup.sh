#!/usr/bin/env bash
# Quiesce writers before invoking. The archive excludes credentials for PostgreSQL
# and the application master key, which must be held separately.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
: "${COGS_BACKUP_PASSPHRASE_FILE:?Set the path to a private backup passphrase file}"
test -s "$COGS_BACKUP_PASSPHRASE_FILE"
target=${1:?Supply a new .tar.gpg destination}
if [[ -e "$target" ]]; then echo "Backup already exists" >&2; exit 1; fi
if docker compose ps --status running --services | grep -Eq '^(api|worker)$'; then
  echo 'Stop the API and worker before taking a consistent snapshot.' >&2
  exit 1
fi
tmp=$(mktemp -d .cogs/snapshot.XXXXXXXX)
trap 'rm -f "$tmp/database.dump" "$tmp/backup.gpg"; rmdir "$tmp"' EXIT
docker compose exec -T db pg_dump -U cogs -d cogs -Fc --no-owner --no-acl --exclude-schema='isolated_*' >"$tmp/database.dump"
tar -cf - -C "$PWD/$tmp" database.dump -C "$PWD/.cogs" factories | gpg --batch --pinentry-mode loopback --passphrase-file "$COGS_BACKUP_PASSPHRASE_FILE" --symmetric --cipher-algo AES256 --output "$tmp/backup.gpg"
cp --no-clobber "$tmp/backup.gpg" "$target"
echo "Saved $target"
