-- NMT Arena beta hardening, part 5: least-privilege grants.
--
-- Replaces the beta blanket grants (docker/db-init/grants.sql and the default
-- privileges in docker/postgres/init/00-roles.sql gave anon/authenticated ALL
-- on every table and EXECUTE on every function). From here on:
--   * service_role: everything (server-side API, BYPASSRLS)
--   * anon/authenticated: only what is granted explicitly below; RLS still
--     filters rows.
--
-- New objects created later get service_role-only privileges by default.

-- ---------------------------------------------------------------------------
-- 1. Reset
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated, public;
revoke all on all sequences in schema public from anon, authenticated, public;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

-- Default privileges for objects postgres creates later.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
-- PUBLIC execute on new functions is a global default; per-schema revokes are
-- ignored for it, so revoke globally for the migrating role.
alter default privileges revoke execute on functions from public;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema private to anon, authenticated, service_role;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;

-- ---------------------------------------------------------------------------
-- 2. Public read (anon + authenticated); RLS filters rows where relevant
-- ---------------------------------------------------------------------------
grant select on
  subjects, badge_definitions, daily_challenges, quests, tests,
  cosmetics, coin_packs, seasons, season_tiers,
  user_badges, user_cosmetics, profile_loadout, daily_challenge_completions,
  groups, group_members
  to anon, authenticated;

grant select on leaderboard_global, leaderboard_by_subject, leaderboard_period, active_sanctions
  to anon, authenticated;

-- Profiles: public columns only. Private columns (coin_balance, is_admin,
-- is_banned, shadow_banned, email_notifications, streak_freezes, consent /
-- birth fields, supporter_freeze_granted_at, fair_play_enabled) are read via
-- get_my_profile() or the service client.
grant select (id, username, display_name, avatar_url, bio, school, college, city, region, country,
  discord_username, instagram_handle, telegram_handle, show_socials,
  total_xp, current_rank, current_streak, longest_streak, last_active_date, tests_completed,
  supporter_until, created_at, updated_at)
  on profiles to anon, authenticated;

-- Sessions: never expose fingerprint / integrity details / session_hash / attempt_id.
grant select (id, user_id, subject_id, source_site, source_url, score, total_questions, score_percent,
  time_spent_seconds, xp_earned, streak_at_time, speed_bonus, streak_bonus, is_flagged,
  review_status, integrity_score, xp_multiplier, test_key, created_at)
  on test_sessions to anon, authenticated;

-- Donations: display fields only (never email / raw payload / user link).
grant select (id, donor_name, message, amount, currency, is_public, created_at)
  on donations to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Own-row reads (authenticated; RLS: auth.uid() = user_id / participant)
-- ---------------------------------------------------------------------------
grant select on
  xp_events, coin_events, user_quest_progress, user_season_progress,
  purchases, inventory_events, promo_code_redemptions,
  notifications, notifications_log, duels, friends, group_join_requests,
  test_attempts, user_sanctions, admin_audit_logs
  to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Client writes (authenticated), all under RLS
-- ---------------------------------------------------------------------------
grant update (display_name, avatar_url, bio, school, college, city, region, country,
  discord_username, instagram_handle, telegram_handle, email_notifications, show_socials,
  fair_play_enabled, updated_at)
  on profiles to authenticated;

grant update (is_read) on notifications to authenticated;

grant insert (requester_id, addressee_id, status) on friends to authenticated;
grant update (status) on friends to authenticated;
grant delete on friends to authenticated;

grant insert (name, description, owner_id, group_type, avatar_url, privacy, join_mode) on groups to authenticated;
grant update (name, description, group_type, avatar_url, privacy, join_mode) on groups to authenticated;
grant delete on groups to authenticated;

grant insert (group_id, user_id, role) on group_members to authenticated;
grant delete on group_members to authenticated;

grant insert (user_id, avatar_frame_id, hud_theme_id, name_color_id, flair_id, updated_at)
  on profile_loadout to authenticated;
-- user_id included because PostgREST upserts SET every payload column; the RLS
-- with-check (auth.uid() = user_id) keeps it pinned to the caller.
grant update (user_id, avatar_frame_id, hud_theme_id, name_color_id, flair_id, updated_at)
  on profile_loadout to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Functions
-- ---------------------------------------------------------------------------
-- Pure helpers.
grant execute on function public.rank_for_xp(integer) to anon, authenticated;
grant execute on function public.kyiv_today() to anon, authenticated;
grant execute on function public.kyiv_day_start() to anon, authenticated;

-- RLS helpers (schema private is not exposed as /rpc).
grant execute on function private.is_shadow_banned(uuid) to anon, authenticated;
grant execute on function private.is_admin() to anon, authenticated;
grant execute on function private.is_group_member(uuid) to anon, authenticated;
grant execute on function private.can_view_group(uuid) to anon, authenticated;

-- Client RPCs: caller is auth.uid(), never a parameter.
grant execute on function public.get_my_profile() to authenticated;
grant execute on function public.join_group_by_code(text) to authenticated;
grant execute on function public.respond_group_join_request(uuid, text) to authenticated;
grant execute on function public.group_invite_code(uuid) to authenticated;
grant execute on function public.group_integrity_report(uuid) to authenticated;
grant execute on function public.equip_loadout(integer, integer, integer, integer) to authenticated;

-- Everything else (award_xp, update_streak, advance_quests, award_coins,
-- spend_coins, buy_cosmetic_with_coins, complete_purchase, add_season_xp,
-- unlock_season_premium, claim_season_tier, settle_duel_for_session,
-- redeem_promo_code, register_test_attempt, test_duration_stats,
-- find_user_id_by_email, grant_supporter_freezes, apply_retention, trigger
-- functions) stays service_role only.

-- ---------------------------------------------------------------------------
-- 6. Pin search_path on every non-extension function in public/private.
-- ---------------------------------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and p.prokind in ('f', 'p')
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) c where c like 'search_path=%')
  loop
    execute format('alter function %s set search_path = public', f.sig);
  end loop;
end $$;
