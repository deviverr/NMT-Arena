#!/usr/bin/env bash
# Roll the web container back to the image that ran before the last deploy.
# (DB migrations are NOT rolled back; restore a backup if a migration broke data.)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=deploy/lib.sh
. "$here/lib.sh"
remote "docker image inspect nmt-arena-web:previous >/dev/null"
remote "docker image tag nmt-arena-web:latest nmt-arena-web:broken && docker image tag nmt-arena-web:previous nmt-arena-web:latest"
# Images from before 24 Dec 2026 read groups.invite_code with the user token. The next deploy revokes it.
remote "$NMT_COMPOSE exec -T db psql -U postgres -d postgres -X -q -c 'grant select (invite_code) on public.groups to anon, authenticated'"
remote "$NMT_COMPOSE up -d --no-build --no-deps web"
echo "rolled back web. Re-deploy a fixed commit with deploy/deploy.sh."
