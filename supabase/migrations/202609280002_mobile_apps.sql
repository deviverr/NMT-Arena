-- Mobile apps (iOS / Android): store purchases (Apple IAP / Google Play Billing via RevenueCat)
-- and push-notification device tokens. Additive and idempotent (db-init re-applies safely).

-- 1. Purchases: record which store fulfilled the order -----------------------------------
alter table purchases add column if not exists provider text not null default 'liqpay';
alter table purchases add column if not exists store_product_id text;
alter table purchases add column if not exists store_environment text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'purchases_provider_check') then
    alter table purchases add constraint purchases_provider_check
      check (provider in ('liqpay', 'app_store', 'play_store'));
  end if;
end $$;

-- complete_store_purchase: called only by the verified RevenueCat webhook (service role).
-- The store transaction id is the idempotency key (stored in liqpay_order_id, which is the
-- unique order key for every provider), so webhook retries grant exactly once.
-- Returns 'granted' | 'already_done' | 'not_found' (same contract as complete_purchase).
create or replace function public.complete_store_purchase(
  p_user_id uuid,
  p_kind text,
  p_ref_id integer,
  p_price_uah numeric,
  p_coin_amount bigint,
  p_provider text,
  p_transaction_id text,
  p_product_id text,
  p_environment text
) returns text language plpgsql security definer set search_path = public as $$
declare
  v_order_id text;
begin
  if p_provider not in ('app_store', 'play_store') then
    raise exception 'invalid store provider %', p_provider using errcode = '22023';
  end if;
  if coalesce(p_transaction_id, '') = '' then
    raise exception 'missing store transaction id' using errcode = '22023';
  end if;
  if not exists (select 1 from profiles where id = p_user_id) then
    return 'not_found';
  end if;

  v_order_id := p_provider || ':' || p_transaction_id;
  insert into purchases (user_id, kind, ref_id, price_uah, coin_amount, liqpay_order_id, provider, store_product_id, store_environment)
  values (p_user_id, p_kind, p_ref_id, p_price_uah, p_coin_amount, v_order_id, p_provider, p_product_id, p_environment)
  on conflict (liqpay_order_id) do nothing;

  return public.complete_purchase(v_order_id);
end;
$$;

revoke all on function public.complete_store_purchase(uuid, text, integer, numeric, bigint, text, text, text, text) from public, anon, authenticated;
grant execute on function public.complete_store_purchase(uuid, text, integer, numeric, bigint, text, text, text, text) to service_role;

-- 2. Push notification device tokens (Expo push tokens) -----------------------------------
create table if not exists push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists push_tokens_user_idx on push_tokens (user_id);

-- Written and read only by server routes (service role); no client access.
alter table push_tokens enable row level security;
revoke all on push_tokens from anon, authenticated;
grant all on push_tokens to service_role;
