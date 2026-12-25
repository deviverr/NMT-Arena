-- Runs after every db-init. Service role gets full access; anon/authenticated
-- privileges are defined per object in the migrations
-- (supabase/migrations/202609270005_privileges.sql).
-- Do NOT grant blanket table/function access to anon or authenticated here.
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- auth.* JWT helpers are needed by RLS policies (auth.uid()).
grant usage on schema auth to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;

-- An older deploy/rollback.sh granted this for old web images; every deploy closes it again.
revoke select (invite_code) on public.groups from anon, authenticated;

-- Tell PostgREST to pick up the new schema.
notify pgrst, 'reload schema';
