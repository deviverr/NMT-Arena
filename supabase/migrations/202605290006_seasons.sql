-- Seasons: a year-long "НМТ Cycle" (kind='macro') plus monthly battle passes (kind='micro').
-- Rewards are coins + cosmetics only (never XP / leaderboard position) — no pay-to-win.
-- Additive and idempotent so it can be re-applied by the Docker db-init step.

-- 1. Seasons --------------------------------------------------------------------
create table if not exists seasons (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name_ua text not null,
  kind text not null check (kind in ('macro', 'micro')),
  premium_price_coins bigint check (premium_price_coins is null or premium_price_coins >= 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  is_active boolean not null default true
);

create index if not exists seasons_active_idx on seasons (kind) where is_active = true;

-- 2. Tiers (battle-pass levels) -------------------------------------------------
create table if not exists season_tiers (
  id serial primary key,
  season_id uuid references seasons(id) on delete cascade not null,
  tier integer not null check (tier > 0),
  xp_required integer not null check (xp_required >= 0),
  reward_coins bigint not null default 0,
  reward_cosmetic_id integer references cosmetics(id) on delete set null,
  track text not null default 'free' check (track in ('free', 'premium')),
  unique (season_id, tier, track)
);

-- 3. Per-user progress ----------------------------------------------------------
create table if not exists user_season_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  season_id uuid references seasons(id) on delete cascade not null,
  xp_in_season bigint not null default 0,
  has_premium boolean not null default false,
  claimed_tiers jsonb not null default '[]',
  unique (user_id, season_id)
);

-- 4. Season-scoped cosmetics (retire after the season) --------------------------
alter table cosmetics add column if not exists season_id uuid references seasons(id) on delete set null;

-- 5. RLS ------------------------------------------------------------------------
alter table seasons enable row level security;
alter table season_tiers enable row level security;
alter table user_season_progress enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'seasons' and policyname = 'Seasons are public') then
    create policy "Seasons are public" on seasons for select using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'season_tiers' and policyname = 'Season tiers are public') then
    create policy "Season tiers are public" on season_tiers for select using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'user_season_progress' and policyname = 'Users read own season progress') then
    create policy "Users read own season progress" on user_season_progress for select using (auth.uid() = user_id);
  end if;
end $$;

-- 6. add_season_xp: accrue earned XP into every active season -------------------
create or replace function public.add_season_xp(p_user_id uuid, p_amount integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  s record;
begin
  if p_amount <= 0 then return; end if;
  for s in select id from seasons where is_active = true and now() between starts_at and ends_at loop
    insert into user_season_progress (user_id, season_id, xp_in_season)
    values (p_user_id, s.id, p_amount)
    on conflict (user_id, season_id) do update set xp_in_season = user_season_progress.xp_in_season + p_amount;
  end loop;
end;
$$;

-- 7. unlock_season_premium: buy the premium track with coins --------------------
create or replace function public.unlock_season_premium(p_user_id uuid, p_season_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_price bigint;
  v_has boolean;
  v_spent boolean;
begin
  select premium_price_coins into v_price from seasons where id = p_season_id and is_active = true;
  if not found or v_price is null then return 'unavailable'; end if;

  insert into user_season_progress (user_id, season_id) values (p_user_id, p_season_id)
  on conflict (user_id, season_id) do nothing;

  select has_premium into v_has from user_season_progress where user_id = p_user_id and season_id = p_season_id;
  if v_has then return 'already_premium'; end if;

  v_spent := spend_coins(p_user_id, v_price, 'season_premium');
  if not v_spent then return 'insufficient_funds'; end if;

  update user_season_progress set has_premium = true where user_id = p_user_id and season_id = p_season_id;
  return 'ok';
end;
$$;

-- 8. claim_season_tier: grant a reached tier's reward once ----------------------
create or replace function public.claim_season_tier(p_user_id uuid, p_tier_id integer)
returns text language plpgsql security definer set search_path = public as $$
declare
  t record;
  prog record;
begin
  select * into t from season_tiers where id = p_tier_id;
  if not found then return 'not_found'; end if;

  select * into prog from user_season_progress where user_id = p_user_id and season_id = t.season_id;
  if not found then return 'no_progress'; end if;
  if prog.xp_in_season < t.xp_required then return 'locked'; end if;
  if t.track = 'premium' and not prog.has_premium then return 'needs_premium'; end if;
  if prog.claimed_tiers ? p_tier_id::text then return 'already_claimed'; end if;

  if t.reward_coins > 0 then
    perform award_coins(p_user_id, t.reward_coins, 'season_reward', null);
  end if;
  if t.reward_cosmetic_id is not null then
    insert into user_cosmetics (user_id, cosmetic_id, source)
    values (p_user_id, t.reward_cosmetic_id, 'season')
    on conflict (user_id, cosmetic_id) do nothing;
  end if;

  update user_season_progress
  set claimed_tiers = claimed_tiers || to_jsonb(p_tier_id::text)
  where user_id = p_user_id and season_id = t.season_id;

  return 'ok';
end;
$$;
