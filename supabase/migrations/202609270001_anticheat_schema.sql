-- NMT Arena beta hardening, part 1: anti-cheat schema, moderation/consent
-- profile fields, supporters (Ko-fi) and FK cascade fixes.
--
-- Applied exactly once by docker/db-init (schema_migrations ledger), inside a
-- single transaction. Written to be re-runnable anyway (if not exists / drop+add).

set local client_min_messages = warning;

-- Helpers live in a schema PostgREST does not expose (PGRST_DB_SCHEMAS=public),
-- so RLS helper functions are callable by policies but not as /rpc endpoints.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

create or replace function public.kyiv_today() returns date
language sql stable set search_path = public as $$
  select (now() at time zone 'Europe/Kyiv')::date
$$;

-- Start of the current Kyiv day as timestamptz.
create or replace function public.kyiv_day_start() returns timestamptz
language sql stable set search_path = public as $$
  select (public.kyiv_today()::timestamp at time zone 'Europe/Kyiv')
$$;

-- ---------------------------------------------------------------------------
-- Profiles: moderation, supporter and consent fields (is_admin / is_banned
-- already exist from 202605290003 / 202605290009).
-- ---------------------------------------------------------------------------
alter table profiles add column if not exists shadow_banned boolean not null default false;
alter table profiles add column if not exists supporter_until timestamptz;
alter table profiles add column if not exists supporter_freeze_granted_at timestamptz;
alter table profiles add column if not exists streak_freezes integer not null default 0 check (streak_freezes >= 0);
alter table profiles add column if not exists show_socials boolean not null default false;
alter table profiles add column if not exists terms_accepted_at timestamptz;
alter table profiles add column if not exists terms_version text;
alter table profiles add column if not exists birth_year integer check (birth_year is null or birth_year between 1950 and 2025);
alter table profiles add column if not exists parental_consent boolean not null default false;
alter table profiles add column if not exists fair_play_enabled boolean not null default false;

update profiles set
  total_xp = coalesce(total_xp, 0),
  current_streak = coalesce(current_streak, 0),
  longest_streak = coalesce(longest_streak, 0),
  tests_completed = coalesce(tests_completed, 0),
  current_rank = coalesce(current_rank, '🎒 Школяр')
where total_xp is null or current_streak is null or longest_streak is null
   or tests_completed is null or current_rank is null;
alter table profiles alter column total_xp set not null;
alter table profiles alter column current_streak set not null;
alter table profiles alter column longest_streak set not null;
alter table profiles alter column tests_completed set not null;
alter table profiles alter column current_rank set not null;

-- Case-insensitive username uniqueness (only if existing data allows it).
do $$ begin
  if not exists (
    select 1 from profiles group by lower(username) having count(*) > 1
  ) then
    create unique index if not exists profiles_username_lower_uidx on profiles (lower(username));
  else
    raise warning 'profiles_username_lower_uidx skipped: case-insensitive duplicate usernames exist';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Known tests registry (auto-populated on first attempt, verified by admins)
-- ---------------------------------------------------------------------------
create table if not exists tests (
  key text primary key,                      -- e.g. "mathematics/846"
  source_site text not null default 'zno.osvita.ua',
  subject_id integer references subjects(id),
  title text,
  question_count integer check (question_count is null or question_count between 3 and 200),
  min_seconds integer not null default 60,
  verified boolean not null default false,
  attempts_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Server-issued attempts: timing comes from the server, each is single-use
-- ---------------------------------------------------------------------------
create table if not exists test_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  test_key text not null references tests(key),
  started_at timestamptz not null default now(),
  consumed_at timestamptz,
  session_id uuid references test_sessions(id) on delete set null,
  client_version text,
  browser text,
  fair_play boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists test_attempts_user_started_idx on test_attempts (user_id, started_at desc);
create index if not exists test_attempts_user_test_idx on test_attempts (user_id, test_key, started_at desc) where consumed_at is null;

-- ---------------------------------------------------------------------------
-- Sessions: integrity data + review workflow
-- ---------------------------------------------------------------------------
alter table test_sessions add column if not exists attempt_id uuid;
alter table test_sessions add column if not exists test_key text references tests(key);
alter table test_sessions add column if not exists integrity_score integer check (integrity_score is null or integrity_score between 0 and 100);
alter table test_sessions add column if not exists integrity jsonb;
alter table test_sessions add column if not exists xp_multiplier numeric(4,2) not null default 1;
alter table test_sessions add column if not exists review_status text not null default 'ok'
  check (review_status in ('ok', 'pending', 'cleared', 'cheating'));
alter table test_sessions alter column session_hash drop not null;

alter table test_sessions drop constraint if exists test_sessions_attempt_id_fkey;
alter table test_sessions add constraint test_sessions_attempt_id_fkey
  foreign key (attempt_id) references test_attempts(id) on delete set null;

create unique index if not exists test_sessions_attempt_uidx on test_sessions (attempt_id) where attempt_id is not null;
create index if not exists test_sessions_test_key_idx on test_sessions (test_key, created_at desc);
create index if not exists test_sessions_review_idx on test_sessions (review_status) where review_status = 'pending';

-- ---------------------------------------------------------------------------
-- Sanctions ("🤖 AI user" badge, shadow bans) visible to teachers/profile
-- ---------------------------------------------------------------------------
create table if not exists user_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  kind text not null check (kind in ('ai_suspect', 'cheating', 'shadow_ban')),
  reason text not null,
  session_id uuid references test_sessions(id) on delete set null,
  xp_penalty integer not null default 0,
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists user_sanctions_user_idx on user_sanctions (user_id, created_at desc);

create or replace view active_sanctions with (security_invoker = false) as
select s.id, s.user_id, s.kind, s.reason, s.starts_at, s.expires_at
from user_sanctions s
where s.revoked_at is null
  and s.starts_at <= now()
  and (s.expires_at is null or s.expires_at > now())
  and s.kind in ('ai_suspect', 'cheating');

-- ---------------------------------------------------------------------------
-- Donations (Ko-fi webhook, manual crypto / Monobank entries)
-- ---------------------------------------------------------------------------
create table if not exists donations (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('kofi', 'monobank', 'crypto', 'paypal', 'manual')),
  external_id text,
  user_id uuid references profiles(id) on delete set null,
  donor_name text,
  email text,
  message text,
  amount numeric(12,2) not null,
  currency text not null,
  is_public boolean not null default true,
  supporter_days integer not null default 0,
  raw jsonb,
  created_at timestamptz not null default now(),
  unique (provider, external_id)
);

-- ---------------------------------------------------------------------------
-- Duels: bounded rewards (API creates duels with the service client).
-- ---------------------------------------------------------------------------
update duels set coin_reward = least(greatest(coin_reward, 0), 500)
where coin_reward < 0 or coin_reward > 500;
alter table duels drop constraint if exists duels_coin_reward_range;
alter table duels add constraint duels_coin_reward_range check (coin_reward between 0 and 500);

-- ---------------------------------------------------------------------------
-- Account deletion / release reset must cascade cleanly.
-- ---------------------------------------------------------------------------
alter table daily_challenge_completions drop constraint if exists daily_challenge_completions_user_id_fkey;
alter table daily_challenge_completions add constraint daily_challenge_completions_user_id_fkey
  foreign key (user_id) references profiles(id) on delete cascade;
alter table daily_challenge_completions drop constraint if exists daily_challenge_completions_session_id_fkey;
alter table daily_challenge_completions add constraint daily_challenge_completions_session_id_fkey
  foreign key (session_id) references test_sessions(id) on delete cascade;

alter table xp_events drop constraint if exists xp_events_session_id_fkey;
alter table xp_events add constraint xp_events_session_id_fkey
  foreign key (session_id) references test_sessions(id) on delete set null;

alter table coin_events drop constraint if exists coin_events_session_id_fkey;
alter table coin_events add constraint coin_events_session_id_fkey
  foreign key (session_id) references test_sessions(id) on delete set null;

alter table duels drop constraint if exists duels_challenger_session_id_fkey;
alter table duels add constraint duels_challenger_session_id_fkey
  foreign key (challenger_session_id) references test_sessions(id) on delete set null;
alter table duels drop constraint if exists duels_opponent_session_id_fkey;
alter table duels add constraint duels_opponent_session_id_fkey
  foreign key (opponent_session_id) references test_sessions(id) on delete set null;
alter table duels drop constraint if exists duels_winner_id_fkey;
alter table duels add constraint duels_winner_id_fkey
  foreign key (winner_id) references profiles(id) on delete set null;

create index if not exists xp_events_session_idx on xp_events (session_id) where session_id is not null;
create index if not exists coin_events_session_idx on coin_events (session_id) where session_id is not null;
