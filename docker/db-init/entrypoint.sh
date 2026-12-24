#!/bin/sh
# One-shot DB bootstrap: wait for GoTrue to create auth.users, then apply each
# migration exactly once (tracked in public.schema_migrations, one transaction
# per migration), seed, and grants. Safe to re-run on every `up`.
set -e

export PGPASSWORD="${POSTGRES_PASSWORD:-postgres}"
PSQL="psql -h db -U postgres -d postgres -v ON_ERROR_STOP=1 -q"
Q="psql -h db -U postgres -d postgres -v ON_ERROR_STOP=1 -tAq"

echo "[db-init] waiting for auth.users (GoTrue migrations)…"
until [ "$($Q -c "select to_regclass('auth.users') is not null" 2>/dev/null)" = "t" ]; do
  sleep 2
done

# Keep the PostgREST login role's password in sync with POSTGRES_PASSWORD
# (passed as a psql variable so quotes in the password are escaped).
echo "alter role authenticator with login password :'pw';" | $PSQL -v pw="$PGPASSWORD"

$PSQL <<'SQL'
create table if not exists public.schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);
alter table public.schema_migrations enable row level security;
revoke all on public.schema_migrations from public, anon, authenticated;
SQL

# Databases created by the beta db-init (which re-applied every migration on
# each start, without a ledger) already contain all beta migrations.
if [ "$($Q -c "select to_regclass('public.profiles') is not null and not exists (select 1 from public.schema_migrations)")" = "t" ]; then
  echo "[db-init] legacy beta database detected, marking beta migrations as applied"
  $PSQL <<'SQL'
insert into public.schema_migrations (version) values
  ('202605290001_initial_schema'),
  ('202605290002_social_safety'),
  ('202605290003_currency'),
  ('202605290004_shop'),
  ('202605290005_payments'),
  ('202605290006_seasons'),
  ('202605290007_duels'),
  ('202605290008_notifications'),
  ('202605290009_admin'),
  ('202605290010_notifications_center'),
  ('202605310001_free_season_events'),
  ('202605310002_admin_release_reset'),
  ('202605310003_leaderboard_active_profiles'),
  ('202605310004_release_polish')
on conflict do nothing;
SQL
fi

for f in /supabase/migrations/*.sql; do
  version=$(basename "$f" .sql)
  case "$version" in *[!A-Za-z0-9_]*) echo "[db-init] bad migration name $version"; exit 1 ;; esac
  if [ "$($Q -c "select 1 from public.schema_migrations where version = '$version'")" = "1" ]; then
    echo "[db-init] skip $version"
    continue
  fi
  echo "[db-init] applying $version"
  $PSQL -1 -f "$f" -c "insert into public.schema_migrations (version) values ('$version')"
done

echo "[db-init] seeding"
$PSQL -1 -f /supabase/seed.sql

echo "[db-init] applying grants"
$PSQL -f /scripts/grants.sql

echo "[db-init] done"
