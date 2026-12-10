// All multipliers that act on the factory at a given moment, in one place.
// Percent bonuses (research, star elves, traits, stardust) add up first;
// temporary effects (events, boosts, final sprint) then multiply.
import { CONFIG, researchById } from '../config.js';
import { machineMultiplier } from './costs.js';
import { seasonAt, isFinalSprint } from './season.js';

const TR = CONFIG.traits;

export function researchFx(state) {
  const fx = { make: 0, pack: 0, ship: 0, all: 0, turnaround: 0, storage: 0, letters: 0, sleigh: 0, starSlots: 0, labSlots: 0,
    eventDuration: 0, autoDistributor: false, rush: 0, golden: 0, letterReward: 0, offline: 0, tickets: false };
  for (const id of state.research.done) {
    const r = researchById[id];
    if (!r) continue;
    for (const [k, v] of Object.entries(r.fx)) {
      if (typeof v === 'boolean') fx[k] = fx[k] || v;
      else if (k === 'turnaround') fx[k] = 1 - (1 - fx[k]) * (1 - v); // reductions stack multiplicatively
      else fx[k] += v;
    }
  }
  return fx;
}

/** Star elves on duty, grouped by station, with trait effects collected. */
export function starFx(state) {
  const out = { station: { make: 0, pack: 0, ship: 0, lab: 0 }, offline: 0, golden: 0, storage: 0, snowResist: 0, eventDuration: 0, sleighWait: 0 };
  for (const e of state.starElves) {
    if (!e.station) continue;
    out.station[e.station] += CONFIG.starElves.rarityBoost[e.rarity] ?? 0;
    const t = TR[e.trait];
    if (!t) continue;
    if (t.station) out.station[t.station] += t.bonus;
    if (t.team) out.station[e.station] += t.team;
    if (t.offline) out.offline += t.offline;
    if (t.golden) out.golden += t.golden;
    if (t.storage) out.storage += t.storage;
    if (t.snowResist) out.snowResist = Math.min(0.9, out.snowResist + t.snowResist);
    if (t.eventDuration) out.eventDuration += t.eventDuration;
    if (t.sleighWait) out.sleighWait = Math.min(0.6, out.sleighWait + t.sleighWait);
  }
  return out;
}

export function activeBuffs(state, now) {
  return state.buffs.filter((b) => b.until > now);
}

/**
 * @param {object} state
 * @param {number} now ms
 * @param {{offline?: boolean}} opts
 */
export function computeModifiers(state, now, opts = {}) {
  const rf = researchFx(state);
  const sf = starFx(state);
  const season = seasonAt(now);
  const pct = {
    make: 1 + rf.make + rf.all + sf.station.make,
    pack: 1 + rf.pack + rf.all + sf.station.pack,
    ship: 1 + rf.ship + rf.all + sf.station.ship,
  };
  const stardust = 1 + CONFIG.season.stardustBonus * (state.stardust || 0);
  let temp = { make: 1, pack: 1, ship: 1 };
  let turnaround = 1 - rf.turnaround;

  // temporary effects
  const buffs = activeBuffs(state, now);
  const flags = { cocoa: false, snow: false, boost: false, finalSprint: false, event: null };
  for (const b of buffs) {
    if (b.kind === 'cocoa') { flags.cocoa = true; temp = scale(temp, 1 + CONFIG.friends.cocoaBoost); }
    if (b.kind === 'boost') { flags.boost = true; temp = scale(temp, CONFIG.advent.boostMultiplier); }
    if (b.kind === 'snow' && !b.cleared) {
      flags.snow = true;
      temp.pack *= 1 - CONFIG.friends.snowballPenalty * (1 - sf.snowResist);
    }
  }
  if (isFinalSprint(season, now)) { flags.finalSprint = true; temp = scale(temp, CONFIG.season.finalSprintMultiplier); }
  const ev = !opts.offline && state.events.active && state.events.active.until > now ? state.events.active : null;
  if (ev) {
    const def = CONFIG.events.list.find((e) => e.id === ev.id);
    flags.event = ev.id;
    if (def) {
      for (const [k, v] of Object.entries(def.fx)) {
        if (k === 'all') temp = scale(temp, v);
        else if (k === 'turnaround') turnaround *= v;
        else temp[k] *= v;
      }
    }
  }

  const offlineEff = opts.offline
    ? CONFIG.offline.efficiency * (1 + sf.offline) * (1 + rf.offline)
    : 1;

  const speed = CONFIG.economy.elfSpeed;
  const m = (st) => speed * machineMultiplier(state.machines[st]) * pct[st] * stardust * temp[st] * offlineEff;
  const storageMult = (1 + rf.storage) * (1 + sf.storage);
  return {
    make: m('make'),
    pack: m('pack'),
    ship: m('ship'),
    lab: (1 + sf.station.lab),
    turnaround,
    sleighCapacity: Math.round((CONFIG.stations.sleighCapacity + rf.sleigh) * (1 + CONFIG.stations.sleighPerMachineLevel * (state.machines.ship - 1))),
    sleighWait: CONFIG.stations.sleighMaxWait * (1 - sf.sleighWait),
    bufferMade: Math.round(CONFIG.stations.bufferMade * storageMult),
    bufferPacked: Math.round(CONFIG.stations.bufferPacked * storageMult),
    letterSlots: CONFIG.letters.maxOpen + rf.letters,
    goldenChance: CONFIG.letters.goldenChance + rf.golden + sf.golden,
    rushBonus: rf.rush,
    letterReward: 1 + rf.letterReward,
    eventDuration: 1 + rf.eventDuration + sf.eventDuration,
    starSlots: CONFIG.starElves.slotsPerStation + rf.starSlots,
    labSlots: CONFIG.lab.slots + rf.labSlots,
    autoDistributor: rf.autoDistributor,
    ticketEvery: rf.tickets ? CONFIG.starElves.ticketEverySecondsResearched : CONFIG.starElves.ticketEverySeconds,
    flags,
    season,
  };
}

function scale(o, f) {
  return { make: o.make * f, pack: o.pack * f, ship: o.ship * f };
}
