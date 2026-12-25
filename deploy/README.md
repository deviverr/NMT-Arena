# NMT Arena production runbook

```
Cloudflare (proxied, Full strict)
  └─ host nginx :443 (LE cert, Cloudflare-only)       deploy/nginx/
       ├─ nmt-arena.fun      -> 127.0.0.1:3110  web (Next.js standalone)
       └─ api.nmt-arena.fun  -> 127.0.0.1:8110  gateway (nginx) -> auth (GoTrue) /auth/v1
                                                                -> rest (PostgREST) /rest/v1
docker compose project "nmt-arena" (docker-compose.prod.yml):
  db (postgres 15, not published) · db-init (migrations, one-shot) · backup (daily dumps)
  tools profile: meta + studio on 127.0.0.1:54323 (SSH tunnel only)
```

Server: `deploy@<SERVER_IP>`, app dir `/home/deploy/nmt-arena`,
env file `/home/deploy/nmt-arena/.env.production` (chmod 600, never in git).
Server timezone is Europe/Berlin (Kyiv = Berlin + 1h all year).

## Scripts (run from the Mac, repo root)

| Script | What |
|---|---|
| `deploy/generate-secrets.sh` | creates `deploy/.env.production` with fresh secrets incl. `ADMIN_RESET_PASSWORD` (never overwrites) |
| `deploy/generate-secrets.sh --update` | adds keys that are new in `.env.production.example`, fills empty `CRON_SECRET`/`ADMIN_RESET_PASSWORD`/`PG_META_CRYPTO_KEY`; never changes set values |
| `deploy/import-beta-env.sh` | copies Google/Discord OAuth, GA id, Telegram bot/admin ids and the prod Turnstile keys from `~/Documents/NMT-Arena-Site/.env.docker` into empty keys only (prints key names only) |
| `deploy/install-cron.sh` | installs/updates the host crontab block (idempotent; `--print`, `--remove`, `--local`) |
| `deploy/cron-call.sh <job>` | (server) POSTs `/api/cron/<job>` on 127.0.0.1:3110 with `CRON_SECRET` read from `.env.production` |
| `deploy/deploy.sh` | rsync repo -> server, `up -d --build`, check db-init + health |
| `deploy/rollback.sh` | web back to the image from before the last deploy |
| `deploy/logs.sh [svc...]` | follow container logs (`NGINX=1` for host nginx logs) |
| `deploy/backup-now.sh [--download]` | immediate DB dump (optionally copy to `~/nmt-arena-backups`) |
| `deploy/restore.sh [file]` | list backups / restore one (asks for confirmation) |
| `deploy/studio-tunnel.sh` | start Studio and tunnel it to http://localhost:54323 (`STOP=1` to stop) |

Override target with `NMT_HOST=user@host NMT_DIR=/path`.

## 1. First-time setup

### 1.1 Secrets
```sh
deploy/generate-secrets.sh           # -> deploy/.env.production (gitignored); existing file: --update
deploy/import-beta-env.sh            # OAuth, GA, Telegram, Turnstile from the beta's .env.docker
$EDITOR deploy/.env.production       # RESEND_API_KEY, LIQPAY_*, POSTHOG, KOFI token, store/donation URLs
```
Beta-specific keys (all in `.env.production.example`): `ADMIN_RESET_PASSWORD`,
`TELEGRAM_BOT_TOKEN` / `TELEGRAM_ADMIN_IDS` (Mini App admin at `/admin/telegram`),
`LIQPAY_PUBLIC_KEY` / `LIQPAY_PRIVATE_KEY`, `ADS_SSV_SECRET`, `NEXT_PUBLIC_ADS_ENABLED`,
`RESEND_API_KEY` / `EMAIL_FROM`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GOOGLE_ADS_ID`,
`NEXT_PUBLIC_POSTHOG_KEY` / `_HOST`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` /
`CAPTCHA_ENABLED`, `NEXT_PUBLIC_SUPPORT_URL`. Every `NEXT_PUBLIC_*` is a Docker build arg
**and** runtime env (one YAML anchor `x-public-env` in the compose file).
Every variable is documented in `.env.production.example`. `ANON_KEY` /
`SERVICE_ROLE_KEY` are HS256 JWTs signed with `JWT_SECRET` (10-year expiry);
rotating `JWT_SECRET` means regenerating both keys, rebuilding web and
re-releasing the extension (it embeds `ANON_KEY`).

Keep an offline copy of `.env.production` (password manager). Losing
`POSTGRES_PASSWORD` is recoverable; losing `JWT_SECRET` logs everyone out.

### 1.2 Cloudflare DNS + settings
DNS (all **Proxied**, orange cloud):

| Type | Name | Content |
|---|---|---|
| A | `nmt-arena.fun` | `<SERVER_IP>` |
| A | `www` | `<SERVER_IP>` |
| A | `api` | `<SERVER_IP>` |

- SSL/TLS mode: **Full (strict)** (origin has a Let's Encrypt cert). Always Use HTTPS: on. Min TLS 1.2.
- Caching rules:
  - Bypass cache: hostname `api.nmt-arena.fun` (everything), and `nmt-arena.fun` paths starting `/api/` or `/auth/`.
  - Cache everything, edge TTL 1 year: `nmt-arena.fun` path starts with `/_next/static/` (content-hashed).
  - Leave HTML at default (Next.js sends its own `Cache-Control`).
- Security / WAF suggestions (free plan):
  - Rate limiting rule: `api.nmt-arena.fun` + URI path starts with `/auth/v1/` -> 200 req / 1 min per IP -> Block 1 min. The gateway already has the tight per-IP limits; a stricter rule here blocks a whole class behind one school address.
  - Rate limiting rule: `nmt-arena.fun` + path `/api/` -> 300 req / 1 min per IP -> Block (429), **not** a challenge: the extension and the app cannot solve one and would lose finished tests.
  - Custom rule: block `api.nmt-arena.fun` path starting `/auth/v1/admin` (defence in depth; origin also 403s).
  - Bot Fight Mode: **off** for `api.` if it ever challenges the extension (extensions cannot solve challenges). Prefer a custom rule "skip" for `api.nmt-arena.fun`.
  - Do not enable "Email Obfuscation"/"Rocket Loader" (break Next.js hydration).
- Ko-fi webhook calls `https://nmt-arena.fun/api/...`: make sure no challenge rule matches that path.

`wrangler` on the dev Mac is **not logged in**, so DNS must be created in the dashboard
(or `wrangler login` / an API token with `Zone.DNS:Edit` for `nmt-arena.fun`).

### 1.3 Email (Resend)
1. resend.com -> Domains -> add `nmt-arena.fun` -> add the shown DKIM/SPF/MX records in Cloudflare (DNS only).
2. API key with "Sending access" -> `RESEND_API_KEY` in `.env.production`; `EMAIL_FROM="НМТ Арена <noreply@nmt-arena.fun>"`.
3. That one key is used twice: the web app sends reminder emails through the Resend API, and
   GoTrue sends auth emails through Resend SMTP (`smtp.resend.com:465`, user `resend`, pass = the key),
   configured automatically by the auth entrypoint when `SMTP_PASS` is empty. Explicit `SMTP_*` still win.
4. Set `MAILER_AUTOCONFIRM=false`, then `docker compose ... up -d auth web`.

No email yet? Keep `MAILER_AUTOCONFIRM=true` (sign-ups are confirmed without email;
password recovery emails will not work). `docker compose ... logs auth` warns "no SMTP configured".
Email subjects are Ukrainian (see `GOTRUE_MAILER_SUBJECTS_*` in the compose file).

### 1.4 OAuth apps
Redirect / callback URI for both: **`https://api.nmt-arena.fun/auth/v1/callback`**

Google (console.cloud.google.com):
1. New project "NMT Arena" -> APIs & Services -> OAuth consent screen: External, app name, support email,
   authorized domain `nmt-arena.fun`, scopes `openid email profile`, publish the app.
2. Credentials -> Create credentials -> OAuth client ID -> Web application.
   Authorized JavaScript origins: `https://nmt-arena.fun`.
   Authorized redirect URIs: `https://api.nmt-arena.fun/auth/v1/callback`.
3. `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` in `.env.production`.

Discord (discord.com/developers/applications):
1. New Application "NMT Arena" -> OAuth2.
2. Redirects -> add `https://api.nmt-arena.fun/auth/v1/callback`.
3. Copy Client ID, Reset Secret -> `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`.

A provider turns on automatically when its client id is non-empty. Apply changes with
`deploy/deploy.sh` (or on the server `docker compose ... up -d auth`).
If the extension signs in with `chrome.identity.launchWebAuthFlow`, add
`https://<extension-id>.chromiumapp.org/**` to `URI_ALLOW_LIST`.

### 1.4a Captcha (Cloudflare Turnstile)
The login page sends `captchaToken` on sign-up, sign-in and password recovery when
`NEXT_PUBLIC_TURNSTILE_SITE_KEY` is baked in. GoTrue verifies it when
`CAPTCHA_ENABLED` is true (the default) **and** `TURNSTILE_SECRET_KEY` and the site key are set
(otherwise it logs a warning and stays off). The widget is reset after every attempt, so retries
work. Turnstile widget hostnames: `nmt-arena.fun`, `www.nmt-arena.fun`. Test login in a private window after deploy.
Off switch: `CAPTCHA_ENABLED=false` + `up -d auth` (no rebuild needed).

### 1.4b Payments (LiqPay), ads, Telegram admin
- LiqPay: merchant keys -> `LIQPAY_PUBLIC_KEY` / `LIQPAY_PRIVATE_KEY`. The server callback is
  `https://nmt-arena.fun/api/payments/callback` (signature-verified, not rate-limited by host nginx).
  In Cloudflare make sure no WAF/Bot Fight/challenge rule matches `/api/payments/callback` or
  `/api/webhooks/kofi` (server-to-server calls cannot solve challenges). CSP `form-action` allows
  `https://www.liqpay.ua` (the shop POSTs a signed form there).
- Rewarded ads: `NEXT_PUBLIC_ADS_ENABLED=true` (+ `ADS_SSV_SECRET` from the provider) and rebuild.
- Telegram Mini App admin: BotFather -> bot -> Menu button / Web App URL `https://nmt-arena.fun/admin/telegram`;
  `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_IDS` (comma-separated numeric ids). Only `/admin/telegram*` may be
  framed by `https://web.telegram.org` / `https://*.telegram.org` (next.config.mjs + host nginx).
- Release reset (`/admin`, `/admin/telegram`) needs `ADMIN_RESET_PASSWORD`.

### 1.5 First deploy
```sh
deploy/deploy.sh      # uploads deploy/.env.production on first run only
```
After the first run edit the env **on the server** (`ssh ... nano /home/deploy/nmt-arena/.env.production`);
deploy.sh never overwrites it.

### 1.6 Host nginx + TLS
See `deploy/nginx/README.md` (bootstrap -> `certbot certonly --nginx` -> full). Requires sudo, done once.

### 1.7 Cron + uptime
Server timezone is Europe/Berlin; Kyiv = Berlin + 1h all year (same EU DST rules).
```sh
deploy/install-cron.sh --print    # preview
deploy/install-cron.sh            # install/update the block in deploy's crontab (idempotent, no sudo)
```
| Job | Server time (Berlin) | Kyiv | What |
|---|---|---|---|
| `POST /api/cron/daily` | `5 23 * * *` | 00:05 | daily challenges (today+tomorrow), supporter streak freezes, retention cleanup |
| `POST /api/cron/reminders` | `0 17 * * *` | 18:00 | "streak at risk" emails via Resend (no-op without `RESEND_API_KEY`) |

Each line runs `deploy/cron-call.sh <job>`, which reads `CRON_SECRET` from `.env.production`
at call time (the secret is not in the crontab) and calls `http://127.0.0.1:3110` (host nginx
returns 404 for `/api/cron/*` publicly). Log: `~/nmt-arena-cron.log`. Only routes that exist in
the synced code are installed; re-run after adding a cron route.
Optional heartbeat: add `&& curl -fsS -m 10 https://hc-ping.com/<uuid>` to a line (healthchecks.io).

Uptime (free): UptimeRobot or healthchecks.io HTTP checks every 5 min on
- `https://nmt-arena.fun/api/health`
- `https://api.nmt-arena.fun/health` and `https://api.nmt-arena.fun/auth/v1/health`

### 1.8 First admin
Sign up on the site, then:
```sh
ssh deploy@<SERVER_IP>
cd nmt-arena && docker compose -f docker-compose.prod.yml --env-file .env.production \
  exec db psql -U postgres -c "update public.profiles set is_admin = true where username = 'YOUR_USERNAME';"
```

## 2. Routine deploy
```sh
git pull && deploy/deploy.sh
```
- Migrations in `supabase/migrations/` are applied once each by `db-init` (tracked in
  `public.schema_migrations`). Migrations must be forward-only; name new ones with a later timestamp.
- `NEXT_PUBLIC_*` values are baked in at build time; changing them requires a deploy (rebuild).
- Server-only env (`KOFI_VERIFICATION_TOKEN`, `RESEND_API_KEY`, `LIQPAY_*`, `TELEGRAM_*`, `CAPTCHA_ENABLED`, OAuth): edit on server, then
  `docker compose -f docker-compose.prod.yml --env-file .env.production up -d` (recreates changed services).

## 3. Rollback
```sh
deploy/rollback.sh
```
Swaps web to `nmt-arena-web:previous`. DB migrations are not reverted: if a migration
damaged data, restore a backup (below) and deploy the previous commit
(`git checkout <sha> && deploy/deploy.sh`).

Web images from before PR 5 (25 Dec 2026) show everybody "not found" on `/profile/<name>`: they ask for
columns that are closed now. The image of fddd9c7 (PR 5) is fine, profiles there just show no school or city.
Do not change the grants, deploy a fixed web instead.

## 4. Backups / restore
- `backup` service: daily 03:30 Kyiv, gzip `pg_dump --clean --if-exists` of the whole DB
  (auth + public) into `/home/deploy/nmt-arena/backups/{daily,weekly,monthly,last}`.
  Retention: 14 daily, 8 weekly, 6 monthly.
- Offsite: periodically `deploy/backup-now.sh --download`, or `rsync -a deploy@<SERVER_IP>:nmt-arena/backups/ ~/nmt-arena-backups/`.
- Restore: `deploy/restore.sh` (lists), then `deploy/restore.sh backups/daily/postgres-YYYYMMDD.sql.gz`
  (or a local file path). It takes a safety backup, stops web/auth/rest, restores, starts everything.
  Type `restore production` to confirm. Tested: restore of a fresh dump runs with no errors.

## 5. Monitoring & logs
```sh
deploy/logs.sh                 # all containers
deploy/logs.sh web auth        # selected
NGINX=1 deploy/logs.sh         # host nginx (/var/log/nginx/nmt-arena*.log)
ssh deploy@<SERVER_IP> 'cd nmt-arena && docker compose -f docker-compose.prod.yml --env-file .env.production ps'
ssh deploy@<SERVER_IP> 'docker stats --no-stream'
```
Container logs are json-file, 10 MB x 5 per container. Resource limits: db 2 GB,
web 1 GB, others <= 512 MB.

Studio: `deploy/studio-tunnel.sh` -> http://localhost:54323, `STOP=1 deploy/studio-tunnel.sh` afterwards.
Postgres shell: `docker compose ... exec db psql -U postgres`.

## 6. Upgrading images
All images are pinned in `docker-compose.prod.yml`:
postgres `15.19`, GoTrue `v2.197.0`, PostgREST `v12.2.12`, nginx `1.27-alpine`,
postgres-backup-local `15-alpine-d257e5d`, postgres-meta `v0.99.0`, studio `2026.09.21-sha-512201d`.
1. Bump one tag at a time; read its changelog (GoTrue runs its own migrations on start).
2. Test locally: `docker compose -p nmtprodtest -f docker-compose.prod.yml --env-file <test env> up -d`.
3. `deploy/backup-now.sh`, then `deploy/deploy.sh`.
Postgres minor bumps (15.x) are drop-in; a major version (16+) needs dump/restore.
