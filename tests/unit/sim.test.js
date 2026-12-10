import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, giftById } from '../../js/config.js';
import { step, bufferUsed, stationRates } from '../../js/core/sim.js';
import { computeModifiers } from '../../js/core/modifiers.js';
import { blankState, T0 } from './helpers.js';

function run(s, seconds, dt = 0.1, start = T0) {
  let now = start;
  const outs = [];
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    now += dt * 1000;
    outs.push(step(s, dt, now, { active: false }));
  }
  return { now, outs };
}

test('one elf makes teddies at elfSpeed / make work', () => {
  const s = blankState();
  s.elves.assign.teddy = 1;
  run(s, 10);
  // 10 s * 1 work/s / 2 work per teddy = 5 teddies, all waiting in the buffer
  assert.equal(s.bufMade.length, 5);
});

test('a full buffer stops the station before it and shows a jam', () => {
  const s = blankState();
  s.elves.assign.teddy = 5;
  run(s, 30);
  const cap = computeModifiers(s, T0).bufferMade;
  assert.equal(bufferUsed(s.bufMade), cap);
  assert.equal(s.jam.make, true);
});

test('bigger gifts take more buffer space and longer packing', () => {
  const s = blankState();
  s.workshops.suitcase = true;
  s.elves.assign.suitcase = 25;
  run(s, 1, 1);
  assert.equal(s.bufMade.length, 1);
  assert.equal(bufferUsed(s.bufMade), giftById.suitcase.size);
  // packing one suitcase needs 20 work units, a teddy only 0.6
  assert.ok(giftById.suitcase.pack / giftById.suitcase.make > giftById.teddy.pack / giftById.teddy.make);
  s.elves.assign.suitcase = 0;
  s.elves.assign.pack = 1;
  run(s, 19, 1);
  assert.equal(s.bufPacked.length, 0);
  run(s, 1, 1);
  assert.equal(s.bufPacked.length, 1);
});

test('a sleigh departs when full and pays stars and gingerbread by value', () => {
  const s = blankState();
  const cap = computeModifiers(s, T0).sleighCapacity;
  s.bufPacked = Array(cap).fill('teddy');
  s.elves.assign.ship = 100;
  const { outs } = run(s, 1, 1);
  const deps = outs.flatMap((o) => o.departures);
  assert.equal(deps.length, 1);
  assert.equal(deps[0].gifts, cap);
  assert.equal(s.stars, cap * giftById.teddy.value);
  assert.equal(s.gb, CONFIG.economy.startGingerbread + cap * giftById.teddy.value * CONFIG.economy.gingerbreadPerStar);
});

test('a sleigh departs after the max wait even if not full', () => {
  const s = blankState();
  s.bufPacked = ['teddy'];
  s.elves.assign.ship = 1;
  const { outs } = run(s, CONFIG.stations.sleighMaxWait + 2, 0.5);
  assert.equal(outs.flatMap((o) => o.departures).length, 1);
});

test('the slowest station limits the throughput', () => {
  const s = blankState();
  s.elves.assign.teddy = 10;
  s.elves.assign.pack = 1;
  s.elves.assign.ship = 10;
  run(s, 600, 0.5);
  const rates = stationRates(s, computeModifiers(s, T0));
  const gps = s.lifetime.gifts / 600;
  assert.ok(gps <= rates.pack * 1.02, `delivered ${gps}/s, pack capacity ${rates.pack}/s`);
  assert.ok(gps > rates.pack * 0.8);
  assert.equal(s.jam.make, true);
});
