// The save game: one plain JSON object. Everything the game needs to resume
// lives here, so it can be stored in localStorage and in the cloud alike.
import { CONFIG, GIFT_IDS } from '../config.js';
import { seasonAt } from './season.js';

export const SAVE_VERSION = 1;

export function emptyAssign() {
  const a = { pack: 0, ship: 0, lab: 0 };
  for (const id of GIFT_IDS) a[id] = 0;
  return a;
}

export function createState(now = Date.now(), seed = Math.floor(Math.random() * 2 ** 31), stardust = 0) {
  const season = seasonAt(now);
  const assign = emptyAssign();
  assign.teddy = 1;
  assign.pack = 1;
  assign.ship = 1;
  const workshops = Object.fromEntries(GIFT_IDS.map((id) => [id, id === 'teddy']));
  const makeProgress = Object.fromEntries(GIFT_IDS.map((id) => [id, 0]));
  return {
    v: SAVE_VERSION,
    seed,
    seasonId: season.id,
    createdAt: now,
    lastTick: now,
    savedAt: now,
    gb: CONFIG.economy.startGingerbread,
    stars: 0,
    stardust,
    elves: { total: CONFIG.economy.startElves, hired: 0, assign },
    workshops,
    machines: { make: 1, pack: 1, ship: 1 },
    progress: { make: makeProgress, pack: 0, ship: 0 },
    bufMade: [],
    bufPacked: [],
    sleigh: { load: {}, used: 0, waited: 0, cooldown: 0, departures: 0 },
    jam: { make: false, pack: false, ship: false },
    research: { done: [], active: [] },
    starElves: [],
    tickets: CONFIG.starElves.startTickets,
    ticketClock: now,
    interviews: 0,
    applicants: null,
    letters: { open: [], nextAt: now + 60000, seq: 0 },
    events: { active: null, nextAt: now + 120000 },
    buffs: [],
    advent: { opened: [] },
    achievements: {},
    wardrobe: { owned: ['hat_zipfel'] },
    tutorial: { step: 0, done: false },
    autoDistribute: false,
    lifetime: {
      gifts: 0, giftsByType: Object.fromEntries(GIFT_IDS.map((id) => [id, 0])),
      gbEarned: 0, sleighs: 0, letters: 0, golden: 0, rush: 0,
      noJamSeconds: 0, bestNoJam: 0, cocoaSent: 0, snowballs: 0, shoveled: 0, taps: 0,
    },
    sps: { window: [], best: 0 },
    groupRewards: [],
  };
}

/** Fill in fields added in later versions so old saves keep working. */
export function migrate(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return createState(now);
  const base = createState(raw.createdAt ?? now, raw.seed ?? 1);
  const s = { ...base, ...raw };
  s.elves = { ...base.elves, ...raw.elves, assign: raw.elves?.assign ? { ...emptyAssign(), ...raw.elves.assign } : base.elves.assign };
  s.workshops = { ...base.workshops, ...raw.workshops };
  s.machines = { ...base.machines, ...raw.machines };
  s.progress = { ...base.progress, ...raw.progress, make: { ...base.progress.make, ...(raw.progress?.make ?? {}) } };
  s.sleigh = { ...base.sleigh, ...raw.sleigh };
  s.jam = { ...base.jam, ...raw.jam };
  s.research = { ...base.research, ...raw.research };
  s.letters = { ...base.letters, ...raw.letters };
  s.events = { ...base.events, ...raw.events };
  s.advent = { ...base.advent, ...raw.advent };
  s.wardrobe = { ...base.wardrobe, ...raw.wardrobe };
  s.tutorial = { ...base.tutorial, ...raw.tutorial };
  s.lifetime = { ...base.lifetime, ...raw.lifetime, giftsByType: { ...base.lifetime.giftsByType, ...(raw.lifetime?.giftsByType ?? {}) } };
  s.sps = { ...base.sps, ...raw.sps };
  s.v = SAVE_VERSION;
  return s;
}

export function assignedElves(state) {
  return Object.values(state.elves.assign).reduce((a, b) => a + b, 0);
}

export function freeElves(state) {
  return state.elves.total - assignedElves(state);
}

export function makeElves(state) {
  return GIFT_IDS.reduce((sum, id) => sum + state.elves.assign[id], 0);
}

/** A compact, public view of the factory for friends (no secrets, no full save). */
export function factoryView(state) {
  return {
    seasonId: state.seasonId,
    stars: Math.floor(state.stars),
    elves: state.elves.total,
    assign: state.elves.assign,
    workshops: GIFT_IDS.filter((id) => state.workshops[id]),
    machines: state.machines,
    research: state.research.done.length,
    starElves: state.starElves.map(({ name, trait, rarity, outfit, station }) => ({ name, trait, rarity, outfit, station })),
    gifts: state.lifetime.gifts,
    sleighs: state.lifetime.sleighs,
    bestSps: Math.round(state.sps.best * 100) / 100,
  };
}
