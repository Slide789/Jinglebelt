// Database tests: run the real migrations on a local PostgreSQL server with a
// small Supabase stub (tests/db/stub.sql). Covers RLS, the plausibility check,
// groups, group goals and the daily limits of friend actions.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startDb, rejectsWith } from './harness.js';
import { createState } from '../../js/core/state.js';

let db;
let season;

before(async () => {
  db = await startDb();
  season = (await db.query('select (public.current_season()).id as id')).rows[0].id;
});
after(async () => { await db?.close(); });

/** A believable save: small factory, `stars` stars. */
function save(stars, extra = {}) {
  const s = createState(Date.now() - 3600 * 1000, 7);
  s.seasonId = season;
  s.stars = stars;
  s.elves.total = 10;
  s.elves.hired = 7;
  return { ...s, ...extra };
}

async function setLastReport(uid, secondsAgo) {
  await db.query(`update private.progress set last_report_at = now() - make_interval(secs => $2) where user_id = $1`, [uid, secondsAgo]);
}

async function sync(uid, s, view = null) {
  return (await db.rpc(uid, 'sync_progress', { p_save: s, p_view: view })).rows[0].sync_progress;
}

// ---------------------------------------------------------------- accounts
test('sign-up creates a profile; names are unique ignoring case', async () => {
  const id = await db.createUser('Rudolph_1');
  const p = await db.query('select username from public.profiles where id = $1', [id]);
  assert.equal(p.rows[0].username, 'Rudolph_1');
  // even with a different e-mail the name is taken (case-insensitive)
  await rejectsWith(db.query(`insert into auth.users (email, raw_user_meta_data) values ('other@example.org', '{"username": "RUDOLPH_1"}')`), 'username_taken');
});

test('invalid and offensive user names are rejected by the database', async () => {
  await rejectsWith(db.createUser('ab'), 'username_invalid');
  await rejectsWith(db.createUser('has space'), 'username_invalid');
  await rejectsWith(db.createUser('N4zi_Elf'), 'username_invalid');
  assert.equal((await db.query(`select public.name_allowed('Skill_Master') as ok`)).rows[0].ok, true);
});

test('recovery codes: only a hash is stored, wrong codes fail, functions are service-only', async () => {
  const id = await db.createUser('Code_Tester');
  const code = (await db.rpc(null, 'admin_new_recovery_code', { p_user: id }, 'service_role')).rows[0].admin_new_recovery_code;
  assert.match(code, /^[A-Z]+-\d{4}-[A-Z]+-\d{2}$/);
  const stored = (await db.query('select code_hash from private.recovery_codes where user_id = $1', [id])).rows[0].code_hash;
  assert.ok(!stored.includes(code.replace(/-/g, '')));
  const ok = await db.rpc(null, 'admin_verify_recovery', { p_username: 'code_tester', p_code: code.toLowerCase() }, 'service_role');
  assert.equal(ok.rows[0].admin_verify_recovery, id);
  const bad = await db.rpc(null, 'admin_verify_recovery', { p_username: 'code_tester', p_code: 'SNOW-0000-ELF-00' }, 'service_role');
  assert.equal(bad.rows[0].admin_verify_recovery, null);
  await assert.rejects(db.rpc(id, 'admin_verify_recovery', { p_username: 'code_tester', p_code: code }), /permission denied/);
  await assert.rejects(db.as(id, 'select * from private.recovery_codes'), /permission denied/);
});

test('rate limit allows N hits per window', async () => {
  const hits = [];
  for (let i = 0; i < 6; i++) hits.push((await db.rpc(null, 'admin_rate_limit', { p_key: 'test', p_max: 5, p_window_seconds: 900 }, 'service_role')).rows[0].admin_rate_limit);
  assert.deepEqual(hits, [true, true, true, true, true, false]);
});

// ---------------------------------------------------------------- RLS
test('RLS: tables cannot be written directly, saves are private, leaderboard is public', async () => {
  const a = await db.createUser('Rls_A');
  const b = await db.createUser('Rls_B');
  await sync(a, save(100));
  await assert.rejects(db.as(a, `insert into public.leaderboard (user_id, season_id, username, week_start, stars) values ($1, ${season}, 'x', current_date, 1e9)`, [a]), /permission denied/);
  await assert.rejects(db.as(a, `update public.leaderboard set stars = 1e9 where user_id = $1`, [a]), /permission denied/);
  await assert.rejects(db.as(a, `insert into public.saves (user_id, season_id, data) values ($1, ${season}, '{}')`, [a]), /permission denied/);
  assert.equal((await db.as(a, 'select * from public.saves')).rows.length, 1);
  assert.equal((await db.as(b, 'select * from public.saves')).rows.length, 0);
  assert.equal((await db.as(null, 'select username, stars from public.leaderboard where user_id = $1', [a])).rows.length, 1);
  await assert.rejects(db.as(null, 'select * from public.saves'), /permission denied/);
  await assert.rejects(db.as(a, 'select * from private.progress'), /permission denied/);
});

test('RLS: only group mates can see a factory', async () => {
  const a = await db.createUser('Visit_A');
  const b = await db.createUser('Visit_B');
  const c = await db.createUser('Visit_C');
  await sync(a, save(10), { elves: 10 });
  const view = 'select view from public.factory_views where user_id = $1';
  assert.equal((await db.as(b, view, [a])).rows.length, 0);
  const g = (await db.rpc(a, 'create_group', { p_name: 'Visitors' })).rows[0].create_group;
  await db.rpc(b, 'join_group', { p_code: g.invite_code });
  assert.equal((await db.as(b, view, [a])).rows.length, 1);
  assert.equal((await db.as(c, view, [a])).rows.length, 0);
  assert.equal((await db.as(c, 'select * from public.groups where id = $1', [g.id])).rows.length, 0);
});

// ---------------------------------------------------------------- plausibility
test('sync accepts plausible progress and keeps the server time', async () => {
  const a = await db.createUser('Honest_Elf');
  const r = await sync(a, save(500));
  assert.equal(r.status, 'ok');
  assert.equal(Number(r.accepted_stars), 500);
  const lb = (await db.query('select stars from public.leaderboard where user_id = $1', [a])).rows[0];
  assert.equal(Number(lb.stars), 500);
});

test('reports are limited to one every 10 seconds', async () => {
  const a = await db.createUser('Fast_Clicker');
  await sync(a, save(10));
  const r = await sync(a, save(20));
  assert.equal(r.status, 'too_soon');
  await setLastReport(a, 11);
  assert.equal((await sync(a, save(20))).status, 'ok');
});

test('impossible star gains are clamped to what the build can produce', async () => {
  const a = await db.createUser('Cheater_1');
  await sync(a, save(100));
  await setLastReport(a, 60);
  const r = await sync(a, save(1e9));
  assert.equal(r.status, 'clamped');
  assert.ok(Number(r.accepted_stars) < 1e5, `accepted ${r.accepted_stars}`);
  assert.ok(Number(r.accepted_stars) > 100);
  const stored = (await db.query(`select (data->>'stars')::numeric as s from public.saves where user_id = $1`, [a])).rows[0].s;
  assert.equal(Number(stored), Number(r.accepted_stars));
});

test('a build that was never affordable is rejected', async () => {
  const a = await db.createUser('Cheater_2');
  const s = save(50);
  s.machines = { make: 10, pack: 10, ship: 10 };
  s.elves.hired = 300;
  s.elves.total = 303;
  const r = await sync(a, s);
  assert.equal(r.status, 'rejected');
  assert.equal(Number(r.accepted_stars), 0);
});

test('stars never go down, an older device cannot reset the score', async () => {
  const a = await db.createUser('Two_Devices');
  await sync(a, save(800));
  await setLastReport(a, 30);
  const r = await sync(a, save(300));
  assert.equal(Number(r.accepted_stars), 800);
});

test('a big guest save is capped on import', async () => {
  const a = await db.createUser('Guest_Import');
  const s = save(5e7);
  s.createdAt = Date.now() - 600 * 1000; // played for 10 minutes
  const r = await sync(a, s);
  assert.notEqual(r.status, 'ok');
  assert.ok(Number(r.accepted_stars) < 5e7);
});

test('saves from another season are not counted', async () => {
  const a = await db.createUser('Time_Traveller');
  const s = save(100);
  s.seasonId = season + 5;
  const r = await sync(a, s);
  assert.equal(r.status, 'season_mismatch');
});

test('weekly leaderboard starts from zero in a new week', async () => {
  const a = await db.createUser('Weekly_Elf');
  await sync(a, save(1000));
  await db.query(`update public.leaderboard set week_start = week_start - 7 where user_id = $1`, [a]);
  await setLastReport(a, 60);
  await sync(a, save(1200));
  const lb = (await db.query('select weekly_stars from public.leaderboard where user_id = $1', [a])).rows[0];
  assert.equal(Number(lb.weekly_stars), 200);
  const rows = (await db.rpc(a, 'get_leaderboard', { p_kind: 'weekly', p_group: null, p_limit: 100 })).rows;
  assert.equal(Number(rows.find((r) => r.user_id === a).weekly), 200);
});

// ---------------------------------------------------------------- groups
test('groups: create, join by code, group leaderboard, limits', async () => {
  const owner = await db.createUser('Group_Owner');
  const friend = await db.createUser('Group_Friend');
  const outsider = await db.createUser('Group_Outsider');
  const g = (await db.rpc(owner, 'create_group', { p_name: 'North Pole' })).rows[0].create_group;
  assert.match(g.invite_code, /^[A-Z2-9]{6}$/);
  await db.rpc(friend, 'join_group', { p_code: g.invite_code.toLowerCase() });
  await rejectsWith(db.rpc(friend, 'join_group', { p_code: g.invite_code }), 'already_member');
  await rejectsWith(db.rpc(friend, 'join_group', { p_code: 'NOPE00' }), 'group_not_found');
  await rejectsWith(db.rpc(owner, 'create_group', { p_name: 'Fotze' }), 'name_invalid');
  const members = (await db.rpc(owner, 'group_members', { p_group: g.id })).rows;
  assert.equal(members.length, 2);
  await rejectsWith(db.rpc(outsider, 'group_members', { p_group: g.id }), 'not_member');
  await rejectsWith(db.rpc(outsider, 'get_leaderboard', { p_kind: 'total', p_group: g.id, p_limit: 10 }), 'not_member');
  const notes = (await db.as(owner, `select kind from public.notifications where kind = 'joined'`)).rows;
  assert.equal(notes.length, 1);
  // a user can be in at most 5 groups
  for (let i = 0; i < 4; i++) await db.rpc(outsider, 'create_group', { p_name: `G${i}` });
  await db.rpc(outsider, 'join_group', { p_code: g.invite_code });
  const g6 = (await db.rpc(owner, 'create_group', { p_name: 'Sixth' })).rows[0].create_group;
  await rejectsWith(db.rpc(outsider, 'join_group', { p_code: g6.invite_code }), 'too_many_groups');
});

test('group goal: reached together, every member claims once', async () => {
  const a = await db.createUser('Goal_A');
  const b = await db.createUser('Goal_B');
  const g = (await db.rpc(a, 'create_group', { p_name: 'Goal getters' })).rows[0].create_group;
  await db.rpc(b, 'join_group', { p_code: g.invite_code });
  await rejectsWith(db.rpc(a, 'claim_group_goal', { p_group: g.id }), 'goal_not_reached');
  // the target for small groups is 3 x goal_per_member
  await db.query(`insert into public.leaderboard (user_id, season_id, username, stars, week_start) values ($1, ${season}, 'Goal_A', 400000, current_date), ($2, ${season}, 'Goal_B', 400000, current_date)
                  on conflict (user_id, season_id) do update set stars = excluded.stars`, [a, b]);
  const mine = (await db.rpc(a, 'my_groups')).rows.find((x) => x.id === g.id);
  assert.equal(Number(mine.goal_progress), 800000);
  const r = (await db.rpc(a, 'claim_group_goal', { p_group: g.id })).rows[0].claim_group_goal;
  assert.ok(r.item);
  await rejectsWith(db.rpc(a, 'claim_group_goal', { p_group: g.id }), 'already_claimed');
  assert.ok((await db.rpc(b, 'claim_group_goal', { p_group: g.id })).rows[0].claim_group_goal.item);
  const notes = (await db.as(b, `select 1 from public.notifications where kind = 'goal'`)).rows;
  assert.equal(notes.length, 1);
});

// ---------------------------------------------------------------- friend actions
test('hot chocolate: once per day, only to group mates, shows up as effect', async () => {
  const a = await db.createUser('Cocoa_A');
  const b = await db.createUser('Cocoa_B');
  const c = await db.createUser('Cocoa_C');
  const g = (await db.rpc(a, 'create_group', { p_name: 'Cocoa club' })).rows[0].create_group;
  await db.rpc(b, 'join_group', { p_code: g.invite_code });
  await db.rpc(c, 'join_group', { p_code: g.invite_code });
  await rejectsWith(db.rpc(a, 'send_cocoa', { p_group: g.id, p_to: a }), 'self');
  await db.rpc(a, 'send_cocoa', { p_group: g.id, p_to: b });
  await rejectsWith(db.rpc(a, 'send_cocoa', { p_group: g.id, p_to: c }), 'daily_limit');
  const fx = (await db.rpc(b, 'my_effects')).rows[0].my_effects;
  assert.equal(fx.length, 1);
  assert.equal(fx[0].kind, 'cocoa');
  assert.equal(fx[0].from, 'Cocoa_A');
  const daily = (await db.rpc(a, 'my_daily_actions')).rows[0].my_daily_actions;
  assert.equal(daily.cocoaSent, true);
  assert.equal((await db.as(b, `select 1 from public.notifications where kind = 'cocoa'`)).rows.length, 1);
});

test('snowballs: one throw per day, max 3 hits per target per day, shovelling', async () => {
  const target = await db.createUser('Snow_Target');
  const throwers = [];
  for (let i = 0; i < 4; i++) throwers.push(await db.createUser(`Snow_Thrower${i}`));
  const g = (await db.rpc(target, 'create_group', { p_name: 'Snowball fight' })).rows[0].create_group;
  for (const t of throwers) await db.rpc(t, 'join_group', { p_code: g.invite_code });
  for (let i = 0; i < 3; i++) await db.rpc(throwers[i], 'throw_snowball', { p_group: g.id, p_to: target });
  await rejectsWith(db.rpc(throwers[3], 'throw_snowball', { p_group: g.id, p_to: target }), 'target_limit');
  await rejectsWith(db.rpc(throwers[0], 'throw_snowball', { p_group: g.id, p_to: throwers[3] }), 'daily_limit');
  const outsider = await db.createUser('Snow_Outsider');
  const g2 = (await db.rpc(outsider, 'create_group', { p_name: 'Other' })).rows[0].create_group;
  await rejectsWith(db.rpc(outsider, 'throw_snowball', { p_group: g2.id, p_to: throwers[3] }), 'not_same_group');
  const fx = (await db.rpc(target, 'my_effects')).rows[0].my_effects;
  assert.equal(fx.length, 3);
  await db.rpc(target, 'shovel_snow', { p_action: fx[0].id });
  const after = (await db.rpc(target, 'my_effects')).rows[0].my_effects;
  assert.equal(after.find((x) => x.id === fx[0].id).cleared, true);
  // shovelling someone else's snow does nothing
  await db.rpc(throwers[3], 'shovel_snow', { p_action: fx[1].id });
  assert.equal((await db.rpc(target, 'my_effects')).rows[0].my_effects.find((x) => x.id === fx[1].id).cleared, false);
  const hits = (await db.rpc(target, 'group_members', { p_group: g.id })).rows.find((m) => m.user_id === target).hits_today;
  assert.equal(hits, 3);
});

test('overtaking a group mate sends a notification', async () => {
  const a = await db.createUser('Overtake_A');
  const b = await db.createUser('Overtake_B');
  const g = (await db.rpc(a, 'create_group', { p_name: 'Race' })).rows[0].create_group;
  await db.rpc(b, 'join_group', { p_code: g.invite_code });
  await sync(a, save(100));
  await sync(b, save(300));
  await setLastReport(a, 120);
  await sync(a, save(400));
  const notes = (await db.as(b, `select payload from public.notifications where kind = 'overtaken'`)).rows;
  assert.equal(notes.length, 1);
  assert.equal(notes[0].payload.name, 'Overtake_A');
});

// ---------------------------------------------------------------- seasons
test('a finished season is finalised once: podium, hall of fame, stardust', async () => {
  const players = [];
  for (let i = 0; i < 4; i++) players.push(await db.createUser(`Season_P${i}`));
  const sid = (await db.query('select max(id) + 100 as id from public.seasons')).rows[0].id;
  await db.query(`insert into public.seasons (id, key, starts_at, ends_at) values ($1, 'test-past', now() - interval '10 days', now() - interval '1 day')`, [sid]);
  for (let i = 0; i < 4; i++) {
    await db.query(`insert into public.leaderboard (user_id, season_id, username, stars, week_start) values ($1, $2, $3, $4, current_date)`, [players[i], sid, `Season_P${i}`, (i + 1) * 100000]);
  }
  const hall = (await db.rpc(null, 'get_hall_of_fame')).rows.filter((r) => r.season_id === sid);
  assert.deepEqual(hall.map((r) => r.username), ['Season_P3', 'Season_P2', 'Season_P1']);
  const results = (await db.query('select user_id, rank, stardust from public.season_results where season_id = $1 order by rank', [sid])).rows;
  assert.equal(results.length, 4);
  assert.ok(results[0].stardust > results[3].stardust);
  await db.rpc(null, 'get_hall_of_fame');
  assert.equal((await db.query('select count(*)::int as n from public.hall_of_fame where season_id = $1', [sid])).rows[0].n, 3);
  const podium = (await db.rpc(players[3], 'season_podium', { p_season: sid })).rows[0].season_podium;
  assert.equal(podium.me.rank, 1);
});

test('seasons continue automatically', async () => {
  const rows = (await db.rpc(null, 'get_seasons')).rows;
  const last = rows[rows.length - 1];
  assert.ok(new Date(last.ends_at) > new Date());
  const s2 = rows.find((r) => r.id === 2);
  if (s2) assert.equal(new Date(s2.ends_at).toISOString(), '2027-01-31T22:59:59.000Z');
});

// ---------------------------------------------------------------- deletion
test('deleting the account removes every trace', async () => {
  const a = await db.createUser('Delete_Me');
  const b = await db.createUser('Delete_Friend');
  const g = (await db.rpc(a, 'create_group', { p_name: 'Gone soon' })).rows[0].create_group;
  await db.rpc(b, 'join_group', { p_code: g.invite_code });
  await sync(a, save(100), { elves: 3 });
  await db.rpc(a, 'send_cocoa', { p_group: g.id, p_to: b });
  await db.rpc(null, 'admin_new_recovery_code', { p_user: a }, 'service_role');
  await db.rpc(a, 'delete_my_account');
  for (const [table, col] of [['public.profiles', 'id'], ['public.saves', 'user_id'], ['public.leaderboard', 'user_id'], ['public.factory_views', 'user_id'],
    ['public.group_members', 'user_id'], ['public.friend_actions', 'from_user'], ['private.recovery_codes', 'user_id'], ['private.progress', 'user_id'], ['auth.users', 'id']]) {
    const n = (await db.query(`select count(*)::int as n from ${table} where ${col} = $1`, [a])).rows[0].n;
    assert.equal(n, 0, table);
  }
  // the group lives on for the friend
  assert.equal((await db.rpc(b, 'my_groups')).rows.length, 1);
});
