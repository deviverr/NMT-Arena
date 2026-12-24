#!/usr/bin/env bash
# Restore the production database from a backup dump. DESTRUCTIVE.
#   deploy/restore.sh                         # list available backups
#   deploy/restore.sh backups/daily/postgres-20261001.sql.gz
#   deploy/restore.sh ./local-file.sql.gz     # a file on this Mac is uploaded first
# Dumps are made with --clean --if-exists, so objects are dropped and recreated.
# The web/auth/rest services are stopped during the restore and started after.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=deploy/lib.sh
. "$here/lib.sh"

if [ $# -eq 0 ]; then
  remote "ls -lh backups/last backups/daily backups/weekly backups/monthly 2>/dev/null"
  echo "usage: $0 <path-on-server-relative-to-$NMT_DIR | local file>"
  exit 0
fi

src="$1"
if [ -f "$src" ]; then
  echo "uploading $src"
  remote "mkdir -p backups/uploads"
  scp -q "$src" "$NMT_HOST:$NMT_DIR/backups/uploads/"
  src="backups/uploads/$(basename "$src")"
fi
remote "test -s '$src'" || { echo "not found on server: $src" >&2; exit 1; }

remote "gunzip -t '$src'" || { echo "damaged backup: $src" >&2; exit 1; }

echo "About to restore $src into PRODUCTION ($NMT_HOST)."
echo "A safety backup is taken first. Type 'restore production' to continue:"
read -r answer
[ "$answer" = "restore production" ] || { echo "aborted"; exit 1; }

echo "==> safety backup"
remote "$NMT_COMPOSE exec -T backup /backup.sh"
echo "==> stopping api + web"
remote "$NMT_COMPOSE stop web rest auth"
echo "==> restoring"
remote "$NMT_COMPOSE exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q" < "$here/restore-prepare.sql"
remote "gunzip -c '$src' | $NMT_COMPOSE exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=0 -q" \
  | tail -20
echo "==> starting (db-init re-applies grants, rest reloads schema)"
remote "$NMT_COMPOSE up -d"
echo "done. verify: https://api.nmt-arena.fun/health and the site."
