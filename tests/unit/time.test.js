import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../js/config.js';
import { berlinToUtc, berlinParts, weekStart, seasonAt, isFinalSprint, nextSeason, adventToday, berlinDay, stardustFor } from '../../js/core/season.js';
import { trendAt, trendMultiplier, trendGiftForCycle } from '../../js/core/trends.js';
import { computeModifiers } from '../../js/core/modifiers.js';
import { blankState } from './helpers.js';

test('Berlin wall clock handles winter and summer time', () => {
  assert.equal(new Date(berlinToUtc(2026, 12, 24, 18)).toISOString(), '2026-12-24T17:00:00.000Z');
  assert.equal(new Date(berlinToUtc(2026, 7, 1, 12)).toISOString(), '2026-07-01T10:00:00.000Z');
  assert.equal(berlinParts(Date.parse('2026-12-24T23:30:00Z')).day, 25);
  assert.equal(berlinDay(Date.parse('2026-12-24T23:30:00Z')), '2026-12-25');
});

test('weekly leaderboard resets Monday 00:00 Europe/Berlin', () => {
  const monday = berlinToUtc(2026, 12, 21, 0, 0, 0);
  assert.equal(weekStart(monday), monday);
  assert.equal(weekStart(monday - 1), berlinToUtc(2026, 12, 14, 0, 0, 0));
  assert.equal(weekStart(berlinToUtc(2026, 12, 27, 23, 59, 59)), monday);
  // across the DST switch in March
  assert.equal(weekStart(berlinToUtc(2027, 3, 31, 10)), berlinToUtc(2027, 3, 29, 0));
});

test('season 1 ends on Christmas Eve 18:00 and season 2 runs until 31.01.', () => {
  const s1 = seasonAt(berlinToUtc(2026, 12, 20, 10));
  assert.equal(s1.id, 1);
  assert.equal(s1.endMs, berlinToUtc(2026, 12, 24, 18));
  const s2 = seasonAt(berlinToUtc(2026, 12, 24, 18));
  assert.equal(s2.id, 2);
  assert.equal(s2.startMs, s1.endMs);
  assert.equal(s2.endMs, berlinToUtc(2027, 1, 31, 23, 59, 59));
  const s3 = nextSeason(s2);
  assert.equal(s3.endMs - s3.startMs, CONFIG.season.defaultLengthDays * 86400000);
  assert.equal(seasonAt(s3.startMs + 1000).id, 3);
});

test('final sprint: 24.12. 17:00-18:00 production is doubled', () => {
  const s1 = seasonAt(berlinToUtc(2026, 12, 20));
  assert.equal(isFinalSprint(s1, berlinToUtc(2026, 12, 24, 16, 59, 59)), false);
  assert.equal(isFinalSprint(s1, berlinToUtc(2026, 12, 24, 17, 0, 0)), true);
  assert.equal(isFinalSprint(s1, berlinToUtc(2026, 12, 24, 18, 0, 0)), false);
  const st = blankState();
  const before = computeModifiers(st, berlinToUtc(2026, 12, 24, 16, 0)).make;
  const during = computeModifiers(st, berlinToUtc(2026, 12, 24, 17, 30)).make;
  assert.equal(during / before, 2);
});

test('trends are the same for everybody, announced 10 minutes ahead, and double the value', () => {
  const T = CONFIG.trends;
  const cycleStart = Math.ceil(Date.parse('2026-12-20T00:00:00Z') / 1000 / T.cycleSeconds) * T.cycleSeconds * 1000;
  const warn = cycleStart + (T.activeFrom - T.warningSeconds) * 1000;
  assert.equal(trendAt(warn - 1000).phase, 'none');
  assert.equal(trendAt(warn).phase, 'warning');
  const active = trendAt(cycleStart + T.activeFrom * 1000);
  assert.equal(active.phase, 'active');
  assert.equal(trendAt(warn).gift, active.gift);
  assert.equal(trendMultiplier(active.gift, cycleStart + T.activeFrom * 1000 + 5000), 2);
  assert.equal(trendAt(cycleStart + (T.activeFrom + T.activeFor) * 1000).phase, 'none');
  for (let c = 1000; c < 1100; c++) assert.notEqual(trendGiftForCycle(c), trendGiftForCycle(c - 1));
});

test('advent doors only exist 1.-24. December (Berlin)', () => {
  assert.equal(adventToday(berlinToUtc(2026, 12, 1, 0, 0, 1)), 1);
  assert.equal(adventToday(berlinToUtc(2026, 12, 24, 23)), 24);
  assert.equal(adventToday(berlinToUtc(2026, 12, 25, 0, 0, 1)), 0);
  assert.equal(adventToday(berlinToUtc(2026, 11, 30, 23)), 0);
});

test('stardust grows with the result and rewards the podium', () => {
  assert.equal(stardustFor(0), 0);
  assert.ok(stardustFor(1e7) > stardustFor(1e6));
  assert.equal(stardustFor(1e6, 1, 50) - stardustFor(1e6), 10);
});
