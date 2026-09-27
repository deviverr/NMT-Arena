-- Real-money payments via LiqPay: backpacks (fixed coin bundles) + direct cosmetic purchases.
-- Backpacks have FIXED, transparent contents (not random loot) — deliberate, given a minor audience.
-- Additive and idempotent so it can be re-applied by the Docker db-init step.

-- 1. Backpacks (рюкзаки) = real-money coin bundles --------------------------------
create table if not exists coin_packs (
  id serial primary key,
  slug text unique not null,
  name_ua text not null,
  description_ua text not null default '',
  coin_amount bigint not null check (coin_amount > 0),
  price_uah numeric(10,2) not null check (price_uah > 0),
  is_active boolean not null default true,
  created_at timestamptz default now()
);

-- 2. Purchase ledger (also the revenue source for analytics) ---------------------
create table if not exists purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  kind text not null check (kind in ('backpack', 'cosmetic')),
  ref_id integer not null,                         -- coin_packs.id or cosmetics.id
  price_uah numeric(10,2) not null,
  coin_amount bigint,                              -- for backpacks
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  liqpay_order_id text unique not null,
  created_at timestamptz default now(),
  paid_at timestamptz
);

create index if not exists purchases_user_idx on purchases (user_id, created_at desc);

alter table coin_packs enable row level security;
alter table purchases enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'coin_packs' and policyname = 'Coin packs are public') then
    create policy "Coin packs are public" on coin_packs for select using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'purchases' and policyname = 'Users read own purchases') then
    create policy "Users read own purchases" on purchases for select using (auth.uid() = user_id);
  end if;
end $$;

-- 3. complete_purchase: idempotent fulfilment called from the verified webhook ----
-- Returns 'granted' | 'already_done' | 'not_found'. Safe to call multiple times for
-- the same order (LiqPay may retry the callback) — coins/cosmetics are granted once.
create or replace function public.complete_purchase(
  p_order_id text
) returns text language plpgsql security definer set search_path = public as $$
declare
  p record;
begin
  select * into p from purchases where liqpay_order_id = p_order_id for update;
  if not found then
    return 'not_found';
  end if;
  if p.status = 'paid' then
    return 'already_done';
  end if;

  update purchases set status = 'paid', paid_at = now() where id = p.id;

  if p.kind = 'backpack' then
    perform award_coins(p.user_id, coalesce(p.coin_amount, 0), 'purchase', null);
  elsif p.kind = 'cosmetic' then
    insert into user_cosmetics (user_id, cosmetic_id, source)
    values (p.user_id, p.ref_id, 'purchase_money')
    on conflict (user_id, cosmetic_id) do nothing;
  end if;

  return 'granted';
end;
$$;
