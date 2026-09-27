-- Automatic season rollover (called daily by /api/cron/daily and by seed.sql).
--   macro: one NMT cycle per year, 26 June -> 25 June (Kyiv), slug nmt-cycle-<end year>
--   micro: "monthly-current" is archived as monthly-YYYY-MM when its month is over and a
--          fresh row (with the same milestone tiers) is created, so progress resets monthly.
-- Admin-edited dates of an existing season are never overwritten.

create or replace function public.roll_seasons() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Europe/Kyiv')::date;
  end_year integer;
  cycle_slug text;
  cycle_start timestamptz;
  cycle_end timestamptz;
  month_start timestamptz := (date_trunc('month', today)::timestamp at time zone 'Europe/Kyiv');
  month_end timestamptz := ((date_trunc('month', today) + interval '1 month')::timestamp at time zone 'Europe/Kyiv') - interval '1 second';
  old_monthly seasons%rowtype;
  new_monthly_id uuid;
  ended_count integer;
  created text[] := '{}';
begin
  -- Macro cycle
  end_year := extract(year from today)::integer + case when today >= make_date(extract(year from today)::integer, 6, 26) then 1 else 0 end;
  cycle_slug := 'nmt-cycle-' || end_year;
  cycle_start := (make_date(end_year - 1, 6, 26)::timestamp at time zone 'Europe/Kyiv');
  cycle_end := ((make_date(end_year, 6, 26))::timestamp at time zone 'Europe/Kyiv') - interval '1 second';
  if not exists (select 1 from seasons where slug = cycle_slug) then
    insert into seasons (slug, name_ua, kind, premium_price_coins, starts_at, ends_at, status, is_active, description_ua)
    values (cycle_slug, 'Сезон НМТ ' || end_year, 'macro', null, cycle_start, cycle_end, 'active', true,
            'НМТ цикл від завершення попереднього НМТ до фінішу поточного. Дати можна змінити в адмінці.');
    created := created || cycle_slug;
  end if;

  -- Micro monthly event
  select * into old_monthly from seasons where slug = 'monthly-current';
  if found and old_monthly.ends_at < now() then
    update seasons
    set slug = 'monthly-' || to_char((old_monthly.starts_at at time zone 'Europe/Kyiv'), 'YYYY-MM'),
        status = 'ended', is_active = false, ended_at = coalesce(ended_at, now())
    where id = old_monthly.id
      and not exists (select 1 from seasons s2 where s2.slug = 'monthly-' || to_char((old_monthly.starts_at at time zone 'Europe/Kyiv'), 'YYYY-MM'));
    if not found then
      update seasons set slug = 'monthly-' || to_char((old_monthly.starts_at at time zone 'Europe/Kyiv'), 'YYYY-MM') || '-' || left(old_monthly.id::text, 4),
        status = 'ended', is_active = false, ended_at = coalesce(ended_at, now())
      where id = old_monthly.id;
    end if;
  end if;
  if not exists (select 1 from seasons where slug = 'monthly-current') then
    insert into seasons (slug, name_ua, kind, premium_price_coins, starts_at, ends_at, status, is_active, description_ua)
    values ('monthly-current', 'Місячний івент підготовки', 'micro', null, month_start, month_end, 'active', true,
            'Безкоштовна місячна подія з віхами прогресу.')
    returning id into new_monthly_id;
    if old_monthly.id is not null then
      insert into season_tiers (season_id, tier, xp_required, reward_coins, reward_cosmetic_id, track)
      select new_monthly_id, tier, xp_required, reward_coins, reward_cosmetic_id, track
      from season_tiers where season_id = old_monthly.id
      on conflict do nothing;
    end if;
    created := created || 'monthly-current'::text;
  end if;

  -- End anything past its end date
  update seasons set status = 'ended', is_active = false, ended_at = coalesce(ended_at, now())
  where is_active and ends_at < now();
  get diagnostics ended_count = row_count;

  return jsonb_build_object('created', to_jsonb(created), 'ended', ended_count);
end;
$$;

revoke execute on function public.roll_seasons() from public, anon, authenticated;
grant execute on function public.roll_seasons() to service_role;
