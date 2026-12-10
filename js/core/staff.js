// Star elves (shift leaders) and the job interview: three applicants
// introduce themselves, the player picks one. Applicants are derived from the
// save seed and an interview counter, so reloading never re-rolls them.
import { CONFIG, STAR_STATIONS } from '../config.js';
import { mulberry32, hash32, pick, weighted } from './rng.js';
import { validateElfName } from './names.js';

const SE = CONFIG.starElves;
export const TRAITS = Object.keys(CONFIG.traits);

const FIRST = ['Jingles', 'Pepper', 'Tinsel', 'Sprinkle', 'Nutmeg', 'Holly', 'Juniper', 'Clove', 'Buttons', 'Snowdrop',
  'Twinkle', 'Marzipan', 'Pip', 'Ginger', 'Comet', 'Bramble', 'Fizz', 'Dumpling', 'Noodle', 'Bobble', 'Krümel', 'Flocke'];
const LAST = ['Minzberg', 'Sugarplum', 'Frostbeard', 'Candlewick', 'Puddingfoot', 'Mittens', 'Glimmer', 'Toffee',
  'Snowball', 'Starwhistle', 'Cocoabean', 'Hollybright', 'Zimtstern', 'Tannenzweig'];

export function makeApplicants(state) {
  const rng = mulberry32(hash32(`${state.seed}:interview:${state.interviews}`));
  const out = [];
  const used = new Set();
  for (let i = 0; i < 3; i++) {
    let trait;
    do { trait = pick(rng, TRAITS); } while (used.has(trait) && used.size < TRAITS.length);
    used.add(trait);
    const rarity = weighted(rng, SE.rarityWeights);
    out.push({
      id: `${state.seed.toString(36)}-${state.interviews}-${i}`,
      name: `${pick(rng, FIRST)} ${pick(rng, LAST)}`,
      trait,
      rarity,
      look: Math.floor(rng() * 6), // skin/hair variant
      outfit: { hat: 'hat_zipfel', scarf: null, shoes: null, acc: null },
      station: null,
    });
  }
  return out;
}

export function startInterview(state) {
  if (state.applicants) return null;
  if (state.tickets < 1) return 'no_ticket';
  state.tickets -= 1;
  state.applicants = makeApplicants(state);
  return null;
}

export function hireApplicant(state, index) {
  if (!state.applicants) return 'no_interview';
  const pickd = state.applicants[index];
  if (!pickd) return 'unknown';
  state.starElves.push(pickd);
  state.applicants = null;
  state.interviews += 1;
  return null;
}

export function rosterLimit(mods) {
  return mods.starSlots * STAR_STATIONS.length + SE.benchSize;
}

export function placeStarElf(state, elfId, station, mods) {
  const elf = state.starElves.find((e) => e.id === elfId);
  if (!elf) return 'unknown_elf';
  if (station !== null && !STAR_STATIONS.includes(station)) return 'unknown_station';
  if (station) {
    const taken = state.starElves.filter((e) => e.station === station && e.id !== elfId).length;
    if (taken >= mods.starSlots) return 'slots_full';
  }
  elf.station = station;
  return null;
}

export function renameStarElf(state, elfId, name) {
  const elf = state.starElves.find((e) => e.id === elfId);
  if (!elf) return 'unknown_elf';
  const err = validateElfName(name);
  if (err) return err;
  elf.name = name.trim();
  return null;
}

export function dismissStarElf(state, elfId) {
  state.starElves = state.starElves.filter((e) => e.id !== elfId);
}

/** Free interview tickets refill over real time, a few can be stored. */
export function tickTickets(state, now, mods) {
  const every = mods.ticketEvery * 1000;
  if (state.tickets >= SE.maxStoredTickets) { state.ticketClock = now; return; }
  while (now - state.ticketClock >= every && state.tickets < SE.maxStoredTickets) {
    state.tickets += 1;
    state.ticketClock += every;
  }
}
