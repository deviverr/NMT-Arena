# NMT Arena browser extension — source build instructions (for AMO reviewers)

This archive is a subset of the NMT Arena pnpm monorepo: the extension (`apps/extension`)
and its workspace dependencies (`packages/shared`, `packages/zno-tracker`). No code is generated remotely,
no obfuscation is used; the output is produced by WXT (Vite + Rollup + esbuild minifier).

## Environment used for the submitted build

- macOS 26 (any OS with a POSIX shell works)
- Node.js 26.0.0 (Node 20.19+ / 22 LTS also work)
- pnpm 9.15.4 (`corepack enable && corepack prepare pnpm@9.15.4 --activate`)

## Build steps

```sh
pnpm install --frozen-lockfile
cd apps/extension
# Public Supabase anon key of the production project (it is public — it ships inside the
# extension as the `apikey` header for token refresh). Reviewers can use any non-empty
# string to reproduce the build; only this string literal will differ.
export VITE_SUPABASE_ANON_KEY="<public anon key>"
pnpm build:firefox
```

The result is in `apps/extension/.output/firefox-mv3/` and matches the submitted package
(with the same Node/pnpm versions and lockfile; only the anon key literal differs if another value is used).

Optional build variables (defaults shown): `VITE_API_URL=https://nmt-arena.fun`,
`VITE_SUPABASE_URL=https://api.nmt-arena.fun`.

## Layout

- `apps/extension/src/entrypoints/background.ts` — token storage/refresh, API calls, fair-play tab tracking
- `apps/extension/src/entrypoints/zno.content.ts` + `src/content/*` — zno.osvita.ua test page: result parser, integrity signals, HUD
- `apps/extension/src/entrypoints/zno-xhr.content.ts` — MAIN-world tap of the site's own "finish test" XHR (forwards the response via `window.postMessage`; validated in `src/lib/xhr.ts`)
- `apps/extension/src/entrypoints/auth.content.ts` — nmt-arena.fun session bridge (same-origin fetch)
- `apps/extension/src/entrypoints/popup`, `onboarding` — React UI
- `packages/zno-tracker/src` — zno.osvita.ua page parsing, result detection and fair-play signals
- `packages/shared/src` — zod schemas and integrity rules shared with the website

Tests: `pnpm --filter @nmt-arena/extension test` (fixtures are real zno.osvita.ua HTML).
