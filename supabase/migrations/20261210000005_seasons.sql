-- Season end: podium, hall of fame, stardust. Finalisation happens lazily the
-- first time anybody talks to the server after a season has ended (no cron
-- job needed on the free plan).

create or replace function private.finalize_season(p_season int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.seasons;
  v_players int;
begin
  select * into v from public.seasons where id = p_season for update;
  if v.id is null or v.finalized_at is not null or v.ends_at > now() then return; end if;

  select count(*) into v_players from public.leaderboard where season_id = p_season and stars > 0;

  insert into public.season_results (season_id, user_id, stars, rank, stardust)
  select p_season, r.user_id, r.stars, r.rnk, public.stardust_for(r.stars, r.rnk, v_players)
    from (select l.user_id, l.stars, rank() over (order by l.stars desc)::int as rnk
            from public.leaderboard l where l.season_id = p_season and l.stars > 0) r
  on conflict do nothing;

  insert into public.hall_of_fame (season_id, scope, rank, user_id, username, stars)
  select p_season, 'global', r.rnk, r.user_id, r.username, r.stars
    from (select l.user_id, l.username, l.stars, row_number() over (order by l.stars desc, l.updated_at)::int as rnk
            from public.leaderboard l where l.season_id = p_season and l.stars > 0) r
   where r.rnk <= 3;

  insert into public.hall_of_fame (season_id, scope, group_id, group_name, rank, user_id, username, stars)
  select p_season, 'group', r.group_id, r.group_name, r.rnk, r.user_id, r.username, r.stars
    from (select g.id as group_id, g.name as group_name, l.user_id, l.username, l.stars,
                 row_number() over (partition by g.id order by l.stars desc, l.updated_at)::int as rnk,
                 count(*) over (partition by g.id) as members
            from public.groups g
            join public.group_members m on m.group_id = g.id
            join public.leaderboard l on l.user_id = m.user_id and l.season_id = p_season and l.stars > 0) r
   where r.rnk <= 3 and r.members >= 2;

  update public.seasons set finalized_at = now() where id = p_season;
end
$$;

create or replace function private.finalize_due_seasons() returns void
language plpgsql security definer set search_path = '' as $$
declare
  s int;
begin
  for s in select id from public.seasons where finalized_at is null and ends_at <= now() order by id loop
    perform private.finalize_season(s);
  end loop;
end
$$;

create or replace function public.get_hall_of_fame() returns table (
  season_id int, season_key text, scope text, group_name text, rank int, username text, stars bigint
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.ensure_seasons();
  perform private.finalize_due_seasons();
  return query
  select h.season_id, s.key, h.scope, h.group_name, h.rank, h.username, h.stars
    from public.hall_of_fame h join public.seasons s on s.id = h.season_id
   where h.scope = 'global'
      or (auth.uid() is not null and h.group_id is not null and public.is_member(h.group_id))
   order by h.season_id desc, h.scope desc, h.group_name, h.rank;
end
$$;

-- podium of a finished season for the ceremony screen
create or replace function public.season_podium(p_season int) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.ensure_seasons();
  perform private.finalize_due_seasons();
  return jsonb_build_object(
    'global', coalesce((select jsonb_agg(jsonb_build_object('username', username, 'stars', stars) order by rank)
                          from public.hall_of_fame where season_id = p_season and scope = 'global'), '[]'::jsonb),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('name', g.group_name, 'rows', g.rows))
                          from (select group_name, jsonb_agg(jsonb_build_object('username', username, 'stars', stars) order by rank) as rows
                                  from public.hall_of_fame
                                 where season_id = p_season and scope = 'group' and auth.uid() is not null and public.is_member(group_id)
                                 group by group_id, group_name) g), '[]'::jsonb),
    'me', (select jsonb_build_object('rank', rank, 'stars', stars, 'stardust', stardust)
             from public.season_results where season_id = p_season and user_id = auth.uid()));
end
$$;

-- ================================================================ permissions
-- Functions are private by default; only the listed ones are callable.
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;

-- helpers used inside RLS policies must be callable
grant execute on function public.shares_group(uuid), public.is_member(uuid) to anon, authenticated;
grant execute on function public.gc(text), public.week_start(timestamptz), public.berlin_day(timestamptz), public.normalise_name(text) to anon, authenticated;

-- public (also for guests)
grant execute on function public.get_seasons(), public.current_season(), public.get_hall_of_fame(),
  public.get_leaderboard(text, uuid, int), public.season_podium(int) to anon, authenticated;

-- signed-in players
grant execute on function
  public.sync_progress(jsonb, jsonb), public.load_save(), public.regenerate_recovery_code(), public.delete_my_account(),
  public.my_groups(), public.create_group(text), public.join_group(text), public.leave_group(uuid), public.group_members(uuid),
  public.claim_group_goal(uuid), public.send_cocoa(uuid, uuid), public.throw_snowball(uuid, uuid), public.shovel_snow(bigint),
  public.my_effects(), public.my_daily_actions(), public.unread_count(), public.mark_notifications_read()
  to authenticated;

-- edge function (service role) only
grant execute on function public.admin_new_recovery_code(uuid), public.admin_verify_recovery(text, text),
  public.admin_rate_limit(text, int, int), public.name_allowed(text) to service_role;
