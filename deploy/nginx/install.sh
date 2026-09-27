#!/usr/bin/env bash
# Install NMT Arena host-nginx config on nekuserver. Run ON THE SERVER with sudo,
# from /home/deploy/nmt-arena:
#   sudo bash deploy/nginx/install.sh bootstrap   # step 1: HTTP-only, for certbot
#   sudo certbot certonly --nginx --cert-name nmt-arena.fun \
#        -d nmt-arena.fun -d www.nmt-arena.fun -d api.nmt-arena.fun
#   sudo bash deploy/nginx/install.sh full        # step 2: TLS sites (and later updates)
set -euo pipefail
src="$(cd "$(dirname "$0")" && pwd)"
avail=/etc/nginx/sites-available
enabled=/etc/nginx/sites-enabled

[ "$(id -u)" -eq 0 ] || { echo "run with sudo" >&2; exit 1; }

install -m644 "$src/nmt-arena-ratelimit.conf" /etc/nginx/conf.d/nmt-arena-ratelimit.conf
install -d -m755 /etc/nginx/snippets
install -m644 "$src/nmt-arena-cloudflare-realip.inc" /etc/nginx/snippets/nmt-arena-cloudflare-realip.inc

case "${1:-}" in
  bootstrap)
    install -m644 "$src/nmt-arena-bootstrap.conf" "$avail/nmt-arena-bootstrap"
    ln -sfn "$avail/nmt-arena-bootstrap" "$enabled/nmt-arena-bootstrap"
    ;;
  full)
    test -f /etc/letsencrypt/live/nmt-arena.fun/fullchain.pem \
      || { echo "no cert yet: run bootstrap + certbot first" >&2; exit 1; }
    rm -f "$enabled/nmt-arena-bootstrap" "$avail/nmt-arena-bootstrap"
    install -m644 "$src/nmt-arena.fun.conf" "$avail/nmt-arena.fun"
    install -m644 "$src/api.nmt-arena.fun.conf" "$avail/api.nmt-arena.fun"
    ln -sfn "$avail/nmt-arena.fun" "$enabled/nmt-arena.fun"
    ln -sfn "$avail/api.nmt-arena.fun" "$enabled/api.nmt-arena.fun"
    ;;
  *)
    echo "usage: $0 bootstrap|full" >&2; exit 2 ;;
esac

nginx -t
systemctl reload nginx
echo "APPLIED: nmt-arena nginx ($1)"
