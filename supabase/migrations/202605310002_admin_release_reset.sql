create table if not exists admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references profiles(id) on delete set null,
  action text not null,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

alter table admin_audit_logs enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'admin_audit_logs' and policyname = 'Admins can read audit logs') then
    create policy "Admins can read audit logs" on admin_audit_logs
    for select using (exists (select 1 from profiles where id = auth.uid() and is_admin = true));
  end if;
end $$;
