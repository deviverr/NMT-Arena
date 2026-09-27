-- In-app notifications (bell). Populated server-side (service client) when a friend
-- request, duel challenge, or season event targets a user. Owner-readable/updatable.
-- Additive and idempotent so it can be re-applied by the Docker db-init step.

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  type text not null,
  title text not null,
  body text not null default '',
  link text,
  is_read boolean not null default false,
  created_at timestamptz default now()
);

create index if not exists notifications_user_idx on notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx on notifications (user_id) where is_read = false;

alter table notifications enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'notifications' and policyname = 'Users read own notifications center') then
    create policy "Users read own notifications center" on notifications for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'notifications' and policyname = 'Users update own notifications center') then
    create policy "Users update own notifications center" on notifications for update using (auth.uid() = user_id);
  end if;
end $$;
