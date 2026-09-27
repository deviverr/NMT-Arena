-- Release polish: promo codes, inventory ledger, group privacy, season lifecycle,
-- and badge shop support. Additive/idempotent for local Docker re-runs.

-- Promo codes ------------------------------------------------------------------
create table if not exists promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text unique not null check (code = upper(code) and length(code) between 3 and 32),
  description text,
  reward jsonb not null default '{}',
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  per_user_limit integer not null default 1 check (per_user_limit > 0),
  redeemed_count integer not null default 0 check (redeemed_count >= 0),
  starts_at timestamptz default now(),
  expires_at timestamptz,
  is_active boolean not null default true,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists promo_code_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_code_id uuid references promo_codes(id) on delete cascade not null,
  user_id uuid references profiles(id) on delete cascade not null,
  reward jsonb not null default '{}',
  redeemed_at timestamptz default now()
);

create index if not exists promo_codes_active_idx on promo_codes (code) where is_active = true;
create index if not exists promo_redemptions_user_idx on promo_code_redemptions (user_id, redeemed_at desc);

alter table promo_codes enable row level security;
alter table promo_code_redemptions enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'promo_codes' and policyname = 'Admins manage promo codes') then
    create policy "Admins manage promo codes" on promo_codes for all
    using (exists (select 1 from profiles where id = auth.uid() and is_admin = true))
    with check (exists (select 1 from profiles where id = auth.uid() and is_admin = true));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'promo_code_redemptions' and policyname = 'Users read own promo redemptions') then
    create policy "Users read own promo redemptions" on promo_code_redemptions for select using (auth.uid() = user_id);
  end if;
end $$;

-- Inventory ledger --------------------------------------------------------------
create table if not exists inventory_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  event_type text not null check (event_type in ('cosmetic', 'backpack', 'promo', 'ad_reward', 'badge', 'receipt')),
  title_ua text not null,
  amount_coins bigint,
  cosmetic_id integer references cosmetics(id) on delete set null,
  badge_id integer references badge_definitions(id) on delete set null,
  purchase_id uuid references purchases(id) on delete set null,
  promo_code_id uuid references promo_codes(id) on delete set null,
  metadata jsonb not null default '{}',
  created_at timestamptz default now()
);

create index if not exists inventory_events_user_created_idx on inventory_events (user_id, created_at desc);
alter table inventory_events enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'inventory_events' and policyname = 'Users read own inventory events') then
    create policy "Users read own inventory events" on inventory_events for select using (auth.uid() = user_id);
  end if;
end $$;

-- Cosmetic source now includes promo/ad/admin badge grants.
alter table user_cosmetics drop constraint if exists user_cosmetics_source_check;
alter table user_cosmetics add constraint user_cosmetics_source_check
  check (source in ('purchase_coins', 'purchase_money', 'reward', 'season', 'promo', 'admin'));

-- Groups privacy ----------------------------------------------------------------
alter table groups add column if not exists privacy text not null default 'public'
  check (privacy in ('public', 'private'));
alter table groups add column if not exists join_mode text not null default 'invite_code'
  check (join_mode in ('invite_code', 'approval'));

create table if not exists group_join_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references groups(id) on delete cascade not null,
  user_id uuid references profiles(id) on delete cascade not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(group_id, user_id)
);

alter table group_join_requests enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'group_join_requests' and policyname = 'Requesters and owners read join requests') then
    create policy "Requesters and owners read join requests" on group_join_requests for select using (
      auth.uid() = user_id
      or exists (select 1 from groups where groups.id = group_id and groups.owner_id = auth.uid())
    );
  end if;
  if not exists (select 1 from pg_policies where tablename = 'group_join_requests' and policyname = 'Users create own join requests') then
    create policy "Users create own join requests" on group_join_requests for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'group_join_requests' and policyname = 'Owners update join requests') then
    create policy "Owners update join requests" on group_join_requests for update using (
      exists (select 1 from groups where groups.id = group_id and groups.owner_id = auth.uid())
    );
  end if;
end $$;

-- Private groups should not leak through generic public reads.
drop policy if exists "Groups are publicly readable" on groups;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'groups' and policyname = 'Public groups readable and private groups member-readable') then
    create policy "Public groups readable and private groups member-readable" on groups for select using (
      privacy = 'public'
      or owner_id = auth.uid()
      or exists (select 1 from group_members where group_members.group_id = groups.id and group_members.user_id = auth.uid())
    );
  end if;
end $$;

-- Season lifecycle --------------------------------------------------------------
alter table seasons add column if not exists status text not null default 'active'
  check (status in ('draft', 'active', 'ended', 'archived'));
alter table seasons add column if not exists ended_at timestamptz;
alter table seasons add column if not exists archived_at timestamptz;
alter table seasons add column if not exists description_ua text not null default '';

update seasons set status = case when is_active then 'active' else 'archived' end where status is null;

-- F2P badge shop support --------------------------------------------------------
alter table badge_definitions add column if not exists coin_price bigint check (coin_price is null or coin_price >= 0);
alter table badge_definitions add column if not exists donor_coin_price bigint check (donor_coin_price is null or donor_coin_price >= 0);
alter table badge_definitions add column if not exists is_shop_item boolean not null default false;

-- Redemption RPC ----------------------------------------------------------------
create or replace function public.redeem_promo_code(
  p_user_id uuid,
  p_code text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  promo promo_codes%rowtype;
  user_count integer;
  coin_amount bigint;
  cosmetic_ids jsonb;
  cosmetic_id integer;
  badge_slugs jsonb;
  badge_slug text;
  badge_id integer;
  result jsonb;
begin
  select * into promo
  from promo_codes
  where code = upper(trim(p_code))
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if not promo.is_active then
    return jsonb_build_object('status', 'inactive');
  end if;
  if promo.starts_at is not null and now() < promo.starts_at then
    return jsonb_build_object('status', 'not_started');
  end if;
  if promo.expires_at is not null and now() > promo.expires_at then
    return jsonb_build_object('status', 'expired');
  end if;
  if promo.max_redemptions is not null and promo.redeemed_count >= promo.max_redemptions then
    return jsonb_build_object('status', 'depleted');
  end if;

  select count(*) into user_count
  from promo_code_redemptions
  where promo_code_id = promo.id and user_id = p_user_id;

  if user_count >= promo.per_user_limit then
    return jsonb_build_object('status', 'already_redeemed');
  end if;

  coin_amount := coalesce((promo.reward->>'coins')::bigint, 0);
  if coin_amount > 0 then
    perform award_coins(p_user_id, coin_amount, 'promo_code', null);
    insert into inventory_events (user_id, event_type, title_ua, amount_coins, promo_code_id, metadata)
    values (p_user_id, 'promo', 'Промокод ' || promo.code, coin_amount, promo.id, promo.reward);
  end if;

  cosmetic_ids := coalesce(promo.reward->'cosmetic_ids', '[]'::jsonb);
  for cosmetic_id in select jsonb_array_elements_text(cosmetic_ids)::integer loop
    insert into user_cosmetics (user_id, cosmetic_id, source)
    values (p_user_id, cosmetic_id, 'promo')
    on conflict (user_id, cosmetic_id) do nothing;
    insert into inventory_events (user_id, event_type, title_ua, cosmetic_id, promo_code_id, metadata)
    values (p_user_id, 'cosmetic', 'Косметика з промокоду ' || promo.code, cosmetic_id, promo.id, promo.reward);
  end loop;

  badge_slugs := coalesce(promo.reward->'badge_slugs', '[]'::jsonb);
  for badge_slug in select jsonb_array_elements_text(badge_slugs) loop
    select id into badge_id from badge_definitions where slug = badge_slug;
    if badge_id is not null then
      insert into user_badges (user_id, badge_id)
      values (p_user_id, badge_id)
      on conflict (user_id, badge_id) do nothing;
      insert into inventory_events (user_id, event_type, title_ua, badge_id, promo_code_id, metadata)
      values (p_user_id, 'badge', 'Бейдж з промокоду ' || promo.code, badge_id, promo.id, promo.reward);
    end if;
  end loop;

  insert into promo_code_redemptions (promo_code_id, user_id, reward)
  values (promo.id, p_user_id, promo.reward);

  update promo_codes
  set redeemed_count = redeemed_count + 1,
      updated_at = now()
  where id = promo.id;

  result := jsonb_build_object('status', 'ok', 'reward', promo.reward);
  return result;
end;
$$;

revoke execute on function public.redeem_promo_code(uuid, text) from public, anon, authenticated;
grant execute on function public.redeem_promo_code(uuid, text) to service_role;
