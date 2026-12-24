#!/usr/bin/env bash
# Install / update the NMT Arena jobs in the deploy user crontab (no sudo).
# Idempotent: replaces the block between the markers, leaves other entries alone.
#   deploy/install-cron.sh            # from the Mac: installs on $NMT_HOST via ssh
#   deploy/install-cron.sh --local    # ON THE SERVER: installs into this user's crontab
#   deploy/install-cron.sh --print    # just print the block
#   deploy/install-cron.sh --remove   # remove the block (remote; add --local on server)
#
# Server timezone is Europe/Berlin; Kyiv is always Berlin + 1h (same EU DST rules),
# so times below are Kyiv time minus one hour.
# Only jobs whose route exists (apps/web/app/api/cron/<job>/route.ts) are installed.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/.." && pwd)"
# shellcheck source=deploy/lib.sh
. "$here/lib.sh"

BEGIN="# >>> nmt-arena cron >>>"
END="# <<< nmt-arena cron <<<"
# shellcheck disable=SC2016
LOG='$HOME/nmt-arena-cron.log'  # literal: expanded by cron on the server

# job | Berlin-time schedule | Kyiv time | purpose
JOBS=(
  "daily|5 23 * * *|00:05|daily: challenges for today+tomorrow, supporter streak freezes, data retention"
  "reminders|0 17 * * *|18:00|streak-at-risk reminder emails (Resend)"
)

block() {
  echo "$BEGIN"
  echo "# managed by deploy/install-cron.sh - do not edit inside this block"
  for j in "${JOBS[@]}"; do
    IFS='|' read -r name sched kyiv what <<<"$j"
    if [ -f "$root/apps/web/app/api/cron/$name/route.ts" ]; then
      echo "# $what ($kyiv Kyiv)"
      echo "$sched $NMT_DIR/deploy/cron-call.sh $name >> $LOG 2>&1"
    else
      echo "# (skipped: no /api/cron/$name route in this build)" >&2
    fi
  done
  echo "$END"
}

strip_block() { awk -v b="$BEGIN" -v e="$END" '$0==b{skip=1;next} $0==e{skip=0;next} !skip'; }

mode=remote action=install
for arg in "$@"; do
  case "$arg" in
    --local) mode=local ;;
    --print) action=print ;;
    --remove) action=remove ;;
    *) echo "unknown arg: $arg" >&2; exit 2 ;;
  esac
done

new_block=$(block)
if [ "$action" = print ]; then printf '%s\n' "$new_block"; exit 0; fi

apply() { # apply <current crontab on stdin> -> new crontab on stdout
  strip_block
  if [ "$action" = install ]; then printf '%s\n' "$new_block"; fi
}

if [ "$mode" = local ]; then
  chmod +x "$here/cron-call.sh"
  { crontab -l 2>/dev/null || true; } | apply | crontab -
  crontab -l
else
  current=$(ssh -o BatchMode=yes "$NMT_HOST" 'crontab -l 2>/dev/null || true')
  printf '%s\n' "$current" | apply | ssh -o BatchMode=yes "$NMT_HOST" "chmod +x '$NMT_DIR/deploy/cron-call.sh' && crontab -"
  ssh -o BatchMode=yes "$NMT_HOST" 'crontab -l'
fi
echo "cron $action: done (log: $LOG)"
