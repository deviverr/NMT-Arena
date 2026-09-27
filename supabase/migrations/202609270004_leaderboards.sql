-- NMT Arena beta hardening, part 4: leaderboards exclude banned / shadow-banned
-- users and flagged / unreviewed sessions. Views run as owner (security_invoker
-- off), so they expose only the columns listed here.

set local client_min_messages = warning;

drop view if exists leaderboard_global;
create view leaderboard_global as
select
  p.id, p.username, p.display_name, p.avatar_url,
  p.total_xp, p.current_rank, p.current_streak,
  p.city, p.region, p.country, p.school,
  p.tests_completed,
  (p.supporter_until is not null and p.supporter_until > now()) as is_supporter,
  exists (select 1 from active_sanctions a where a.user_id = p.id) as has_sanction,
  rank() over (order by p.total_xp desc) as global_rank
from profiles p
where p.tests_completed > 0
  and not p.is_banned
  and not p.shadow_banned
order by p.total_xp desc;

drop view if exists leaderboard_by_subject;
create view leaderboard_by_subject as
select
  ts.user_id, p.username, p.display_name, p.avatar_url, p.current_rank,
  s.slug as subject_slug, s.name_ua as subject_name,
  sum(ts.xp_earned)::integer as subject_xp,
  count(*) as tests_in_subject,
  round(avg(ts.score_percent), 2) as avg_score,
  (p.supporter_until is not null and p.supporter_until > now()) as is_supporter,
  rank() over (partition by s.slug order by sum(ts.xp_earned) desc) as subject_rank
from test_sessions ts
join subjects s on ts.subject_id = s.id
join profiles p on p.id = ts.user_id
where ts.is_flagged = false
  and ts.review_status in ('ok', 'cleared')
  and not p.is_banned
  and not p.shadow_banned
group by ts.user_id, p.username, p.display_name, p.avatar_url, p.current_rank, p.supporter_until, s.slug, s.name_ua;

drop view if exists leaderboard_period;
create view leaderboard_period as
select
  e.user_id, p.username, p.display_name, p.avatar_url, p.current_rank,
  coalesce(sum(e.amount) filter (where e.created_at >= kyiv_day_start()), 0)::integer as xp_today,
  coalesce(sum(e.amount) filter (where e.created_at >= (date_trunc('week', kyiv_today())::timestamp at time zone 'Europe/Kyiv')), 0)::integer as xp_week,
  coalesce(sum(e.amount) filter (where e.created_at >= (date_trunc('month', kyiv_today())::timestamp at time zone 'Europe/Kyiv')), 0)::integer as xp_month
from xp_events e
join profiles p on p.id = e.user_id
left join test_sessions ts on ts.id = e.session_id
where not p.is_banned
  and not p.shadow_banned
  and (ts.id is null or (ts.is_flagged = false and ts.review_status in ('ok', 'cleared')))
  and e.created_at >= (date_trunc('month', kyiv_today())::timestamp at time zone 'Europe/Kyiv') - interval '7 days'
group by e.user_id, p.username, p.display_name, p.avatar_url, p.current_rank;
