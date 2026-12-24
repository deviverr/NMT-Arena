# НМТ Арена — mobile app (iOS + Android)

Expo SDK 57 / React Native app with native screens for everything on nmt-arena.fun:
dashboard, **trainer**, leaderboards, shop (in-app purchases), profile, friends, groups
(with the teacher fair-play report), duels, challenges and quests, badges, seasons, stats,
inventory, notifications, and settings (data export, account deletion). Admin stays on the web.
Informational pages (resources, FAQ, legal, support) render from the website in a WebView.

## How training works on a phone

Browsers on phones can't run the extension, so the app has its own trainer: zno.osvita.ua in a
WebView (`src/app/trainer.tsx`) with the tracker injected.

- `@nmt-arena/zno-tracker` (packages/zno-tracker) holds the page parsing, result detection, XHR
  result tap and fair-play signals. The extension uses the same package.
- `scripts/build-tracker.mjs` bundles `src/trainer/inject/*` into `src/trainer/generated/bundles.ts`
  (gitignored; built on install, start, typecheck and test).
- The page script only posts page info, signal counts and the parsed result. `useTrainer`
  (`src/trainer/use-trainer.ts`) does the same as the extension background: `POST /api/attempts/start`,
  then `POST /api/sessions` with the user's bearer token. Time spent outside the app counts like
  leaving the test tab (`src/trainer/signals.ts`). Only `https://zno.osvita.ua` loads in the trainer.
  Other links open in the system browser, so AI sites can't be opened next to the test inside the app.
- Privacy rule is the same as the extension: counts and durations only. No page text, keystrokes or
  clipboard contents are collected.

## Run locally

```sh
pnpm install                                   # repo root; also builds the tracker bundle
docker compose --env-file .env.docker up -d    # local backend (repo root, see root README)
pnpm --filter @nmt-arena/web dev               # site + API on http://localhost:3000

cd apps/mobile
APP_VARIANT=development pnpm ios               # iOS Simulator (needs Xcode + CocoaPods)
APP_VARIANT=development pnpm android           # Android emulator; the emulator reaches the host via:
adb reverse tcp:3000 tcp:3000 && adb reverse tcp:8000 tcp:8000
```

The development variant defaults to `http://localhost:3000` / `http://localhost:8000` and reads the
anon key from `../../.env.docker`. Bundle id `fun.nmtarena.app.dev` lets it sit next to the store app.

UI flows (Maestro) live in `e2e/`: `login.yaml`, `tour.yaml` (every screen), `trainer-finish.yaml`
(finishes a real zno.osvita.ua test). On Android, Maestro's text input and WebView taps don't work on
the Android 16 emulator, so use `e2e/android-login.sh` to sign in; the tour flow works as is. Test the
trainer with a release build (`./gradlew assembleRelease`): debug builds stall the UI thread on the
Metro dev socket when the emulator reaches Metro through 10.0.2.2.

Checks: `pnpm typecheck && pnpm lint && pnpm test` (root) covers the app. The tests run the bundled
tracker against real zno.osvita.ua pages (`apps/extension/src/content/__fixtures__`).

## Configuration

| Variable | Where | Notes |
| --- | --- | --- |
| `APP_VARIANT` | eas.json profiles | `development` / `preview` / `production` |
| `EXPO_PUBLIC_API_URL` | eas.json | `https://nmt-arena.fun` |
| `EXPO_PUBLIC_SUPABASE_URL` | eas.json | `https://api.nmt-arena.fun` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | EAS env (`eas env:create`) | public anon key, **required** |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` | EAS env | RevenueCat Apple public SDK key (`appl_…`) |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | EAS env | RevenueCat Google public SDK key (`goog_…`) |
| `EAS_PROJECT_ID` | EAS env | from `eas init`; push notifications need it |

Server side (`.env.production` on the server): `REVENUECAT_WEBHOOK_SECRET`, `REVENUECAT_SANDBOX_USER_IDS`,
`EXPO_ACCESS_TOKEN` (optional), `APPLE_CLIENT_ID=fun.nmtarena.app`, and **add `nmtarena://**` to
`URI_ALLOW_LIST`** so OAuth can return to the app.

## Build and submit (EAS)

```sh
cd apps/mobile
npx eas-cli@latest login
npx eas-cli@latest init                     # creates the project; put the id in EAS_PROJECT_ID
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon key> --environment production --visibility plaintext
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --profile production --platform ios       # set ascAppId in eas.json first
npx eas-cli@latest submit --profile production --platform android   # needs a Play service-account key
```

`preview` builds an installable APK or an ad-hoc iOS build for testers. `development` builds a dev client.

## In-app purchases (Apple IAP / Google Play Billing via RevenueCat)

Apple and Google require their own billing for digital goods, so the app never shows LiqPay,
Ko-fi, Monobank or crypto links. The app only starts the store purchase. Items are granted
server-side by `POST /api/webhooks/revenuecat`: the webhook checks the Authorization secret,
uses the store transaction id as the idempotency key (`complete_store_purchase()`), and records
the purchase in `purchases` with `provider = app_store | play_store`.

Product ids are derived from the item slug by `storeProductId()` in `@nmt-arena/shared`.
Create these as **consumable** (backpacks) / **non-consumable** (cosmetics) products:

| Item | Product id | Web price |
| --- | --- | --- |
| Малий рюкзак (500 ₴) | `fun.nmtarena.backpack.backpack_small` | 49 грн |
| Середній рюкзак (1200 ₴) | `fun.nmtarena.backpack.backpack_medium` | 99 грн |
| Великий рюкзак (3000 ₴) | `fun.nmtarena.backpack.backpack_large` | 199 грн |
| Шкільний рюкзак (7000 ₴) | `fun.nmtarena.backpack.backpack_school` | 399 грн |
| Cosmetics with `money_price_uah` and no coin price | `fun.nmtarena.cosmetic.<slug>` | — |

Setup:
1. App Store Connect: create the app (`fun.nmtarena.app`), then the in-app purchases, then accept the Paid Apps agreement.
2. Play Console: create the app (`fun.nmtarena.app`), upload one build (e.g. internal testing), then create the in-app products.
3. RevenueCat: create a project and connect both apps (App Store Connect API key; Play service-account JSON).
   Import the products. Copy the public SDK keys into the EAS env.
4. RevenueCat → Integrations → Webhooks: URL `https://nmt-arena.fun/api/webhooks/revenuecat`,
   Authorization header `Bearer <REVENUECAT_WEBHOOK_SECRET>`.
5. Test with sandbox / license-tester accounts. Sandbox purchases are granted only
   to the user ids in `REVENUECAT_SANDBOX_USER_IDS`: add the App Review demo account before submitting.

Without SDK keys (local builds) the shop shows prices as «Скоро», and coin (гривеньки) purchases
still work.

## Sign-in

- Email/password with Cloudflare Turnstile: the widget runs on the site's `/mobile/captcha` page
  inside a small WebView, and the token goes to GoTrue.
- Google and Discord: GoTrue OAuth in an in-app auth browser with PKCE, returning to `nmtarena://auth-callback`.
- **Sign in with Apple** is required on iOS because the app offers other social logins. The app uses
  the native id_token flow. In the Apple Developer portal, enable "Sign in with Apple" for
  `fun.nmtarena.app`. On the server, set `APPLE_CLIENT_ID=fun.nmtarena.app`; GoTrue then enables the
  provider automatically.
- Password recovery opens the website's `/forgot-password` (the reset link finishes on `/reset`).

## Push notifications

`notify()` on the server stores the notification and pushes it through Expo to every device
registered in `push_tokens` (`POST/DELETE /api/push`). The streak-reminder cron also pushes.
Setup: `eas init`, then `eas credentials` (APNs key for iOS; FCM v1 service account for Android).
Tapping a notification opens the matching screen (`src/lib/links.ts`).

## Store listing notes

- **Account deletion**: Налаштування → Видалити акаунт (both stores require it).
- **Privacy (App Store nutrition label / Play Data safety)**: collected: email, user id, username
  and optional profile fields, gameplay data (test scores, timings, integrity counters), purchase
  history, device push token. None of it is used for tracking or sold. No advertising SDKs. Data is
  linked to the account and can be exported or deleted in the app.
- **Age**: the audience includes minors. Consent + parental consent follows the site rules (`/welcome`).
  Choose age rating 12+ / Teen.
- **Review notes**: provide a demo account. Explain that the trainer loads the public zno.osvita.ua
  practice tests and that XP is awarded after a test is finished.
- Screenshots: `store-assets/screenshots/`.
