-- School, college and city of a profile belong to its owner and to the members of the same
-- group. No row is changed here, only who may read. The region is not part of this rule.
--
-- Works with the web image of 25 Dec 2026 (fddd9c7) too: there profiles just show no school or city.

set local client_min_messages = warning;

-- 1. The table. Own values: get_my_profile(). Other people's values: the view below.
revoke select (school, college, city) on profiles from anon, authenticated;

-- 2. One row for yourself and one for everybody who is in a group with you. A join request is not
-- a membership, and a blocked account sees only itself. MATERIALIZED keeps the filters of a request
-- out of the inner query, so neither their result nor a row estimate depends on hidden rows.
create view profile_places with (security_invoker = false, security_barrier = true) as
with visible as materialized (
  select p.id, p.school, p.college, p.city
  from profiles p
  where p.id in (
    select auth.uid()
    union all
    select mate.user_id
    from group_members mine
    join group_members mate on mate.group_id = mine.group_id
    where mine.user_id = auth.uid()
      and not exists (select 1 from profiles me where me.id = auth.uid() and me.is_banned)
  )
)
select id, school, college, city from visible;

revoke all on profile_places from public, anon, authenticated;
grant select on profile_places to authenticated, service_role;

-- 3. The leaderboard shows neither. The two columns stay, always empty, for clients that name them.
create or replace view leaderboard_global with (security_invoker = false) as
select
  p.id, p.username, p.display_name, p.avatar_url,
  p.total_xp, p.current_rank, p.current_streak,
  null::text as city,
  case when has_column_privilege('public.profiles', 'region', 'select') then p.region end as region,
  p.country,
  null::text as school,
  p.tests_completed,
  (p.supporter_until is not null and p.supporter_until > now()) as is_supporter,
  exists (select 1 from active_sanctions a where a.user_id = p.id) as has_sanction,
  rank() over (order by p.total_xp desc) as global_rank
from profiles p
where p.tests_completed > 0
  and not p.is_banned
  and not p.shadow_banned
order by p.total_xp desc;
