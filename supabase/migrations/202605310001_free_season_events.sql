-- Replace the paid/premium season-pass loop with free countdown events.
-- The old tables stay in place for compatibility; premium tracks and purchase
-- functions are disabled so no release UI can sell or claim pass rewards.

do $$
begin
  if exists (select 1 from seasons where slug = 'bp-current') and not exists (select 1 from seasons where slug = 'monthly-current') then
    update seasons set slug = 'monthly-current' where slug = 'bp-current';
  elsif exists (select 1 from seasons where slug = 'bp-current') then
    delete from season_tiers where season_id = (select id from seasons where slug = 'bp-current');
    insert into user_season_progress (user_id, season_id, xp_in_season)
    select user_id, (select id from seasons where slug = 'monthly-current'), xp_in_season
    from user_season_progress
    where season_id = (select id from seasons where slug = 'bp-current')
    on conflict (user_id, season_id) do update set xp_in_season = user_season_progress.xp_in_season + excluded.xp_in_season;
    delete from user_season_progress where season_id = (select id from seasons where slug = 'bp-current');
    delete from seasons where slug = 'bp-current';
  end if;
end $$;

update seasons
set premium_price_coins = null,
    name_ua = case when slug = 'monthly-current' then 'Місячний івент підготовки' else name_ua end
where kind in ('macro', 'micro');

delete from season_tiers where track = 'premium';
update season_tiers set reward_coins = 0, reward_cosmetic_id = null, track = 'free';

create or replace function public.unlock_season_premium(p_user_id uuid, p_season_id uuid)
returns text language sql stable as $$
  select 'disabled'::text;
$$;

create or replace function public.claim_season_tier(p_user_id uuid, p_tier_id integer)
returns text language sql stable as $$
  select 'disabled'::text;
$$;
