-- Retention notifications: per-user opt-out + a dedupe log so a scheduled job never
-- emails the same person twice for the same thing on the same day.
-- Additive and idempotent so it can be re-applied by the Docker db-init step.

alter table profiles add column if not exists email_notifications boolean not null default true;

create table if not exists notifications_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  type text not null,                 -- e.g. 'streak_reminder', 'duel_challenge'
  sent_on date not null default current_date,
  created_at timestamptz default now(),
  unique (user_id, type, sent_on)
);

alter table notifications_log enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'notifications_log' and policyname = 'Users read own notifications') then
    create policy "Users read own notifications" on notifications_log for select using (auth.uid() = user_id);
  end if;
end $$;
