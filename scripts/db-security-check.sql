-- DB security regression check. Runs as postgres, switches to anon /
-- authenticated (with request.jwt.claims like PostgREST does) and asserts what
-- the API roles can and cannot do. Everything happens in one transaction that
-- is rolled back. Prints PASS/FAIL per check; errors out if any check fails.
--
--   scripts/db-security-check.sh            (uses docker compose project nmtbeta)
\set ON_ERROR_STOP 1
\pset footer off
begin;

set local client_min_messages = warning;

-- ---------------------------------------------------------------------------
-- Fixtures: two users (profiles via handle_new_user trigger), a session with a
-- fingerprint, groups, a notification.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-4000-a000-00000000000a', 'secchk_alice@example.test', 'authenticated', 'authenticated', '{"username":"secchk_alice"}', now(), now()),
  ('00000000-0000-4000-a000-00000000000b', 'secchk_bob@example.test', 'authenticated', 'authenticated', '{"username":"secchk_bob"}', now(), now());

update profiles set tests_completed = 3, total_xp = 500, coin_balance = 50
where id in ('00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b');

insert into test_sessions (id, user_id, subject_id, source_site, score, total_questions, score_percent,
  time_spent_seconds, xp_earned, session_hash, fingerprint)
values ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000b',
  (select id from subjects where slug = 'math'), 'zno.osvita.ua', 8, 10, 80, 300, 100, 'secchk-hash-1', '{"ua":"secret"}');

insert into groups (id, name, owner_id, privacy, join_mode, invite_code) values
  ('00000000-0000-4000-c000-000000000001', 'secchk private approval', '00000000-0000-4000-a000-00000000000b', 'private', 'approval', 'SECCHK01'),
  ('00000000-0000-4000-c000-000000000002', 'secchk public open', '00000000-0000-4000-a000-00000000000b', 'public', 'invite_code', 'SECCHK02');
insert into group_members (group_id, user_id, role) values
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a000-00000000000b', 'owner'),
  ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-a000-00000000000b', 'owner');

insert into notifications (id, user_id, type, title) values
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-a000-00000000000a', 'test', 'hello');

-- ---------------------------------------------------------------------------
-- Harness
-- ---------------------------------------------------------------------------
create temp table secchk_results (id serial, status text, label text, detail text);

-- expect: 'denied'  -> must raise one of p_states (default 42501)
--         'ok'      -> must not raise
--         'rows'    -> must not raise and affect/return >= 1 row
--         'no_rows' -> must affect/return 0 rows, or be denied (42501)
create function pg_temp.chk(p_label text, p_role text, p_uid uuid, p_sql text, p_expect text,
                            p_states text[] default array['42501']) returns void
language plpgsql as $$
declare
  n bigint := 0;
  err_state text;
  err_msg text;
  ok boolean;
  detail text;
begin
  begin
    execute format('set local role %I', p_role);
    perform set_config('request.jwt.claims',
      case when p_uid is null then json_build_object('role', p_role)::text
           else json_build_object('sub', p_uid, 'role', p_role)::text end, true);
    execute p_sql;
    get diagnostics n = row_count;
  exception when others then
    get stacked diagnostics err_state = returned_sqlstate, err_msg = message_text;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);

  if p_expect = 'denied' then
    ok := err_state = any(p_states);
  elsif p_expect = 'ok' then
    ok := err_state is null;
  elsif p_expect = 'rows' then
    ok := err_state is null and n > 0;
  elsif p_expect = 'no_rows' then
    ok := (err_state is null and n = 0) or err_state = '42501';
  else
    raise exception 'bad expectation %', p_expect;
  end if;

  detail := case when err_state is not null then err_state || ' ' || err_msg else 'rows=' || n end;
  insert into secchk_results (status, label, detail)
  values (case when ok then 'PASS' else 'FAIL' end, p_role || ': ' || p_label, left(detail, 140));
end;
$$;

create function pg_temp.assert(p_label text, p_ok boolean, p_detail text default '') returns void
language sql as $$
  insert into secchk_results (status, label, detail)
  values (case when p_ok then 'PASS' else 'FAIL' end, p_label, p_detail);
$$;

select pg_temp.assert('handle_new_user created profiles from signup metadata',
  (select count(*) from profiles where username in ('secchk_alice', 'secchk_bob')) = 2);

-- ---------------------------------------------------------------------------
-- Service-only SECURITY DEFINER RPCs: anon + authenticated must be denied.
-- ---------------------------------------------------------------------------
select pg_temp.chk('exec ' || fn, r, case when r = 'authenticated' then '00000000-0000-4000-a000-00000000000a'::uuid end, 'select ' || call, 'denied')
from (values
  ('award_xp', $$public.award_xp('00000000-0000-4000-a000-00000000000a', 1000, 'test_complete', null)$$),
  ('update_streak', $$public.update_streak('00000000-0000-4000-a000-00000000000a')$$),
  ('advance_quests', $$public.advance_quests('00000000-0000-4000-a000-00000000000a', 100, 'math')$$),
  ('award_coins', $$public.award_coins('00000000-0000-4000-a000-00000000000a', 1000, 'purchase', null)$$),
  ('spend_coins', $$public.spend_coins('00000000-0000-4000-a000-00000000000b', 10, 'shop_spend')$$),
  ('buy_cosmetic_with_coins', $$public.buy_cosmetic_with_coins('00000000-0000-4000-a000-00000000000a', 1)$$),
  ('complete_purchase', $$public.complete_purchase('x')$$),
  ('add_season_xp', $$public.add_season_xp('00000000-0000-4000-a000-00000000000a', 1000)$$),
  ('unlock_season_premium', $$public.unlock_season_premium('00000000-0000-4000-a000-00000000000a', gen_random_uuid())$$),
  ('claim_season_tier', $$public.claim_season_tier('00000000-0000-4000-a000-00000000000a', 1)$$),
  ('settle_duel_for_session', $$public.settle_duel_for_session('00000000-0000-4000-a000-00000000000a', 1, 100, gen_random_uuid())$$),
  ('redeem_promo_code', $$public.redeem_promo_code('00000000-0000-4000-a000-00000000000a', 'X')$$),
  ('register_test_attempt', $$public.register_test_attempt('k', 1, 10, 't')$$),
  ('observe_test', $$public.observe_test('00000000-0000-4000-a000-00000000000a', 'k', 1, 10, 't')$$),
  ('refund_purchase', $$public.refund_purchase('x')$$),
  ('expire_duels', $$public.expire_duels()$$),
  ('reset_broken_streaks', $$public.reset_broken_streaks()$$),
  ('test_duration_stats', $$public.test_duration_stats('k', null)$$),
  ('find_user_id_by_email', $$public.find_user_id_by_email('secchk_bob@example.test')$$),
  ('grant_supporter_freezes', $$public.grant_supporter_freezes()$$),
  ('apply_retention', $$public.apply_retention()$$)
) as f(fn, call)
cross join (values ('anon'), ('authenticated')) as roles(r);

-- Client RPCs are not callable anonymously.
select pg_temp.chk('exec get_my_profile', 'anon', null, 'select * from public.get_my_profile()', 'denied');
select pg_temp.chk('exec join_group_by_code', 'anon', null, $$select public.join_group_by_code('SECCHK02')$$, 'denied');

-- Generic: no SECURITY DEFINER function in public is executable by anon, and
-- authenticated only has the client allow-list.
select pg_temp.assert('generic: anon executes no SECURITY DEFINER fn in public',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'EXECUTE')),
  coalesce((select string_agg(p.proname, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'EXECUTE')), ''));
select pg_temp.assert('generic: authenticated executes only allow-listed SECURITY DEFINER fns',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'EXECUTE')
                and p.proname not in ('get_my_profile', 'join_group_by_code', 'respond_group_join_request',
                                      'group_invite_code', 'group_integrity_report', 'equip_loadout', 'request_friend',
                                      'rotate_group_invite_code', 'withdraw_group_join_request')),
  coalesce((select string_agg(p.proname, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'EXECUTE')
              and p.proname not in ('get_my_profile', 'join_group_by_code', 'respond_group_join_request',
                                    'group_invite_code', 'group_integrity_report', 'equip_loadout', 'request_friend',
                                      'rotate_group_invite_code', 'withdraw_group_join_request')), ''));
select pg_temp.assert('generic: every public/private function pins search_path',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname in ('public', 'private')
                and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
                and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) c where c like 'search_path=%')),
  coalesce((select string_agg(p.proname, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public', 'private')
              and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
              and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) c where c like 'search_path=%')), ''));
select pg_temp.assert('generic: anon has no INSERT/UPDATE/DELETE on any public table',
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind in ('r', 'v', 'p')
                and (has_table_privilege('anon', c.oid, 'INSERT') or has_table_privilege('anon', c.oid, 'UPDATE')
                     or has_table_privilege('anon', c.oid, 'DELETE') or has_any_column_privilege('anon', c.oid, 'INSERT')
                     or has_any_column_privilege('anon', c.oid, 'UPDATE'))));
select pg_temp.assert('generic: RLS enabled on every public table',
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  coalesce((select string_agg(c.relname, ',') from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), ''));
select pg_temp.assert('generic: authenticated writes only on allow-listed tables',
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind in ('r', 'v', 'p')
                and c.relname not in ('profiles', 'notifications', 'friends', 'groups', 'group_members', 'profile_loadout')
                and (has_table_privilege('authenticated', c.oid, 'INSERT') or has_table_privilege('authenticated', c.oid, 'UPDATE')
                     or has_table_privilege('authenticated', c.oid, 'DELETE') or has_any_column_privilege('authenticated', c.oid, 'INSERT')
                     or has_any_column_privilege('authenticated', c.oid, 'UPDATE'))));

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
select pg_temp.chk('update own profiles.' || col, 'authenticated', '00000000-0000-4000-a000-00000000000a',
  format('update profiles set %I = %s where id = %L', col, val, '00000000-0000-4000-a000-00000000000a'), 'denied')
from (values ('is_admin', 'true'), ('coin_balance', '999999'), ('total_xp', '999999'), ('is_banned', 'false'),
             ('shadow_banned', 'false'), ('current_rank', $$'x'$$), ('tests_completed', '999'),
             ('username', $$'hijack'$$), ('streak_freezes', '99'), ('supporter_until', 'now() + interval ''1 year''')) as v(col, val);
select pg_temp.chk('update profiles.is_admin', 'anon', null,
  $$update profiles set is_admin = true$$, 'denied');
select pg_temp.chk('update own bio', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update profiles set bio = 'secchk bio', updated_at = now() where id = '00000000-0000-4000-a000-00000000000a'$$, 'rows');
select pg_temp.chk('update other user bio', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update profiles set bio = 'pwned' where id = '00000000-0000-4000-a000-00000000000b'$$, 'no_rows');
select pg_temp.chk('insert profile', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$insert into profiles (id, username) values ('00000000-0000-4000-a000-00000000000a', 'dupe_x')$$, 'denied');
select pg_temp.chk('read profiles.coin_balance', 'anon', null, $$select coin_balance from profiles$$, 'denied');
select pg_temp.chk('read profiles.is_admin', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$select is_admin from profiles where id = '00000000-0000-4000-a000-00000000000a'$$, 'denied');
select pg_temp.chk('read public profile columns', 'anon', null,
  $$select id, username, total_xp, current_rank from profiles where username = 'secchk_bob'$$, 'rows');
select pg_temp.chk('get_my_profile returns own private row', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$select coin_balance, is_admin from public.get_my_profile() where coin_balance = 50$$, 'rows');

-- ---------------------------------------------------------------------------
-- Sessions / progress / economy tables: no client writes, no private columns
-- ---------------------------------------------------------------------------
select pg_temp.chk('read test_sessions.fingerprint', r, case when r = 'authenticated' then '00000000-0000-4000-a000-00000000000a'::uuid end,
  $$select fingerprint from test_sessions$$, 'denied')
from (values ('anon'), ('authenticated')) as roles(r);
select pg_temp.chk('read test_sessions.integrity', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$select integrity from test_sessions$$, 'denied');
select pg_temp.chk('read public session columns', 'anon', null,
  $$select id, score, score_percent from test_sessions where id = '00000000-0000-4000-b000-000000000001'$$, 'rows');

select pg_temp.chk('insert ' || t, 'authenticated', '00000000-0000-4000-a000-00000000000a', s, 'denied')
from (values
  ('test_sessions', $$insert into test_sessions (user_id, source_site, score, total_questions, score_percent, time_spent_seconds, xp_earned) values ('00000000-0000-4000-a000-00000000000a', 'x', 10, 10, 100, 60, 5000)$$),
  ('user_cosmetics', $$insert into user_cosmetics (user_id, cosmetic_id) values ('00000000-0000-4000-a000-00000000000a', (select min(id) from cosmetics))$$),
  ('duels', $$insert into duels (challenger_id, opponent_id, coin_reward) values ('00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b', 100)$$),
  ('purchases', $$insert into purchases (user_id, kind, ref_id, price_uah, coin_amount, status, liqpay_order_id) values ('00000000-0000-4000-a000-00000000000a', 'backpack', 1, 1, 100000, 'paid', 'secchk')$$),
  ('daily_challenge_completions', $$insert into daily_challenge_completions (challenge_id, user_id, session_id, score_percent, xp_earned) values ((select min(id::text)::uuid from daily_challenges), '00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-b000-000000000001', 100, 1000)$$),
  ('user_quest_progress', $$insert into user_quest_progress (user_id, quest_id, progress, goal, period_start) values ('00000000-0000-4000-a000-00000000000a', (select min(id) from quests), 99, 1, current_date)$$),
  ('xp_events', $$insert into xp_events (user_id, amount, reason) values ('00000000-0000-4000-a000-00000000000a', 1000, 'test_complete')$$),
  ('coin_events', $$insert into coin_events (user_id, amount, reason) values ('00000000-0000-4000-a000-00000000000a', 1000, 'purchase')$$),
  ('user_badges', $$insert into user_badges (user_id, badge_id) values ('00000000-0000-4000-a000-00000000000a', (select min(id) from badge_definitions))$$),
  ('notifications', $$insert into notifications (user_id, type, title) values ('00000000-0000-4000-a000-00000000000b', 'x', 'spam')$$),
  ('group_members (join private group directly)', $$insert into group_members (group_id, user_id, role) values ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a000-00000000000a', 'member')$$),
  ('group_join_requests', $$insert into group_join_requests (group_id, user_id, status) values ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a000-00000000000a', 'accepted')$$),
  ('friends as accepted', $$insert into friends (requester_id, addressee_id, status) values ('00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b', 'accepted')$$),
  ('user_sanctions', $$insert into user_sanctions (user_id, kind, reason) values ('00000000-0000-4000-a000-00000000000b', 'cheating', 'x')$$),
  ('promo_codes', $$insert into promo_codes (code, reward) values ('SECCHKFREE', '{"coins": 100000}')$$)
) as v(t, s);
select pg_temp.chk('insert test_sessions', 'anon', null,
  $$insert into test_sessions (user_id, source_site, score, total_questions, score_percent, time_spent_seconds) values ('00000000-0000-4000-a000-00000000000a', 'x', 10, 10, 100, 60)$$, 'denied');

select pg_temp.chk('update duels', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update duels set coin_reward = 100000$$, 'denied');
select pg_temp.chk('update user_quest_progress', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update user_quest_progress set is_completed = true$$, 'denied');
select pg_temp.chk('update notifications.title', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update notifications set title = 'x' where user_id = '00000000-0000-4000-a000-00000000000a'$$, 'denied');
select pg_temp.chk('mark own notification read', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update notifications set is_read = true where user_id = '00000000-0000-4000-a000-00000000000a' and is_read = false$$, 'rows');
select pg_temp.chk('update groups.member_count', 'authenticated', '00000000-0000-4000-a000-00000000000b',
  $$update groups set member_count = 9999 where id = '00000000-0000-4000-c000-000000000002'$$, 'denied');

-- ---------------------------------------------------------------------------
-- Loadout: only owned items in the right slot
-- ---------------------------------------------------------------------------
select pg_temp.chk('equip unowned cosmetic via table upsert', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$insert into profile_loadout (user_id, name_color_id) values ('00000000-0000-4000-a000-00000000000a', (select id from cosmetics where type = 'name_color' order by id limit 1))
    on conflict (user_id) do update set name_color_id = excluded.name_color_id$$, 'denied');
select pg_temp.chk('equip unowned cosmetic via equip_loadout', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$select public.equip_loadout(null, null, (select id from cosmetics where type = 'name_color' order by id limit 1), null)$$, 'denied');
insert into user_cosmetics (user_id, cosmetic_id, source)
select '00000000-0000-4000-a000-00000000000a', id, 'reward' from cosmetics where type = 'name_color' order by id limit 1;
select pg_temp.chk('equip owned cosmetic via equip_loadout', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$select public.equip_loadout(null, null, (select id from cosmetics where type = 'name_color' order by id limit 1), null)$$, 'rows');
select pg_temp.chk('equip owned cosmetic in wrong slot', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$select public.equip_loadout((select id from cosmetics where type = 'name_color' order by id limit 1), null, null, null)$$, 'denied', array['23514']);
select pg_temp.chk('equip owned cosmetic via table upsert', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$insert into profile_loadout (user_id, name_color_id, updated_at) values ('00000000-0000-4000-a000-00000000000a', (select id from cosmetics where type = 'name_color' order by id limit 1), now())
    on conflict (user_id) do update set user_id = excluded.user_id, name_color_id = excluded.name_color_id, updated_at = excluded.updated_at$$, 'rows');

-- ---------------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------------
select pg_temp.chk('see private group', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$select id from groups where id = '00000000-0000-4000-c000-000000000001'$$, 'no_rows');
select pg_temp.chk('see private group members', 'anon', null,
  $$select user_id from group_members where group_id = '00000000-0000-4000-c000-000000000001'$$, 'no_rows');
select pg_temp.chk('see public group', 'anon', null,
  $$select id from groups where id = '00000000-0000-4000-c000-000000000002'$$, 'rows');
select pg_temp.chk('join approval group -> pending request only', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$select 1 where public.join_group_by_code('SECCHK01')->>'status' = 'pending'$$, 'rows');
select pg_temp.assert('approval join did not create membership',
  not exists (select 1 from group_members where group_id = '00000000-0000-4000-c000-000000000001' and user_id = '00000000-0000-4000-a000-00000000000a'));
select pg_temp.chk('non-owner cannot accept own join request', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$select 1 where public.respond_group_join_request((select id from group_join_requests where user_id = '00000000-0000-4000-a000-00000000000a' limit 1), 'accept')->>'status' = 'accepted'$$, 'no_rows');
select pg_temp.chk('owner accepts join request', 'authenticated', '00000000-0000-4000-a000-00000000000b',
  $$select 1 where public.respond_group_join_request((select id from group_join_requests where user_id = '00000000-0000-4000-a000-00000000000a' limit 1), 'accept')->>'status' = 'accepted'$$, 'rows');
select pg_temp.chk('join open group by code', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$select 1 where public.join_group_by_code('SECCHK02')->>'status' = 'joined'$$, 'rows');
select pg_temp.chk('member reads invite code', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$select 1 where public.group_invite_code('00000000-0000-4000-c000-000000000002') = 'SECCHK02'$$, 'rows');
select pg_temp.chk('non-owner integrity report', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$select * from public.group_integrity_report('00000000-0000-4000-c000-000000000002')$$, 'denied');
select pg_temp.chk('owner integrity report', 'authenticated', '00000000-0000-4000-a000-00000000000b',
  $$select * from public.group_integrity_report('00000000-0000-4000-c000-000000000002')$$, 'rows');
select pg_temp.chk('leave group', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$delete from group_members where group_id = '00000000-0000-4000-c000-000000000002' and user_id = '00000000-0000-4000-a000-00000000000a'$$, 'rows');
select pg_temp.assert('member_count synced after leave',
  (select member_count from groups where id = '00000000-0000-4000-c000-000000000002') = 1);

-- ---------------------------------------------------------------------------
-- Leaderboards / shadow ban
-- ---------------------------------------------------------------------------
select pg_temp.chk('read leaderboard_global', r, case when r = 'authenticated' then '00000000-0000-4000-a000-00000000000a'::uuid end,
  $$select * from leaderboard_global where username in ('secchk_alice', 'secchk_bob')$$, 'rows')
from (values ('anon'), ('authenticated')) as roles(r);
select pg_temp.chk('read leaderboard_by_subject / period', 'anon', null,
  $$select 1 from leaderboard_by_subject, leaderboard_period limit 1$$, 'ok');
update profiles set shadow_banned = true where id = '00000000-0000-4000-a000-00000000000b';
select pg_temp.chk('shadow-banned user hidden from leaderboard', 'anon', null,
  $$select 1 from leaderboard_global where username = 'secchk_bob'$$, 'no_rows');
select pg_temp.chk('shadow-banned sessions hidden', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$select id from test_sessions where user_id = '00000000-0000-4000-a000-00000000000b'$$, 'no_rows');
select pg_temp.chk('shadow-banned user sees own sessions', 'authenticated', '00000000-0000-4000-a000-00000000000b',
  $$select id from test_sessions where user_id = '00000000-0000-4000-a000-00000000000b'$$, 'rows');
update profiles set shadow_banned = false, is_banned = true where id = '00000000-0000-4000-a000-00000000000b';
select pg_temp.chk('banned user hidden from leaderboard', 'anon', null,
  $$select 1 from leaderboard_global where username = 'secchk_bob'$$, 'no_rows');

-- ---------------------------------------------------------------------------
-- Service role still works; hardened functions behave
-- ---------------------------------------------------------------------------
select pg_temp.chk('service_role award_xp', 'service_role', null,
  $$select public.award_xp('00000000-0000-4000-a000-00000000000a', 50, 'test_complete', null)$$, 'ok');
select pg_temp.chk('award_xp rejects unknown reason', 'service_role', null,
  $$select public.award_xp('00000000-0000-4000-a000-00000000000a', 50, 'free_xp', null)$$, 'denied', array['22023']);
select pg_temp.chk('award_coins rejects unknown reason', 'service_role', null,
  $$select public.award_coins('00000000-0000-4000-a000-00000000000a', 50, 'free_coins', null)$$, 'denied', array['22023']);
select pg_temp.assert('award_coins duel_reward capped at 500',
  public.award_coins('00000000-0000-4000-a000-00000000000a', 100000, 'duel_reward', null) = 500);
select pg_temp.assert('banned user earns no xp',
  public.award_xp('00000000-0000-4000-a000-00000000000b', 50, 'test_complete', null) = 0);

-- ---------------------------------------------------------------------------
-- Release hardening (202612240001)
-- ---------------------------------------------------------------------------
select pg_temp.chk('read profiles.' || col, r, case when r = 'authenticated' then '00000000-0000-4000-a000-00000000000a'::uuid end,
  format('select %I from profiles', col), 'denied')
from (values ('discord_username'), ('instagram_handle'), ('telegram_handle'), ('show_socials'), ('birth_year')) as v(col)
cross join (values ('anon'), ('authenticated')) as roles(r);
select pg_temp.chk('read groups.invite_code', r, case when r = 'authenticated' then '00000000-0000-4000-a000-00000000000a'::uuid end,
  $$select invite_code from groups$$, 'denied')
from (values ('anon'), ('authenticated')) as roles(r);
select pg_temp.chk('read test_observations', 'authenticated', '00000000-0000-4000-a000-00000000000a', $$select * from test_observations$$, 'denied');
select pg_temp.chk('oversized bio', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update profiles set bio = repeat('x', 241) where id = '00000000-0000-4000-a000-00000000000a'$$, 'denied', array['22001']);
select pg_temp.chk('avatar from a foreign host', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update profiles set avatar_url = 'https://evil.example/x.png' where id = '00000000-0000-4000-a000-00000000000a'$$, 'denied', array['22023']);
select pg_temp.chk('svg avatar', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update profiles set avatar_url = 'data:image/svg+xml;base64,AAAA' where id = '00000000-0000-4000-a000-00000000000a'$$, 'denied', array['22023']);
select pg_temp.chk('jpeg avatar', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update profiles set avatar_url = 'data:image/jpeg;base64,AAAA' where id = '00000000-0000-4000-a000-00000000000a'$$, 'rows');
select pg_temp.chk('create a group', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$insert into groups (name, owner_id) values ('secchk new', '00000000-0000-4000-a000-00000000000a')$$, 'rows');
select pg_temp.chk('oversized group name', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$insert into groups (name, owner_id) values (repeat('x', 61), '00000000-0000-4000-a000-00000000000a')$$, 'denied', array['22001']);

select pg_temp.chk('group picture', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$insert into groups (name, owner_id, avatar_url) values ('secchk pic', '00000000-0000-4000-a000-00000000000a', null)$$, 'denied');
select pg_temp.chk('mass group creation', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$insert into groups (name, owner_id) select 'secchk ' || i, '00000000-0000-4000-a000-00000000000a' from generate_series(1, 50) i$$, 'denied', array['54000']);
select pg_temp.chk('blank display name', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update profiles set display_name = '   ' where id = '00000000-0000-4000-a000-00000000000a'$$, 'denied', array['22023']);
select pg_temp.chk('right-to-left override in the name', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update profiles set display_name = U&'abc\202Exyz' where id = '00000000-0000-4000-a000-00000000000a'$$, 'denied', array['22023']);
select pg_temp.chk('invisible display name', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update profiles set display_name = U&'\3164\200D' where id = '00000000-0000-4000-a000-00000000000a'$$, 'denied', array['22023']);
select pg_temp.chk('joined emoji in the name', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update profiles set display_name = U&'Оля \+01F469\200D\+01F4BB' where id = '00000000-0000-4000-a000-00000000000a'$$, 'rows');
select pg_temp.chk('normal display name', 'authenticated', '00000000-0000-4000-a000-00000000000a',
  $$update profiles set display_name = 'Олена Їжак-О''Коннор 💚' where id = '00000000-0000-4000-a000-00000000000a'$$, 'rows');
select pg_temp.chk('read test_sessions.' || col, 'authenticated', '00000000-0000-4000-a000-00000000000a', format('select %I from test_sessions', col), 'denied')
from (values ('is_flagged'), ('review_status'), ('integrity_score'), ('xp_multiplier')) as v(col);
insert into user_sanctions (user_id, kind, reason) values ('00000000-0000-4000-a000-00000000000a', 'shadow_ban', 'secret note');
update profiles set shadow_banned = true where id = '00000000-0000-4000-a000-00000000000a';
select pg_temp.chk('see own shadow ban', 'authenticated', '00000000-0000-4000-a000-00000000000a', $$select 1 from user_sanctions where kind = 'shadow_ban'$$, 'no_rows');
select pg_temp.chk('see own shadow ban flag', 'authenticated', '00000000-0000-4000-a000-00000000000a', $$select 1 from get_my_profile() where shadow_banned$$, 'no_rows');
update profiles set shadow_banned = false where id = '00000000-0000-4000-a000-00000000000a';

-- ---------------------------------------------------------------------------
-- School, college, city, region: the owner and members of the same group
-- (202612250001, 202612250002, 202612250003). Alice looks, bob has the values.
-- ---------------------------------------------------------------------------
delete from group_members where user_id = '00000000-0000-4000-a000-00000000000a';
update profiles set is_banned = false, school = 'SECCHKPLACE school', college = 'SECCHKPLACE college', city = 'SECCHKPLACE city', region = 'SECCHKPLACE region'
where id = '00000000-0000-4000-a000-00000000000b';
select pg_temp.chk('read profiles.' || col, r, case when r = 'authenticated' then '00000000-0000-4000-a000-00000000000b'::uuid end, format('select %I from profiles', col), 'denied')
from (values ('school'), ('college'), ('city'), ('region')) as v(col) cross join (values ('anon'), ('authenticated')) as roles(r);
select pg_temp.chk('filter or sort profiles by ' || col, r, case when r = 'authenticated' then '00000000-0000-4000-a000-00000000000a'::uuid end,
  format($$select id from profiles where %1$I like 'SECCHKPLACE%%' order by %1$I$$, col), 'denied')
from (values ('school'), ('college'), ('city'), ('region')) as v(col) cross join (values ('anon'), ('authenticated')) as roles(r);
select pg_temp.chk('read profile_places', 'anon', null, 'select id from profile_places', 'denied');
select pg_temp.chk('write profile_places', 'authenticated', '00000000-0000-4000-a000-00000000000a', $$update profile_places set city = 'x'$$, 'denied', array['42501', '55000']);
select pg_temp.chk('leaderboard shows no school, city or region', r, case when r = 'authenticated' then '00000000-0000-4000-a000-00000000000a'::uuid end,
  $$select 1 from leaderboard_global where school is not null or city is not null or region is not null$$, 'no_rows')
from (values ('anon'), ('authenticated')) as roles(r);
select pg_temp.chk('leaderboard still lists the pupils', 'anon', null, $$select 1 from leaderboard_global where username = 'secchk_bob'$$, 'rows');

select pg_temp.assert('profile_places keeps the filters of a request away from hidden rows',
  (select pg_get_viewdef(oid) ilike '%as materialized%' and 'security_barrier=true' = any(reloptions) from pg_class where oid = 'public.profile_places'::regclass));

-- Every table and view alice or a guest can read, with every column: where does a marker show up?
create function pg_temp.places(p_role text, p_marker text) returns text language plpgsql as $$
declare
  rel record;
  hit boolean;
  hits text[] := '{}';
begin
  for rel in
    select c.relname, string_agg(quote_ident(a.attname), ', ' order by a.attnum) as cols
    from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f')
      and has_column_privilege(p_role, c.oid, a.attnum, 'select')
    group by c.relname order by c.relname
  loop
    execute format('set local role %I', p_role);
    perform set_config('request.jwt.claims', json_build_object('role', p_role, 'sub',
      case when p_role = 'authenticated' then '00000000-0000-4000-a000-00000000000a' end)::text, true);
    execute format('select exists (select 1 from (select %s from public.%I) q where q::text like %L)', rel.cols, rel.relname, '%' || p_marker || '%') into hit;
    reset role;
    if hit then hits := hits || rel.relname::text; end if;
  end loop;
  perform set_config('request.jwt.claims', '', true);
  return array_to_string(hits, ',');
end;
$$;
select pg_temp.assert('no table or view shows a guest any of them', pg_temp.places('anon', 'SECCHKPLACE') = '');
select pg_temp.assert('no table or view shows a stranger any of them', pg_temp.places('authenticated', 'SECCHKPLACE') = '', pg_temp.places('authenticated', 'SECCHKPLACE'));

-- Who sees whom. Group 1: owner, member, blocked; a pending request and a former member. Group 2: other.
insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
select ('00000000-0000-4000-a000-0000000000e' || n)::uuid, name || '@example.test', 'authenticated', 'authenticated',
  jsonb_build_object('username', 'secchk_' || name, 'school', 'school of ' || name, 'region', 'region of ' || name), now(), now()
from (values (1, 'owner'), (2, 'member'), (3, 'blocked'), (4, 'pending'), (5, 'former'), (6, 'other')) as v(n, name);
insert into groups (id, name, owner_id, privacy, join_mode, invite_code) values
  ('00000000-0000-4000-c000-0000000000e1', 'secchk e1', '00000000-0000-4000-a000-0000000000e1', 'public', 'approval', 'SECCHKE1'),
  ('00000000-0000-4000-c000-0000000000e2', 'secchk e2', '00000000-0000-4000-a000-0000000000e6', 'public', 'invite_code', 'SECCHKE2');
insert into group_members (group_id, user_id, role) values
  ('00000000-0000-4000-c000-0000000000e1', '00000000-0000-4000-a000-0000000000e1', 'owner'),
  ('00000000-0000-4000-c000-0000000000e1', '00000000-0000-4000-a000-0000000000e2', 'member'),
  ('00000000-0000-4000-c000-0000000000e1', '00000000-0000-4000-a000-0000000000e3', 'member'),
  ('00000000-0000-4000-c000-0000000000e1', '00000000-0000-4000-a000-0000000000e5', 'member'),
  ('00000000-0000-4000-c000-0000000000e2', '00000000-0000-4000-a000-0000000000e6', 'owner');
update profiles set is_banned = true where id = '00000000-0000-4000-a000-0000000000e3';
select pg_temp.chk('ask to join a group', 'authenticated', '00000000-0000-4000-a000-0000000000e4',
  $$select 1 where public.join_group_by_code('SECCHKE1')->>'status' = 'pending'$$, 'rows');
create function pg_temp.sees(p_name text) returns text language plpgsql as $$
declare
  seen text;
  uid uuid := (select id from profiles where username = 'secchk_' || p_name);
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  select string_agg(replace(school, 'school of ', ''), ',' order by school) into seen from profile_places where region like 'region of %';
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return seen;
end;
$$;
select pg_temp.assert('before leaving, a member sees the group', pg_temp.sees('former') = 'blocked,former,member,owner', pg_temp.sees('former'));
select pg_temp.chk('leave the group', 'authenticated', '00000000-0000-4000-a000-0000000000e5',
  $$delete from group_members where user_id = '00000000-0000-4000-a000-0000000000e5'$$, 'rows');
select pg_temp.assert('who sees whom: ' || name, pg_temp.sees(name) = expected, pg_temp.sees(name))
from (values ('owner', 'blocked,member,owner'), ('member', 'blocked,member,owner'), ('blocked', 'blocked'),
  ('pending', 'pending'), ('former', 'former'), ('other', 'other')) as v(name, expected);
select pg_temp.chk('filter by the school of a stranger', 'authenticated', '00000000-0000-4000-a000-0000000000e6',
  $$select id from profile_places where school = 'school of owner'$$, 'no_rows');
select pg_temp.chk('own school from get_my_profile', 'authenticated', '00000000-0000-4000-a000-0000000000e6',
  $$select 1 from public.get_my_profile() where school = 'school of other'$$, 'rows');
select pg_temp.chk('change own school', 'authenticated', '00000000-0000-4000-a000-0000000000e6',
  $$update profiles set school = 'school of other!' where id = '00000000-0000-4000-a000-0000000000e6'$$, 'rows');

-- Coming back, invite codes, answered requests (202612250003).
create function pg_temp.act(p_name text, p_sql text) returns text language plpgsql as $$
declare
  answer text;
  uid uuid := (select id from profiles where username = 'secchk_' || p_name);
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute p_sql into answer;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return answer;
end;
$$;
create function pg_temp.code(n integer) returns text language sql as $$ select invite_code from groups where id = ('00000000-0000-4000-c000-0000000000e' || n)::uuid $$;
create function pg_temp.joins(p_name text, p_code text) returns text language sql as $$ select pg_temp.act(p_name, format('select public.join_group_by_code(%L)->>''status''', p_code)) $$;
create function pg_temp.request(n integer, p_name text) returns uuid language sql as $$
  select r.id from group_join_requests r join profiles p on p.id = r.user_id
  where r.group_id = ('00000000-0000-4000-c000-0000000000e' || n)::uuid and p.username = 'secchk_' || p_name $$;
create function pg_temp.answers(p_owner text, n integer, p_name text, p_action text) returns text language sql as $$
  select pg_temp.act(p_owner, format('select public.respond_group_join_request(%L, %L)->>''status''', pg_temp.request(n, p_name), p_action)) $$;
create function pg_temp.withdraws(p_who text, n integer, p_name text) returns text language sql as $$
  select pg_temp.act(p_who, format('select public.withdraw_group_join_request(%L)', pg_temp.request(n, p_name))) $$;
create function pg_temp.member(n integer, p_name text) returns boolean language sql as $$
  select exists (select 1 from group_members m join profiles p on p.id = m.user_id
    where m.group_id = ('00000000-0000-4000-c000-0000000000e' || n)::uuid and p.username = 'secchk_' || p_name) $$;
create temp table secchk_code (n integer primary key, code text);
insert into secchk_code values (1, pg_temp.code(1)), (2, pg_temp.code(2));
create function pg_temp.kept(n integer) returns boolean language sql as $$ select code = pg_temp.code(secchk_code.n) from secchk_code where secchk_code.n = kept.n $$;
create function pg_temp.note(n integer) returns void language sql as $$ update secchk_code set code = pg_temp.code(secchk_code.n) where secchk_code.n = note.n $$;
create function pg_temp.old(n integer) returns text language sql as $$ select code from secchk_code where secchk_code.n = old.n $$;

select pg_temp.assert('leaving keeps the code', pg_temp.kept(1));
select pg_temp.assert('an owner cannot bring a former member back', pg_temp.answers('owner', 1, 'former', 'accept') = 'not_pending' and not pg_temp.member(1, 'former'));
select pg_temp.assert('a former member can ask again', pg_temp.joins('former', pg_temp.code(1)) = 'pending');
select pg_temp.assert('nobody else can withdraw a request', pg_temp.withdraws('other', 1, 'former') = 'false' and pg_temp.withdraws('owner', 1, 'former') = 'false');
select pg_temp.assert('a pupil can withdraw it', pg_temp.withdraws('former', 1, 'former') = 'true' and pg_temp.withdraws('former', 1, 'former') = 'false');
select pg_temp.assert('a withdrawn request cannot be accepted', pg_temp.answers('owner', 1, 'former', 'accept') = 'not_pending' and not pg_temp.member(1, 'former'));
select pg_temp.assert('a stranger cannot answer a request', pg_temp.answers('other', 1, 'pending', 'accept') = 'forbidden' and pg_temp.answers('pending', 1, 'pending', 'accept') = 'forbidden');
select pg_temp.assert('a declined request cannot be accepted later', pg_temp.answers('owner', 1, 'pending', 'decline') = 'declined' and pg_temp.answers('owner', 1, 'pending', 'accept') = 'not_pending' and not pg_temp.member(1, 'pending'));
select pg_temp.assert('a new request can', pg_temp.joins('pending', pg_temp.code(1)) = 'pending' and pg_temp.answers('owner', 1, 'pending', 'accept') = 'accepted' and pg_temp.member(1, 'pending'));
select pg_temp.assert('a stranger and a member cannot change the code',
  pg_temp.act('other', $$select public.rotate_group_invite_code('00000000-0000-4000-c000-0000000000e1')$$) is null
  and pg_temp.act('member', $$select public.rotate_group_invite_code('00000000-0000-4000-c000-0000000000e1')$$) is null and pg_temp.kept(1));
select pg_temp.assert('the owner can', pg_temp.act('owner', $$select public.rotate_group_invite_code('00000000-0000-4000-c000-0000000000e1')$$) = pg_temp.code(1) and not pg_temp.kept(1) and pg_temp.code(1) ~ '^[0-9A-F]{10}$');
select pg_temp.assert('the old code stops working', pg_temp.joins('other', pg_temp.old(1)) = 'not_found');

select pg_temp.assert('by code, at once: a new pupil joins', pg_temp.joins('member', pg_temp.code(2)) = 'joined' and pg_temp.member(2, 'member'));
select pg_temp.chk('a member cannot remove another one', 'authenticated', '00000000-0000-4000-a000-0000000000e2',
  $$delete from group_members where group_id = '00000000-0000-4000-c000-0000000000e2' and user_id = '00000000-0000-4000-a000-0000000000e6'$$, 'no_rows');
select pg_temp.chk('the owner removes a member', 'authenticated', '00000000-0000-4000-a000-0000000000e6',
  $$delete from group_members where group_id = '00000000-0000-4000-c000-0000000000e2' and user_id = '00000000-0000-4000-a000-0000000000e2'$$, 'rows');
select pg_temp.assert('a removal changes the code', not pg_temp.kept(2) and pg_temp.joins('member', pg_temp.old(2)) = 'not_found');
select pg_temp.assert('with the new code a removed member only asks',
  pg_temp.joins('member', pg_temp.code(2)) = 'pending' and pg_temp.joins('member', pg_temp.code(2)) = 'already_requested' and not pg_temp.member(2, 'member') and pg_temp.sees('other') = 'other!');
select pg_temp.assert('withdrawing does not open a way back', pg_temp.withdraws('member', 2, 'member') = 'true' and pg_temp.joins('member', pg_temp.code(2)) = 'pending' and not pg_temp.member(2, 'member'));
select pg_temp.note(2);
select pg_temp.assert('by code, at once: someone who left comes back only with the owner', pg_temp.joins('former', pg_temp.code(2)) = 'joined'
  and pg_temp.act('former', $$with gone as (delete from group_members where group_id = '00000000-0000-4000-c000-0000000000e2' and user_id = auth.uid() returning 1) select count(*) from gone$$) = '1'
  and pg_temp.joins('former', pg_temp.code(2)) = 'pending' and not pg_temp.member(2, 'former') and pg_temp.kept(2));
update groups set join_mode = 'approval' where id = '00000000-0000-4000-c000-0000000000e2';
select pg_temp.assert('switching to approval keeps the code', pg_temp.kept(2));
update groups set join_mode = 'invite_code' where id = '00000000-0000-4000-c000-0000000000e2';
select pg_temp.assert('switching to "by code" changes it', not pg_temp.kept(2));
insert into groups (id, name, owner_id) values ('00000000-0000-4000-c000-0000000000e3', 'secchk e3', '00000000-0000-4000-a000-0000000000e1');
select pg_temp.assert('a new group asks the owner and has a long code', (select join_mode = 'approval' and invite_code ~ '^[0-9A-F]{10}$' from groups where id = '00000000-0000-4000-c000-0000000000e3'));
insert into group_members (group_id, user_id, role) values ('00000000-0000-4000-c000-0000000000e3', '00000000-0000-4000-a000-0000000000e1', 'owner'), ('00000000-0000-4000-c000-0000000000e3', '00000000-0000-4000-a000-0000000000e5', 'member');
delete from groups where id = '00000000-0000-4000-c000-0000000000e3';
select pg_temp.assert('a group with members can be deleted', not exists (select 1 from group_join_requests where group_id = '00000000-0000-4000-c000-0000000000e3'));
select pg_temp.note(1);
delete from auth.users where id = '00000000-0000-4000-a000-0000000000e4';
select pg_temp.assert('an account of a member can be deleted', not pg_temp.member(1, 'pending') and pg_temp.kept(1) and (select member_count = 3 from groups where id = '00000000-0000-4000-c000-0000000000e1'));
select pg_temp.chk('write group_join_requests', 'authenticated', '00000000-0000-4000-a000-0000000000e1', $$update group_join_requests set status = 'pending'$$, 'denied');

-- An older client sends school and region at sign-up: the profile keeps them, the account does not.
insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
values ('00000000-0000-4000-a000-0000000000e6', '00000000-0000-4000-a000-0000000000e6', '{"sub": "e6", "school": "x", "region": "y"}', 'email', now(), now());
set constraints auth.drop_signup_places_trg immediate;
select pg_temp.assert('the account keeps no school or region of a sign-up',
  not exists (select 1 from auth.users where email like '%@example.test' and raw_user_meta_data ?| array['school', 'region'])
  and (select identity_data = '{"sub": "e6"}' from auth.identities where provider_id = '00000000-0000-4000-a000-0000000000e6')
  and (select raw_user_meta_data->>'username' = 'secchk_other' from auth.users where id = '00000000-0000-4000-a000-0000000000e6')
  and (select region = 'region of owner' from profiles where username = 'secchk_owner'));
set constraints auth.drop_signup_places_trg deferred;
select pg_temp.chk('service_role reads the table', 'service_role', null, $$select school, college, city, region from profiles where school = 'school of owner'$$, 'rows');
select pg_temp.assert('guests can call only harmless functions',
  coalesce((select string_agg(p.proname, ',' order by p.proname) from pg_proc p
            where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'EXECUTE')
              and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')), '') = 'kyiv_day_start,kyiv_today,rank_for_xp',
  (select string_agg(p.proname, ',' order by p.proname) from pg_proc p
   where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'EXECUTE')
     and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')));
update profiles set is_banned = true where id = '00000000-0000-4000-a000-00000000000b';

-- An old row with a long text must still get XP.
alter table profiles disable trigger profile_text_guard_trg;
update profiles set bio = repeat('x', 900) where id = '00000000-0000-4000-a000-00000000000a';
alter table profiles enable trigger profile_text_guard_trg;
update profiles set total_xp = total_xp + 1 where id = '00000000-0000-4000-a000-00000000000a';
select pg_temp.assert('long old bio does not block XP updates', (select length(bio) = 900 and total_xp > 500 from profiles where id = '00000000-0000-4000-a000-00000000000a'));

-- OAuth sign-up: nothing personal becomes public.
insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-4000-a000-00000000000c', 'taras.shevchenko.2009@example.test', 'authenticated', 'authenticated',
  '{"full_name":"Taras Shevchenko","name":"Taras Shevchenko","avatar_url":"https://lh3.googleusercontent.com/a/x"}', now(), now());
select pg_temp.assert('OAuth sign-up gets a neutral public profile',
  (select username ~ '^user_[0-9a-f]{8}$' and display_name = username and avatar_url is null
   from profiles where id = '00000000-0000-4000-a000-00000000000c'));

insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-4000-a000-00000000000d', 'rlo@example.test', 'authenticated', 'authenticated',
  jsonb_build_object('username', 'secchk_rlo', 'display_name', U&'abc\202Exyz'), now(), now());
select pg_temp.assert('a forged name at sign-up falls back to the username',
  (select display_name = username and username = 'secchk_rlo' from profiles where id = '00000000-0000-4000-a000-00000000000d'));

-- Test registry: one voter decides nothing, three agreeing users do.
select public.observe_test('00000000-0000-4000-a000-00000000000a', 'secchk/1', 1, 5, 'SPAM');
select public.observe_test('00000000-0000-4000-a000-00000000000a', 'secchk/1', 1, 5, 'SPAM');
select pg_temp.assert('one user cannot set title or question count, and counts once',
  (select title is null and question_count is null and attempts_count = 1 from tests where key = 'secchk/1'));
insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
select ('00000000-0000-4000-a000-0000000000d' || i)::uuid, 'secchk_d' || i || '@example.test', 'authenticated', 'authenticated',
  jsonb_build_object('username', 'secchk_d' || i), now(), now() from generate_series(1, 3) i;
select public.observe_test(('00000000-0000-4000-a000-0000000000d' || i)::uuid, 'secchk/1', 1, 22, 'Real title') from generate_series(1, 3) i;
select pg_temp.assert('three agreeing users set them',
  (select title = 'Real title' and question_count = 22 and attempts_count = 4 from tests where key = 'secchk/1'));

-- Refund: goods go back once, balance never below zero, no second grant.
update profiles set is_banned = false where id = '00000000-0000-4000-a000-00000000000b';
insert into purchases (user_id, kind, ref_id, price_uah, coin_amount, status, liqpay_order_id)
values ('00000000-0000-4000-a000-00000000000b', 'backpack', 1, 10, 1000, 'pending', 'secchk-refund');
select pg_temp.assert('order granted', public.complete_purchase('secchk-refund') = 'granted');
update profiles set coin_balance = 400 where id = '00000000-0000-4000-a000-00000000000b';
select pg_temp.assert('order refunded', public.refund_purchase('secchk-refund') = 'refunded');
select pg_temp.assert('refund takes back what is left', (select coin_balance = 0 from profiles where id = '00000000-0000-4000-a000-00000000000b'));
insert into purchases (user_id, kind, ref_id, price_uah, coin_amount, status, liqpay_order_id)
values ('00000000-0000-4000-a000-00000000000b', 'backpack', 1, 10, 1000, 'pending', 'secchk-early');
select pg_temp.assert('a refund before the grant closes the order',
  public.refund_purchase('secchk-early') = 'refunded' and public.complete_purchase('secchk-early') = 'already_done');
select pg_temp.assert('second refund and late grant do nothing',
  public.refund_purchase('secchk-refund') = 'already_done' and public.complete_purchase('secchk-refund') = 'already_done'
  and (select coin_balance = 0 from profiles where id = '00000000-0000-4000-a000-00000000000b'));

insert into purchases (user_id, kind, ref_id, price_uah, status, liqpay_order_id)
select '00000000-0000-4000-a000-00000000000b', 'cosmetic', (select max(id) from cosmetics), 10, 'pending', 'secchk-c' || i from generate_series(1, 2) i;
select public.complete_purchase('secchk-c1'), public.complete_purchase('secchk-c2'), public.refund_purchase('secchk-c2');
select pg_temp.assert('refund of a duplicate payment keeps the item',
  exists (select 1 from user_cosmetics where user_id = '00000000-0000-4000-a000-00000000000b' and cosmetic_id = (select max(id) from cosmetics)));
select public.refund_purchase('secchk-c1');
select pg_temp.assert('refund of the last payment removes it',
  not exists (select 1 from user_cosmetics where user_id = '00000000-0000-4000-a000-00000000000b' and cosmetic_id = (select max(id) from cosmetics)));

-- Housekeeping
update profiles set current_streak = 9, streak_freezes = 0, last_active_date = kyiv_today() - 2 where id = '00000000-0000-4000-a000-00000000000a';
update profiles set current_streak = 9, streak_freezes = 0, last_active_date = kyiv_today() - 1 where id = '00000000-0000-4000-a000-00000000000b';
select public.reset_broken_streaks();
select pg_temp.assert('only the broken streak is reset',
  (select current_streak = 0 from profiles where id = '00000000-0000-4000-a000-00000000000a') and (select current_streak = 9 from profiles where id = '00000000-0000-4000-a000-00000000000b'));
insert into duels (id, challenger_id, opponent_id, status, expires_at, created_at) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b', 'pending', null, now() - interval '8 days'),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b', 'active', now() - interval '1 hour', now()),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b', 'active', now() + interval '1 hour', now());
select public.expire_duels();
select pg_temp.assert('old duels expire, a live one stays',
  (select string_agg(status, ',' order by id) from duels where id::text like '00000000-0000-4000-e000-%') = 'expired,expired,active');

-- Banners: only the server reads and writes them.
insert into site_spots (title, url, places, is_active) values ('secchk banner', 'https://example.test/', array['home'], true);
select pg_temp.chk('anon cannot read banners', 'anon', null, $$select title from site_spots$$, 'denied');
select pg_temp.chk('a pupil cannot read banners', 'authenticated', '00000000-0000-4000-a000-00000000000a', $$select title from site_spots$$, 'denied');
select pg_temp.chk('a pupil cannot add a banner', 'authenticated', '00000000-0000-4000-a000-00000000000a', $$insert into site_spots (title, url, places) values ('x', '/', array['home'])$$, 'denied');
select pg_temp.chk('a pupil cannot change a banner', 'authenticated', '00000000-0000-4000-a000-00000000000a', $$update site_spots set url = 'https://other.test/'$$, 'denied');
select pg_temp.chk('the server reads banners', 'service_role', null, $$select title from site_spots where places @> array['home']$$, 'rows');
select pg_temp.chk('a banner link cannot run code', 'service_role', null, $$insert into site_spots (title, url, places) values ('x', 'javascript:alert(1)', array['home'])$$, 'denied', array['23514']);
select pg_temp.chk('a banner link cannot quietly leave the site', 'service_role', null, $$insert into site_spots (title, url, places) values ('x', '//other.test', array['home'])$$, 'denied', array['23514']);
select pg_temp.chk('a banner needs a known place', 'service_role', null, $$insert into site_spots (title, url, places) values ('x', '/', array['login'])$$, 'denied', array['23514']);

-- ---------------------------------------------------------------------------
-- Report
-- ---------------------------------------------------------------------------
\echo
select status || '  ' || label || case when status = 'FAIL' then '  [' || detail || ']' else '' end as result
from secchk_results order by id;

select count(*) filter (where status = 'PASS') as passed, count(*) filter (where status = 'FAIL') as failed
from secchk_results;

do $$
declare n integer;
begin
  select count(*) into n from secchk_results where status = 'FAIL';
  if n > 0 then
    raise exception 'db-security-check: % check(s) FAILED', n;
  end if;
end $$;

rollback;
