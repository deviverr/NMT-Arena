-- Cosmetic shop: catalog, inventory, and equipped loadout.
-- Cosmetics are the ONLY thing coins (or real money) buy — never XP / leaderboard position.
-- Additive and idempotent so it can be re-applied by the Docker db-init step.

-- 1. Catalog --------------------------------------------------------------------
create table if not exists cosmetics (
  id serial primary key,
  slug text unique not null,
  name_ua text not null,
  description_ua text not null default '',
  type text not null check (type in ('avatar_frame', 'hud_theme', 'name_color', 'flair', 'animation')),
  rarity text not null default 'common' check (rarity in ('common', 'rare', 'epic', 'legendary')),
  coin_price bigint check (coin_price is null or coin_price >= 0),       -- null => not buyable with coins
  money_price_uah numeric(10,2) check (money_price_uah is null or money_price_uah >= 0), -- null => not buyable directly with money
  is_premium boolean not null default false,
  preview_url text,
  css_value text,            -- e.g. hex / gradient / frame asset reference used by the UI
  is_active boolean not null default true,
  created_at timestamptz default now()
);

create index if not exists cosmetics_type_idx on cosmetics (type) where is_active = true;

-- 2. Inventory ------------------------------------------------------------------
create table if not exists user_cosmetics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  cosmetic_id integer references cosmetics(id) on delete cascade not null,
  source text not null default 'purchase_coins' check (source in ('purchase_coins', 'purchase_money', 'reward', 'season')),
  acquired_at timestamptz default now(),
  unique (user_id, cosmetic_id)
);

create index if not exists user_cosmetics_user_idx on user_cosmetics (user_id);

-- 3. Equipped loadout (one row per user) ----------------------------------------
create table if not exists profile_loadout (
  user_id uuid primary key references profiles(id) on delete cascade,
  avatar_frame_id integer references cosmetics(id) on delete set null,
  hud_theme_id integer references cosmetics(id) on delete set null,
  name_color_id integer references cosmetics(id) on delete set null,
  flair_id integer references cosmetics(id) on delete set null,
  updated_at timestamptz default now()
);

-- 4. RLS ------------------------------------------------------------------------
alter table cosmetics enable row level security;
alter table user_cosmetics enable row level security;
alter table profile_loadout enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'cosmetics' and policyname = 'Cosmetics are public') then
    create policy "Cosmetics are public" on cosmetics for select using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'user_cosmetics' and policyname = 'Inventory is public') then
    -- public read so equipped cosmetics render on public profiles
    create policy "Inventory is public" on user_cosmetics for select using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'user_cosmetics' and policyname = 'Users can insert own cosmetics') then
    create policy "Users can insert own cosmetics" on user_cosmetics for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'profile_loadout' and policyname = 'Loadouts are public') then
    create policy "Loadouts are public" on profile_loadout for select using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'profile_loadout' and policyname = 'Users manage own loadout') then
    create policy "Users manage own loadout" on profile_loadout for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end $$;

-- 5. buy_cosmetic_with_coins: atomic spend + grant -------------------------------
-- Returns 'ok' | 'already_owned' | 'not_for_coins' | 'insufficient_funds' | 'not_found'.
create or replace function public.buy_cosmetic_with_coins(
  p_user_id uuid,
  p_cosmetic_id integer
) returns text language plpgsql security definer set search_path = public as $$
declare
  v_price bigint;
  v_spent boolean;
begin
  select coin_price into v_price from cosmetics where id = p_cosmetic_id and is_active = true;
  if not found then
    return 'not_found';
  end if;
  if v_price is null then
    return 'not_for_coins';
  end if;
  if exists (select 1 from user_cosmetics where user_id = p_user_id and cosmetic_id = p_cosmetic_id) then
    return 'already_owned';
  end if;

  v_spent := spend_coins(p_user_id, v_price, 'shop_spend');
  if not v_spent then
    return 'insufficient_funds';
  end if;

  insert into user_cosmetics (user_id, cosmetic_id, source)
  values (p_user_id, p_cosmetic_id, 'purchase_coins')
  on conflict (user_id, cosmetic_id) do nothing;

  return 'ok';
end;
$$;
