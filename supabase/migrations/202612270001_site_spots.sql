-- Banners the admins place on the site. Only the server reads and writes them.

create table if not exists site_spots (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  body text not null default '' check (char_length(body) <= 200),
  cta text not null default '' check (char_length(cta) <= 30),
  url text not null check (char_length(url) <= 500 and url ~ '^(https://[^\s]+|/([^/\\\s][^\s]*)?)$'),
  -- Resized in the browser before upload; about 300 KB at most.
  image text check (image is null or (char_length(image) <= 400000 and image ~ '^data:image/(png|jpeg|webp);base64,')),
  places text[] not null check (cardinality(places) > 0 and places <@ array['home', 'resources', 'leaderboard', 'stats']),
  is_active boolean not null default false,
  starts_at timestamptz not null default now(),
  ends_at timestamptz check (ends_at is null or ends_at > starts_at),
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists site_spots_active_idx on site_spots (starts_at) where is_active;

alter table site_spots enable row level security;
revoke all on site_spots from anon, authenticated;
grant all on site_spots to service_role;
