-- Social features wiring + safety fixes.
-- Additive and idempotent so it can be re-applied by the Docker db-init step.

-- 1. Missing RLS INSERT policies ------------------------------------------------
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'groups' and policyname = 'Users can create groups') then
    create policy "Users can create groups" on groups for insert with check (auth.uid() = owner_id);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'groups' and policyname = 'Owners can delete groups') then
    create policy "Owners can delete groups" on groups for delete using (auth.uid() = owner_id);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'user_quest_progress' and policyname = 'Users can insert own quest progress') then
    create policy "Users can insert own quest progress" on user_quest_progress for insert with check (auth.uid() = user_id);
  end if;
end $$;

-- 2. Keep groups.member_count accurate ------------------------------------------
create or replace function public.sync_group_member_count() returns trigger language plpgsql as $$
declare
  affected uuid := coalesce(new.group_id, old.group_id);
begin
  update groups
  set member_count = (select count(*) from group_members where group_id = affected)
  where id = affected;
  return null;
end;
$$;

drop trigger if exists group_members_count_trg on group_members;
create trigger group_members_count_trg
  after insert or delete on group_members
  for each row execute function public.sync_group_member_count();

-- 3. Advance quest progress for a completed (non-flagged) session ---------------
-- Runs as definer so it can write progress + award XP regardless of caller RLS.
create or replace function public.advance_quests(
  p_user_id uuid,
  p_score_percent numeric,
  p_subject_slug text
) returns void language plpgsql security definer set search_path = public as $$
declare
  q record;
  v_period_start date;
  v_goal integer;
  v_increment integer;
  v_progress integer;
  v_completed boolean;
begin
  for q in select * from quests where is_active = true loop
    if q.quest_type = 'weekly' then
      v_period_start := date_trunc('week', current_date)::date;
    else
      v_period_start := current_date;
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
