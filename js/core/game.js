// Player actions and the time-keeping around step(). Pure functions on the
// save object: the UI calls these, tests call these, the simulation calls these.
import { CONFIG, GIFT_IDS, STATIONS, giftById } from '../config.js';
import { createState, freeElves, makeElves } from './state.js';
import { computeModifiers } from './modifiers.js';
import { step, stationRates } from './sim.js';
import { elfCost, machineCost } from './costs.js';
import { checkAchievements } from './achievements.js';
import { seasonAt, stardustFor } from './season.js';
import { resetEventClock } from './events.js';
import { tickResearch } from './research.js';
import { tickTickets } from './staff.js';

const ASSIGN_TARGETS = [...GIFT_IDS, 'pack', 'ship', 'lab'];

// ---------------- elves ----------------

export function hireElf(state) {
  const cost = elfCost(state.elves.hired);
  if (state.gb < cost) return 'too_expensive';
  state.gb -= cost;
  state.elves.hired += 1;
  state.elves.total += 1;
  return null;
}

/** "+" button: use a free elf, or hire one if none is free. */
export function assignPlus(state, target) {
  if (!ASSIGN_TARGETS.includes(target)) return 'unknown_target';
  if (GIFT_IDS.includes(target) && !state.workshops[target]) return 'locked';
  if (freeElves(state) <= 0) {
    const err = hireElf(state);
    if (err) return err;
  }
  state.elves.assign[target] += 1;
  return null;
}

/** "–" button: the elf becomes free and can be placed elsewhere. */
export function assignMinus(state, target) {
  if (!ASSIGN_TARGETS.includes(target)) return 'unknown_target';
  if (state.elves.assign[target] <= 0) return 'empty';
  state.elves.assign[target] -= 1;
  return null;
}

export function moveElf(state, from, to) {
  if (assignMinus(state, from)) return 'empty';
  const err = assignPlus(state, to);
  if (err) state.elves.assign[from] += 1;
  return err;
}

// ---------------- buildings ----------------

export function buyMachine(state, station) {
  if (!STATIONS.includes(station)) return 'unknown_station';
  const cost = machineCost(station, state.machines[station]);
  if (!Number.isFinite(cost)) return 'max_level';
  if (state.gb < cost) return 'too_expensive';
  state.gb -= cost;
  state.machines[station] += 1;
  return null;
}

export function unlockWorkshop(state, giftId) {
  const g = giftById[giftId];
  if (!g) return 'unknown';
  if (state.workshops[giftId]) return 'already';
  const idx = GIFT_IDS.indexOf(giftId);
  if (idx > 0 && !state.workshops[GIFT_IDS[idx - 1]]) return 'locked';
  if (state.gb < g.unlock) return 'too_expensive';
  state.gb -= g.unlock;
  state.workshops[giftId] = true;
  return null;
}

/** Tapping a station: the player lends a hand. */
export function helpStation(state, station, giftId = 'teddy') {
  const w = CONFIG.economy.handHelpWork;
  state.lifetime.taps += 1;
  if (station === 'make') {
    if (!state.workshops[giftId]) return 'locked';
    state.progress.make[giftId] += w * 1.5;
  } else if (station === 'pack') state.progress.pack += w;
  else if (station === 'ship') {
    if (state.sleigh.cooldown > 0) state.sleigh.cooldown = Math.max(0, state.sleigh.cooldown - 0.5);
    else state.progress.ship += w * 1.5;
  } else return 'unknown_station';
  return null;
}

export function handHelpAvailable(state) {
  return state.elves.total < CONFIG.economy.handHelpUntilElves;
}

// ---------------- auto distributor (research) ----------------

/**
 * Moves one elf from the station with the most spare capacity to the bottleneck.
 * Returns {from, to} or null when the line is already balanced.
 */
export function autoDistribute(state, mods) {
  const a = state.elves.assign;
  const r = stationRates(state, mods);
  const unlocked = GIFT_IDS.filter((id) => state.workshops[id]);
  const top = unlocked[unlocked.length - 1];
  const rate = { make: r.make, pack: r.pack, ship: r.ship };
  const order = Object.entries(rate).sort((x, y) => x[1] - y[1]);
  const [low, lowRate] = order[0];
  const [high, highRate] = order[2];
  if (highRate < lowRate * 1.3) return null;
  const count = (st) => (st === 'make' ? makeElves(state) : a[st]);
  if (count(high) <= 1) return null;
  const from = high === 'make' ? unlocked.filter((id) => a[id] > 0).sort((x, y) => a[y] - a[x])[0] : high;
  const to = low === 'make' ? top : low;
  if (!from || moveElf(state, from, to)) return null;
  return { from, to };
}

// ---------------- stars per second ----------------

export function recordSample(state, now) {
  const w = state.sps.window;
  w.push({ t: now, stars: state.stars, gifts: state.lifetime.gifts });
  while (w.length > 31 || (w.length > 1 && now - w[0].t > 5 * 60 * 1000)) w.shift();
  const sps = currentSps(state);
  // only count "fastest factory" after at least one minute of data
  if (w.length > 1 && now - w[0].t >= 60000) state.sps.best = Math.max(state.sps.best, sps);
}

export function currentSps(state) {
  const w = state.sps.window;
  if (w.length < 2) return 0;
  const dt = (w[w.length - 1].t - w[0].t) / 1000;
  return dt > 0 ? (w[w.length - 1].stars - w[0].stars) / dt : 0;
}

// ---------------- seasons ----------------

/** Reset the factory for a new season, keeping stardust, wardrobe, star elves' looks and settings. */
export function startNewSeason(state, now, stardustGain) {
  const next = createState(now, state.seed, (state.stardust || 0) + stardustGain);
  next.wardrobe = state.wardrobe;
  next.achievements = state.achievements;
  next.tutorial = { step: 99, done: true };
  next.advent = state.advent; // advent doors belong to the calendar, not the season
  next.lastSeason = { id: state.seasonId, stars: Math.floor(state.stars), stardust: stardustGain };
  return next;
}

// ---------------- time keeping ----------------

/**
 * Bring the save up to `now`. Long gaps are simulated as offline time
 * (capped at 8 h, reduced efficiency, no events, no new letters).
 * Returns { state, summary, seasonEnded }.
 */
export function catchUp(state, now, { stardustGain } = {}) {
  let summary = null;
  let seasonEnded = null;
  const season = seasonAt(state.lastTick);
  const gap = (now - state.lastTick) / 1000;
  if (gap > 5) {
    const until = Math.min(now, season.id === state.seasonId ? season.endMs : now);
    summary = simulateOffline(state, state.lastTick, until);
    state.lastTick = now;
    resetEventClock(state, now);
  }
  const current = seasonAt(now);
  if (current.id !== state.seasonId) {
    const gain = stardustGain ?? stardustFor(state.stars);
    seasonEnded = { seasonId: state.seasonId, stars: Math.floor(state.stars), stardust: gain };
    state = startNewSeason(state, now, gain);
  }
  return { state, summary, seasonEnded };
}

export function simulateOffline(state, from, to) {
  const cap = CONFIG.offline.maxSeconds;
  const real = Math.max(0, (to - from) / 1000);
  const seconds = Math.min(real, cap);
  const dt = CONFIG.offline.step;
  const before = { stars: state.stars, gb: state.gb, gifts: state.lifetime.gifts, sleighs: state.lifetime.sleighs, research: state.research.done.length };
  let t = from;
  let mods = null;
  let n = 0;
  const steps = Math.floor(seconds / dt);
  for (let i = 0; i < steps; i++) {
    t += dt * 1000;
    if (n++ % 15 === 0) mods = computeModifiers(state, t, { offline: true });
    step(state, dt, t, { offline: true, active: false, mods });
  }
  // research and tickets keep running for the whole absence, even beyond the production cap
  const rest = real - steps * dt;
  if (rest > 0) {
    const m = computeModifiers(state, to, { offline: true });
    tickResearch(state, rest, m, null);
    tickTickets(state, to, m);
  }
  state.lastTick = to;
  return {
    seconds: real,
    produced: seconds,
    capped: real > cap,
    stars: state.stars - before.stars,
    gb: state.gb - before.gb,
    gifts: state.lifetime.gifts - before.gifts,
    sleighs: state.lifetime.sleighs - before.sleighs,
    research: state.research.done.slice(before.research),
  };
}

/** One live tick (called ~10x per second while the page is visible). */
export function tick(state, dt, now) {
  const out = step(state, dt, now, { active: true });
  // once per second: achievements, samples, auto distributor
  const sec = Math.floor(now / 1000);
  if (sec !== state._lastSecond) {
    state._lastSecond = sec;
    out.achievements = checkAchievements(state, now);
    if (sec % 10 === 0) recordSample(state, now);
    if (state.autoDistribute && out.mods.autoDistributor && sec % 15 === 0) out.autoMoved = autoDistribute(state, out.mods);
  }
  return out;
}

export function incomePerMinute(state) {
  return Math.max(0, currentSps(state)) * CONFIG.economy.gingerbreadPerStar * 60;
}

export function freeElfCount(state) {
  return freeElves(state);
}
