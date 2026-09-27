-- Virtual currency ("віртуальна гривня" / coins) foundation for the cosmetic shop.
-- XP stays sacred (ranks/leaderboards); coins are a separate soft currency for cosmetics only.
-- Additive and idempotent so it can be re-applied by the Docker db-init step.

-- 1. Coin balance on profiles ---------------------------------------------------
alter table profiles add column if not exists coin_balance bigint not null default 0 check (coin_balance >= 0);
alter table profiles add column if not exists is_admin boolean not null default false;

-- 2. Coin audit ledger (mirror of xp_events) ------------------------------------
create table if not exists coin_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  amount bigint not null,
  reason text not null,
  session_id uuid references test_sessions(id),
  created_at timestamptz default now()
);

create index if not exists coin_events_user_created_idx on coin_events (user_id, created_at desc);
create index if not exists coin_events_reason_created_idx on coin_events (reason, created_at desc);

alter table coin_events enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'coin_events' and policyname = 'Users can read own coin events') then
    create policy "Users can read own coin events" on coin_events for select using (auth.uid() = user_id);
  end if;
end $$;

-- 3. award_coins: credit balance + write audit row (mirrors award_xp) -----------
-- Caps daily earn-rate for the auto-earned reasons; purchases/rewards bypass the cap.
create or replace function public.award_coins(
  p_user_id uuid,
  p_amount bigint,
  p_reason text,
  p_session_id uuid default null
) returns bigint language plpgsql security definer set search_path = public as $$
declare
  today_earned bigint;
  capped_amount bigint;
  new_balance bigint;
begin
  if p_amount <= 0 then
    return 0;
  end if;

  -- Daily earn cap (anti-farming) only applies to test bonuses and rewarded ads.
  if p_reason in ('test_bonus', 'rewarded_ad') then
    select coalesce(sum(amount), 0) into today_earned
    from coin_events
    where user_id = p_user_id
      and created_at >= date_trunc('day', now())
      and reason in ('test_bonus', 'rewarded_ad');
    capped_amount := greatest(0, least(p_amount, 1000 - today_earned));
  else
    capped_amount := p_amount;
  end if;

  if capped_amount = 0 then
    return 0;
  end if;

  update profiles
  set coin_balance = coin_balance + capped_amount,
      updated_at = now()
  where id = p_user_id
  returning coin_balance into new_balance;

  insert into coin_events (user_id, amount, reason, session_id)
  values (p_user_id, capped_amount, p_reason, p_session_id);

  return capped_amount;
end;
$$;

-- 4. spend_coins: atomic check-and-debit; returns true on success ----------------
create or replace function public.spend_coins(
  p_user_id uuid,
  p_amount bigint,
  p_reason text
) returns boolean language plpgsql security definer set search_path = public as $$
declare
  current_balance bigint;
begin
  if p_amount <= 0 then
    return false;
  end if;

  select coin_balance into current_balance from profiles where id = p_user_id for update;
  if current_balance is null or current_balance < p_amount then
    return false;
  end if;

  update profiles
  set coin_balance = coin_balance - p_amount,
      updated_at = now()
  where id = p_user_id;

  insert into coin_events (user_id, amount, reason)
  values (p_user_id, -p_amount, p_reason);

  return true;
end;
$$;
