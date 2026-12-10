// Trends: every few hours one gift type is worth double. The trend is a pure
// function of the time window, so every player sees exactly the same schedule
// without any server round-trip.
import { CONFIG, GIFT_IDS } from '../config.js';
import { hash32, mulberry32 } from './rng.js';

const T = CONFIG.trends;

function blockPermutation(block) {
  const ids = [...GIFT_IDS];
  const rng = mulberry32(hash32(`trend-block:${block}`));
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

/**
 * Every block of N cycles shows each gift exactly once (shuffled per block),
 * and a block never starts with the gift that ended the previous one.
 */
export function trendGiftForCycle(cycle) {
  const n = GIFT_IDS.length;
  const block = Math.floor(cycle / n);
  const perm = blockPermutation(block);
  const prevLast = blockPermutation(block - 1)[n - 1];
  if (perm[0] === prevLast) [perm[0], perm[1]] = [perm[1], perm[0]];
  return perm[((cycle % n) + n) % n];
}

/**
 * State of the trend at `now` (ms):
 * { phase: 'none' | 'warning' | 'active', gift, startsAt, endsAt }
 */
export function trendAt(now) {
  const sec = Math.floor(now / 1000);
  const cycle = Math.floor(sec / T.cycleSeconds);
  const offset = sec - cycle * T.cycleSeconds;
  const cycleStart = cycle * T.cycleSeconds;
  const startsAt = (cycleStart + T.activeFrom) * 1000;
  const endsAt = startsAt + T.activeFor * 1000;
  const gift = trendGiftForCycle(cycle);
  if (offset >= T.activeFrom && offset < T.activeFrom + T.activeFor) return { phase: 'active', gift, startsAt, endsAt };
  if (offset >= T.activeFrom - T.warningSeconds && offset < T.activeFrom) return { phase: 'warning', gift, startsAt, endsAt };
  // next trend
  const next = offset < T.activeFrom ? cycle : cycle + 1;
  const ns = (next * T.cycleSeconds + T.activeFrom) * 1000;
  return { phase: 'none', gift: trendGiftForCycle(next), startsAt: ns, endsAt: ns + T.activeFor * 1000 };
}

export function trendMultiplier(giftId, now) {
  const t = trendAt(now);
  return t.phase === 'active' && t.gift === giftId ? T.multiplier : 1;
}
