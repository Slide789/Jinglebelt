import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../js/config.js';
import { elfCost, growthCost, growthSum, machineCost, machineMultiplier, investedGingerbread } from '../../js/core/costs.js';
import { hireElf, buyMachine, unlockWorkshop, assignPlus } from '../../js/core/game.js';
import { blankState } from './helpers.js';

test('every further purchase costs about 15 % more', () => {
  for (let n = 0; n < 50; n++) {
    const ratio = growthCost(1e6, n + 1) / growthCost(1e6, n);
    assert.ok(Math.abs(ratio - 1.15) < 1e-4, `ratio ${ratio}`);
  }
  assert.equal(elfCost(0), CONFIG.economy.elfBaseCost);
});

test('growthSum equals the sum of single purchases', () => {
  let sum = 0;
  for (let n = 0; n < 20; n++) sum += 10 * Math.pow(1.15, n);
  assert.ok(Math.abs(growthSum(10, 20) - sum) < 1e-6);
});

test('machines go from level 1 to 10 and act as multiplier', () => {
  assert.equal(machineMultiplier(1), 1);
  assert.ok(machineMultiplier(10) > machineMultiplier(9));
  assert.equal(machineCost('make', 10), Infinity);
  const s = blankState();
  s.gb = 1e12;
  for (let i = 0; i < 9; i++) assert.equal(buyMachine(s, 'pack'), null);
  assert.equal(s.machines.pack, 10);
  assert.equal(buyMachine(s, 'pack'), 'max_level');
});

test('purchases fail without enough gingerbread and spend exactly the price', () => {
  const s = blankState();
  s.gb = elfCost(0) - 1;
  assert.equal(hireElf(s), 'too_expensive');
  s.gb = elfCost(0);
  assert.equal(hireElf(s), null);
  assert.equal(s.gb, 0);
  assert.equal(s.elves.total, CONFIG.economy.startElves + 1);
});

test('workshops unlock in order', () => {
  const s = blankState();
  s.gb = 1e12;
  assert.equal(unlockWorkshop(s, 'headphones'), 'locked');
  assert.equal(unlockWorkshop(s, 'football'), null);
  assert.equal(unlockWorkshop(s, 'headphones'), null);
  assert.equal(assignPlus(s, 'sneaker'), 'locked');
});

test('plus button hires when no elf is free', () => {
  const s = blankState();
  s.gb = 1000;
  const total = s.elves.total;
  for (let i = 0; i < total; i++) assignPlus(s, 'teddy');
  assert.equal(s.elves.total, total);
  assignPlus(s, 'pack');
  assert.equal(s.elves.total, total + 1);
  assert.equal(s.elves.assign.pack, 1);
});

test('invested gingerbread adds up all purchases', () => {
  const s = blankState();
  s.gb = 1e9;
  const before = s.gb;
  hireElf(s); hireElf(s); buyMachine(s, 'make'); unlockWorkshop(s, 'football');
  assert.ok(Math.abs(investedGingerbread(s) - (before - s.gb)) < 4); // single prices are rounded up
});
