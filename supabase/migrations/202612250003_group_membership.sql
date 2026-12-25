-- Joining and leaving groups, the region of a profile, and sign-up details. No existing row is changed.
--
-- Works with the web image of 25 Dec 2026 (997824c) too. Everything here can also run on a database that
-- got an older backup back and still has these functions.

set local client_min_messages = warning;

-- ---------------------------------------------------------------------------
-- 1. Region: the same rule as school, college and city (202612250002).
-- ---------------------------------------------------------------------------
revoke select (region) on profiles from anon, authenticated;

create or replace view profile_places with (security_invoker = false, security_barrier = true) as
with visible as materialized (
  select p.id, p.school, p.college, p.city, p.region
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
select id, school, college, city, region from visible;

-- The three columns stay, always empty, for clients that name them.
create or replace view leaderboard_global with (security_invoker = false) as
select
  p.id, p.username, p.display_name, p.avatar_url,
  p.total_xp, p.current_rank, p.current_streak,
  null::text as city,
  null::text as region,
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

-- ---------------------------------------------------------------------------
-- 2. Invite codes. Existing codes stay valid until somebody is removed or the owner asks for a new one.
-- ---------------------------------------------------------------------------
create or replace function private.new_invite_code() returns text
language sql volatile set search_path = public as $$
  select upper(left(replace(gen_random_uuid()::text, '-', ''), 10))
$$;
revoke all on function private.new_invite_code() from public;
-- The column default runs with the rights of whoever creates the group.
grant execute on function private.new_invite_code() to authenticated, service_role;

alter table groups alter column invite_code set default private.new_invite_code();
alter table groups alter column join_mode set default 'approval';

create or replace function public.rotate_group_invite_code(p_group_id uuid) returns text
language sql volatile security definer set search_path = public as $$
  update groups set invite_code = private.new_invite_code()
  where id = p_group_id and owner_id = auth.uid()
  returning invite_code
$$;

-- A code that only let people ask must not start letting them in.
create or replace function public.group_join_mode_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.join_mode = 'invite_code' and old.join_mode is distinct from 'invite_code' then
    new.invite_code := private.new_invite_code();
  end if;
  return new;
end;
$$;
drop trigger if exists group_join_mode_guard_trg on groups;
create trigger group_join_mode_guard_trg before update of join_mode on groups
  for each row execute function public.group_join_mode_guard();

-- ---------------------------------------------------------------------------
-- 3. Whoever was in a group before comes back only when the owner accepts a new request, whatever
-- the join mode. Leaving keeps the code: otherwise any member could break the link of a whole class.
-- ---------------------------------------------------------------------------
alter table group_join_requests drop constraint group_join_requests_status_check;
alter table group_join_requests add constraint group_join_requests_status_check
  check (status in ('pending', 'accepted', 'declined', 'withdrawn', 'left'));

create or replace function public.group_member_left() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Lock the group before anything else, or two removals at once wait for each other.
  perform 1 from groups where id = old.group_id and owner_id <> old.user_id for update;
  -- Nothing to do for the owner, or while the group or the account itself is being deleted.
  if not found or not exists (select 1 from profiles where id = old.user_id) then
    return null;
  end if;
  insert into group_join_requests (group_id, user_id, status) values (old.group_id, old.user_id, 'left')
  on conflict (group_id, user_id) do update set status = 'left', updated_at = now();
  if auth.uid() is distinct from old.user_id then
    update groups set invite_code = private.new_invite_code() where id = old.group_id;
  end if;
  return null;
end;
$$;
drop trigger if exists group_member_left_trg on group_members;
create trigger group_member_left_trg after delete on group_members
  for each row execute function public.group_member_left();

-- Returns {status: joined|pending|already_member|already_requested|not_found, group_id}.
create or replace function public.join_group_by_code(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  g record;
  v_status text;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  -- The lock makes a simultaneous change of the code or the mode count.
  select id, join_mode, owner_id into g from groups
  where invite_code = upper(trim(coalesce(p_code, ''))) for no key update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if exists (select 1 from group_members where group_id = g.id and user_id = v_uid) then
    return jsonb_build_object('status', 'already_member', 'group_id', g.id);
  end if;

  select status into v_status from group_join_requests where group_id = g.id and user_id = v_uid for update;
  if g.owner_id = v_uid or (g.join_mode = 'invite_code' and v_status is null) then
    insert into group_members (group_id, user_id, role)
    values (g.id, v_uid, case when g.owner_id = v_uid then 'owner' else 'member' end)
    on conflict (group_id, user_id) do nothing;
    return jsonb_build_object('status', 'joined', 'group_id', g.id);
  end if;

  if v_status = 'pending' then
    return jsonb_build_object('status', 'already_requested', 'group_id', g.id);
  end if;
  insert into group_join_requests (group_id, user_id, status) values (g.id, v_uid, 'pending')
  on conflict (group_id, user_id) do update set status = 'pending', updated_at = now();
  return jsonb_build_object('status', 'pending', 'group_id', g.id);
end;
$$;

-- Only a pending request can be answered. p_action: 'accept' | 'decline'.
-- Returns {status: accepted|declined|not_pending|not_found|forbidden}.
create or replace function public.respond_group_join_request(p_request_id uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  r record;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if p_action not in ('accept', 'decline') then raise exception 'invalid action' using errcode = '22023'; end if;

  -- The group first, then the request: the same order as in join_group_by_code().
  select owner_id into v_owner from groups
  where id = (select group_id from group_join_requests where id = p_request_id) for no key update;
  select * into r from group_join_requests where id = p_request_id for update;
  if v_owner is null or r.id is null then return jsonb_build_object('status', 'not_found'); end if;

  if v_owner <> v_uid and not exists (
    select 1 from group_members m where m.group_id = r.group_id and m.user_id = v_uid and m.role in ('owner', 'admin')
  ) then
    return jsonb_build_object('status', 'forbidden');
  end if;
  if r.status <> 'pending' then return jsonb_build_object('status', 'not_pending', 'group_id', r.group_id); end if;

  if p_action = 'accept' then
    insert into group_members (group_id, user_id, role) values (r.group_id, r.user_id, 'member')
    on conflict (group_id, user_id) do nothing;
  end if;
  update group_join_requests
  set status = case when p_action = 'accept' then 'accepted' else 'declined' end, updated_at = now()
  where id = r.id;
  return jsonb_build_object('status', case when p_action = 'accept' then 'accepted' else 'declined' end, 'group_id', r.group_id);
end;
$$;

-- A pupil takes back the own request. True when there was a pending one. The row stays, so that
-- a former member cannot get rid of the mark this way.
create or replace function public.withdraw_group_join_request(p_request_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update group_join_requests set status = 'withdrawn', updated_at = now()
  where id = p_request_id and user_id = auth.uid() and status = 'pending';
  return found;
end;
$$;

revoke all on function public.rotate_group_invite_code(uuid), public.withdraw_group_join_request(uuid),
  public.group_join_mode_guard(), public.group_member_left() from public, anon, authenticated;
grant execute on function public.rotate_group_invite_code(uuid), public.withdraw_group_join_request(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Sign-up no longer asks for school and region. An older client may still send them: the profile
-- gets them, the copies in the account are dropped when the sign-up is stored.
-- ---------------------------------------------------------------------------
create or replace function public.drop_signup_places() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    update auth.users set raw_user_meta_data = raw_user_meta_data - 'school' - 'region'
    where id = new.id and raw_user_meta_data ?| array['school', 'region'];
    update auth.identities set identity_data = identity_data - 'school' - 'region'
    where user_id = new.id and identity_data ?| array['school', 'region'];
  exception when others then
    raise warning 'drop_signup_places failed for %: %', new.id, sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.drop_signup_places() from public, anon, authenticated;
-- Deferred: the auth server writes both rows more than once in the same transaction.
drop trigger if exists drop_signup_places_trg on auth.users;
create constraint trigger drop_signup_places_trg after insert on auth.users
  deferrable initially deferred for each row execute function public.drop_signup_places();
