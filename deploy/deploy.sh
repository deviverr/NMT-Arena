#!/usr/bin/env bash
# Deploy NMT Arena to the server. Run from the Mac, repo root or anywhere:
#   deploy/deploy.sh
# Builds on the server (nothing is built locally). First deploy uploads
# deploy/.env.production (create it with deploy/generate-secrets.sh, then
# deploy/import-beta-env.sh). Later env edits happen on the server.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/.." && pwd)"
# shellcheck source=deploy/lib.sh
. "$here/lib.sh"

echo "==> sync $root -> $NMT_HOST:$NMT_DIR"
ssh -o BatchMode=yes "$NMT_HOST" "mkdir -p '$NMT_DIR/backups'"
rsync -az --delete \
  --exclude '.git/' \
  --exclude 'node_modules/' \
  --exclude '.next/' \
  --exclude '.output/' \
  --exclude 'dist/' \
  --exclude '.turbo/' \
  --exclude '.wxt/' \
  --exclude 'coverage/' \
  --exclude '*.tsbuildinfo' \
  --exclude '.DS_Store' \
  --exclude '.env*' \
  --exclude '/backups/' \
  --exclude '/deploy/.env.production' \
  --exclude 'apps/extension/safari/**/build/' \
  --exclude 'apps/extension/safari/**/DerivedData/' \
  --exclude 'apps/extension/safari/**/xcuserdata/' \
  --exclude 'apps/extension/*.zip' \
  --exclude 'apps/extension/.output/' \
  "$root/" "$NMT_HOST:$NMT_DIR/"

if ssh -o BatchMode=yes "$NMT_HOST" "test -f '$NMT_DIR/.env.production'"; then
  echo "==> server .env.production exists (not touched)"
elif [ -f "$here/.env.production" ]; then
  echo "==> first deploy: uploading deploy/.env.production"
  scp -q "$here/.env.production" "$NMT_HOST:$NMT_DIR/.env.production"
  ssh -o BatchMode=yes "$NMT_HOST" "chmod 600 '$NMT_DIR/.env.production'"
else
  echo "!! no .env.production on server and no deploy/.env.production locally." >&2
  echo "   run deploy/generate-secrets.sh, fill it in, re-run." >&2
  exit 1
fi

echo "==> build + up (on server)"
remote "docker image inspect nmt-arena-web:latest >/dev/null 2>&1 && docker image tag nmt-arena-web:latest nmt-arena-web:previous || true"
remote "$NMT_COMPOSE up -d --build --remove-orphans"
# Compose does not notice edits inside a mounted file, so the gateway would keep its old limits.
remote "$NMT_COMPOSE restart gateway"

echo "==> db-init result"
for _ in $(seq 1 60); do
  state=$(remote "docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' nmt-arena-db-init-1" 2>/dev/null || true)
  case "$state" in
    "exited 0") echo "db-init ok"; break ;;
    exited*) echo "!! db-init failed ($state):" >&2; remote "$NMT_COMPOSE logs --tail 50 db-init" >&2; exit 1 ;;
  esac
  sleep 2
done

echo "==> health"
fail=0
check() { # check <name> <url>
  for _ in $(seq 1 30); do
    if remote "curl -fsS -m 5 -o /dev/null '$2'"; then echo "ok   $1"; return 0; fi
    sleep 3
  done
  echo "FAIL $1 ($2)" >&2; fail=1
}
check gateway http://127.0.0.1:8110/health
check auth    http://127.0.0.1:8110/auth/v1/health
check web     http://127.0.0.1:3110/api/health

if remote "$NMT_COMPOSE logs auth 2>&1 | grep -q 'captcha stays off'"; then
  echo "!! captcha is OFF: set TURNSTILE_SECRET_KEY and NEXT_PUBLIC_TURNSTILE_SITE_KEY in .env.production" >&2
fi
remote "$NMT_COMPOSE ps"
remote "docker image prune -f >/dev/null"
if [ "$fail" -ne 0 ]; then
  echo "!! unhealthy. logs: deploy/logs.sh web | rollback: deploy/rollback.sh" >&2
  exit 1
fi
echo "==> deployed: https://nmt-arena.fun  https://api.nmt-arena.fun/health"
echo "    cron jobs: deploy/install-cron.sh (idempotent; re-run when a /api/cron/* route is added)"
