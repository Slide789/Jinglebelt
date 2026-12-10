// Keeps the duplicated pieces in sync: game constants in JS and SQL,
// the blocklist, and the translations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CONFIG } from '../../js/config.js';
import { BLOCKED_WORDS } from '../../js/core/blocklist.js';
import { normaliseForBlocklist } from '../../js/core/names.js';
import en from '../../js/i18n/en.js';
import de from '../../js/i18n/de.js';

const ROOT = new URL('../../', import.meta.url).pathname;
const sql = readdirSync(`${ROOT}supabase/migrations`).sort().map((f) => readFileSync(`${ROOT}supabase/migrations/${f}`, 'utf8')).join('\n');

function constant(key) {
  const m = sql.match(new RegExp(`\\('${key}',\\s*([0-9.]+)\\)`));
  assert.ok(m, `constant ${key} missing in SQL`);
  return Number(m[1]);
}

test('SQL game constants match js/config.js', () => {
  const E = CONFIG.economy;
  const S = CONFIG.stations;
  assert.equal(constant('cost_growth'), E.costGrowth);
  assert.equal(constant('elf_base_cost'), E.elfBaseCost);
  assert.equal(constant('gingerbread_per_star'), E.gingerbreadPerStar);
  assert.equal(constant('elf_speed'), E.elfSpeed);
  assert.equal(constant('machine_step'), S.machineStep);
  assert.equal(constant('machine_cost_growth'), S.machineCostGrowth);
  assert.equal(constant('machine_base_make'), S.machineBaseCost.make);
  assert.equal(constant('machine_base_pack'), S.machineBaseCost.pack);
  assert.equal(constant('machine_base_ship'), S.machineBaseCost.ship);
  assert.equal(constant('machine_max_level'), S.machineMaxLevel);
  assert.equal(constant('rarity_boost_max'), Math.max(...Object.values(CONFIG.starElves.rarityBoost)));
  assert.equal(constant('stardust_bonus'), CONFIG.season.stardustBonus);
  assert.equal(constant('cocoa_boost'), CONFIG.friends.cocoaBoost);
  assert.equal(constant('final_sprint_multiplier'), CONFIG.season.finalSprintMultiplier);
  assert.equal(constant('final_sprint_seconds'), CONFIG.season.finalSprintSeconds);
  assert.equal(constant('trend_multiplier'), CONFIG.trends.multiplier);
  assert.equal(constant('advent_boost'), CONFIG.advent.boostMultiplier);
  assert.equal(constant('min_report_seconds'), CONFIG.sync.minReportSeconds);
  assert.equal(constant('group_goal_per_member'), CONFIG.groups.goalPerMember);
  assert.equal(constant('max_hits_per_day'), CONFIG.friends.maxHitsPerDay);
  assert.equal(constant('cocoa_seconds'), CONFIG.friends.cocoaSeconds);
  assert.equal(constant('snowball_seconds'), CONFIG.friends.snowballSeconds);
  assert.equal(constant('max_groups'), CONFIG.groups.maxGroups);
  assert.equal(constant('max_members'), CONFIG.groups.maxMembers);
  // upper bounds used by the plausibility check must cover the real bonuses
  const traitMax = Math.max(...Object.values(CONFIG.traits).map((t) => t.bonus ?? 0));
  assert.ok(constant('trait_bonus_max') >= traitMax);
  const stationResearch = Math.max(...['make', 'pack', 'ship'].map((k) => CONFIG.research.reduce((s, r) => s + (r.fx[k] ?? 0), 0)));
  assert.ok(constant('research_station_max') >= stationResearch);
  assert.ok(constant('research_all_max') >= CONFIG.research.reduce((s, r) => s + (r.fx.all ?? 0), 0));
  assert.ok(constant('star_slots_max') >= CONFIG.starElves.slotsPerStation + CONFIG.research.reduce((s, r) => s + (r.fx.starSlots ?? 0), 0));
  assert.ok(constant('event_max') >= Math.max(...CONFIG.events.list.map((e) => e.fx.all ?? 1)));
});

test('SQL gifts and research costs match js/config.js', () => {
  for (const g of CONFIG.gifts) {
    const m = sql.match(new RegExp(`\\('${g.id}', ([0-9.]+), ([0-9.]+), ([0-9]+), ([0-9.]+), ([0-9]+), [0-9]+\\)`));
    assert.ok(m, `gift ${g.id}`);
    assert.deepEqual(m.slice(1, 6).map(Number), [g.make, g.pack, g.size, g.value, g.unlock], g.id);
  }
  for (const r of CONFIG.research) {
    const m = sql.match(new RegExp(`\\('${r.id}', ([0-9]+)\\)`));
    assert.ok(m, `research ${r.id}`);
    assert.equal(Number(m[1]), r.cost, r.id);
  }
});

test('the SQL blocklist equals the JS blocklist', () => {
  const block = sql.slice(sql.indexOf('insert into private.blocked_words'), sql.indexOf(';', sql.indexOf('insert into private.blocked_words')));
  const words = [...block.matchAll(/\('([a-z]+)'\)/g)].map((m) => m[1]);
  assert.deepEqual([...words].sort(), [...BLOCKED_WORDS].sort());
  for (const w of BLOCKED_WORDS) assert.equal(normaliseForBlocklist(w), w, `${w} must already be normalised`);
});

test('every English text has a German translation and vice versa', () => {
  assert.deepEqual(Object.keys(de).filter((k) => !(k in en)), []);
  assert.deepEqual(Object.keys(en).filter((k) => !(k in de)), []);
});

test('all text keys used in the code exist', () => {
  const files = ['app', 'factory', 'lab', 'letters', 'friends', 'more', 'tutorial', 'modal'].map((f) => readFileSync(`${ROOT}js/ui/${f}.js`, 'utf8')).join('\n');
  const used = [...files.matchAll(/\bt\('([a-z0-9_]+)'/g)].map((m) => m[1]).filter((k) => !k.endsWith('_'));
  const missing = [...new Set(used)].filter((k) => !(k in en));
  assert.deepEqual(missing, []);
  // dynamic keys
  const dyn = [
    ...CONFIG.gifts.map((g) => `gift_${g.id}`), ...CONFIG.research.flatMap((r) => [`r_${r.id}`, `r_${r.id}_desc`]),
    ...CONFIG.events.list.flatMap((e) => [`ev_${e.id}`, `ev_${e.id}_desc`]), ...Object.keys(CONFIG.traits).flatMap((t) => [`trait_${t}`, `trait_${t}_desc`]),
  ];
  assert.deepEqual(dyn.filter((k) => !(k in en)), []);
});
