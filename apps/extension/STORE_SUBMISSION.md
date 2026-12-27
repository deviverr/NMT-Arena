# NMT Arena extension — store submission guide (v1.2.0)

v1.1.0 = the beta (Chrome-only, v1.0) UX — popup tabs, гривеньки, inventory, theme, badges, HUD, «Бета» badge —
rebuilt on the cross-browser WXT codebase with server-issued attempts and fair-play signals.
This file supersedes the beta's `STORE_LISTING.md` (merged below).

Targets: Chrome Web Store (also usable for Microsoft Edge Add-ons), Firefox AMO, Safari (macOS + iOS, App Store).

## 0. Build release artifacts

```sh
pnpm install
cd apps/extension
export VITE_SUPABASE_ANON_KEY="<production public anon key>"   # required; build fails without it
# optional: VITE_API_URL (https://nmt-arena.fun), VITE_SUPABASE_URL (https://api.nmt-arena.fun)
# WXT_* aliases (WXT_SUPABASE_ANON_KEY, ...) are accepted too
pnpm typecheck && pnpm test
pnpm zip             # → release/nmt-arena-<v>-{chrome,firefox,safari,sources}.zip
pnpm lint:firefox    # web-ext lint, must report 0 errors
```

Bump `version` in `apps/extension/package.json` for every store upload (and `MARKETING_VERSION` /
`CURRENT_PROJECT_VERSION` in the Xcode project for Safari).

Production builds contain no `localhost` (the build aborts if it leaks), no remote code, no `eval`.

---

## 1. Listing text

### Name
NMT Arena

### Short description (≤132 chars)
- UA (manifest `description`, same as the beta listing): Готуйся до НМТ як в грі: XP, стріки, бейджі та лідерборд — прямо під час тестів на zno.osvita.ua.
- EN: Earn XP, streaks and leaderboard spots for NMT practice tests on zno.osvita.ua. Fair-play friendly.

### Long description — UA (beta listing text, updated for v1.1)
```
Твоя підготовка до НМТ тепер виглядає як гра.
XP, ранги, стріки та лідерборд з класом — прямо на zno.osvita.ua.

Проходиш тести як завжди — розширення автоматично фіксує результат і перетворює його на XP, ранг і стрік. Змагайся з однокласниками, групою або з усією Україною. Без зайвих зусиль — просто вчись і дивись, як зростає рейтинг.

━━━━━━━━━━━━━━━━━━━━━━

🎮 ЯК ЦЕ ПРАЦЮЄ

1. Встанови розширення та увійди на nmt-arena.fun (Google, Discord або пошта)
2. Відкрий пробний тест на zno.osvita.ua
3. Проходь як завжди — таймер і панель НМТ Арени з'являться самі
4. Після «Завершити тест» побачиш скільки XP і гривеньок заробив

━━━━━━━━━━━━━━━━━━━━━━

🏆 ЩО ОТРИМУЄШ

XP та ранги — від Школяра до «200 з Усього». Кожен тест наближає до наступного рівня.
Стрік — серія днів із тестами. Чим довше — тим більше бонусного XP.
Бейджі — за ідеальні результати, нічні сесії, рекорди швидкості та рідкісні подвиги.
Лідерборд — загальний, по предметах і серед твоєї групи.
Гривеньки ₴ — ігрова валюта за тести. Витрачай на косметику профілю: кольори ніку, рамки аватара, значки. На результати не впливають — ніякого pay-to-win.

━━━━━━━━━━━━━━━━━━━━━━

👥 ГРАЙ З КЛАСОМ

Створи групу на nmt-arena.fun і запроси однокласників або репетиторів. Груповий лідерборд покаже, хто з вас готується найактивніше.

📋 ЩОДЕННІ ВИКЛИКИ

Кожен день — нове завдання: предмет, мінімальний бал, бонусний XP. Забери до опівночі.

━━━━━━━━━━━━━━━━━━━━━━

🛡 ЧЕСНА ГРА

Сервер сам фіксує початок і кінець спроби та перевіряє правдоподібність кожного результату. Панель на сторінці тесту показує індикатор «Чесна гра». Режим чесної гри (за бажанням): розширення бачить лише, чи відкриті вкладки ШІ-сервісів під час тесту, і не читає їх вміст.

🔒 ЩО МИ НЕ РОБИМО

Розширення не підказує відповіді, не змінює тест і не передає вміст питань. Воно зчитує лише фінальний рахунок після того, як ти сам завершив тест. Ми не читаємо інші сайти, не збираємо історію переглядів і не продаємо дані.

━━━━━━━━━━━━━━━━━━━━━━

Повністю безкоштовне. XP і ранги не купуються.
Сайт: nmt-arena.fun
Політика конфіденційності: https://nmt-arena.fun/privacy-policy
НМТ Арена не пов’язана з УЦОЯО чи zno.osvita.ua.
```

### Long description — EN
NMT Arena turns preparation for Ukraine's national multi-subject test (NMT) into a game. Take the free practice tests on zno.osvita.ua as usual — the extension records your result on your nmt-arena.fun profile.

• XP for every completed test, streaks, badges and ranks
• Leaderboards overall and by subject
• On-page panel: timer and fair-play indicator
• Optional fair-play mode: the extension only checks whether AI-service tabs are open during a test and never reads their content

How it works: sign in at nmt-arena.fun, open a test on zno.osvita.ua and press "Завершити тест". The extension reads the number of correct answers from the result page and sends it to NMT Arena.

We don't read other websites, don't collect browsing history and don't sell data. Privacy policy: https://nmt-arena.fun/privacy-policy

NMT Arena is not affiliated with UCEQA or zno.osvita.ua.

### Category / language / contacts
Chrome: Education · AMO: Education / Other · Language: Ukrainian (primary), English.
Website: https://nmt-arena.fun · Privacy policy: https://nmt-arena.fun/privacy-policy · Support email: support@nmt-arena.fun

---

## 2. Chrome Web Store — Privacy practices tab

**Single purpose:** Record the user's results of practice tests on zno.osvita.ua in their NMT Arena profile (XP, streaks, leaderboard), with fair-play signals for the test session.

**Permission justifications**
| Permission | Justification |
|---|---|
| `storage` | Stores the user's NMT Arena sign-in tokens, cached profile (XP, rank), the last session result and results not sent yet (kept up to 6 hours) locally. |
| `tabs` (optional, off by default) | Only in user-enabled "fair-play mode": during an active test the background checks the URLs of open/active tabs against a fixed list of AI-service hostnames (e.g. chatgpt.com) to count switches to AI tabs. Page content is never read; only the matching service id (e.g. "chatgpt") and durations are sent. |
| Host `https://zno.osvita.ua/*` | Content scripts: show the in-page panel (timer, XP, гривеньки, fair-play indicator), detect test start/finish, read the score from the result, count focus/paste events. A tiny MAIN-world script (`content-scripts/zno-xhr.js`) observes only the site's own "finish test" POST to `/users/znotest/` and hands the response to the isolated content script, which parses it with the same strict parser as the page DOM. No question content leaves the browser. |
| Host `https://nmt-arena.fun/*` | Content script on our own site exchanges the site's login session for extension tokens (same-origin request) and the background calls our API. |
| Host `https://api.nmt-arena.fun/*` | Refreshing the sign-in token (Supabase Auth endpoint). |

**Remote code:** No, I am not using remote code. All JS is bundled in the package.

Changes vs the beta (v1.0) listing: `activeTab`, `externally_connectable` and all `localhost` entries were removed (production builds abort if `localhost` appears in the manifest); the site ↔ extension auth bridge is a content script on nmt-arena.fun that makes a same-origin request; `tabs` is optional (fair-play mode only).

**Data usage disclosures** (check these):
- Authentication information — sign-in tokens for nmt-arena.fun.
- Web history — URL/title of the zno.osvita.ua test being taken; in fair-play mode, ids of AI services open during the test.
- User activity — counts/durations of leaving the test tab, paste/copy counts (no content), answer click timings.
- Website content — test score (correct/total) from the zno.osvita.ua result page.

Certify: not sold to third parties; not used for unrelated purposes; not used for creditworthiness/lending.

**Privacy policy URL:** https://nmt-arena.fun/privacy-policy

**Test instructions tab (paste):**
```
No account is needed to see the panel: open https://zno.osvita.ua/mathematics/846/ and it appears in the top right corner.
To see a result being saved:
1. Create a free account at https://nmt-arena.fun/login (e-mail, Google or Discord) and accept the rules. The extension connects by itself.
2. Open https://zno.osvita.ua/mathematics/846/, answer any questions and press "Завершити тест" on the last one.
3. The panel shows the XP received; the same result appears in the extension popup and in the profile on nmt-arena.fun.
A test finished within a couple of minutes may get less XP or none: this is the fair-play check, not an error.
The optional "tabs" permission is requested only by the "Режим чесної гри" switch in the popup or on the welcome page.
```

## 3. Firefox AMO

- Upload `release/nmt-arena-<v>-firefox.zip`; add-on id `extension@nmt-arena.fun` (fixed in the manifest).
- Source code: upload `release/nmt-arena-<v>-sources.zip` (contains `SOURCE_README.md` with exact build steps; code is minified by Vite).
- Manifest declares `data_collection_permissions.required = ["authenticationInfo", "websiteActivity", "websiteContent"]` (Firefox built-in consent). `strict_min_version` is `140.0` (also covers `world: "MAIN"`, Firefox 128+). `web-ext lint`: 0 errors; 1 warning that Firefox for Android needs 142 for this key.
- Firefox MV3 shows host permissions at install; if a user revokes them, the onboarding page shows a "Дозволити доступ" button (`permissions.request`).
- Reviewer notes (paste): "Test on https://zno.osvita.ua/mathematics/846/ — answer any questions, press 'Завершити тест'. A test account can be created at https://nmt-arena.fun/login. The `tabs` permission is optional and requested only from the popup/onboarding toggle (fair-play mode); it's used only to match tab URLs against AI hostnames listed in packages/shared/src/integrity.ts."
- Other `web-ext lint` warnings: 2× `UNSAFE_VAR_ASSIGNMENT` from React DOM internals in the popup/onboarding chunk (not our code). Our code uses no `innerHTML` (the XHR result is parsed with `DOMParser` into an inert document).

## 4. Safari (macOS + iOS)

The Xcode project lives in `apps/extension/safari/NMT Arena/` (generated by `safari-web-extension-converter`, bundle id `fun.nmtarena.extension`, extension `fun.nmtarena.extension.Extension`). It **references** `apps/extension/.output/safari-mv3/` — run `pnpm build:safari` before opening/building Xcode.

Verify compile without signing:
```sh
pnpm build:safari
cd "safari/NMT Arena"
xcodebuild -project "NMT Arena.xcodeproj" -scheme "NMT Arena (macOS)" -configuration Debug CODE_SIGNING_ALLOWED=NO build
xcodebuild -project "NMT Arena.xcodeproj" -scheme "NMT Arena (iOS)" -sdk iphonesimulator -configuration Debug CODE_SIGNING_ALLOWED=NO build
```

Regenerating the project (e.g. after adding manifest keys): `xcrun safari-web-extension-converter .output/safari-mv3 --project-location safari --app-name "NMT Arena" --bundle-identifier fun.nmtarena.extension --swift --no-open --force`, then re-apply the Ukrainian `Shared (App)/Resources/Base.lproj/Main.html`, `Script.js` strings and the app icons (`store-assets/icons/app-icon-1024.png`, opaque, no alpha).

Signing & App Store:
1. Apple Developer Program membership; in Xcode → each of the 4 targets → Signing & Capabilities → select Team, keep "Automatically manage signing".
2. Register App IDs `fun.nmtarena.extension` and `fun.nmtarena.extension.Extension` (Xcode does this automatically). One App Store Connect record can ship both platforms (universal purchase) — create the app "NMT Arena", SKU `nmt-arena-safari`, primary language Ukrainian.
3. Set `MARKETING_VERSION` (= package.json version) and increment `CURRENT_PROJECT_VERSION` per upload.
4. Product → Archive (scheme "NMT Arena (macOS)", then "NMT Arena (iOS)" with "Any iOS Device") → Distribute App → App Store Connect → Upload.
5. App Privacy ("nutrition label"): Data Linked to You — User ID (App Functionality), Other Usage Data (fair-play signals, App Functionality), Other User Content (test scores); no tracking.
6. Review notes: explain the user must enable the extension in Safari settings and allow access to zno.osvita.ua and nmt-arena.fun; provide a demo account.
7. Safari grants host access per-site only after the user allows it (the "аА" / puzzle menu). The onboarding page detects missing host permissions and explains how to grant them; the wrapper app screen tells users to enable the extension in Safari Settings.

`content_scripts[].world = "MAIN"` (the XHR result tap) is supported from Safari 18; older Safari ignores the key, the script then runs in the isolated world as a no-op and the DOM result parser (always active) records the result.

Deployment targets from the converter: macOS 10.14 app / Safari 16.4+ recommended for MV3 service worker; iOS 15.0 (raise to 16.4 if MV3 background issues appear on older iOS).

## 5. Screenshots (1280×800 Chrome/AMO; macOS 1280×800 / 2880×1800; iPhone 6.7" 1290×2796; iPad 13" 2064×2752)
Ready for the Chrome Web Store and AMO in `store-assets/chrome/` (24-bit PNG, no alpha), upload in this order:

| File | Where | What it shows |
|---|---|---|
| `1-test.png` | screenshot, 1280×800 | zno.osvita.ua test page with the panel (timer, streak, XP, гривеньки, «Чесна гра») |
| `2-result.png` | screenshot, 1280×800 | finished test and the XP received |
| `3-popup.png` | screenshot, 1280×800 | popup: profile, leaderboard, badges |
| `4-welcome.png` | screenshot, 1280×800 | welcome page: account, fair-play mode, what is collected |
| `promo-440x280.png` | small promo tile | logo and slogan |
| `promo-1400x560.png` | marquee promo tile (optional) | logo, slogan, popup |

They were taken from the packaged 1.2.0 build with a made-up pupil and made-up numbers; the test page is the real one.
Retake them when the panel or the popup changes noticeably: reviewers check that they match the extension.
Safari still needs its own sizes (listed in the heading).

Store icon 128×128: `public/icons/icon-128.png`.

Icons: all extension, store and Xcode icons are generated from the beta artwork at the repo root (`icon_nobg.png`, `icon_png.png`) by `pnpm icons` (macOS `sips`, no npm deps).
