-- Head-to-head duels (async): challenge a friend to the best score on a subject within 24h.
-- Winner gets coins only — never XP / leaderboard movement, keeping ranks fair.
-- Additive and idempotent so it can be re-applied by the Docker db-init step.

create table if not exists duels (
  id uuid primary key default gen_random_uuid(),
  challenger_id uuid references profiles(id) on delete cascade not null,
  opponent_id uuid references profiles(id) on delete cascade not null,
  subject_id integer references subjects(id),
  status text not null default 'pending' check (status in ('pending', 'active', 'completed', 'declined', 'expired')),
  challenger_score_percent numeric(5,2),
  opponent_score_percent numeric(5,2),
  challenger_session_id uuid references test_sessions(id),
  opponent_session_id uuid references test_sessions(id),
  winner_id uuid references profiles(id),
  coin_reward bigint not null default 100,
  expires_at timestamptz,
  created_at timestamptz default now(),
  check (challenger_id <> opponent_id)
);

create index if not exists duels_opponent_status_idx on duels (opponent_id, status);
create index if not exists duels_challenger_status_idx on duels (challenger_id, status);

alter table duels enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'duels' and policyname = 'Participants can read duels') then
    create policy "Participants can read duels" on duels for select using (auth.uid() = challenger_id or auth.uid() = opponent_id);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'duels' and policyname = 'Challenger can create duels') then
    create policy "Challenger can create duels" on duels for insert with check (auth.uid() = challenger_id);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'duels' and policyname = 'Opponent can respond to duels') then
    create policy "Opponent can respond to duels" on duels for update using (auth.uid() = opponent_id);
  end if;
end $$;

-- settle_duel_for_session: record a participant's result into their active duels for
-- this subject, and complete + reward when both sides have played. Called server-side
-- after a (non-flagged) session is stored. Idempotent per participant slot.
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
  if p_subject_id is null then return; end if;

  for d in
    select * from duels
    where status = 'active'
      and subject_id = p_subject_id
      and now() < expires_at
      and (challenger_id = p_user_id or opponent_id = p_user_id)
  loop
    if d.challenger_id = p_user_id and d.challenger_session_id is null then
      update duels set challenger_score_percent = p_score_percent, challenger_session_id = p_session_id where id = d.id;
    elsif d.opponent_id = p_user_id and d.opponent_session_id is null then
      update duels set opponent_score_percent = p_score_percent, opponent_session_id = p_session_id where id = d.id;
    else
      continue; -- this participant already played in this duel
    end if;

    select (challenger_session_id is not null and opponent_session_id is not null),
           challenger_score_percent, opponent_score_percent
    into v_both, v_c, v_o
    from duels where id = d.id;

    if v_both then
      if v_c > v_o then v_winner := d.challenger_id;
      elsif v_o > v_c then v_winner := d.opponent_id;
      else v_winner := null; -- draw
      end if;

      update duels set status = 'completed', winner_id = v_winner where id = d.id;
      if v_winner is not null then
        perform award_coins(v_winner, d.coin_reward, 'duel_reward', null);
      end if;
    end if;
  end loop;
end;
$$;
