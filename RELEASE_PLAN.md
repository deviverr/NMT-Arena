# NMT Arena Release Polish Checklist

This file tracks the release polish implementation in staged batches.

## Stage 1 - Safety, Debug, Performance, Text/Icon Polish

- [x] Replace visible em/en dashes in app and extension UI text with hyphens.
- [x] Add global `Бета` badges to site and extension surfaces.
- [x] Fix extension icon source and regenerate icon sizes.
- [x] Remove the landing intro pill and reduce heavy landing animation work.
- [x] Run site and extension checks.

## Stage 2 - Account, Header, Extension Polish

- [x] Rename anonymous top-bar `Старт` to `Зареєструватися`.
- [x] Keep login/signup hidden after login.
- [x] Add settings and inventory entry points.
- [x] Show hryvynky, level, XP progress, stats, badges, inventory in extension popup.
- [x] Apply saved popup theme to HUD where practical.

## Stage 3 - Shop Economy

- [x] Add promo code schema, redemption RPC, API, and admin UI.
- [x] Add rewarded-ad backpack/card in shop.
- [x] Add inventory/purchase history for paid/rewarded items.
- [x] Add F2P badge pricing behavior with donor tax.

## Stage 4 - Social, Seasons, Badges, Resources

- [x] Add private groups with invite-code or owner-approval join modes.
- [x] Hide private groups from public discovery.
- [x] Add reusable QR share panels for group, duel, and friend invite links.
- [x] Add badge progress to badge page, profiles, and extension.
- [x] Add admin-configurable season lifecycle.
- [x] Add curated `/resources` page.

## Stage 5 - ZNO.Osvita and Release QA

- [x] Harden ZNO.Osvita detector/parser using `templates/` fixtures.
- [ ] Verify Telegram admin actions.
- [ ] Run full manual QA matrix.

## Current Release Notes

- Automated site checks pass: `pnpm typecheck`, `pnpm test`, `pnpm build:web`, `pnpm audit --audit-level low`.
- Automated extension checks pass: `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm run package`, `pnpm audit --audit-level moderate`.
- Remaining items require live credentials/environments: Telegram WebApp admin verification, Supabase migration push, payment callback validation, real rewarded-ad provider callback, and manual browser QA.
