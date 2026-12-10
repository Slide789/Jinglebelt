// Achievements: checked once per second. Some unlock wardrobe items.
import { CONFIG } from '../config.js';
import { grantItem } from './wardrobe.js';

export const ACHIEVEMENTS = [
  { id: 'first_gift', test: (s) => s.lifetime.gifts >= 1 },
  { id: 'gifts_100', test: (s) => s.lifetime.gifts >= 100 },
  { id: 'gifts_10k', test: (s) => s.lifetime.gifts >= 10000, reward: 'scarf_knit' },
  { id: 'gifts_100k', test: (s) => s.lifetime.gifts >= 100000, reward: 'shoes_curly' },
  { id: 'gifts_1m', test: (s) => s.lifetime.gifts >= 1000000, reward: 'scarf_gold' },
  { id: 'no_jam', test: (s) => s.lifetime.bestNoJam >= 600, reward: 'acc_bell' },
  { id: 'all_workshops', test: (s) => CONFIG.gifts.every((g) => s.workshops[g.id]), reward: 'hat_earmuffs' },
  { id: 'first_letter', test: (s) => s.lifetime.letters >= 1 },
  { id: 'letters_25', test: (s) => s.lifetime.letters >= 25, reward: 'acc_candycane' },
  { id: 'golden_letter', test: (s) => s.lifetime.golden >= 1 },
  { id: 'rush_letter', test: (s) => s.lifetime.rush >= 1 },
  { id: 'research_5', test: (s) => s.research.done.length >= 5 },
  { id: 'research_all', test: (s) => s.research.done.length >= CONFIG.research.length },
  { id: 'legendary', test: (s) => s.starElves.some((e) => e.rarity === 'legendary') },
  { id: 'machine_max', test: (s) => Object.values(s.machines).some((l) => l >= CONFIG.stations.machineMaxLevel), reward: 'shoes_skates' },
  { id: 'sleighs_100', test: (s) => s.lifetime.sleighs >= 100 },
  { id: 'elves_50', test: (s) => s.elves.total >= 50 },
  { id: 'cocoa_sent', test: (s) => s.lifetime.cocoaSent >= 1 },
  { id: 'snowball', test: (s) => s.lifetime.snowballs >= 1 },
  { id: 'shoveler', test: (s) => s.lifetime.shoveled >= 1 },
];

export function checkAchievements(state, now) {
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (state.achievements[a.id]) continue;
    if (a.test(state)) {
      state.achievements[a.id] = now;
      if (a.reward) grantItem(state, a.reward);
      fresh.push(a.id);
    }
  }
  return fresh;
}
