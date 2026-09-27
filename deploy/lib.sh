# shellcheck shell=bash disable=SC2034
# Shared settings for deploy/*.sh (sourced, not executed).
# Server settings come from env vars or the untracked deploy/.deploy.local, e.g.
#   NMT_HOST=deploy@203.0.113.10
#   NMT_DIR=/home/deploy/nmt-arena
_lib_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
[ -f "$_lib_dir/.deploy.local" ] && . "$_lib_dir/.deploy.local"
NMT_HOST="${NMT_HOST:?set NMT_HOST=user@host (env or deploy/.deploy.local)}"
NMT_DIR="${NMT_DIR:-/home/deploy/nmt-arena}"
NMT_COMPOSE="docker compose -f docker-compose.prod.yml --env-file .env.production"

remote() { # remote "<shell command run inside NMT_DIR>"
  ssh -o BatchMode=yes "$NMT_HOST" "cd '$NMT_DIR' && $*"
}
remote_tty() {
  ssh -t "$NMT_HOST" "cd '$NMT_DIR' && $*"
}
