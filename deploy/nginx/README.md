# Host nginx for nmt-arena.fun (nekuserver)

Matches the other sites on the server: Let's Encrypt via `certbot --nginx`
(`/etc/letsencrypt/live/<name>/`, `options-ssl-nginx.conf`, `ssl-dhparams.pem`),
Cloudflare-only origin (`$is_cloudflare` from `/etc/nginx/cloudflare-geo.conf`)
and real IP from `CF-Connecting-IP`.

| File | Installed as |
|---|---|
| `nmt-arena-ratelimit.conf` | `/etc/nginx/conf.d/nmt-arena-ratelimit.conf` (http{} zones + upgrade map) |
| `nmt-arena-cloudflare-realip.inc` | `/etc/nginx/snippets/nmt-arena-cloudflare-realip.inc` |
| `nmt-arena-bootstrap.conf` | `sites-available/nmt-arena-bootstrap` (temporary, port 80 only) |
| `nmt-arena.fun.conf` | `sites-available/nmt-arena.fun` -> `127.0.0.1:3110` |
| `api.nmt-arena.fun.conf` | `sites-available/api.nmt-arena.fun` -> `127.0.0.1:8110` |

One certificate (`--cert-name nmt-arena.fun`) covers apex, www and api.

## Install (first time)

DNS records must exist first (see `deploy/README.md`). Code is already on the
server after the first `deploy/deploy.sh`.

```sh
ssh deploy@<SERVER_IP>
cd /home/deploy/nmt-arena
sudo bash deploy/nginx/install.sh bootstrap
sudo certbot certonly --nginx --cert-name nmt-arena.fun \
  -d nmt-arena.fun -d www.nmt-arena.fun -d api.nmt-arena.fun
sudo bash deploy/nginx/install.sh full
```

If the HTTP-01 challenge fails through Cloudflare, temporarily set the three
records to "DNS only" (grey cloud), run certbot, then switch back to proxied.
Renewal is automatic (`certbot.timer`, nginx authenticator, same as the other sites).

## Updating config later

Edit files here, `deploy/deploy.sh` (syncs them), then on the server:
`sudo bash deploy/nginx/install.sh full`
(`install -m644` -> `ln -sfn` -> `nginx -t` -> `systemctl reload nginx`).

## Notes
- `/api/cron/*` returns 404 publicly; cron is called on `127.0.0.1:3110` from the host crontab.
- `/auth/v1/admin*` is 403 publicly; the web server reaches GoTrue admin via `http://gateway:8000`.
- `/api/payments/callback` (LiqPay server-to-server) has no nginx `limit_req`.
- `/admin/telegram*` may be framed by `https://web.telegram.org` / `https://*.telegram.org`
  (Telegram Mini App); every other path is `frame-ancestors 'self'`. Keep in sync with
  `apps/web/next.config.mjs`.
- `form-action` allows `https://www.liqpay.ua` (shop checkout form).
- The web CSP here only sets `frame-ancestors`/`base-uri`/`object-src`/`form-action`;
  a full script/style CSP belongs in the app (nonces).
