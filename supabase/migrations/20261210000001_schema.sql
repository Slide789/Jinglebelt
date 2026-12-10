-- Jinglebelt database schema: tables, constants and Row Level Security.
-- Clients never write tables directly. Every change goes through the
-- SECURITY DEFINER functions in the following migrations.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------- constants
-- Mirrors js/config.js (a unit test keeps both in sync).
create table public.game_constants (
  key text primary key,
  value numeric not null
);

insert into public.game_constants (key, value) values
  ('cost_growth', 1.15),
  ('elf_base_cost', 15),
  ('gingerbread_per_star', 2),
  ('elf_speed', 1),
  ('machine_step', 0.4),
  ('machine_cost_growth', 3.6),
  ('machine_base_make', 200),
  ('machine_base_pack', 150),
  ('machine_base_ship', 150),
  ('machine_max_level', 10),
  ('rarity_boost_max', 0.35),
  ('trait_bonus_max', 0.3),
  ('team_bonus', 0.05),
  ('star_slots_max', 5),
  ('research_station_max', 0.25),
  ('research_all_max', 0.4),
  ('stardust_bonus', 0.02),
  ('cocoa_boost', 0.5),
  ('final_sprint_multiplier', 2),
  ('final_sprint_seconds', 3600),
  ('trend_multiplier', 2),
  ('letter_star_factor', 2),     -- letters can at most double the stars of a period
  ('advent_boost', 2),
  ('event_max', 2),
  ('slack_short', 1.25),         -- extra buffer on top of all multipliers
  ('event_average_long', 1.3),   -- events cover only part of a longer period
  ('min_report_seconds', 10),
  ('invest_star_factor', 6),     -- gingerbread per star incl. letter bonus
  ('invest_slack', 100000),      -- advent calendar gifts and start money
  ('group_goal_per_member', 250000),
  ('max_hits_per_day', 3),
  ('cocoa_seconds', 600),
  ('snowball_seconds', 300),
  ('max_groups', 5),
  ('max_members', 30),
  ('max_save_bytes', 200000);

create table public.game_gifts (
  id text primary key,
  make numeric not null,
  pack numeric not null,
  size int not null,
  value numeric not null,
  unlock numeric not null,
  sort int not null
);

insert into public.game_gifts (id, make, pack, size, value, unlock, sort) values
  ('teddy', 2, 0.6, 1, 1, 0, 1),
  ('football', 3, 1.2, 2, 3, 300, 2),
  ('headphones', 5, 2.5, 3, 7, 6000, 3),
  ('sneaker', 8, 4.8, 5, 16, 100000, 4),
  ('console', 14, 9.8, 9, 38, 900000, 5),
  ('suitcase', 25, 20, 16, 90, 6000000, 6);

create table public.game_research (
  id text primary key,
  cost numeric not null
);

insert into public.game_research (id, cost) values
  ('turbo_belt', 450), ('sticky_tape', 900), ('reindeer_food', 2400), ('storage_1', 4500),
  ('letter_scanner_1', 7500), ('interview_desk', 12000), ('sleigh_xl', 27000), ('star_office_1', 45000),
  ('second_lab', 75000), ('cocoa_machine', 105000), ('auto_distributor', 180000), ('express_lane', 240000),
  ('ergonomic_stools', 450000), ('storage_2', 750000), ('letter_scanner_2', 1200000), ('golden_ink', 1800000),
  ('night_shift', 2700000), ('double_team', 4500000), ('star_office_2', 7500000), ('master_workshop', 18000000);

create or replace function public.gc(p_key text) returns numeric
language sql stable set search_path = '' as $$
  select value from public.game_constants where key = p_key
$$;

-- ---------------------------------------------------------------- seasons
create table public.seasons (
  id int primary key,
  key text not null unique,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  finalized_at timestamptz,
  check (ends_at > starts_at)
);

insert into public.seasons (id, key, starts_at, ends_at) values
  (0, 'preview', '2026-12-01T00:00:00+01:00', '2026-12-18T00:00:00+01:00'),
  (1, 'christmas-2026', '2026-12-18T00:00:00+01:00', '2026-12-24T18:00:00+01:00');

create table public.season_settings (
  key text primary key,
  value text not null
);

insert into public.season_settings (key, value) values
  ('after_christmas_end', '01-31'),
  ('default_length_days', '30');

-- ---------------------------------------------------------------- players
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now(),
  constraint username_format check (username ~ '^[A-Za-z0-9_]{3,20}$')
);
create unique index profiles_username_lower on public.profiles (lower(username));

-- only a hash of the recovery code is stored
create table private.recovery_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now()
);

create table private.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits int not null
);

-- the cloud save (full game state as JSON)
create table public.saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  season_id int not null references public.seasons (id),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- server-side bookkeeping for the plausibility check (never readable by clients)
create table private.progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  season_id int not null references public.seasons (id),
  last_report_at timestamptz not null,
  last_stars numeric not null default 0,
  clamped_count int not null default 0,
  rejected_count int not null default 0,
  primary key (user_id, season_id)
);

create table public.leaderboard (
  user_id uuid not null references auth.users (id) on delete cascade,
  season_id int not null references public.seasons (id),
  username text not null,
  stars bigint not null default 0,
  best_sps numeric not null default 0,
  week_start date not null,
  weekly_stars bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, season_id)
);
create index leaderboard_season_stars on public.leaderboard (season_id, stars desc);
create index leaderboard_season_sps on public.leaderboard (season_id, best_sps desc);

-- what friends may see when they visit the factory
create table public.factory_views (
  user_id uuid primary key references auth.users (id) on delete cascade,
  view jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.season_results (
  season_id int not null references public.seasons (id),
  user_id uuid not null references auth.users (id) on delete cascade,
  stars bigint not null,
  rank int not null,
  stardust int not null,
  primary key (season_id, user_id)
);

-- ---------------------------------------------------------------- groups
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 30),
  invite_code text not null unique,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user on public.group_members (user_id);

create table public.group_goals (
  group_id uuid not null references public.groups (id) on delete cascade,
  season_id int not null references public.seasons (id),
  reached_at timestamptz not null default now(),
  primary key (group_id, season_id)
);

create table public.group_goal_claims (
  group_id uuid not null references public.groups (id) on delete cascade,
  season_id int not null references public.seasons (id),
  user_id uuid not null references auth.users (id) on delete cascade,
  claimed_at timestamptz not null default now(),
  primary key (group_id, season_id, user_id)
);

create table public.hall_of_fame (
  season_id int not null references public.seasons (id),
  scope text not null,                -- 'global' or 'group'
  group_id uuid references public.groups (id) on delete cascade,
  group_name text,
  rank int not null,
  user_id uuid references auth.users (id) on delete set null,
  username text not null,
  stars bigint not null
);
create index hall_of_fame_season on public.hall_of_fame (season_id, scope, rank);

-- ---------------------------------------------------------------- friend actions
create table public.friend_actions (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('cocoa', 'snowball')),
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  group_id uuid references public.groups (id) on delete set null,
  day date not null,                 -- Europe/Berlin calendar day
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  cleared_at timestamptz,
  check (from_user <> to_user)
);
-- one hot chocolate and one snowball per sender and day
create unique index friend_actions_daily on public.friend_actions (from_user, kind, day);
create index friend_actions_target on public.friend_actions (to_user, day);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------- RLS
alter table public.game_constants enable row level security;
alter table public.game_gifts enable row level security;
alter table public.game_research enable row level security;
alter table public.seasons enable row level security;
alter table public.season_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.saves enable row level security;
alter table public.leaderboard enable row level security;
alter table public.factory_views enable row level security;
alter table public.season_results enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_goals enable row level security;
alter table public.group_goal_claims enable row level security;
alter table public.hall_of_fame enable row level security;
alter table public.friend_actions enable row level security;
alter table public.notifications enable row level security;

-- helper: is `other` in one of my groups? (security definer avoids RLS recursion)
create or replace function public.shares_group(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members a
    join public.group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = other
  )
$$;

create or replace function public.is_member(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members where group_id = g and user_id = auth.uid())
$$;

-- public game data
create policy "constants are public" on public.game_constants for select using (true);
create policy "gifts are public" on public.game_gifts for select using (true);
create policy "research is public" on public.game_research for select using (true);
create policy "seasons are public" on public.seasons for select using (true);
create policy "season settings are public" on public.season_settings for select using (true);
-- only user names and leaderboard values are public
create policy "usernames are public" on public.profiles for select using (true);
create policy "leaderboard is public" on public.leaderboard for select using (true);
create policy "hall of fame is public" on public.hall_of_fame for select using (true);
create policy "season results are public" on public.season_results for select using (true);
-- own data
create policy "own save" on public.saves for select using (user_id = auth.uid());
create policy "own notifications" on public.notifications for select using (user_id = auth.uid());
create policy "own friend actions" on public.friend_actions for select using (from_user = auth.uid() or to_user = auth.uid());
-- group members see each other's factory, groups and memberships
create policy "own or group factory" on public.factory_views for select using (user_id = auth.uid() or public.shares_group(user_id));
create policy "member groups" on public.groups for select using (public.is_member(id));
create policy "member lists" on public.group_members for select using (public.is_member(group_id));
create policy "member goals" on public.group_goals for select using (public.is_member(group_id));
create policy "own goal claims" on public.group_goal_claims for select using (user_id = auth.uid());

-- no INSERT/UPDATE/DELETE policies at all: writes only through functions
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
revoke select on public.saves, public.notifications, public.friend_actions, public.factory_views,
  public.groups, public.group_members, public.group_goals, public.group_goal_claims from anon;

-- realtime: inbox and live leaderboard
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications, public.leaderboard;
  end if;
end $$;
