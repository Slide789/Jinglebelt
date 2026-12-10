-- Friends: groups with invite codes and goals, hot chocolate, snowballs,
-- notifications. Every action is a function with server-side daily limits.

create or replace function public.unread_count() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.notifications where user_id = auth.uid() and not read
$$;

create or replace function public.mark_notifications_read() returns void
language sql security definer set search_path = '' as $$
  update public.notifications set read = true where user_id = auth.uid() and not read
$$;

-- effects of friend actions on me that are still running
create or replace function public.my_effects() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id, 'kind', a.kind, 'from', p.username, 'until', a.expires_at, 'cleared', a.cleared_at is not null)
         order by a.id), '[]'::jsonb)
    from public.friend_actions a
    join public.profiles p on p.id = a.from_user
   where a.to_user = auth.uid() and a.expires_at > now()
$$;

-- ================================================================ groups
create or replace function private.invite_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea;
  code text;
begin
  loop
    b := extensions.gen_random_bytes(6);
    code := '';
    for i in 0..5 loop
      code := code || substr(alphabet, 1 + get_byte(b, i) % 32, 1);
    end loop;
    exit when not exists (select 1 from public.groups where invite_code = code);
  end loop;
  return code;
end
$$;

create or replace function private.group_goal_target(p_group uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select public.gc('group_goal_per_member') * greatest(3, (select count(*) from public.group_members where group_id = p_group))
$$;

create or replace function private.group_progress(p_group uuid, p_season int) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(l.stars), 0)
    from public.group_members m join public.leaderboard l on l.user_id = m.user_id and l.season_id = p_season
   where m.group_id = p_group
$$;

-- reward outfit rotates per season
create or replace function private.goal_item(p_season int) returns text
language sql immutable set search_path = '' as $$
  select (array['hat_antlers', 'scarf_aurora', 'acc_star'])[1 + (p_season % 3)]
$$;

create or replace function private.check_group_goals(p_user uuid, p_season int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g record;
begin
  for g in
    select gr.id, gr.name from public.groups gr
      join public.group_members m on m.group_id = gr.id and m.user_id = p_user
     where not exists (select 1 from public.group_goals gg where gg.group_id = gr.id and gg.season_id = p_season)
  loop
    if private.group_progress(g.id, p_season) >= private.group_goal_target(g.id) then
      insert into public.group_goals (group_id, season_id) values (g.id, p_season) on conflict do nothing;
      insert into public.notifications (user_id, kind, payload)
      select m.user_id, 'goal', jsonb_build_object('group', g.name) from public.group_members m where m.group_id = g.id;
    end if;
  end loop;
end
$$;

create or replace function public.my_groups() returns table (
  id uuid, name text, invite_code text, member_count int, goal_target numeric, goal_progress numeric, goal_reached boolean, claimed boolean
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_season int := (public.current_season()).id;
begin
  if auth.uid() is null then raise exception 'JB:not_authenticated'; end if;
  return query
  select g.id, g.name, g.invite_code,
         (select count(*)::int from public.group_members x where x.group_id = g.id),
         private.group_goal_target(g.id),
         private.group_progress(g.id, v_season),
         exists (select 1 from public.group_goals gg where gg.group_id = g.id and gg.season_id = v_season),
         exists (select 1 from public.group_goal_claims c where c.group_id = g.id and c.season_id = v_season and c.user_id = auth.uid())
    from public.groups g
    join public.group_members m on m.group_id = g.id and m.user_id = auth.uid()
   order by m.joined_at;
end
$$;

create or replace function public.create_group(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(p_name);
  v_id uuid;
  v_code text;
begin
  if v_uid is null then raise exception 'JB:not_authenticated'; end if;
  if v_name is null or char_length(v_name) not between 1 and 30 or not public.name_allowed(v_name) then raise exception 'JB:name_invalid'; end if;
  if (select count(*) from public.group_members where user_id = v_uid) >= public.gc('max_groups') then raise exception 'JB:too_many_groups'; end if;
  v_code := private.invite_code();
  insert into public.groups (name, invite_code, created_by) values (v_name, v_code, v_uid) returning id into v_id;
  insert into public.group_members (group_id, user_id) values (v_id, v_uid);
  return jsonb_build_object('id', v_id, 'name', v_name, 'invite_code', v_code);
end
$$;

create or replace function public.join_group(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_group public.groups;
  v_name text;
begin
  if v_uid is null then raise exception 'JB:not_authenticated'; end if;
  select * into v_group from public.groups where invite_code = upper(btrim(p_code));
  if v_group.id is null then raise exception 'JB:group_not_found'; end if;
  if exists (select 1 from public.group_members where group_id = v_group.id and user_id = v_uid) then raise exception 'JB:already_member'; end if;
  if (select count(*) from public.group_members where user_id = v_uid) >= public.gc('max_groups') then raise exception 'JB:too_many_groups'; end if;
  if (select count(*) from public.group_members where group_id = v_group.id) >= public.gc('max_members') then raise exception 'JB:group_full'; end if;
  insert into public.group_members (group_id, user_id) values (v_group.id, v_uid);
  select username into v_name from public.profiles where id = v_uid;
  insert into public.notifications (user_id, kind, payload)
  select m.user_id, 'joined', jsonb_build_object('name', v_name, 'group', v_group.name)
    from public.group_members m where m.group_id = v_group.id and m.user_id <> v_uid;
  return jsonb_build_object('id', v_group.id, 'name', v_group.name, 'invite_code', v_group.invite_code);
end
$$;

create or replace function public.leave_group(p_group uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'JB:not_authenticated'; end if;
  delete from public.group_members where group_id = p_group and user_id = auth.uid();
  delete from public.groups g where g.id = p_group and not exists (select 1 from public.group_members m where m.group_id = g.id);
end
$$;

create or replace function public.group_members(p_group uuid) returns table (
  user_id uuid, username text, stars bigint, sps numeric, hits_today int
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_season int := (public.current_season()).id;
  v_day date := public.berlin_day(now());
begin
  if not public.is_member(p_group) then raise exception 'JB:not_member'; end if;
  return query
  select p.id, p.username, coalesce(l.stars, 0), coalesce(round(l.best_sps, 2), 0),
         (select count(*)::int from public.friend_actions a where a.to_user = p.id and a.kind = 'snowball' and a.day = v_day)
    from public.group_members m
    join public.profiles p on p.id = m.user_id
    left join public.leaderboard l on l.user_id = m.user_id and l.season_id = v_season
   where m.group_id = p_group
   order by coalesce(l.stars, 0) desc, p.username;
end
$$;

create or replace function public.claim_group_goal(p_group uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_season int := (public.current_season()).id;
begin
  if not public.is_member(p_group) then raise exception 'JB:not_member'; end if;
  perform private.check_group_goals(auth.uid(), v_season);
  if not exists (select 1 from public.group_goals where group_id = p_group and season_id = v_season) then raise exception 'JB:goal_not_reached'; end if;
  insert into public.group_goal_claims (group_id, season_id, user_id) values (p_group, v_season, auth.uid())
  on conflict do nothing;
  if not found then raise exception 'JB:already_claimed'; end if;
  return jsonb_build_object('item', private.goal_item(v_season));
end
$$;

-- ================================================================ friend actions
create or replace function private.check_friend(p_group uuid, p_to uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'JB:not_authenticated'; end if;
  if p_to = auth.uid() then raise exception 'JB:self'; end if;
  if not public.is_member(p_group) then raise exception 'JB:not_member'; end if;
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = p_to) then raise exception 'JB:not_same_group'; end if;
end
$$;

create or replace function public.send_cocoa(p_group uuid, p_to uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_day date := public.berlin_day(now());
  v_id bigint;
  v_name text;
begin
  perform private.check_friend(p_group, p_to);
  begin
    insert into public.friend_actions (kind, from_user, to_user, group_id, day, expires_at)
    values ('cocoa', auth.uid(), p_to, p_group, v_day, now() + make_interval(secs => public.gc('cocoa_seconds')))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'JB:daily_limit';
  end;
  select username into v_name from public.profiles where id = auth.uid();
  insert into public.notifications (user_id, kind, payload) values (p_to, 'cocoa', jsonb_build_object('name', v_name));
  return jsonb_build_object('id', v_id);
end
$$;

create or replace function public.throw_snowball(p_group uuid, p_to uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_day date := public.berlin_day(now());
  v_id bigint;
  v_name text;
begin
  perform private.check_friend(p_group, p_to);
  -- serialise hits on the same target so the limit of 3 per day holds under concurrency
  perform pg_advisory_xact_lock(hashtext('snowball:' || p_to::text || ':' || v_day::text));
  if (select count(*) from public.friend_actions where to_user = p_to and kind = 'snowball' and day = v_day) >= public.gc('max_hits_per_day') then
    raise exception 'JB:target_limit';
  end if;
  begin
    insert into public.friend_actions (kind, from_user, to_user, group_id, day, expires_at)
    values ('snowball', auth.uid(), p_to, p_group, v_day, now() + make_interval(secs => public.gc('snowball_seconds')))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'JB:daily_limit';
  end;
  select username into v_name from public.profiles where id = auth.uid();
  insert into public.notifications (user_id, kind, payload) values (p_to, 'snowball', jsonb_build_object('name', v_name));
  return jsonb_build_object('id', v_id);
end
$$;

-- the hit player shovelled the snow away
create or replace function public.shovel_snow(p_action bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_from uuid;
  v_name text;
begin
  update public.friend_actions set cleared_at = now()
   where id = p_action and to_user = auth.uid() and kind = 'snowball' and cleared_at is null
  returning from_user into v_from;
  if v_from is not null then
    select username into v_name from public.profiles where id = auth.uid();
    insert into public.notifications (user_id, kind, payload) values (v_from, 'shoveled', jsonb_build_object('name', v_name));
  end if;
end
$$;

create or replace function public.my_daily_actions() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'cocoaSent', exists (select 1 from public.friend_actions where from_user = auth.uid() and kind = 'cocoa' and day = public.berlin_day(now())),
    'snowballThrown', exists (select 1 from public.friend_actions where from_user = auth.uid() and kind = 'snowball' and day = public.berlin_day(now())))
$$;
