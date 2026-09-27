#!/usr/bin/env bash
# Take an immediate backup (same format/location as the daily job):
#   deploy/backup-now.sh            -> /home/deploy/nmt-arena/backups/last/*.sql.gz
#   deploy/backup-now.sh --download -> also copy it to ~/nmt-arena-backups/ on this Mac
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=deploy/lib.sh
. "$here/lib.sh"
remote "$NMT_COMPOSE exec -T backup /backup.sh"
latest=$(remote "ls -1t backups/last/*-[0-9]*.sql.gz | head -1")
echo "backup: $NMT_DIR/$latest"
if [ "${1:-}" = "--download" ]; then
  mkdir -p "$HOME/nmt-arena-backups"
  scp "$NMT_HOST:$NMT_DIR/$latest" "$HOME/nmt-arena-backups/"
  echo "downloaded to ~/nmt-arena-backups/$(basename "$latest")"
fi
