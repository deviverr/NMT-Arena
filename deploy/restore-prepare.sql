-- Used by deploy/restore.sh after the safety backup. A dump drops only what existed when it was
-- made; tables added later would keep "profiles" and others from being dropped, and those would
-- silently stay unrestored. So empty our schemas first. The auth schema comes with the dump.
do $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p') loop
    execute format('drop table if exists public.%I cascade', r.relname);
  end loop;
  drop schema if exists private cascade;
end $$;
