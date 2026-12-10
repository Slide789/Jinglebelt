-- Game functions: seasons, the anti-cheat plausibility check, cloud saves,
-- leaderboards and account helpers.

-- ================================================================ seasons
-- Same rule as nextSeason() in js/core/season.js: after a season that ends on
-- Christmas Eve the next one runs until 31.01. (configurable), otherwise
-- default_length_days.
create or replace function private.ensure_seasons() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_last public.seasons;
  v_local timestamp;
  v_end timestamptz;
  v_md text := (select value from public.season_settings where key = 'after_christmas_end');
  v_days int := (select value::int from public.season_settings where key = 'default_length_days');
begin
  loop
    select * into v_last from public.seasons order by id desc limit 1;
    exit when v_last.ends_at > now();
    v_local := v_last.ends_at at time zone 'Europe/Berlin';
    if extract(month from v_local) = 12 and extract(day from v_local) = 24 then
      v_end := (make_timestamp(extract(year from v_local)::int + 1, split_part(v_md, '-', 1)::int, split_part(v_md, '-', 2)::int, 23, 59, 59)) at time zone 'Europe/Berlin';
    else
      v_end := v_last.ends_at + make_interval(days => v_days);
    end if;
    insert into public.seasons (id, key, starts_at, ends_at)
    values (v_last.id + 1, 'season-' || (v_last.id + 1), v_last.ends_at, v_end)
    on conflict (id) do nothing;
  end loop;
end
$$;

create or replace function public.current_season() returns public.seasons
language plpgsql security definer set search_path = '' as $$
declare
  v public.seasons;
begin
  perform private.ensure_seasons();
  select * into v from public.seasons where starts_at <= now() and ends_at > now() order by id limit 1;
  if v.id is null then
    select * into v from public.seasons order by starts_at limit 1;
  end if;
  return v;
end
$$;

create or replace function public.get_seasons() returns setof public.seasons
language plpgsql security definer set search_path = '' as $$
begin
  perform private.ensure_seasons();
  return query select * from public.seasons order by id;
end
$$;

-- Monday 00:00 Europe/Berlin of the current week, as a date
create or replace function public.week_start(p_at timestamptz default now()) returns date
language sql stable set search_path = '' as $$
  select date_trunc('week', p_at at time zone 'Europe/Berlin')::date
$$;

create or replace function public.berlin_day(p_at timestamptz default now()) returns date
language sql stable set search_path = '' as $$
  select (p_at at time zone 'Europe/Berlin')::date
$$;

create or replace function public.stardust_for(p_stars numeric, p_rank int, p_players int) returns int
language sql immutable set search_path = '' as $$
  select greatest(0,
    floor(10 * log(10, 1 + p_stars / 1000))::int
    + case when p_rank = 1 then 10 when p_rank = 2 then 7 when p_rank = 3 then 5
           when p_rank is not null and p_players > 0 and p_rank <= ceil(p_players * 0.1) then 3 else 0 end)
$$;

create or replace function public.my_stardust(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(stardust), 0)::int from public.season_results where user_id = p_user
$$;

-- ================================================================ plausibility
-- Gingerbread a save must have spent for its build (same as investedGingerbread() in js/core/costs.js).
create or replace function public.invested_gingerbread(p_save jsonb) returns numeric
language plpgsql stable set search_path = '' as $$
declare
  g numeric := public.gc('cost_growth');
  mg numeric := public.gc('machine_cost_growth');
  hired int := least(coalesce((p_save #>> '{elves,hired}')::int, 0), 5000);
  total numeric;
  lvl int;
  st text;
begin
  total := public.gc('elf_base_cost') * (power(g, hired) - 1) / (g - 1);
  foreach st in array array['make', 'pack', 'ship'] loop
    lvl := least(greatest(coalesce((p_save #>> array['machines', st])::int, 1), 1), public.gc('machine_max_level')::int);
    total := total + public.gc('machine_base_' || st) * (power(mg, lvl - 1) - 1) / (mg - 1);
  end loop;
  total := total + coalesce((select sum(unlock) from public.game_gifts where coalesce((p_save #>> array['workshops', id])::boolean, false)), 0);
  total := total + coalesce((select sum(r.cost) from public.game_research r
    where r.id in (select jsonb_array_elements_text(coalesce(p_save #> '{research,done}', '[]')))), 0);
  return total;
end
$$;

-- Upper bound for stars per second of a build, before temporary boosts.
-- Elves can be split between making and wrapping; the best split gives
-- E * a * b / (a + b) where a and b are stars per elf-second of each station.
create or replace function public.max_star_rate(p_save jsonb, p_stardust int) returns numeric
language plpgsql stable set search_path = '' as $$
declare
  elves int := least(greatest(coalesce((p_save #>> '{elves,total}')::int, 3), 0), 5000);
  lm int := least(greatest(coalesce((p_save #>> '{machines,make}')::int, 1), 1), public.gc('machine_max_level')::int);
  lp int := least(greatest(coalesce((p_save #>> '{machines,pack}')::int, 1), 1), public.gc('machine_max_level')::int);
  stars int := least(coalesce(jsonb_array_length(p_save -> 'starElves'), 0), public.gc('star_slots_max')::int);
  pct numeric;
  sd numeric := 1 + public.gc('stardust_bonus') * greatest(p_stardust, 0);
  best_make numeric;
  best_pack numeric;
  a numeric;
  b numeric;
begin
  pct := 1 + public.gc('research_station_max') + public.gc('research_all_max')
         + stars * (public.gc('rarity_boost_max') + public.gc('trait_bonus_max') + public.gc('team_bonus'));
  select max(value / make), max(value / pack) into best_make, best_pack
  from public.game_gifts
  where id = 'teddy' or coalesce((p_save #>> array['workshops', id])::boolean, false);
  a := public.gc('elf_speed') * (1 + public.gc('machine_step') * (lm - 1)) * pct * sd * best_make;
  b := public.gc('elf_speed') * (1 + public.gc('machine_step') * (lp - 1)) * pct * sd * best_pack;
  return elves * a * b / (a + b);
end
$$;

-- Global sanity cap: stars a very strong player can have after p_hours of a
-- season (3x the best player type of tools/simulate.js).
create or replace function public.season_star_cap(p_hours numeric, p_stardust int) returns numeric
language sql immutable set search_path = '' as $$
  select (1 + 0.02 * greatest(p_stardust, 0)) * 3 * case
    when p_hours <= 48 then greatest(50000, 600000 * power(greatest(p_hours, 0) / 24, 2))
    else 5000000 + 350000 * (p_hours - 48)
  end
$$;

-- ================================================================ sync
create or replace function public.sync_progress(p_save jsonb, p_view jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_season public.seasons;
  v_prog private.progress;
  v_first boolean := false;
  v_now timestamptz := now();
  v_elapsed numeric;
  v_claimed numeric;
  v_allowed numeric;
  v_accepted numeric;
  v_cap numeric;
  v_mult numeric;
  v_dust int;
  v_status text := 'ok';
  v_started timestamptz;
  v_board public.leaderboard;
  v_week date := public.week_start(v_now);
  v_weekly numeric;
  v_sps numeric;
begin
  if v_uid is null then raise exception 'JB:not_authenticated'; end if;
  if octet_length(p_save::text) > public.gc('max_save_bytes') then raise exception 'JB:save_too_large'; end if;
  select username into v_name from public.profiles where id = v_uid;
  v_season := public.current_season();
  perform private.finalize_due_seasons();

  if coalesce((p_save ->> 'seasonId')::int, -1) <> v_season.id then
    return jsonb_build_object('status', 'season_mismatch', 'season', v_season.id, 'effects', public.my_effects(), 'unread', public.unread_count());
  end if;

  v_dust := public.my_stardust(v_uid);
  v_claimed := greatest(0, floor(coalesce((p_save ->> 'stars')::numeric, 0)));

  select * into v_prog from private.progress where user_id = v_uid and season_id = v_season.id for update;
  if not found then
    -- first report this season (also: a guest save being imported)
    v_first := true;
    v_started := greatest(v_season.starts_at, least(coalesce(to_timestamp((p_save ->> 'createdAt')::numeric / 1000), v_now), v_now));
    v_prog := row(v_uid, v_season.id, v_started, 0, 0, 0)::private.progress;
    insert into private.progress values (v_prog.*);
  end if;

  v_elapsed := extract(epoch from v_now - v_prog.last_report_at);
  if not v_first and v_elapsed < public.gc('min_report_seconds') then
    return jsonb_build_object('status', 'too_soon', 'accepted_stars', v_prog.last_stars, 'effects', public.my_effects(), 'unread', public.unread_count(), 'stardust', v_dust);
  end if;

  -- 1. the build must have been affordable with the stars earned so far
  if public.invested_gingerbread(p_save) > greatest(v_claimed, v_prog.last_stars) * public.gc('invest_star_factor') + public.gc('invest_slack') then
    update private.progress set rejected_count = rejected_count + 1 where user_id = v_uid and season_id = v_season.id;
    return jsonb_build_object('status', 'rejected', 'accepted_stars', v_prog.last_stars, 'effects', public.my_effects(), 'unread', public.unread_count(), 'stardust', v_dust);
  end if;

  -- 2. stars per second of this build, with every boost the player could have had
  v_mult := public.gc('trend_multiplier') * public.gc('letter_star_factor') * public.gc('advent_boost') * public.gc('slack_short')
            * case when v_elapsed <= 300 then public.gc('event_max') else public.gc('event_average_long') end;
  -- hot chocolate from friends (known to the server)
  if exists (select 1 from public.friend_actions where to_user = v_uid and kind = 'cocoa'
             and expires_at > v_prog.last_report_at and created_at < v_now) then
    v_mult := v_mult * (1 + public.gc('cocoa_boost'));
  end if;
  -- final sprint (known to the server)
  if v_now > v_season.ends_at - make_interval(secs => public.gc('final_sprint_seconds')) then
    v_mult := v_mult * public.gc('final_sprint_multiplier');
  end if;
  v_cap := public.max_star_rate(p_save, v_dust) * v_mult * v_elapsed;
  v_allowed := least(v_prog.last_stars + v_cap,
                     public.season_star_cap(extract(epoch from v_now - v_season.starts_at) / 3600, v_dust));
  v_accepted := greatest(v_prog.last_stars, least(v_claimed, v_allowed));
  if v_claimed > v_allowed then
    v_status := 'clamped';
  end if;

  update private.progress
     set last_report_at = v_now, last_stars = v_accepted,
         clamped_count = clamped_count + (v_status = 'clamped')::int
   where user_id = v_uid and season_id = v_season.id;

  -- store the save with the accepted score
  insert into public.saves (user_id, season_id, data, updated_at)
  values (v_uid, v_season.id, jsonb_set(p_save, '{stars}', to_jsonb(v_accepted)), v_now)
  on conflict (user_id) do update set season_id = excluded.season_id, data = excluded.data, updated_at = v_now;

  if p_view is not null and octet_length(p_view::text) < 20000 then
    insert into public.factory_views (user_id, view, updated_at)
    values (v_uid, jsonb_set(p_view, '{stars}', to_jsonb(floor(v_accepted))), v_now)
    on conflict (user_id) do update set view = excluded.view, updated_at = v_now;
  end if;

  -- leaderboards (stars per second measured by the server over active intervals)
  select * into v_board from public.leaderboard where user_id = v_uid and season_id = v_season.id;
  v_sps := case when not v_first and v_elapsed between 50 and 600 then (v_accepted - v_prog.last_stars) / v_elapsed else 0 end;
  if v_board.user_id is null then
    insert into public.leaderboard (user_id, season_id, username, stars, best_sps, week_start, weekly_stars, updated_at)
    values (v_uid, v_season.id, v_name, floor(v_accepted), v_sps, v_week, floor(v_accepted), v_now);
  else
    v_weekly := case when v_board.week_start = v_week then v_board.weekly_stars + (v_accepted - v_prog.last_stars) else (v_accepted - v_prog.last_stars) end;
    update public.leaderboard
       set stars = floor(v_accepted), username = v_name, best_sps = greatest(best_sps, v_sps),
           week_start = v_week, weekly_stars = floor(v_weekly), updated_at = v_now
     where user_id = v_uid and season_id = v_season.id;
  end if;

  -- "X overtook you!" for group mates that were just passed
  insert into public.notifications (user_id, kind, payload)
  select distinct l.user_id, 'overtaken', jsonb_build_object('name', v_name)
    from public.leaderboard l
   where l.season_id = v_season.id
     and l.user_id <> v_uid
     and l.stars >= v_prog.last_stars and l.stars < v_accepted
     and v_prog.last_stars > 0
     and l.user_id in (select b.user_id from public.group_members a join public.group_members b on a.group_id = b.group_id where a.user_id = v_uid);

  perform private.check_group_goals(v_uid, v_season.id);

  return jsonb_build_object('status', v_status, 'accepted_stars', v_accepted, 'effects', public.my_effects(),
                            'unread', public.unread_count(), 'stardust', v_dust, 'season', v_season.id);
end
$$;

create or replace function public.load_save() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v public.saves;
  v_prog numeric;
begin
  if v_uid is null then raise exception 'JB:not_authenticated'; end if;
  perform private.finalize_due_seasons();
  select * into v from public.saves where user_id = v_uid;
  if v.user_id is null then return null; end if;
  select last_stars into v_prog from private.progress where user_id = v_uid and season_id = v.season_id;
  return jsonb_build_object('save', v.data, 'accepted_stars', coalesce(v_prog, 0), 'stardust', public.my_stardust(v_uid));
end
$$;

-- ================================================================ leaderboards
create or replace function public.get_leaderboard(p_kind text, p_group uuid default null, p_limit int default 50) returns table (
  rank bigint, user_id uuid, username text, stars bigint, sps numeric, weekly bigint
)
language plpgsql security definer set search_path = '' as $$
declare
  v_season int := (public.current_season()).id;
  v_week date := public.week_start(now());
begin
  if p_group is not null and not public.is_member(p_group) then raise exception 'JB:not_member'; end if;
  return query
  select row_number() over (order by
           case when p_kind = 'fastest' then l.best_sps
                when p_kind = 'weekly' then (case when l.week_start = v_week then l.weekly_stars else 0 end)::numeric
                else l.stars::numeric end desc, l.updated_at) as rank,
         l.user_id, l.username, l.stars, round(l.best_sps, 2),
         case when l.week_start = v_week then l.weekly_stars else 0 end
    from public.leaderboard l
   where l.season_id = v_season
     and (p_group is null or l.user_id in (select m.user_id from public.group_members m where m.group_id = p_group))
     and (p_kind <> 'weekly' or l.week_start = v_week)
   order by 1
   limit least(greatest(p_limit, 1), 100);
end
$$;

-- ================================================================ accounts
create or replace function private.new_recovery_code(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  words text[] := array['SNOW','ELF','STAR','BELL','SLED','FROST','PINE','GIFT','CANDY','HOLLY','TINSEL','COCOA','MITTEN','SPARK','NORTH','ICE'];
  b bytea := extensions.gen_random_bytes(8);
  code text;
begin
  code := words[1 + get_byte(b, 0) % 16] || '-' ||
          lpad(((get_byte(b, 1) * 256 + get_byte(b, 2)) % 10000)::text, 4, '0') || '-' ||
          words[1 + get_byte(b, 3) % 16] || '-' ||
          lpad((get_byte(b, 4) % 100)::text, 2, '0');
  insert into private.recovery_codes (user_id, code_hash, created_at)
  values (p_user, extensions.crypt(regexp_replace(upper(code), '[^A-Z0-9]', '', 'g'), extensions.gen_salt('bf', 8)), now())
  on conflict (user_id) do update set code_hash = excluded.code_hash, created_at = now();
  return code;
end
$$;

-- signed-in players can replace their recovery code
create or replace function public.regenerate_recovery_code() returns text
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'JB:not_authenticated'; end if;
  return private.new_recovery_code(auth.uid());
end
$$;

-- service role only (edge function): issue a code for a new account
create or replace function public.admin_new_recovery_code(p_user uuid) returns text
language sql security definer set search_path = '' as $$
  select private.new_recovery_code(p_user)
$$;

-- service role only: check user name + code, returns the user id or null
create or replace function public.admin_verify_recovery(p_username text, p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_hash text;
begin
  select p.id, r.code_hash into v_id, v_hash
    from public.profiles p join private.recovery_codes r on r.user_id = p.id
   where lower(p.username) = lower(p_username);
  if v_id is null then
    -- constant-ish time: hash anyway
    perform extensions.crypt('x', extensions.gen_salt('bf', 8));
    return null;
  end if;
  if extensions.crypt(regexp_replace(upper(p_code), '[^A-Z0-9]', '', 'g'), v_hash) = v_hash then
    return v_id;
  end if;
  return null;
end
$$;

-- service role only: fixed-window rate limit. Returns true when allowed.
create or replace function public.admin_rate_limit(p_key text, p_max int, p_window_seconds int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  r private.rate_limits;
begin
  delete from private.rate_limits where window_start < now() - interval '1 day';
  select * into r from private.rate_limits where key = p_key for update;
  if r.key is null or r.window_start < now() - make_interval(secs => p_window_seconds) then
    insert into private.rate_limits (key, window_start, hits) values (p_key, now(), 1)
    on conflict (key) do update set window_start = now(), hits = 1;
    return true;
  end if;
  if r.hits >= p_max then return false; end if;
  update private.rate_limits set hits = hits + 1 where key = p_key;
  return true;
end
$$;

-- deletes the account; all data goes with it (ON DELETE CASCADE)
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'JB:not_authenticated'; end if;
  delete from public.groups g where g.created_by = v_uid
    and not exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id <> v_uid);
  delete from auth.users where id = v_uid;
end
$$;
