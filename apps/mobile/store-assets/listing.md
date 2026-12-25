# Store listing (App Store Connect + Google Play)

Ready-to-paste texts for the store setup steps in `../README.md`.

## App identity

| Field | Value |
| --- | --- |
| Bundle ID / package | `fun.nmtarena.app` |
| Name (uk) | НМТ Арена |
| Name (en) | NMT Arena |
| Subtitle (App Store, max 30) | Підготовка до НМТ у форматі гри |
| Primary category | Education |
| Secondary category | Games › Educational (App Store) |
| Age rating | 12+ (App Store) / Teen (Google Play) |
| Support URL | https://nmt-arena.fun/support |
| Marketing URL | https://nmt-arena.fun |
| Privacy policy URL | https://nmt-arena.fun/privacy-policy |
| Copyright | © 2026 НМТ Арена |

## Short description (Google Play, max 80)

Реальні тести НМТ з zno.osvita.ua, XP, стріки, бейджі, дуелі та лідерборд.

## Full description (uk)

НМТ Арена перетворює підготовку до НМТ на гру.

• Реальні пробні тести НМТ/ЗНО з zno.osvita.ua прямо в застосунку, з таймером і прогресом.
• XP, рівні та ранги за кожен завершений тест.
• Щоденні виклики, квести та стріки, щоб займатися щодня.
• Лідерборд України та окремі рейтинги за предметами.
• Друзі, дуелі та групи для класів. Вчителі бачать звіт чесної гри.
• Сезони, бейджі, гривеньки та косметика для профілю.

Чесна гра: під час тесту застосунок рахує лише відволікання (вихід із застосунку, вставлення тексту). Він не читає зміст сторінки, натискання клавіш чи буфер обміну. Використання ШІ зменшує XP або анулює сесію.

Косметика не впливає на XP чи рейтинг. Покупки неповнолітніми здійснюються за згодою батьків.

## Keywords (App Store, max 100 chars)

НМТ,ЗНО,тести,підготовка,вступ,математика,українська,історія,англійська,навчання

## What's new (1.0.0)

Перша версія НМТ Арени для телефону: тренування на реальних тестах, XP, стріки, дуелі та магазин.

## In-app products

Create backpacks as **Consumable** (App Store) / **one-time product** (Google Play). Product IDs must
match exactly: the server maps them back to items with `storeProductId()`.

| Product ID | Reference name | Display name (uk) | Description (uk) | Price |
| --- | --- | --- | --- | --- |
| `fun.nmtarena.backpack.backpack_small` | Backpack S | Малий рюкзак | 500 гривеньок для старту | 49 ₴ (closest tier) |
| `fun.nmtarena.backpack.backpack_medium` | Backpack M | Середній рюкзак | 1200 гривеньок — вигідніше | 99 ₴ |
| `fun.nmtarena.backpack.backpack_large` | Backpack L | Великий рюкзак | 3000 гривеньок для колекціонерів | 199 ₴ |
| `fun.nmtarena.backpack.backpack_school` | Backpack XL | Шкільний рюкзак | 7000 гривеньок — найкраща ціна | 399 ₴ |

App Review needs a screenshot of each product in the shop: use `screenshots/ios/05-shop.png` (Рюкзаки tab).

## App Review notes (App Store)

Demo account: <create a real account on nmt-arena.fun and put its email/password here>.
The "Тренування" tab opens public practice tests from zno.osvita.ua inside the app. XP is awarded
after a test is finished ("Завершити тест"). In-app purchases are coin bundles (гривеньки) spent on
cosmetic profile items; they are granted by our server after the store confirms the purchase.
Account deletion: Профіль → Налаштування → Видалити акаунт.

## Privacy answers

**App Store — Data types collected (all linked to the user, none used for tracking):**
- Contact info: email address (app functionality).
- Identifiers: user ID (app functionality).
- User content: profile info you add, such as name, school, city, region and avatar (app functionality).
- Usage data: product interaction, i.e. test scores, timings and integrity counters (app functionality, analytics).
- Purchases: purchase history (app functionality).
- Diagnostics: none.
- Tracking: **No**.

**Google Play — Data safety:**
- Collected: email, user IDs, name, other in-app content (profile fields), app interactions, purchase history.
- Shared with third parties: No (payment processing by Google/Apple and RevenueCat is a service provider).
- Encrypted in transit: Yes.
- Users can request deletion: Yes (in-app, plus https://nmt-arena.fun/privacy-policy).
- Ads: No.

## Screenshots

`screenshots/ios/` (iPhone 6.9") and `screenshots/android/` (phone). Order: home, trainer result,
training, leaderboard, profile, shop.
