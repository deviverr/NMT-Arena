-- NMT Arena beta hardening, part 2: functions.
--
-- Every function here pins search_path. Privileges are set in
-- 202609270005_privileges.sql: all SECURITY DEFINER functions are service_role
-- only, except the few client RPCs that derive the caller from auth.uid().

set local client_min_messages = warning;

-- ===========================================================================
-- RLS helpers (schema "private" is not exposed through PostgREST)
-- ===========================================================================
create or replace function private.is_shadow_banned(p_user_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select shadow_banned from public.profiles where id = p_user_id), false)
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

create or replace function private.is_group_member(p_group_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
     and exists (select 1 from public.group_members m where m.group_id = p_group_id and m.user_id = auth.uid())
$$;

create or replace function private.can_view_group(p_group_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.groups g
    where g.id = p_group_id
      and (g.privacy = 'public'
           or g.owner_id = auth.uid()
           or exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = auth.uid()))
  )
$$;

-- ===========================================================================
-- Trigger functions
-- ===========================================================================

-- Runs as definer: a member leaving (authenticated) must be able to refresh the
-- counter, and GoTrue's cascade delete runs with search_path=auth.
create or replace function public.sync_group_member_count() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  affected uuid := coalesce(new.group_id, old.group_id);
begin
  update groups
  set member_count = (select count(*) from group_members where group_id = affected)
  where id = affected;
  return null;
end;
$$;

-- Friends: requester/addressee may never be changed by an update.
create or replace function public.friends_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.requester_id <> old.requester_id or new.addressee_id <> old.addressee_id then
    raise exception 'friendship participants are immutable';
  end if;
  return new;
end;
$$;
drop trigger if exists friends_guard_trg on friends;
create trigger friends_guard_trg before update on friends
  for each row execute function public.friends_guard();

-- Loadout: every equipped item must be owned and match its slot type.
create or replace function public.profile_loadout_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  slot record;
begin
  for slot in
    select * from (values
      (new.avatar_frame_id, 'avatar_frame'),
      (new.hud_theme_id, 'hud_theme'),
      (new.name_color_id, 'name_color'),
      (new.flair_id, 'flair')
    ) as s(cosmetic_id, slot_type)
    where s.cosmetic_id is not null
  loop
    if not exists (select 1 from user_cosmetics uc where uc.user_id = new.user_id and uc.cosmetic_id = slot.cosmetic_id) then
      raise exception 'cosmetic % is not owned', slot.cosmetic_id using errcode = '42501';
    end if;
    if not exists (select 1 from cosmetics c where c.id = slot.cosmetic_id and c.type = slot.slot_type) then
      raise exception 'cosmetic % does not fit slot %', slot.cosmetic_id, slot.slot_type using errcode = '23514';
    end if;
  end loop;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists profile_loadout_guard_trg on profile_loadout;
create trigger profile_loadout_guard_trg before insert or update on profile_loadout
  for each row execute function public.profile_loadout_guard();

-- Profile creation on signup. Mirrors apps/web/lib/auth/ensure-profile.ts
-- (username from metadata.username, else e-mail local part; display_name,
-- avatar_url, region, school from metadata), so ensureProfile() finds the row
-- and becomes a no-op. Never blocks signup: any failure falls back to the
-- lazy ensureProfile() path.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  base text;
  candidate text;
  n integer := 0;
  v_display text;
begin
  begin
    if coalesce(meta->>'username', '') ~ '^[A-Za-z0-9_]{3,32}$' then
      base := meta->>'username';
    else
      base := left(regexp_replace(split_part(coalesce(new.email, ''), '@', 1), '[^a-zA-Z0-9_]', '_', 'g'), 24);
      if base = '' then base := 'user_' || left(replace(new.id::text, '-', ''), 8); end if;
      if length(base) < 3 then base := base || '_nmt'; end if;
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

    v_display := nullif(trim(coalesce(meta->>'display_name', '')), '');
    if v_display is null then
      v_display := coalesce(nullif(meta->>'full_name', ''), candidate);
    end if;

    insert into profiles (id, username, display_name, avatar_url, region, school)
    values (
      new.id,
      candidate,
      left(v_display, 60),
      case when jsonb_typeof(meta->'avatar_url') = 'string' then meta->>'avatar_url' end,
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ===========================================================================
-- XP / streak / quests (service-only)
-- ===========================================================================
create or replace function public.award_xp(
  p_user_id uuid,
  p_amount integer,
  p_reason text,
  p_session_id uuid default null
) returns integer language plpgsql security definer set search_path = public as $$
declare
  v_banned boolean;
  today_awarded integer;
  applied integer;
  new_xp integer;
begin
  if p_reason is null or p_reason not in (
    'test_complete', 'speed_bonus', 'streak_bonus', 'badge_earned', 'quest_complete',
    'daily_challenge', 'penalty', 'admin_adjust', 'penalty_reversal'
  ) then
    raise exception 'invalid xp reason %', p_reason using errcode = '22023';
  end if;
  if p_amount is null or p_amount = 0 then return 0; end if;

  -- Serialize all XP changes for this user.
  select is_banned into v_banned from profiles where id = p_user_id for update;
  if not found then return 0; end if;

  if v_banned and p_reason not in ('penalty', 'admin_adjust') then
    return 0;
  end if;

  if p_reason in ('test_complete', 'speed_bonus', 'streak_bonus') then
    select coalesce(sum(amount), 0) into today_awarded
    from xp_events
    where user_id = p_user_id
      and created_at >= kyiv_day_start()
      and reason in ('test_complete', 'speed_bonus', 'streak_bonus');
    applied := greatest(0, least(p_amount, 2000 - today_awarded));
  elsif p_reason in ('badge_earned', 'quest_complete', 'daily_challenge') then
    applied := greatest(0, least(p_amount, 1000));
  elsif p_reason = 'penalty' then
    applied := least(0, p_amount);
  elsif p_reason = 'penalty_reversal' then
    applied := greatest(0, p_amount);
  else -- admin_adjust: either sign
    applied := p_amount;
  end if;

  if applied = 0 then
    return 0;
  end if;

  update profiles
  set total_xp = greatest(0, total_xp + applied),
      updated_at = now()
  where id = p_user_id
  returning total_xp into new_xp;

  insert into xp_events (user_id, amount, reason, session_id)
  values (p_user_id, applied, p_reason, p_session_id);

  update profiles set current_rank = rank_for_xp(new_xp) where id = p_user_id;
  return applied;
end;
$$;

create or replace function public.update_streak(p_user_id uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  last_date date;
  today date := kyiv_today();
  freezes integer;
  new_streak integer;
begin
  select last_active_date, streak_freezes into last_date, freezes
  from profiles where id = p_user_id for update;
  if not found then return 0; end if;

  if last_date = today then
    update profiles set tests_completed = tests_completed + 1, updated_at = now()
    where id = p_user_id returning current_streak into new_streak;
  elsif last_date = today - 1 or (last_date = today - 2 and freezes > 0) then
    update profiles
    set current_streak = current_streak + 1,
        longest_streak = greatest(longest_streak, current_streak + 1),
        streak_freezes = case when last_date = today - 2 then streak_freezes - 1 else streak_freezes end,
        last_active_date = today,
        tests_completed = tests_completed + 1,
        updated_at = now()
    where id = p_user_id returning current_streak into new_streak;
  else
    update profiles
    set current_streak = 1,
        longest_streak = greatest(longest_streak, 1),
        last_active_date = today,
        tests_completed = tests_completed + 1,
        updated_at = now()
    where id = p_user_id returning current_streak into new_streak;
  end if;
  return coalesce(new_streak, 0);
end;
$$;

create or replace function public.advance_quests(
  p_user_id uuid,
  p_score_percent numeric,
  p_subject_slug text
) returns void language plpgsql security definer set search_path = public as $$
declare
  q record;
  v_today date := kyiv_today();
  v_period_start date;
  v_goal integer;
  v_increment integer;
  v_progress integer;
  v_completed boolean;
begin
  for q in select * from quests where is_active = true loop
    if q.quest_type = 'weekly' then
      v_period_start := date_trunc('week', v_today)::date;
    else
      v_period_start := v_today;
    end if;

    if q.requirement_type = 'score_threshold' then
      v_goal := 1;
    else
      v_goal := coalesce((q.requirement_value->>'count')::integer, 1);
    end if;

    if q.requirement_type = 'tests_count' then
      v_increment := 1;
    elsif q.requirement_type = 'subject_tests' then
      v_increment := case when p_subject_slug is not null and p_subject_slug = (q.requirement_value->>'subject') then 1 else 0 end;
    elsif q.requirement_type = 'score_threshold' then
      v_increment := case when p_score_percent >= (q.requirement_value->>'percent')::numeric then 1 else 0 end;
    else
      v_increment := 0;
    end if;

    insert into user_quest_progress (user_id, quest_id, progress, goal, period_start)
    values (p_user_id, q.id, 0, v_goal, v_period_start)
    on conflict (user_id, quest_id, period_start) do nothing;

    update user_quest_progress
    set progress = least(goal, progress + v_increment)
    where user_id = p_user_id and quest_id = q.id and period_start = v_period_start
    returning progress, is_completed into v_progress, v_completed;

    if v_progress >= v_goal and coalesce(v_completed, false) = false then
      update user_quest_progress
      set is_completed = true, completed_at = now()
      where user_id = p_user_id and quest_id = q.id and period_start = v_period_start;
      perform award_xp(p_user_id, q.xp_reward, 'quest_complete', null);
    end if;
  end loop;
end;
$$;

-- ===========================================================================
-- Coins (service-only)
-- ===========================================================================
-- Earn reasons used by beta: test_bonus, rewarded_ad (web), purchase
-- (complete_purchase), season_reward (claim_season_tier), duel_reward
-- (settle_duel_for_session), promo_code (redeem_promo_code); plus admin_adjust
-- and refund for admin tooling. Caps follow the Kyiv day.
create or replace function public.award_coins(
  p_user_id uuid,
  p_amount bigint,
  p_reason text,
  p_session_id uuid default null
) returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_banned boolean;
  today_earned bigint;
  capped_amount bigint;
begin
  if p_reason is null or p_reason not in (
    'test_bonus', 'rewarded_ad', 'purchase', 'season_reward', 'duel_reward',
    'promo_code', 'admin_adjust', 'refund'
  ) then
    raise exception 'invalid coin reason %', p_reason using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
    return 0;
  end if;

  select is_banned into v_banned from profiles where id = p_user_id for update;
  if not found then return 0; end if;
  -- Banned users stop earning; paid purchases / refunds / admin grants still land.
  if v_banned and p_reason not in ('purchase', 'refund', 'admin_adjust') then
    return 0;
  end if;

  if p_reason in ('test_bonus', 'rewarded_ad') then
    select coalesce(sum(amount), 0) into today_earned
    from coin_events
    where user_id = p_user_id
      and created_at >= kyiv_day_start()
      and reason in ('test_bonus', 'rewarded_ad');
    capped_amount := greatest(0, least(p_amount, 1000 - today_earned));
  elsif p_reason = 'duel_reward' then
    select coalesce(sum(amount), 0) into today_earned
    from coin_events
    where user_id = p_user_id
      and created_at >= kyiv_day_start()
      and reason = 'duel_reward';
    capped_amount := greatest(0, least(p_amount, 500, 1500 - today_earned));
  elsif p_reason = 'season_reward' then
    capped_amount := least(p_amount, 10000);
  else
    capped_amount := p_amount;
  end if;

  if capped_amount = 0 then
    return 0;
  end if;

  update profiles
  set coin_balance = coin_balance + capped_amount,
      updated_at = now()
  where id = p_user_id;

  insert into coin_events (user_id, amount, reason, session_id)
  values (p_user_id, capped_amount, p_reason, p_session_id);

  return capped_amount;
end;
$$;

create or replace function public.spend_coins(
  p_user_id uuid,
  p_amount bigint,
  p_reason text
) returns boolean language plpgsql security definer set search_path = public as $$
declare
  current_balance bigint;
begin
  if p_reason is null or p_reason not in ('shop_spend', 'season_premium', 'badge_f2p', 'admin_adjust') then
    raise exception 'invalid coin spend reason %', p_reason using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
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

-- Duels: lock the rows, only count the caller's own accepted session.
create or replace function public.settle_duel_for_session(
  p_user_id uuid,
  p_subject_id integer,
  p_score_percent numeric,
  p_session_id uuid
) returns void language plpgsql security definer set search_path = public as $$
declare
  d record;
  v_both boolean;
  v_winner uuid;
  v_c numeric;
  v_o numeric;
begin
  if p_subject_id is null or p_session_id is null then return; end if;
  if not exists (
    select 1 from test_sessions ts
    where ts.id = p_session_id and ts.user_id = p_user_id
      and ts.is_flagged = false and ts.review_status in ('ok', 'cleared')
  ) then
    return;
  end if;

  for d in
    select * from duels
    where status = 'active'
      and subject_id = p_subject_id
      and now() < expires_at
      and (challenger_id = p_user_id or opponent_id = p_user_id)
    for update
  loop
    if d.challenger_id = p_user_id and d.challenger_session_id is null then
      update duels set challenger_score_percent = p_score_percent, challenger_session_id = p_session_id where id = d.id;
    elsif d.opponent_id = p_user_id and d.opponent_session_id is null then
      update duels set opponent_score_percent = p_score_percent, opponent_session_id = p_session_id where id = d.id;
    else
      continue;
    end if;

    select (challenger_session_id is not null and opponent_session_id is not null),
           challenger_score_percent, opponent_score_percent
    into v_both, v_c, v_o
    from duels where id = d.id;

    if v_both then
      if v_c > v_o then v_winner := d.challenger_id;
      elsif v_o > v_c then v_winner := d.opponent_id;
      else v_winner := null;
      end if;

      update duels set status = 'completed', winner_id = v_winner where id = d.id;
      if v_winner is not null then
        perform award_coins(v_winner, least(greatest(d.coin_reward, 0), 500), 'duel_reward', null);
      end if;
    end if;
  end loop;
end;
$$;

-- ===========================================================================
-- Backend API support (service-only), same names as the earlier branch
-- ===========================================================================
create or replace function public.register_test_attempt(
  p_key text,
  p_subject_id integer,
  p_question_count integer,
  p_title text
) returns tests language plpgsql security definer set search_path = public as $$
declare
  qc integer := case when p_question_count between 3 and 200 then p_question_count else null end;
  result tests;
begin
  insert into tests as t (key, subject_id, title, question_count, min_seconds, attempts_count)
  values (p_key, p_subject_id, left(p_title, 200), qc, greatest(60, coalesce(qc, 0) * 20), 1)
  on conflict (key) do update set
    attempts_count = t.attempts_count + 1,
    subject_id = coalesce(t.subject_id, excluded.subject_id),
    title = coalesce(t.title, excluded.title),
    question_count = case when t.verified or t.question_count is not null then t.question_count else excluded.question_count end,
    min_seconds = case
      when t.verified or t.question_count is not null then t.min_seconds
      else greatest(t.min_seconds, excluded.min_seconds)
    end
  returning * into result;
  return result;
end;
$$;

create or replace function public.test_duration_stats(p_test_key text, p_exclude_user uuid default null)
returns table (sessions bigint, median_seconds numeric)
language sql stable security definer set search_path = public as $$
  select count(*)::bigint,
         coalesce(percentile_cont(0.5) within group (order by time_spent_seconds), 0)::numeric
  from test_sessions
  where test_key = p_test_key
    and is_flagged = false
    and review_status in ('ok', 'cleared')
    and (p_exclude_user is null or user_id <> p_exclude_user)
$$;

create or replace function public.find_user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = public, auth as $$
  select u.id from auth.users u
  where lower(u.email) = lower(trim(p_email))
  order by u.created_at
  limit 1
$$;

create or replace function public.grant_supporter_freezes() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  update profiles
  set streak_freezes = least(5, streak_freezes + 1),
      supporter_freeze_granted_at = now()
  where supporter_until is not null
    and supporter_until > now()
    and (supporter_freeze_granted_at is null or supporter_freeze_granted_at <= now() - interval '7 days')
    and streak_freezes < 5;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Retention promised in the privacy policy:
--   integrity details and device fingerprint: 12 months
--   test sessions: 24 months
--   unconsumed attempts: 30 days
create or replace function public.apply_retention() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  scrubbed integer;
  deleted_sessions integer;
  deleted_attempts integer;
begin
  update test_sessions set integrity = null, fingerprint = null
  where created_at < now() - interval '12 months' and (integrity is not null or fingerprint is not null);
  get diagnostics scrubbed = row_count;

  delete from test_sessions where created_at < now() - interval '24 months';
  get diagnostics deleted_sessions = row_count;

  delete from test_attempts where consumed_at is null and started_at < now() - interval '30 days';
  get diagnostics deleted_attempts = row_count;

  return jsonb_build_object('scrubbed', scrubbed, 'deleted_sessions', deleted_sessions, 'deleted_attempts', deleted_attempts);
end;
$$;

-- ===========================================================================
-- Client-callable RPCs (caller = auth.uid(); granted to authenticated)
-- ===========================================================================

-- Own full profile row, including private columns (coin_balance, is_admin,
-- email_notifications, consent fields...). Use .rpc('get_my_profile').maybeSingle().
create or replace function public.get_my_profile() returns setof profiles
language sql stable security definer set search_path = public as $$
  select * from profiles where id = auth.uid()
$$;

-- Join by invite code honoring join_mode. Returns
-- {status: joined|pending|already_member|already_requested|not_found, group_id}.
create or replace function public.join_group_by_code(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  g record;
  v_req record;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select id, join_mode into g from groups where invite_code = upper(trim(coalesce(p_code, '')));
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if exists (select 1 from group_members where group_id = g.id and user_id = v_uid) then
    return jsonb_build_object('status', 'already_member', 'group_id', g.id);
  end if;

  if g.join_mode = 'approval' then
    select * into v_req from group_join_requests where group_id = g.id and user_id = v_uid for update;
    if found and v_req.status = 'pending' then
      return jsonb_build_object('status', 'already_requested', 'group_id', g.id);
    elsif found then
      update group_join_requests set status = 'pending', updated_at = now() where id = v_req.id;
    else
      insert into group_join_requests (group_id, user_id, status) values (g.id, v_uid, 'pending');
    end if;
    return jsonb_build_object('status', 'pending', 'group_id', g.id);
  end if;

  insert into group_members (group_id, user_id, role) values (g.id, v_uid, 'member')
  on conflict (group_id, user_id) do nothing;
  return jsonb_build_object('status', 'joined', 'group_id', g.id);
end;
$$;

-- Group owner (or group admin) accepts/declines a pending join request.
-- p_action: 'accept' | 'decline'. Returns {status: accepted|declined|not_found|forbidden}.
create or replace function public.respond_group_join_request(p_request_id uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  r record;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if p_action not in ('accept', 'decline') then raise exception 'invalid action' using errcode = '22023'; end if;

  select jr.*, g.owner_id into r
  from group_join_requests jr join groups g on g.id = jr.group_id
  where jr.id = p_request_id
  for update of jr;
  if not found then return jsonb_build_object('status', 'not_found'); end if;

  if r.owner_id <> v_uid and not exists (
    select 1 from group_members m where m.group_id = r.group_id and m.user_id = v_uid and m.role in ('owner', 'admin')
  ) then
    return jsonb_build_object('status', 'forbidden');
  end if;

  if p_action = 'accept' then
    insert into group_members (group_id, user_id, role) values (r.group_id, r.user_id, 'member')
    on conflict (group_id, user_id) do nothing;
  end if;
  update group_join_requests
  set status = case when p_action = 'accept' then 'accepted' else 'declined' end,
      updated_at = now()
  where id = r.id;
  return jsonb_build_object('status', case when p_action = 'accept' then 'accepted' else 'declined' end, 'group_id', r.group_id);
end;
$$;

-- Invite code for members only (null otherwise).
create or replace function public.group_invite_code(p_group_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select g.invite_code from groups g
  where g.id = p_group_id
    and exists (select 1 from group_members m where m.group_id = g.id and m.user_id = auth.uid())
$$;

-- Teacher view: members of a group the caller owns/admins, with integrity info.
create or replace function public.group_integrity_report(p_group_id uuid)
returns table (
  user_id uuid,
  username text,
  display_name text,
  total_xp integer,
  tests_last_30d bigint,
  flagged_last_30d bigint,
  avg_integrity numeric,
  active_sanction text,
  sanction_expires_at timestamptz
) language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not (
    exists (select 1 from groups g where g.id = p_group_id and g.owner_id = auth.uid())
    or exists (
      select 1 from group_members gm
      where gm.group_id = p_group_id and gm.user_id = auth.uid() and gm.role in ('owner', 'admin')
    )
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select p.id, p.username, p.display_name, p.total_xp,
    (select count(*) from test_sessions ts where ts.user_id = p.id and ts.created_at > now() - interval '30 days'),
    (select count(*) from test_sessions ts where ts.user_id = p.id and ts.created_at > now() - interval '30 days' and (ts.is_flagged or ts.review_status in ('pending', 'cheating'))),
    (select round(avg(ts.integrity_score), 1) from test_sessions ts where ts.user_id = p.id and ts.created_at > now() - interval '30 days' and ts.integrity_score is not null),
    (select a.kind from active_sanctions a where a.user_id = p.id order by a.expires_at desc nulls first limit 1),
    (select a.expires_at from active_sanctions a where a.user_id = p.id order by a.expires_at desc nulls first limit 1)
  from group_members gm
  join profiles p on p.id = gm.user_id
  where gm.group_id = p_group_id
  order by p.total_xp desc;
end;
$$;

-- Equip cosmetics (null = empty slot). Ownership/slot type enforced by
-- profile_loadout_guard, which also protects direct table upserts.
create or replace function public.equip_loadout(
  p_avatar_frame_id integer default null,
  p_hud_theme_id integer default null,
  p_name_color_id integer default null,
  p_flair_id integer default null
) returns profile_loadout
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  result profile_loadout;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  insert into profile_loadout (user_id, avatar_frame_id, hud_theme_id, name_color_id, flair_id, updated_at)
  values (v_uid, p_avatar_frame_id, p_hud_theme_id, p_name_color_id, p_flair_id, now())
  on conflict (user_id) do update set
    avatar_frame_id = excluded.avatar_frame_id,
    hud_theme_id = excluded.hud_theme_id,
    name_color_id = excluded.name_color_id,
    flair_id = excluded.flair_id,
    updated_at = now()
  returning * into result;
  return result;
end;
$$;

-- Beta's disabled season-pass stubs: pin search_path.
alter function public.unlock_season_premium(uuid, uuid) set search_path = public;
alter function public.claim_season_tier(uuid, integer) set search_path = public;
alter function public.rank_for_xp(integer) set search_path = public;
