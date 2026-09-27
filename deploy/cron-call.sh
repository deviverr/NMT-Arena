#!/usr/bin/env bash
# Called by the host crontab ON THE SERVER (installed by deploy/install-cron.sh):
#   deploy/cron-call.sh <job>   ->  POST http://127.0.0.1:3110/api/cron/<job>
# Reads CRON_SECRET from .env.production at call time (the secret is never written
# into the crontab). Exits non-zero on HTTP errors so cron mail / heartbeats notice.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app_dir="$(cd "$here/.." && pwd)"
job="${1:?usage: cron-call.sh <job>}"
case "$job" in *[!a-z0-9-]*) echo "bad job name: $job" >&2; exit 2 ;; esac

secret=$(grep -E '^CRON_SECRET=' "$app_dir/.env.production" | tail -n1 | cut -d= -f2- | tr -d '"')
[ -n "$secret" ] || { echo "CRON_SECRET missing in $app_dir/.env.production" >&2; exit 1; }

printf '%s %s ' "$(date -Is)" "$job"
# Header via stdin so the secret never appears in the process list.
printf 'Authorization: Bearer %s\n' "$secret" |
  curl -fsS -m 300 -X POST -H @- "http://127.0.0.1:3110/api/cron/$job"
echo
