-- Release leaderboard should show real activity, not empty/demo profiles.
create or replace view leaderboard_global as
select
  p.id, p.username, p.display_name, p.avatar_url,
  p.total_xp, p.current_rank, p.current_streak,
  p.city, p.region, p.country, p.school,
  p.tests_completed,
  rank() over (order by p.total_xp desc) as global_rank
from profiles p
where p.tests_completed > 0
order by p.total_xp desc;
