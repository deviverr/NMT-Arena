# НМТ Арена — release checklist

Runbook details: [deploy/README.md](deploy/README.md). Server: `deploy@<SERVER_IP>`,
app dir `/home/deploy/nmt-arena`, compose project `nmt-arena` (`docker-compose.prod.yml`).

## 1. Before the release (on the Mac)

- [ ] `pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm test && pnpm build:web`
- [ ] `docker build -f apps/web/Dockerfile .` succeeds; CI green.
- [ ] `TERMS_VERSION` in `packages/shared` = version shown on `/terms` (currently `2026-09-27`).
      Bumping it makes every user re-accept on `/welcome`.
- [ ] New migrations are forward-only, later timestamps than the last applied one.
- [ ] `deploy/.env.production` exists (`deploy/generate-secrets.sh`, or `--update` to add new keys),
      `deploy/import-beta-env.sh` run once. Never commit it; never paste secrets in chat.
- [ ] Rotate any token that was ever pasted into chat/logs (Telegram bot token especially).

## 2. Production env (server `.env.production`)

| Area | Keys | Notes |
|---|---|---|
| Core secrets | `POSTGRES_PASSWORD`, `JWT_SECRET`, `ANON_KEY`, `SERVICE_ROLE_KEY`, `CRON_SECRET`, `ADMIN_RESET_PASSWORD` | generated |
| Origins | `SITE_URL`, `API_EXTERNAL_URL`, `URI_ALLOW_LIST` | `https://nmt-arena.fun/**,https://www.nmt-arena.fun/**,nmtarena://**` (the last one is the mobile app) |
| Email | `RESEND_API_KEY`, `EMAIL_FROM`, `MAILER_AUTOCONFIRM=false` | GoTrue uses Resend SMTP automatically |
| OAuth | `GOOGLE_*`, `DISCORD_*` | redirect `https://api.nmt-arena.fun/auth/v1/callback` |
| Captcha | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `CAPTCHA_ENABLED` | enforced by default when both keys are set |
| Payments | `LIQPAY_PUBLIC_KEY`, `LIQPAY_PRIVATE_KEY` | checkout 503 until set |
| Ads | `NEXT_PUBLIC_ADS_ENABLED`, `ADS_SSV_SECRET` | rebuild on change |
| Admin | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_IDS` | Mini App URL `https://nmt-arena.fun/admin/telegram` |
| Analytics | `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GOOGLE_ADS_ID`, `NEXT_PUBLIC_POSTHOG_KEY/HOST` | consent-gated; rebuild |
| Support | `NEXT_PUBLIC_SUPPORT_URL`, `NEXT_PUBLIC_KOFI_URL`, `KOFI_VERIFICATION_TOKEN`, `NEXT_PUBLIC_MONOBANK_JAR_URL`, `NEXT_PUBLIC_CRYPTO_*` | |
| Stores | `NEXT_PUBLIC_{CHROME,FIREFOX,EDGE,SAFARI}_STORE_URL` | fill after store approval, rebuild |

`NEXT_PUBLIC_*` are baked into the bundle: changing them needs `deploy/deploy.sh` (rebuild).
Server-only keys: edit on the server, then `docker compose -f docker-compose.prod.yml --env-file .env.production up -d`.

## 3. Deploy

```sh
git status                      # deploy a clean, reviewed tree (deploy.sh rsyncs the working tree)
deploy/backup-now.sh            # safety dump
deploy/deploy.sh                # build on server, db-init migrations, health checks
deploy/install-cron.sh          # idempotent; needed when cron routes change
```
Failure: `deploy/logs.sh web auth db-init`, then `deploy/rollback.sh` (web image only; DB via `deploy/restore.sh`).

## 4. Smoke test (production)

- [ ] `https://nmt-arena.fun/api/health`, `https://api.nmt-arena.fun/health`, `/auth/v1/health` → 200
- [ ] Sign up (email arrives via Resend), confirm, sign in, password reset; Google + Discord login
- [ ] Captcha on: Turnstile shows and login still works (also after a wrong password)
- [ ] `/welcome` consent, `/install`, extension login + a real test on zno.osvita.ua counted
- [ ] `/shop`: LiqPay checkout opens (sandbox or 1 real 49 ₴ backpack), callback credits гривеньки
- [ ] Promo code, rewarded ad (if enabled), duel, season claim, notifications bell
- [ ] Consent banner: GA/PostHog requests only after «Прийняти»
- [ ] `/admin` and `/admin/telegram` (inside Telegram) as admin; non-admin gets 403
- [ ] Legal pages render: `/terms` `/privacy` `/faq` `/fair-play` `/about` `/support`
- [ ] `deploy/cron-call.sh daily` on the server returns `ok` (or wait for 00:05 Kyiv)

## 5. Extension release

```sh
cd apps/extension
pnpm build              # chrome + firefox + safari (.output/)
pnpm lint:firefox       # web-ext lint
pnpm zip                # store zips
pnpm build:safari         # then open safari/NMT Arena in Xcode on a Mac (STORE_SUBMISSION.md, section 4)
```
See `apps/extension/STORE_SUBMISSION.md`. After approval set the store URLs in `.env.production`
and redeploy. If the extension uses `chrome.identity` OAuth, add `https://<ext-id>.chromiumapp.org/**`
to `URI_ALLOW_LIST` and tighten the extension-origin patterns in `docker/gateway/nginx.prod.conf`.

## 6. Destructive: release reset

`/admin` → release reset (needs `ADMIN_RESET_PASSWORD` + typed confirmation). Take
`deploy/backup-now.sh --download` first. Per `/terms`, a reset must never remove items or
гривеньки bought with money.
