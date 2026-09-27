-- Bootstrap the Postgres roles + auth helpers that Supabase services expect.
-- Runs once on first DB init (mounted into /docker-entrypoint-initdb.d), as the
-- superuser, BEFORE GoTrue migrations and before our app migrations.

-- PostgREST role-switching roles.
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

-- The role PostgREST logs in as, then switches to anon/authenticated/service_role.
-- The placeholder password is replaced with POSTGRES_PASSWORD by db-init on
-- every start (docker/db-init/entrypoint.sh).
create role authenticator noinherit login password 'change-me-db-init-syncs-this';
grant anon, authenticated, service_role to authenticator;

-- GoTrue creates its tables here; create it up front so grants below apply.
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;

-- Minimal Supabase-compatible JWT helpers used by RLS policies (auth.uid()).
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;

create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt()->>'sub', '')::uuid
$$;

create or replace function auth.role() returns text language sql stable as $$
  select auth.jwt()->>'role'
$$;

grant execute on function auth.jwt(), auth.uid(), auth.role() to anon, authenticated, service_role;

-- Public schema access for the API roles.
grant usage on schema public to anon, authenticated, service_role;

-- Objects created later (by db-init applying our migrations) are service_role
-- only by default. anon/authenticated privileges are granted explicitly per
-- object in the migrations (see supabase/migrations/202609270005_privileges.sql).
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
-- PUBLIC execute on new functions is a global default (per-schema revoke has no
-- effect on it), so revoke it globally for postgres.
alter default privileges revoke execute on functions from public;
