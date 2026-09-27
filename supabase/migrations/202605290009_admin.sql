-- Moderation: a ban flag so admins can stop abusers from earning XP/coins.
-- (is_admin was added in 202605290003_currency.sql.) Admin mutations run via the
-- service-role client after verifying the caller's is_admin flag, so no extra RLS is needed.
-- Additive and idempotent so it can be re-applied by the Docker db-init step.

alter table profiles add column if not exists is_banned boolean not null default false;

create index if not exists test_sessions_flagged_idx on test_sessions (created_at desc) where is_flagged = true;
