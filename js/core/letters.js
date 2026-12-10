// Wish lists ("Wunschzettel"): letters from (invented) children asking for
// specific gifts. Matching deliveries count automatically; a fulfilled letter
// pays bonus gingerbread and stars, a missed one simply disappears.
import { CONFIG, giftById, GIFT_IDS } from '../config.js';
import { mulberry32, hash32, pick, between } from './rng.js';

const L = CONFIG.letters;

export const KID_NAMES = ['Lena', 'Max', 'Noah', 'Mia', 'Emma', 'Leon', 'Sofia', 'Ben', 'Ida', 'Finn', 'Ava', 'Jonas',
  'Lia', 'Elias', 'Mila', 'Theo', 'Clara', 'Oskar', 'Nora', 'Paul', 'Hanna', 'Luca', 'Zoe', 'Milo', 'Yusuf', 'Aylin', 'Kenji', 'Amara'];
// Invented places only.
export const TOWNS = ['Snowhaven', 'Tinselbrook', 'Frostingen', 'Glitterbach', 'Gingerfield', 'Cinnamon Hill', 'Candlewood',
  'Iceberg Bay', 'Northlight', 'Cookiebury', 'Sledgeford', 'Twinkle Vale', 'Flakenberg', 'Mistletown', 'Pinecone Point'];

/** Gifts per second the factory delivered recently (fallback for fresh saves). */
export function recentGiftRate(state) {
  const w = state.sps.window;
  if (w.length >= 2) {
    const a = w[0];
    const b = w[w.length - 1];
    const dt = (b.t - a.t) / 1000;
    if (dt > 20) return Math.max(0.2, (b.gifts - a.gifts) / dt);
  }
  return 0.3;
}

export function createLetter(state, now, mods) {
  const seq = state.letters.seq++;
  const rng = mulberry32(hash32(`${state.seed}:letter:${seq}`));
  const unlocked = GIFT_IDS.filter((id) => state.workshops[id]);
  const golden = rng() < mods.goldenChance;
  const rush = !golden && rng() < L.rushChance * (1 + mods.rushBonus);
  const kind = golden ? 'golden' : rush ? 'rush' : 'normal';
  const deadline = rush ? between(rng, L.rushDeadlineMin, L.rushDeadlineMax) : between(rng, L.deadlineMin, L.deadlineMax);
  const types = Math.min(unlocked.length, 1 + Math.floor(rng() * 3));
  // prefer the more valuable unlocked gifts a little
  const pool = [...unlocked];
  const wants = [];
  for (let i = 0; i < types && pool.length; i++) {
    const idx = Math.min(pool.length - 1, Math.floor(Math.pow(rng(), 0.7) * pool.length));
    const gift = pool.splice(idx, 1)[0];
    wants.push({ gift, qty: 0, got: 0 });
  }
  // quantity: a share of what the factory can deliver before the deadline
  const rate = recentGiftRate(state);
  const totalSize = wants.reduce((s, w) => s + giftById[w.gift].make, 0) / wants.length;
  const baseMake = giftById.teddy.make;
  const total = Math.max(wants.length, rate * deadline * L.demandSeconds * (baseMake / totalSize));
  for (const w of wants) w.qty = Math.max(1, Math.round((total / wants.length) * (0.7 + rng() * 0.6)));
  return {
    id: `${state.seed.toString(36)}-${seq}`,
    kid: pick(rng, KID_NAMES),
    age: 4 + Math.floor(rng() * 9),
    town: pick(rng, TOWNS),
    kind,
    wants,
    createdAt: now,
    deadline: now + Math.round(deadline) * 1000,
  };
}

export function letterReward(letter, mods = { letterReward: 1 }) {
  const value = letter.wants.reduce((s, w) => s + giftById[w.gift].value * w.qty, 0);
  const mult = letter.kind === 'golden' ? L.goldenMultiplier : letter.kind === 'rush' ? L.rushMultiplier : 1;
  return {
    gb: Math.round(value * CONFIG.economy.gingerbreadPerStar * L.rewardGingerbread * mult * mods.letterReward),
    stars: Math.round(value * L.rewardStars * mult * mods.letterReward),
    ticket: letter.kind === 'golden' ? 1 : 0,
  };
}

export function isComplete(letter) {
  return letter.wants.every((w) => w.got >= w.qty);
}

/** Expire old letters and, while actively playing, spawn new ones. */
export function tickLetters(state, now, mods, out, active) {
  const before = state.letters.open.length;
  state.letters.open = state.letters.open.filter((l) => l.deadline > now);
  if (state.letters.open.length < before && out) out.expired = (out.expired || 0) + before - state.letters.open.length;
  if (!active) {
    if (state.letters.nextAt < now) state.letters.nextAt = now + 30000;
    return;
  }
  if (now >= state.letters.nextAt) {
    if (state.letters.open.length < mods.letterSlots) {
      const letter = createLetter(state, now, mods);
      state.letters.open.push(letter);
      if (out) (out.newLetters ||= []).push(letter);
    }
    const rng = mulberry32(hash32(`${state.seed}:next:${state.letters.seq}`));
    state.letters.nextAt = now + between(rng, L.spawnMin, L.spawnMax) * 1000;
  }
}

/** Count delivered gifts towards open letters (closest deadline first). */
export function applyDelivery(state, giftId, count, now, mods, out) {
  let left = count;
  const open = state.letters.open.filter((l) => l.deadline > now).sort((a, b) => a.deadline - b.deadline);
  for (const letter of open) {
    if (left <= 0) break;
    const want = letter.wants.find((w) => w.gift === giftId && w.got < w.qty);
    if (!want) continue;
    const used = Math.min(left, want.qty - want.got);
    want.got += used;
    left -= used;
    if (isComplete(letter)) {
      const r = letterReward(letter, mods);
      state.gb += r.gb;
      state.stars += r.stars;
      state.tickets += r.ticket;
      state.lifetime.gbEarned += r.gb;
      state.lifetime.letters += 1;
      if (letter.kind === 'golden') state.lifetime.golden += 1;
      if (letter.kind === 'rush') state.lifetime.rush += 1;
      state.letters.open = state.letters.open.filter((l) => l !== letter);
      if (out) (out.lettersDone ||= []).push({ letter, reward: r });
    }
  }
}
