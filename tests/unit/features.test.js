import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../js/config.js';
import { computeModifiers } from '../../js/core/modifiers.js';
import { makeApplicants, startInterview, hireApplicant, placeStarElf, renameStarElf, tickTickets } from '../../js/core/staff.js';
import { startResearch, tickResearch } from '../../js/core/research.js';
import { createLetter, applyDelivery, letterReward } from '../../js/core/letters.js';
import { openDoor, doorStatus } from '../../js/core/advent.js';
import { equip } from '../../js/core/wardrobe.js';
import { simulateOffline, catchUp, autoDistribute } from '../../js/core/game.js';
import { step } from '../../js/core/sim.js';
import { berlinToUtc } from '../../js/core/season.js';
import { migrate } from '../../js/core/state.js';
import { blankState, T0 } from './helpers.js';

function star(trait, rarity, station) {
  return { id: `${trait}-${station}`, name: 'Test', trait, rarity, outfit: {}, station };
}

test('trait bonuses: Bastler/Pack-Profi/Rentierflüsterer +25 % at their station', () => {
  const base = computeModifiers(blankState(), T0);
  for (const [trait, st] of [['tinkerer', 'make'], ['packpro', 'pack'], ['whisperer', 'ship']]) {
    const s = blankState();
    s.starElves.push(star(trait, 'common', st));
    const m = computeModifiers(s, T0);
    // rarity +10 % plus trait +25 %
    assert.ok(Math.abs(m[st] / base[st] - 1.35) < 1e-9, `${trait}`);
  }
});

test('a star elf on the bench has no effect', () => {
  const s = blankState();
  s.starElves.push(star('tinkerer', 'legendary', null));
  assert.equal(computeModifiers(s, T0).make, computeModifiers(blankState(), T0).make);
});

test('Teamplayer +5 %, rarity boosts, Tüftler +30 % research', () => {
  const s = blankState();
  s.starElves.push(star('teamplayer', 'legendary', 'pack'));
  const base = computeModifiers(blankState(), T0);
  assert.ok(Math.abs(computeModifiers(s, T0).pack / base.pack - (1 + 0.35 + 0.05)) < 1e-9);
  const lab = blankState();
  lab.starElves.push(star('inventor', 'common', 'lab'));
  assert.ok(Math.abs(computeModifiers(lab, T0).lab - 1.4) < 1e-9);
});

test('Nachteule +20 % production while offline only', () => {
  const s = blankState();
  s.starElves.push(star('nightowl', 'common', 'make'));
  const on = computeModifiers(s, T0);
  const off = computeModifiers(s, T0, { offline: true });
  assert.ok(Math.abs(off.make / on.make - CONFIG.offline.efficiency * 1.2) < 1e-9);
});

test('Glückspilz makes golden letters more likely', () => {
  const s = blankState();
  s.starElves.push(star('lucky', 'common', 'ship'));
  assert.ok(computeModifiers(s, T0).goldenChance > computeModifiers(blankState(), T0).goldenChance);
});

test('star elf slots are limited per station', () => {
  const s = blankState();
  const mods = computeModifiers(s, T0);
  for (let i = 0; i < 4; i++) s.starElves.push(star('lucky', 'common', null) && { ...star('lucky', 'common', null), id: `e${i}` });
  for (let i = 0; i < 3; i++) assert.equal(placeStarElf(s, `e${i}`, 'make', mods), null);
  assert.equal(placeStarElf(s, 'e3', 'make', mods), 'slots_full');
});

test('interviews: three applicants, deterministic, pick one, costs a ticket', () => {
  const s = blankState();
  const a = makeApplicants(s);
  assert.equal(a.length, 3);
  assert.deepEqual(makeApplicants(s), a);
  assert.equal(startInterview(s), null);
  assert.equal(s.tickets, 0);
  assert.deepEqual(s.applicants, a);
  assert.equal(hireApplicant(s, 1), null);
  assert.equal(s.starElves[0].name, a[1].name);
  assert.equal(startInterview(s), 'no_ticket');
  tickTickets(s, s.ticketClock + CONFIG.starElves.ticketEverySeconds * 1000, computeModifiers(s, T0));
  assert.equal(s.tickets, 1);
});

test('renaming star elves uses the blocklist', () => {
  const s = blankState();
  s.starElves.push(star('lucky', 'common', null));
  const id = s.starElves[0].id;
  assert.equal(renameStarElf(s, id, 'Krümel Zimtstern'), null);
  assert.equal(renameStarElf(s, id, 'Sh1t Head'), 'err_username_blocked');
  assert.equal(renameStarElf(s, id, '<script>'), 'err_elfname_format');
});

test('research costs gingerbread, runs in real time and lab elves speed it up', () => {
  const s = blankState();
  s.gb = 1e6;
  const mods = computeModifiers(s, T0);
  assert.equal(startResearch(s, 'turbo_belt', mods), null);
  assert.equal(startResearch(s, 'sticky_tape', mods), 'lab_busy');
  const time = CONFIG.research[0].time;
  s.elves.assign.lab = 10;
  tickResearch(s, time / 1.5 + 1, mods);
  assert.deepEqual(s.research.done, ['turbo_belt']);
  assert.ok(computeModifiers(s, T0).make > mods.make);
});

test('letters: matching deliveries count automatically and pay a bonus', () => {
  const s = blankState();
  const mods = computeModifiers(s, T0);
  const letter = createLetter(s, T0, mods);
  letter.kind = 'normal';
  letter.wants = [{ gift: 'teddy', qty: 3, got: 0 }];
  s.letters.open = [letter];
  const reward = letterReward(letter, mods);
  applyDelivery(s, 'teddy', 2, T0, mods, {});
  assert.equal(s.letters.open.length, 1);
  const gb = s.gb;
  applyDelivery(s, 'teddy', 5, T0, mods, {});
  assert.equal(s.letters.open.length, 0);
  assert.equal(s.gb - gb, reward.gb);
  assert.equal(s.lifetime.letters, 1);
  // deadline 5-20 min
  for (let i = 0; i < 50; i++) {
    const l = createLetter(s, T0, mods);
    const mins = (l.deadline - T0) / 60000;
    if (l.kind === 'rush') assert.ok(mins <= 5);
    else assert.ok(mins >= 5 && mins <= 20);
  }
});

test('missed letters disappear without penalty; max 3 open', () => {
  const s = blankState();
  s.letters.nextAt = T0;
  let now = T0;
  for (let i = 0; i < 20 * 60; i++) { now += 1000; step(s, 1, now, { active: true }); assert.ok(s.letters.open.length <= 3); }
  const gb = s.gb;
  now += 30 * 60 * 1000;
  step(s, 0.001, now, { active: false });
  assert.equal(s.letters.open.length, 0);
  assert.ok(s.gb >= gb);
});

test('offline progress is capped at 8 hours and reports a summary', () => {
  const a = blankState();
  a.elves.assign.teddy = 2; a.elves.assign.pack = 1; a.elves.assign.ship = 1;
  const b = structuredClone(a);
  const s8 = simulateOffline(a, T0, T0 + 8 * 3600 * 1000);
  const s20 = simulateOffline(b, T0, T0 + 20 * 3600 * 1000);
  assert.ok(s8.stars > 0);
  assert.equal(s20.capped, true);
  assert.ok(Math.abs(s20.stars - s8.stars) <= s8.stars * 0.01 + 20);
  assert.equal(b.lastTick, T0 + 20 * 3600 * 1000);
});

test('research keeps running offline beyond the production cap', () => {
  const s = blankState();
  s.gb = 1e9;
  startResearch(s, 'turbo_belt', computeModifiers(s, T0));
  s.research.active[0].progress = 0;
  s.research.active[0].id = 'turbo_belt';
  simulateOffline(s, T0, T0 + 24 * 3600 * 1000);
  assert.ok(s.research.done.includes('turbo_belt'));
});

test('catchUp starts a new season with stardust and keeps the wardrobe', () => {
  const s = blankState(berlinToUtc(2026, 12, 24, 12));
  s.stars = 5e6;
  s.wardrobe.owned.push('hat_beanie');
  const { state, seasonEnded } = catchUp(s, berlinToUtc(2026, 12, 25, 10));
  assert.equal(seasonEnded.seasonId, 1);
  assert.equal(state.seasonId, 2);
  assert.equal(state.stars, 0);
  assert.ok(state.stardust > 0);
  assert.ok(state.wardrobe.owned.includes('hat_beanie'));
});

test('advent: today opens, missed doors can be opened once, future stays locked', () => {
  const s = blankState();
  const now = berlinToUtc(2026, 12, 10, 12);
  assert.equal(doorStatus(s, 11, now), 'locked');
  assert.equal(doorStatus(s, 3, now), 'missed');
  assert.ok(openDoor(s, 3, now, 100).reward);
  assert.equal(openDoor(s, 3, now, 100).error, 'already_open');
  assert.ok(s.wardrobe.owned.includes('hat_beanie'));
  assert.equal(openDoor(s, 11, now, 100).error, 'locked');
});

test('wardrobe: only owned items can be equipped', () => {
  const s = blankState();
  s.starElves.push(star('lucky', 'common', null));
  const id = s.starElves[0].id;
  assert.equal(equip(s, id, 'hat_crown'), 'not_owned');
  s.wardrobe.owned.push('hat_crown');
  assert.equal(equip(s, id, 'hat_crown'), null);
  assert.equal(s.starElves[0].outfit.hat, 'hat_crown');
});

test('auto distributor moves an elf towards the bottleneck', () => {
  const s = blankState();
  s.elves.total = 12;
  s.elves.assign.teddy = 10; s.elves.assign.pack = 1; s.elves.assign.ship = 1;
  const moved = autoDistribute(s, computeModifiers(s, T0));
  assert.ok(moved);
  assert.equal(moved.from, 'teddy');
});

test('old saves are migrated', () => {
  const s = migrate({ gb: 5, stars: 7, elves: { total: 4, hired: 1, assign: { teddy: 4 } } }, T0);
  assert.equal(s.gb, 5);
  assert.equal(s.elves.assign.pack, 0);
  assert.ok(Array.isArray(s.research.done));
});
