-- Release hardening after the pre-release security and correctness reviews.
-- Forward-only. Doesn't rewrite existing user rows. The previous web image works with it, except
-- that it reads groups.invite_code directly: deploy/rollback.sh grants that column back.

set local client_min_messages = warning;

-- ---------------------------------------------------------------------------
-- 1. Test registry: one client can no longer decide how a test looks for everyone.
--    Each user has one vote per test. Title and question count are shown only once at least
--    3 users and more than half of the voters agree. Scoring uses the count for verified tests only.
-- ---------------------------------------------------------------------------
create table if not exists test_observations (
  test_key text not null references tests(key) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  question_count integer check (question_count between 3 and 200),
  title text check (length(title) <= 200),
  created_at timestamptz not null default now(),
  primary key (test_key, user_id)
);
alter table test_observations enable row level security;
revoke all on test_observations from anon, authenticated;
grant all on test_observations to service_role;

create or replace function public.observe_test(
  p_user_id uuid,
  p_key text,
  p_subject_id integer,
  p_question_count integer,
  p_title text
) returns tests language plpgsql security definer set search_path = public as $$
declare
  v_new boolean;
  v_voters bigint;
  v_count integer;
  v_title text;
  result tests;
begin
  insert into tests (key, subject_id, min_seconds, attempts_count) values (p_key, p_subject_id, 60, 0)
  on conflict (key) do nothing;

  insert into test_observations as o (test_key, user_id, question_count, title)
  values (
    p_key,
    p_user_id,
    case when p_question_count between 3 and 200 then p_question_count end,
    nullif(left(trim(p_title), 200), '')
  )
  on conflict (test_key, user_id) do update set
    question_count = coalesce(excluded.question_count, o.question_count),
    title = coalesce(excluded.title, o.title)
  returning (xmax = 0) into v_new;

  select count(*) into v_voters from test_observations where test_key = p_key;
  select question_count into v_count from test_observations
  where test_key = p_key and question_count is not null
  group by question_count having count(*) >= 3 and count(*) * 2 > v_voters;
  select title into v_title from test_observations
  where test_key = p_key and title is not null
  group by title having count(*) >= 3 and count(*) * 2 > v_voters;

  -- attempts_count orders the public "popular tests" list, so it counts people, not requests.
  update tests set
    attempts_count = attempts_count + case when v_new then 1 else 0 end,
    subject_id = coalesce(subject_id, p_subject_id),
    question_count = case when verified then question_count else coalesce(v_count, question_count) end,
    title = case when verified then title else coalesce(v_title, title) end
  where key = p_key
  returning * into result;
  return result;
end;
$$;
revoke all on function public.observe_test(uuid, text, integer, integer, text) from public, anon, authenticated;
grant execute on function public.observe_test(uuid, text, integer, integer, text) to service_role;

-- Still called by the previous web image after a rollback: keeps the row, ignores client values.
create or replace function public.register_test_attempt(
  p_key text,
  p_subject_id integer,
  p_question_count integer,
  p_title text
) returns tests language plpgsql security definer set search_path = public as $$
declare
  result tests;
begin
  insert into tests as t (key, subject_id, min_seconds, attempts_count)
  values (p_key, p_subject_id, 60, 0)
  on conflict (key) do update set subject_id = coalesce(t.subject_id, excluded.subject_id)
  returning * into result;
  return result;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Private columns: contact handles (nothing public shows them) and group invite codes.
-- ---------------------------------------------------------------------------
revoke select (discord_username, instagram_handle, telegram_handle, show_socials) on profiles from anon, authenticated;

revoke select on groups from anon, authenticated;
grant select (id, name, description, owner_id, group_type, avatar_url, privacy, join_mode, member_count, created_at)
  on groups to anon, authenticated;
-- No screen sets a group picture; without this one request could store megabytes.
revoke insert (avatar_url), update (avatar_url) on groups from authenticated;

-- Anti-cheat marks of other people are for admins only (they read them with the service role).
revoke select (is_flagged, review_status, integrity_score, xp_multiplier) on test_sessions from anon, authenticated;
create or replace view active_sanctions with (security_invoker = false) as
  select id, user_id, kind, null::text as reason, starts_at, expires_at
  from user_sanctions
  where revoked_at is null and starts_at <= now() and (expires_at is null or expires_at > now())
    and kind in ('ai_suspect', 'cheating');

-- A shadow ban stays invisible to the banned user (the data export already hides it).
drop policy if exists "Users read own sanctions" on user_sanctions;
create policy "Users read own sanctions" on user_sanctions for select
  using (auth.uid() = user_id and kind <> 'shadow_ban');
create or replace function public.get_my_profile() returns setof profiles
language sql stable security definer set search_path = public as $$
  select (jsonb_populate_record(p, '{"shadow_banned": false}'::jsonb)).* from profiles p where p.id = auth.uid()
$$;

-- "Unusually fast" compares with the median of people: one person's repeated runs count once.
create or replace function public.test_duration_stats(p_test_key text, p_exclude_user uuid default null)
returns table (sessions bigint, median_seconds numeric)
language sql stable security definer set search_path = public as $$
  select count(*)::bigint,
         coalesce(percentile_cont(0.5) within group (order by seconds), 0)::numeric
  from (
    select percentile_cont(0.5) within group (order by time_spent_seconds) as seconds
    from test_sessions
    where test_key = p_test_key
      and is_flagged = false
      and review_status in ('ok', 'cleared')
      and (p_exclude_user is null or user_id <> p_exclude_user)
    group by user_id
  ) per_user
$$;

-- ---------------------------------------------------------------------------
-- 3. Size limits for text that clients write directly. A write of another
--    column is not checked, so existing long values never block XP or streak updates of the same row.
-- ---------------------------------------------------------------------------
create or replace function private.is_allowed_avatar(p_url text) returns boolean
language sql immutable set search_path = public as $$
  select p_url is null
    or (length(p_url) <= 200000 and p_url ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$')
    or (length(p_url) <= 500 and p_url ~ '^https://(api\.nmt-arena\.fun|lh3\.googleusercontent\.com|cdn\.discordapp\.com)/')
$$;

-- Control, invisible and text-direction characters could forge or hide a name in the rankings.
-- U+200D stays allowed inside a name (joined emoji), but a name needs something visible.
create or replace function private.is_allowed_name(p_name text) returns boolean
language sql immutable set search_path = public as $$
  select p_name !~ U&'[\0001-\001F\007F-\009F\061C\200B\200C\200E\200F\2028-\202E\2060-\2069\FEFF]'
    and regexp_replace(p_name, U&'[\\s\00A0\00AD\034F\115F\1160\17B4\17B5\180B-\180E\2000-\200D\202F\205F\2800\3000\3164\FE00-\FE0F\FFA0]', '', 'g') <> ''
$$;

create or replace function public.profile_text_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    -- Values come from sign-up metadata: trim them rather than block the sign-up.
    new.display_name := left(new.display_name, 60);
    if not private.is_allowed_name(new.display_name) then new.display_name := new.username; end if;
    new.bio := left(new.bio, 240);
    new.school := left(new.school, 120);
    new.college := left(new.college, 120);
    new.city := left(new.city, 120);
    new.region := left(new.region, 60);
    if not private.is_allowed_avatar(new.avatar_url) then new.avatar_url := null; end if;
    return new;
  end if;
  if (new.display_name is distinct from old.display_name and length(new.display_name) > 60)
    or (new.bio is distinct from old.bio and length(new.bio) > 240)
    or (new.school is distinct from old.school and length(new.school) > 120)
    or (new.college is distinct from old.college and length(new.college) > 120)
    or (new.city is distinct from old.city and length(new.city) > 120)
    or (new.region is distinct from old.region and length(new.region) > 60)
    or (new.country is distinct from old.country and length(new.country) > 60)
    or (new.discord_username is distinct from old.discord_username and length(new.discord_username) > 64)
    or (new.instagram_handle is distinct from old.instagram_handle and length(new.instagram_handle) > 64)
    or (new.telegram_handle is distinct from old.telegram_handle and length(new.telegram_handle) > 64)
  then
    raise exception 'profile field is too long' using errcode = '22001';
  end if;
  if new.display_name is distinct from old.display_name and not private.is_allowed_name(new.display_name) then
    raise exception 'display name is not allowed' using errcode = '22023';
  end if;
  if new.avatar_url is distinct from old.avatar_url and not private.is_allowed_avatar(new.avatar_url) then
    raise exception 'avatar is not allowed' using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists profile_text_guard_trg on profiles;
create trigger profile_text_guard_trg
  before insert or update of display_name, bio, school, college, city, region, country,
    discord_username, instagram_handle, telegram_handle, avatar_url
  on profiles for each row execute function public.profile_text_guard();

create or replace function public.group_text_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.owner_id is not null then
    perform 1 from profiles where id = new.owner_id for update;
    if (select count(*) from groups where owner_id = new.owner_id) >= 20 then
      raise exception 'too many groups' using errcode = '54000';
    end if;
  end if;
  if length(trim(new.name)) not between 2 and 60 or length(new.description) > 240 then
    raise exception 'group text has a wrong length' using errcode = '22001';
  end if;
  if not private.is_allowed_avatar(new.avatar_url) then
    raise exception 'avatar is not allowed' using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists group_text_guard_trg on groups;
create trigger group_text_guard_trg before insert or update of name, description, avatar_url on groups
  for each row execute function public.group_text_guard();

-- ---------------------------------------------------------------------------
-- 4. Sign-up: never publish the e-mail name, the real name or the photo from Google/Discord.
--    Without a chosen username the account gets user_<random>; the user picks a name on /welcome.
--    Mirrors apps/web/lib/auth/ensure-profile.ts.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  base text;
  candidate text;
  n integer := 0;
begin
  begin
    if coalesce(meta->>'username', '') ~ '^[A-Za-z0-9_]{3,32}$' then
      base := meta->>'username';
    else
      base := 'user_' || left(replace(gen_random_uuid()::text, '-', ''), 8);
    end if;

    candidate := base;
    while exists (select 1 from profiles where lower(username) = lower(candidate)) loop
      n := n + 1;
      if n > 50 then
        candidate := left(base, 22) || '_' || left(replace(gen_random_uuid()::text, '-', ''), 6);
        exit;
      end if;
      candidate := left(base, 26) || '_' || n::text;
    end loop;

    insert into profiles (id, username, display_name, region, school)
    values (
      new.id,
      candidate,
      coalesce(nullif(trim(coalesce(meta->>'display_name', '')), ''), candidate),
      case when jsonb_typeof(meta->'region') = 'string' then meta->>'region' end,
      case when jsonb_typeof(meta->'school') = 'string' then meta->>'school' end
    )
    on conflict (id) do nothing;
  exception when others then
    raise warning 'handle_new_user failed for %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Shop: lock the buyer before the ownership check, so a double click is charged once.
-- ---------------------------------------------------------------------------
create or replace function public.buy_cosmetic_with_coins(
  p_user_id uuid,
  p_cosmetic_id integer
) returns text language plpgsql security definer set search_path = public as $$
declare
  v_price bigint;
begin
  select coin_price into v_price from cosmetics where id = p_cosmetic_id and is_active = true;
  if not found then return 'not_found'; end if;
  if v_price is null then return 'not_for_coins'; end if;

  perform 1 from profiles where id = p_user_id for update;
  if exists (select 1 from user_cosmetics where user_id = p_user_id and cosmetic_id = p_cosmetic_id) then
    return 'already_owned';
  end if;
  if not spend_coins(p_user_id, v_price, 'shop_spend') then return 'insufficient_funds'; end if;

  insert into user_cosmetics (user_id, cosmetic_id, source) values (p_user_id, p_cosmetic_id, 'purchase_coins');
  return 'ok';
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Refunds: money returned by the store or LiqPay takes the goods back.
-- ---------------------------------------------------------------------------
alter table purchases add column if not exists refunded_at timestamptz;
alter table purchases drop constraint if exists purchases_status_check;
alter table purchases add constraint purchases_status_check check (status in ('pending', 'paid', 'failed', 'refunded'));

create or replace function public.complete_purchase(p_order_id text) returns text
language plpgsql security definer set search_path = public as $$
declare
  p record;
begin
  select * into p from purchases where liqpay_order_id = p_order_id for update;
  if not found then return 'not_found'; end if;
  -- A refunded order must not be granted again by a late or repeated "paid" callback.
  if p.status in ('paid', 'refunded') then return 'already_done'; end if;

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

-- Returns 'refunded' | 'already_done' | 'not_found'. An order refunded before it was granted is
-- closed, so a late "paid" callback gives nothing. Coins already spent stay spent
-- (the balance never goes below zero).
create or replace function public.refund_purchase(p_order_id text) returns text
language plpgsql security definer set search_path = public as $$
declare
  p record;
  v_balance bigint;
  v_take bigint;
begin
  select * into p from purchases where liqpay_order_id = p_order_id for update;
  if not found then return 'not_found'; end if;
  if p.status = 'refunded' then return 'already_done'; end if;

  update purchases set status = 'refunded', refunded_at = now() where id = p.id;
  if p.status <> 'paid' then return 'refunded'; end if;
  if p.kind = 'backpack' then
    select coin_balance into v_balance from profiles where id = p.user_id for update;
    v_take := least(coalesce(v_balance, 0), coalesce(p.coin_amount, 0));
    if v_take > 0 then
      update profiles set coin_balance = coin_balance - v_take, updated_at = now() where id = p.user_id;
      insert into coin_events (user_id, amount, reason) values (p.user_id, -v_take, 'purchase_refund');
    end if;
  elsif p.kind = 'cosmetic' then
    -- Paid twice for one item and got one payment back: the other payment still covers it.
    delete from user_cosmetics c
    where c.user_id = p.user_id and c.cosmetic_id = p.ref_id and c.source = 'purchase_money'
      and not exists (select 1 from purchases o where o.user_id = p.user_id and o.kind = 'cosmetic'
                      and o.ref_id = p.ref_id and o.status = 'paid');
    if found then
      update profile_loadout set
        avatar_frame_id = nullif(avatar_frame_id, p.ref_id),
        hud_theme_id = nullif(hud_theme_id, p.ref_id),
        name_color_id = nullif(name_color_id, p.ref_id),
        flair_id = nullif(flair_id, p.ref_id)
      where user_id = p.user_id;
    end if;
  end if;
  return 'refunded';
end;
$$;
revoke all on function public.refund_purchase(text) from public, anon, authenticated;
grant execute on function public.refund_purchase(text) to service_role;

-- ---------------------------------------------------------------------------
-- 7. Housekeeping used by cron/daily.
-- ---------------------------------------------------------------------------
-- Unanswered challenges and unfinished duels no longer block new ones forever.
create or replace function public.expire_duels() returns integer
language sql security definer set search_path = public as $$
  with done as (
    update duels set status = 'expired'
    where (status = 'active' and expires_at < now())
       or (status = 'pending' and created_at < now() - interval '7 days')
    returning 1
  )
  select count(*)::integer from done
$$;
revoke all on function public.expire_duels() from public, anon, authenticated;
grant execute on function public.expire_duels() to service_role;

-- A missed day ends the streak at midnight, not at the next test (same rule as update_streak()).
create or replace function public.reset_broken_streaks() returns integer
language sql security definer set search_path = public as $$
  with done as (
    update profiles set current_streak = 0
    where current_streak > 0
      and (last_active_date is null
        or last_active_date < kyiv_today() - 2
        or (last_active_date = kyiv_today() - 2 and streak_freezes = 0))
    returning 1
  )
  select count(*)::integer from done
$$;
revoke all on function public.reset_broken_streaks() from public, anon, authenticated;
grant execute on function public.reset_broken_streaks() to service_role;

revoke all on function public.profile_text_guard() from public, anon, authenticated;
revoke all on function public.group_text_guard() from public, anon, authenticated;
revoke all on function private.is_allowed_avatar(text) from public, anon, authenticated;
grant execute on function private.is_allowed_avatar(text) to service_role;

-- ---------------------------------------------------------------------------
-- 8. Three badges had no rule that could ever award them, so they are no longer offered.
--    Only definitions that nobody holds are removed.
-- ---------------------------------------------------------------------------
delete from badge_definitions b
where b.slug in ('google_not_needed', 'no_chance', 'best_school')
  and not exists (select 1 from user_badges u where u.badge_id = b.id)
  and not exists (select 1 from inventory_events e where e.badge_id = b.id);
