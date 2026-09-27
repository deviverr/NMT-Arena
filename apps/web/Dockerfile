# syntax=docker/dockerfile:1.7
# Next.js web app (standalone output). Build context is the repo root:
#   docker build -f apps/web/Dockerfile .
# Used by docker-compose.yml (local) and docker-compose.prod.yml (nekuserver).
FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat \
 && corepack enable \
 && corepack prepare pnpm@9.15.4 --activate
ENV NEXT_TELEMETRY_DISABLED=1 \
    PNPM_HOME=/pnpm \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /app

# ---- deps: install with only manifests copied, so the layer caches well ----
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/supabase/package.json packages/supabase/package.json
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm config set store-dir /pnpm/store \
 && pnpm install --frozen-lockfile --filter "@nmt-arena/web..."

# ---- build ----
FROM base AS build
# Public env is inlined into the client bundle at build time. Keep this list in
# sync with x-public-env in docker-compose*.yml.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ARG NEXT_PUBLIC_GA_ID
ARG NEXT_PUBLIC_GOOGLE_ADS_ID
ARG NEXT_PUBLIC_POSTHOG_KEY
ARG NEXT_PUBLIC_POSTHOG_HOST
ARG NEXT_PUBLIC_ADS_ENABLED
ARG NEXT_PUBLIC_ADSENSE_CLIENT
ARG NEXT_PUBLIC_ADSENSE_TEST
ARG NEXT_PUBLIC_SUPPORT_URL
ARG NEXT_PUBLIC_CHROME_STORE_URL
ARG NEXT_PUBLIC_FIREFOX_STORE_URL
ARG NEXT_PUBLIC_EDGE_STORE_URL
ARG NEXT_PUBLIC_SAFARI_STORE_URL
ARG NEXT_PUBLIC_KOFI_URL
ARG NEXT_PUBLIC_MONOBANK_JAR_URL
ARG NEXT_PUBLIC_CRYPTO_USDT_TRC20
ARG NEXT_PUBLIC_CRYPTO_BTC
ARG NEXT_PUBLIC_CRYPTO_ETH
ARG NEXT_PUBLIC_CRYPTO_TON
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY \
    NEXT_PUBLIC_GA_ID=$NEXT_PUBLIC_GA_ID \
    NEXT_PUBLIC_GOOGLE_ADS_ID=$NEXT_PUBLIC_GOOGLE_ADS_ID \
    NEXT_PUBLIC_POSTHOG_KEY=$NEXT_PUBLIC_POSTHOG_KEY \
    NEXT_PUBLIC_POSTHOG_HOST=$NEXT_PUBLIC_POSTHOG_HOST \
    NEXT_PUBLIC_ADS_ENABLED=$NEXT_PUBLIC_ADS_ENABLED \
    NEXT_PUBLIC_ADSENSE_CLIENT=$NEXT_PUBLIC_ADSENSE_CLIENT \
    NEXT_PUBLIC_ADSENSE_TEST=$NEXT_PUBLIC_ADSENSE_TEST \
    NEXT_PUBLIC_SUPPORT_URL=$NEXT_PUBLIC_SUPPORT_URL \
    NEXT_PUBLIC_CHROME_STORE_URL=$NEXT_PUBLIC_CHROME_STORE_URL \
    NEXT_PUBLIC_FIREFOX_STORE_URL=$NEXT_PUBLIC_FIREFOX_STORE_URL \
    NEXT_PUBLIC_EDGE_STORE_URL=$NEXT_PUBLIC_EDGE_STORE_URL \
    NEXT_PUBLIC_SAFARI_STORE_URL=$NEXT_PUBLIC_SAFARI_STORE_URL \
    NEXT_PUBLIC_KOFI_URL=$NEXT_PUBLIC_KOFI_URL \
    NEXT_PUBLIC_MONOBANK_JAR_URL=$NEXT_PUBLIC_MONOBANK_JAR_URL \
    NEXT_PUBLIC_CRYPTO_USDT_TRC20=$NEXT_PUBLIC_CRYPTO_USDT_TRC20 \
    NEXT_PUBLIC_CRYPTO_BTC=$NEXT_PUBLIC_CRYPTO_BTC \
    NEXT_PUBLIC_CRYPTO_ETH=$NEXT_PUBLIC_CRYPTO_ETH \
    NEXT_PUBLIC_CRYPTO_TON=$NEXT_PUBLIC_CRYPTO_TON
COPY --from=deps /app ./
COPY tsconfig.base.json turbo.json ./
COPY packages ./packages
COPY apps/web ./apps/web
# Re-link workspace packages now that their sources are present (offline, fast).
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm config set store-dir /pnpm/store \
 && pnpm install --frozen-lockfile --offline --filter "@nmt-arena/web..."
RUN pnpm --filter "@nmt-arena/web" build \
 && mkdir -p apps/web/public

# ---- runtime ----
FROM node:20-alpine AS runner
RUN apk add --no-cache libc6-compat tini
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
RUN addgroup -g 1001 -S nodejs && adduser -u 1001 -S -G nodejs nextjs
COPY --from=build --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public
# The standalone server writes the ISR/prerender cache at runtime.
RUN mkdir -p /app/apps/web/.next/cache && chown -R nextjs:nodejs /app/apps/web/.next
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "apps/web/server.js"]
