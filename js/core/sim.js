// The factory simulation: Make -> buffer -> Pack -> buffer -> Ship.
// One pure function, step(), advances the save by dt seconds. The browser
// calls it ten times per second; offline progress and the balancing
// simulation call the very same function with bigger steps.
import { CONFIG, GIFT_IDS, giftById } from '../config.js';
import { computeModifiers } from './modifiers.js';
import { trendMultiplier } from './trends.js';
import { applyDelivery, tickLetters } from './letters.js';
import { tickResearch } from './research.js';
import { tickEvents } from './events.js';
import { tickTickets } from './staff.js';

export function bufferUsed(buf) {
  let s = 0;
  for (const id of buf) s += giftById[id].size;
  return s;
}

/**
 * Advance the factory.
 * @param {object} state  save game (mutated)
 * @param {number} dt     seconds
 * @param {number} now    timestamp (ms) at the END of the step
 * @param {{active?: boolean, offline?: boolean, mods?: object}} opts
 * @returns {object} out  what happened (departures, letters, jams ...)
 */
export function step(state, dt, now, opts = {}) {
  const out = { made: 0, packed: 0, departures: [], stars: 0, gb: 0 };
  const mods = opts.mods ?? computeModifiers(state, now, { offline: opts.offline });
  out.mods = mods;
  const a = state.elves.assign;

  // ---- 1. Make: every unlocked workshop works on its own gift ----
  let usedMade = bufferUsed(state.bufMade);
  let makeBlocked = false;
  const order = rotate(GIFT_IDS, Math.floor(now / 1000) % GIFT_IDS.length);
  for (const id of order) {
    if (!state.workshops[id]) continue;
    const g = giftById[id];
    let p = state.progress.make[id] + a[id] * mods.make * dt;
    while (p >= g.make) {
      if (usedMade + g.size > mods.bufferMade) { makeBlocked = true; p = g.make; break; }
      state.bufMade.push(id);
      usedMade += g.size;
      p -= g.make;
      out.made++;
    }
    state.progress.make[id] = p;
  }

  // ---- 2. Pack: one shared packing station, first in first out ----
  let usedPacked = bufferUsed(state.bufPacked);
  let packBlocked = false;
  let pp = state.progress.pack + a.pack * mods.pack * dt;
  while (state.bufMade.length) {
    const g = giftById[state.bufMade[0]];
    if (pp < g.pack) break;
    if (usedPacked + g.size > mods.bufferPacked) { packBlocked = true; break; }
    state.bufMade.shift();
    state.bufPacked.push(g.id);
    usedPacked += g.size;
    pp -= g.pack;
    out.packed++;
  }
  // unused capacity is not banked
  const headPack = state.bufMade.length ? giftById[state.bufMade[0]].pack : 0;
  state.progress.pack = Math.min(pp, headPack);

  // ---- 3. Ship: load the sleigh, it departs when full or after the max wait ----
  const sl = state.sleigh;
  let shipWaiting = false;
  if (sl.cooldown > 0) {
    sl.cooldown = Math.max(0, sl.cooldown - dt);
    shipWaiting = true;
  } else {
    let lp = state.progress.ship + a.ship * mods.ship * dt;
    let full = false;
    while (state.bufPacked.length) {
      const g = giftById[state.bufPacked[0]];
      if (sl.used + g.size > mods.sleighCapacity) { full = true; break; }
      if (lp < g.size) break;
      state.bufPacked.shift();
      sl.load[g.id] = (sl.load[g.id] || 0) + 1;
      sl.used += g.size;
      lp -= g.size;
    }
    const headShip = state.bufPacked.length ? giftById[state.bufPacked[0]].size : 0;
    state.progress.ship = Math.min(lp, headShip);
    if (sl.used > 0) sl.waited += dt;
    if (sl.used >= mods.sleighCapacity) full = true;
    if (sl.used > 0 && (full || sl.waited >= mods.sleighWait)) {
      out.departures.push(depart(state, now, mods, out));
    }
  }
  if (usedPacked + 1 > mods.bufferPacked && shipWaiting) packBlocked = true;

  state.jam.make = makeBlocked;
  state.jam.pack = packBlocked;
  state.jam.ship = shipWaiting && state.bufPacked.length > 0;

  // ---- 4. Everything that runs on the clock ----
  tickResearch(state, dt, mods, out);
  tickLetters(state, now, mods, out, opts.active);
  if (opts.active) tickEvents(state, now, mods, out);
  tickTickets(state, now, mods);
  state.buffs = state.buffs.filter((b) => b.until > now);

  // jam-free streak for the "No traffic jam" achievement
  if (!makeBlocked && !packBlocked && state.elves.total >= 10) {
    state.lifetime.noJamSeconds += dt;
    state.lifetime.bestNoJam = Math.max(state.lifetime.bestNoJam, state.lifetime.noJamSeconds);
  } else if (makeBlocked || packBlocked) {
    state.lifetime.noJamSeconds = 0;
  }
  state.lastTick = now;
  return out;
}

function depart(state, now, mods, out) {
  const sl = state.sleigh;
  const cargo = sl.load;
  let stars = 0;
  let gifts = 0;
  for (const [id, n] of Object.entries(cargo)) {
    const g = giftById[id];
    const v = g.value * trendMultiplier(id, now) * n;
    stars += v;
    gifts += n;
    state.lifetime.giftsByType[id] += n;
  }
  const gb = stars * CONFIG.economy.gingerbreadPerStar;
  state.stars += stars;
  state.gb += gb;
  state.lifetime.gbEarned += gb;
  state.lifetime.gifts += gifts;
  state.lifetime.sleighs += 1;
  out.stars += stars;
  out.gb += gb;
  for (const [id, n] of Object.entries(cargo)) applyDelivery(state, id, n, now, mods, out);
  const departure = { cargo, used: sl.used, stars, gifts };
  sl.load = {};
  sl.used = 0;
  sl.waited = 0;
  sl.cooldown = CONFIG.stations.sleighTurnaround * mods.turnaround;
  sl.departures += 1;
  return departure;
}

function rotate(list, k) {
  return list.slice(k).concat(list.slice(0, k));
}

/** Theoretical throughput per station in gifts/s, used for hints and the auto distributor. */
export function stationRates(state, mods) {
  const a = state.elves.assign;
  const made = GIFT_IDS.filter((id) => state.workshops[id]).map((id) => ({ id, rate: a[id] * mods.make / giftById[id].make }));
  const madeTotal = made.reduce((s, x) => s + x.rate, 0);
  const mix = madeTotal > 0 ? made.map((x) => ({ ...x, share: x.rate / madeTotal })) : [{ id: 'teddy', rate: 0, share: 1 }];
  const avgPack = mix.reduce((s, x) => s + x.share * giftById[x.id].pack, 0);
  const avgSize = mix.reduce((s, x) => s + x.share * giftById[x.id].size, 0);
  // a sleigh needs loading time plus turnaround, so shipping saturates
  const load = avgSize > 0 ? a.ship * mods.ship / avgSize : 0; // gifts/s while loading
  const perSleigh = mods.sleighCapacity / Math.max(1, avgSize);
  const cycle = load > 0 ? perSleigh / load + CONFIG.stations.sleighTurnaround * mods.turnaround : Infinity;
  return {
    make: madeTotal,
    pack: avgPack > 0 ? a.pack * mods.pack / avgPack : 0,
    ship: load > 0 ? perSleigh / cycle : 0,
    mix,
  };
}
