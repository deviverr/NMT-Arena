-- A pupil's school, college, city and region are for signed-in users only. No row is changed
-- here, only who may read.
--
-- Web images built before 25 Dec 2026 name these columns on the profile page, so with them a
-- guest gets "not found" there until the web image is rebuilt. Everything else keeps working.

set local client_min_messages = warning;

-- 1. The table. A query of a guest that names one of these columns, also in a filter, is refused.
revoke select (school, college, city, region) on profiles from anon;

-- 2. The view runs as its owner, so the revoke does not reach it. Same columns as before (guest
-- pages read "*"), but empty for whoever may not read them in the table. A filter sees the empty value too.
-- Do not read this view in a SECURITY DEFINER function for guests: there the check sees the function owner.
create or replace view leaderboard_global with (security_invoker = false) as
select
  p.id, p.username, p.display_name, p.avatar_url,
  p.total_xp, p.current_rank, p.current_streak,
  case when has_column_privilege('public.profiles', 'city', 'select') then p.city end as city,
  case when has_column_privilege('public.profiles', 'region', 'select') then p.region end as region,
  p.country,
  case when has_column_privilege('public.profiles', 'school', 'select') then p.school end as school,
  p.tests_completed,
  (p.supporter_until is not null and p.supporter_until > now()) as is_supporter,
  exists (select 1 from active_sanctions a where a.user_id = p.id) as has_sanction,
  rank() over (order by p.total_xp desc) as global_rank
from profiles p
where p.tests_completed > 0
  and not p.is_banned
  and not p.shadow_banned
order by p.total_xp desc;
