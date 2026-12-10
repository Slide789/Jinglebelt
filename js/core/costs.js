import { CONFIG, giftById } from '../config.js';

const E = CONFIG.economy;
const S = CONFIG.stations;

/** Cost of the n-th purchase (0-based) with the global growth factor 1.15. */
export function growthCost(base, n, growth = E.costGrowth) {
  return Math.ceil(base * Math.pow(growth, n));
}

/** Sum of the first n purchases: base * (g^n - 1) / (g - 1). */
export function growthSum(base, n, growth = E.costGrowth) {
  if (n <= 0) return 0;
  return base * (Math.pow(growth, n) - 1) / (growth - 1);
}

export function elfCost(hired) {
  return growthCost(E.elfBaseCost, hired);
}

export function machineCost(station, level) {
  if (level >= S.machineMaxLevel) return Infinity;
  return growthCost(S.machineBaseCost[station], level - 1, S.machineCostGrowth);
}

export function machineMultiplier(level) {
  return 1 + S.machineStep * (level - 1);
}

export function workshopCost(giftId) {
  return giftById[giftId].unlock;
}

/** Gingerbread a save must have spent to reach its current build (used for plausibility). */
export function investedGingerbread(state) {
  let total = growthSum(E.elfBaseCost, state.elves.hired);
  for (const st of ['make', 'pack', 'ship']) {
    const lvl = state.machines[st];
    total += growthSum(S.machineBaseCost[st], lvl - 1, S.machineCostGrowth);
  }
  for (const g of CONFIG.gifts) if (state.workshops[g.id]) total += g.unlock;
  for (const id of state.research.done) {
    const r = CONFIG.research.find((x) => x.id === id);
    if (r) total += r.cost;
  }
  return total;
}
