#!/usr/bin/env node
// Balancing simulation: plays the first season (18.12. - 24.12. 18:00) with
// three player types and prints when they reach the milestones.
//   node tools/simulate.js            summary table
//   node tools/simulate.js --json     machine-readable output (used by tests)
import { CONFIG, GIFT_IDS, STATIONS, giftById } from '../js/config.js';
import { createState } from '../js/core/state.js';
import { computeModifiers } from '../js/core/modifiers.js';
import { stationRates } from '../js/core/sim.js';
import { tick, simulateOffline, assignPlus, buyMachine, unlockWorkshop, autoDistribute, moveElf } from '../js/core/game.js';
import { elfCost, machineCost } from '../js/core/costs.js';
import { startResearch, researchStatus } from '../js/core/research.js';
import { startInterview, hireApplicant, placeStarElf } from '../js/core/staff.js';
import { openDoor } from '../js/core/advent.js';
import { berlinToUtc } from '../js/core/season.js';

export const PLAYERS = {
  light: { label: 'Light (2 x 10 min per day)', sessions: [[12, 10], [20, 10]] },
  medium: { label: 'Medium (4 x 20 min per day)', sessions: [[8, 20], [13, 20], [18, 20], [22, 20]] },
  heavy: { label: 'Heavy (7 x 30 min per day)', sessions: [[7, 30], [10, 30], [13, 30], [16, 30], [19, 30], [21, 30], [23, 30]] },
};

const SEASON_START = berlinToUtc(2026, 12, 18, 0, 0, 0);
const SEASON_END = berlinToUtc(2026, 12, 24, 18, 0, 0);

/** A reasonable, greedy player: keeps the line balanced and spends gingerbread. */
function decide(state, now, mods) {
  // 1. next workshop
  const next = GIFT_IDS.find((id) => !state.workshops[id]);
  if (next && state.gb >= giftById[next].unlock) {
    unlockWorkshop(state, next);
    // retrain a third of the makers for the new, more valuable gift
    const prev = GIFT_IDS.filter((id) => state.workshops[id] && id !== next);
    for (const id of prev) {
      const move = Math.floor(state.elves.assign[id] / 2);
      for (let i = 0; i < move; i++) moveElf(state, id, next);
    }
  }
  // 2. research: cheapest available
  if (state.research.active.length < mods.labSlots) {
    const avail = CONFIG.research.filter((r) => researchStatus(state, r.id) === 'available').sort((a, b) => a.cost - b.cost);
    if (avail[0] && state.gb >= avail[0].cost && avail[0].cost < state.gb * 0.8 + 1) startResearch(state, avail[0].id, mods);
  }
  // 3. interviews
  if (state.tickets > 0 && !state.applicants) startInterview(state);
  if (state.applicants) {
    const order = { legendary: 3, rare: 2, common: 1 };
    const best = state.applicants.map((a, i) => [a, i]).sort((x, y) => order[y[0].rarity] - order[x[0].rarity])[0][1];
    if (state.starElves.length >= 4 * mods.starSlots) { state.applicants = null; return; }
    hireApplicant(state, best);
    const elf = state.starElves[state.starElves.length - 1];
    for (const st of ['make', 'pack', 'ship', 'lab']) if (!placeStarElf(state, elf.id, st, mods)) break;
  }
  if (mods.autoDistributor) state.autoDistribute = true;
  // 4. machines when they are cheap compared to elves
  for (const st of STATIONS) {
    const c = machineCost(st, state.machines[st]);
    if (c <= elfCost(state.elves.hired) * 8 && state.gb >= c) buyMachine(state, st);
  }
  // 5. elves to the bottleneck (a sensible player saves up for the next workshop / research)
  const goal = Math.min(next ? giftById[next].unlock : Infinity,
    ...CONFIG.research.filter((r) => researchStatus(state, r.id) === 'available').map((r) => r.cost));
  const reserve = goal < elfCost(state.elves.hired) * 40 ? goal : 0;
  let guard = 0;
  while (state.gb - reserve >= elfCost(state.elves.hired) && state.gb >= elfCost(state.elves.hired) && guard++ < 200) {
    const r = stationRates(state, mods);
    const top = GIFT_IDS.filter((id) => state.workshops[id]).pop();
    let target = top;
    if (r.pack < r.make * 1.1) target = 'pack';
    if (r.ship < Math.min(r.make, r.pack) * 1.1) target = 'ship';
    if (state.research.active.length && state.elves.assign.lab < state.elves.total * 0.06) target = 'lab';
    if (assignPlus(state, target)) break;
  }
}

export function runPlayer(type, { start = SEASON_START, end = SEASON_END, seed = 42 } = {}) {
  const profile = PLAYERS[type];
  let state = createState(start, seed);
  state.tutorial.done = true;
  const milestones = {};
  const mark = (key, now) => { if (!milestones[key]) milestones[key] = +((now - start) / 86400000).toFixed(2); };
  let now = start;
  const dayMs = 86400000;
  const sessions = [];
  for (let d = 0; d < 7; d++) {
    const day = start + d * dayMs;
    for (const [h, min] of profile.sessions) {
      const s = day + h * 3600000;
      if (s < end) sessions.push([s, Math.min(end, s + min * 60000)]);
    }
  }
  let activeSeconds = 0;
  const curve = {};
  for (const [s, e] of sessions) {
    if (s > now) simulateOffline(state, now, s);
    now = s;
    // advent door once per session day
    for (let d = 1; d <= 24; d++) openDoor(state, d, now, 10);
    let k = 0;
    while (now < e) {
      now += 1000;
      const out = tick(state, 1, now);
      activeSeconds++;
      if (k++ % 5 === 0) decide(state, now, out.mods);
      for (const id of GIFT_IDS) if (state.workshops[id]) mark(`workshop:${id}`, now);
      if (state.research.done.length >= 10) mark('research:10', now);
      if (state.research.done.length >= 15) mark('research:15', now);
      if (state.research.done.length >= CONFIG.research.length) mark('research:all', now);
      if (state.wardrobe.owned.length >= 8) mark('wardrobe:8', now);
      const h = Math.floor((now - start) / 3600000);
      if (!curve[h]) curve[h] = Math.floor(state.stars);
    }
  }
  if (now < end) simulateOffline(state, now, end);
  const fm = computeModifiers(state, end, {});
  const fr = stationRates(state, fm);
  return {
    final: { assign: state.elves.assign, rates: { make: +fr.make.toFixed(2), pack: +fr.pack.toFixed(2), ship: +fr.ship.toFixed(2) }, sleighCap: fm.sleighCapacity, turnaround: +(CONFIG.stations.sleighTurnaround * fm.turnaround).toFixed(2), sps: +((state.sps.best)).toFixed(1) },
    type,
    curve,
    label: profile.label,
    activeHours: +(activeSeconds / 3600).toFixed(1),
    stars: Math.floor(state.stars),
    gifts: state.lifetime.gifts,
    elves: state.elves.total,
    machines: { ...state.machines },
    research: state.research.done.length,
    starElves: state.starElves.length,
    wardrobe: state.wardrobe.owned.length,
    letters: state.lifetime.letters,
    milestones,
  };
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const results = Object.keys(PLAYERS).map((t) => runPlayer(t));
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    for (const r of results) {
      console.log(`\n== ${r.label} — ${r.activeHours} h active`);
      console.log(`stars ${r.stars.toLocaleString('en')} | gifts ${r.gifts.toLocaleString('en')} | elves ${r.elves} | machines ${JSON.stringify(r.machines)}`);
      console.log(`research ${r.research}/${CONFIG.research.length} | star elves ${r.starElves} | wardrobe ${r.wardrobe} | letters ${r.letters}`);
      console.log('final', JSON.stringify(r.final));
      console.log('milestones (day of season):', JSON.stringify(r.milestones));
    }
  }
}
