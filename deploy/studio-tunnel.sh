#!/usr/bin/env bash
# Open Supabase Studio over an SSH tunnel (Studio is never exposed publicly).
#   deploy/studio-tunnel.sh      -> http://localhost:54323  (Ctrl-C closes tunnel)
# Starts meta+studio (tools profile) on the server if needed; stop them after with
#   STOP=1 deploy/studio-tunnel.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=deploy/lib.sh
. "$here/lib.sh"
if [ "${STOP:-}" = "1" ]; then
  remote "$NMT_COMPOSE --profile tools stop meta studio"
  exit 0
fi
remote "$NMT_COMPOSE --profile tools up -d meta studio"
echo "Studio: http://localhost:54323  (Ctrl-C to close)"
ssh -N -L 54323:127.0.0.1:54323 "$NMT_HOST"
