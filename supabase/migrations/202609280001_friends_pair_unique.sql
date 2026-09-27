-- Friends: one row per unordered pair.
-- Bug: A->B and B->A were two independent rows (unique(requester_id, addressee_id) only), so
-- mutual requests produced two friendships. Now:
--   * existing duplicates are collapsed (accepted wins, else the oldest pending),
--   * legacy 'declined' rows are dropped (declining now deletes the request),
--   * a unique index on (least, greatest) makes a second row for the pair impossible,
--   * public.request_friend() sends a request or, when the other side already asked,
--     accepts theirs (idempotent; serialised per pair).

-- 1. Dedupe. Keep per pair: accepted before pending, then oldest.
with ranked as (
  select id,
         status,
         row_number() over (
           partition by least(requester_id, addressee_id), greatest(requester_id, addressee_id)
           order by (status = 'accepted') desc, (status = 'pending') desc, created_at asc nulls last, id
         ) as rn,
         count(*) filter (where status = 'pending') over (
           partition by least(requester_id, addressee_id), greatest(requester_id, addressee_id)
         ) as pending_rows
  from friends
),
-- Two opposite pending requests mean both people want the friendship: accept the survivor.
mutual as (
  update friends f set status = 'accepted'
  from ranked r
  where f.id = r.id and r.rn = 1 and r.status = 'pending' and r.pending_rows > 1
  returning f.id
)
delete from friends f
using ranked r
where f.id = r.id and (r.rn > 1 or r.status = 'declined');

-- 2. At most one row per unordered pair.
create unique index if not exists friends_pair_uniq
  on friends (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

-- 3. Status must be set explicitly (no NULL rows sneaking past the UI filters).
update friends set status = 'pending' where status is null;
alter table friends alter column status set not null;

-- 4. Send (or auto-accept) a friend request as the calling user.
-- Returns { status: 'pending' | 'accepted', id, auto_accepted, already }.
create or replace function public.request_friend(p_addressee uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  existing friends%rowtype;
  new_id uuid;
begin
  if me is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_addressee is null or p_addressee = me then
    raise exception 'cannot befriend yourself' using errcode = '22023';
  end if;
  if not exists (select 1 from profiles where id = p_addressee) then
    raise exception 'user not found' using errcode = 'P0002';
  end if;

  -- Serialise concurrent requests for the same pair (A->B and B->A at the same moment).
  perform pg_advisory_xact_lock(hashtextextended(least(me, p_addressee)::text || greatest(me, p_addressee)::text, 0));

  select * into existing from friends
  where least(requester_id, addressee_id) = least(me, p_addressee)
    and greatest(requester_id, addressee_id) = greatest(me, p_addressee)
  for update;

  if found then
    if existing.status = 'accepted' then
      return jsonb_build_object('status', 'accepted', 'id', existing.id, 'auto_accepted', false, 'already', true);
    elsif existing.status = 'pending' and existing.addressee_id = me then
      -- They already asked us: this request is an acceptance.
      update friends set status = 'accepted' where id = existing.id;
      return jsonb_build_object('status', 'accepted', 'id', existing.id, 'auto_accepted', true, 'already', false);
    elsif existing.status = 'pending' then
      return jsonb_build_object('status', 'pending', 'id', existing.id, 'auto_accepted', false, 'already', true);
    end if;
    -- Legacy 'declined' row: start over.
    delete from friends where id = existing.id;
  end if;

  insert into friends (requester_id, addressee_id, status)
  values (me, p_addressee, 'pending')
  returning id into new_id;
  return jsonb_build_object('status', 'pending', 'id', new_id, 'auto_accepted', false, 'already', false);
end;
$$;

revoke execute on function public.request_friend(uuid) from public, anon;
grant execute on function public.request_friend(uuid) to authenticated, service_role;
