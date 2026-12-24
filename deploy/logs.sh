#!/usr/bin/env bash
# Tail production logs.   deploy/logs.sh [service...] [-- extra docker compose logs args]
#   deploy/logs.sh              all services, follow
#   deploy/logs.sh web auth     only web + auth
#   NGINX=1 deploy/logs.sh      host nginx access/error logs for the site (may need sudo)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=deploy/lib.sh
. "$here/lib.sh"
if [ "${NGINX:-}" = "1" ]; then
  remote_tty "sudo tail -F /var/log/nginx/nmt-arena*.log"
else
  remote_tty "$NMT_COMPOSE logs -f --tail 200 $*"
fi
