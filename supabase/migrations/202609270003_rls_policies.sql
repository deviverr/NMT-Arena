-- NMT Arena beta hardening, part 3: RLS on every table + safe policies.
--
-- Rule: clients (anon/authenticated) never write anything that affects XP,
-- coins, sessions, badges, quests, inventory, duels or sanctions. Those go
-- through the web API with the service_role key (BYPASSRLS).

-- RLS on every table in public (idempotent).
do $$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p') loop
    execute format('alter table public.%I enable row level security', t.relname);
  end loop;
end $$;

-- Helper: (re)create a policy idempotently.
set local client_min_messages = warning;

create or replace procedure pg_temp.replace_policy(p_table text, p_name text, p_sql text)
language plpgsql as $$
begin
  execute format('drop policy if exists %I on public.%I', p_name, p_table);
  execute p_sql;
end;
$$;

-- ---------------------------------------------------------------------------
-- Dangerous beta policies (client writes)
-- ---------------------------------------------------------------------------
drop policy if exists "Users can insert own profile" on profiles;
drop policy if exists "Users can insert own sessions" on test_sessions;
drop policy if exists "Sessions are publicly readable" on test_sessions;
drop policy if exists "Users can insert own completions" on daily_challenge_completions;
drop policy if exists "Users can update own quest progress" on user_quest_progress;
drop policy if exists "Users can insert own quest progress" on user_quest_progress;
drop policy if exists "Users can insert own cosmetics" on user_cosmetics;
drop policy if exists "Users manage own loadout" on profile_loadout;
drop policy if exists "Challenger can create duels" on duels;
drop policy if exists "Opponent can respond to duels" on duels;
drop policy if exists "Users can join groups" on group_members;
drop policy if exists "Group members are publicly readable" on group_members;
drop policy if exists "Users create own join requests" on group_join_requests;
drop policy if exists "Owners update join requests" on group_join_requests;
drop policy if exists "Admins manage promo codes" on promo_codes;

-- ---------------------------------------------------------------------------
-- Profiles: public read (column grants hide private columns), own update
-- (column grants restrict to harmless columns).
-- ---------------------------------------------------------------------------
call pg_temp.replace_policy('profiles', 'Users can update own profile',
  $p$create policy "Users can update own profile" on profiles for update
     using (auth.uid() = id) with check (auth.uid() = id)$p$);

-- ---------------------------------------------------------------------------
-- Public content
-- ---------------------------------------------------------------------------
call pg_temp.replace_policy('subjects', 'Subjects are public',
  $p$create policy "Subjects are public" on subjects for select using (true)$p$);
call pg_temp.replace_policy('badge_definitions', 'Badge definitions are public',
  $p$create policy "Badge definitions are public" on badge_definitions for select using (true)$p$);
call pg_temp.replace_policy('daily_challenges', 'Daily challenges are public',
  $p$create policy "Daily challenges are public" on daily_challenges for select using (true)$p$);
call pg_temp.replace_policy('quests', 'Quests are public',
  $p$create policy "Quests are public" on quests for select using (true)$p$);
call pg_temp.replace_policy('tests', 'Tests are public',
  $p$create policy "Tests are public" on tests for select using (true)$p$);
call pg_temp.replace_policy('donations', 'Public donations are readable',
  $p$create policy "Public donations are readable" on donations for select using (is_public)$p$);

-- ---------------------------------------------------------------------------
-- Sessions: own + everyone else's except shadow-banned users.
-- ---------------------------------------------------------------------------
call pg_temp.replace_policy('test_sessions', 'Non-shadow-banned sessions are public',
  $p$create policy "Non-shadow-banned sessions are public" on test_sessions for select using (
     auth.uid() = user_id or not private.is_shadow_banned(test_sessions.user_id))$p$);

call pg_temp.replace_policy('test_attempts', 'Users read own attempts',
  $p$create policy "Users read own attempts" on test_attempts for select using (auth.uid() = user_id)$p$);
call pg_temp.replace_policy('user_sanctions', 'Users read own sanctions',
  $p$create policy "Users read own sanctions" on user_sanctions for select using (auth.uid() = user_id)$p$);

-- ---------------------------------------------------------------------------
-- Loadout: own insert/update; ownership + slot enforced by profile_loadout_guard.
-- ---------------------------------------------------------------------------
call pg_temp.replace_policy('profile_loadout', 'Users insert own loadout',
  $p$create policy "Users insert own loadout" on profile_loadout for insert with check (auth.uid() = user_id)$p$);
call pg_temp.replace_policy('profile_loadout', 'Users update own loadout',
  $p$create policy "Users update own loadout" on profile_loadout for update
     using (auth.uid() = user_id) with check (auth.uid() = user_id)$p$);

-- ---------------------------------------------------------------------------
-- Notifications: own read, own update (column grant: is_read only).
-- ---------------------------------------------------------------------------
call pg_temp.replace_policy('notifications', 'Users update own notifications center',
  $p$create policy "Users update own notifications center" on notifications for update
     using (auth.uid() = user_id) with check (auth.uid() = user_id)$p$);

-- ---------------------------------------------------------------------------
-- Friends
-- ---------------------------------------------------------------------------
call pg_temp.replace_policy('friends', 'Users can insert friend requests',
  $p$create policy "Users can insert friend requests" on friends for insert
     with check (auth.uid() = requester_id and status = 'pending')$p$);
call pg_temp.replace_policy('friends', 'Users can update received requests',
  $p$create policy "Users can update received requests" on friends for update
     using (auth.uid() = addressee_id) with check (auth.uid() = addressee_id)$p$);
call pg_temp.replace_policy('friends', 'Participants can delete friendship',
  $p$create policy "Participants can delete friendship" on friends for delete
     using (auth.uid() = requester_id or auth.uid() = addressee_id)$p$);

-- ---------------------------------------------------------------------------
-- Groups (private groups visible to members only; joining via RPC).
-- ---------------------------------------------------------------------------
drop policy if exists "Public groups readable and private groups member-readable" on groups;
create policy "Public groups readable and private groups member-readable" on groups for select using (
  privacy = 'public' or owner_id = auth.uid() or private.is_group_member(id)
);
call pg_temp.replace_policy('groups', 'Users can create groups',
  $p$create policy "Users can create groups" on groups for insert with check (auth.uid() = owner_id)$p$);
call pg_temp.replace_policy('groups', 'Owners can update groups',
  $p$create policy "Owners can update groups" on groups for update
     using (auth.uid() = owner_id) with check (auth.uid() = owner_id)$p$);
call pg_temp.replace_policy('groups', 'Owners can delete groups',
  $p$create policy "Owners can delete groups" on groups for delete using (auth.uid() = owner_id)$p$);

call pg_temp.replace_policy('group_members', 'Group members visible with group',
  $p$create policy "Group members visible with group" on group_members for select
     using (private.can_view_group(group_id))$p$);
-- Only the owner row right after creating a group; everyone else joins via
-- join_group_by_code() / respond_group_join_request().
call pg_temp.replace_policy('group_members', 'Owners add themselves to own group',
  $p$create policy "Owners add themselves to own group" on group_members for insert with check (
     auth.uid() = user_id and role = 'owner'
     and exists (select 1 from groups g where g.id = group_id and g.owner_id = auth.uid()))$p$);
call pg_temp.replace_policy('group_members', 'Users can leave groups',
  $p$create policy "Users can leave groups" on group_members for delete using (auth.uid() = user_id)$p$);
call pg_temp.replace_policy('group_members', 'Owners can remove members',
  $p$create policy "Owners can remove members" on group_members for delete using (
     exists (select 1 from groups g where g.id = group_id and g.owner_id = auth.uid()))$p$);

-- Join requests: read-only for requester and group owner.
call pg_temp.replace_policy('group_join_requests', 'Requesters and owners read join requests',
  $p$create policy "Requesters and owners read join requests" on group_join_requests for select using (
     auth.uid() = user_id
     or exists (select 1 from groups g where g.id = group_id and g.owner_id = auth.uid()))$p$);

-- ---------------------------------------------------------------------------
-- Admin audit log: readable by admins (policy must not read profiles.is_admin
-- directly — that column is not granted to authenticated).
-- ---------------------------------------------------------------------------
call pg_temp.replace_policy('admin_audit_logs', 'Admins can read audit logs',
  $p$create policy "Admins can read audit logs" on admin_audit_logs for select using (private.is_admin())$p$);
