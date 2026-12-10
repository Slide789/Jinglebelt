import { createState } from '../../js/core/state.js';
import { berlinToUtc } from '../../js/core/season.js';

export const T0 = berlinToUtc(2026, 12, 19, 12, 0, 0); // a quiet moment inside season 1, no trend

/** A fresh save with all assignments cleared. */
export function blankState(now = T0) {
  const s = createState(now, 1234);
  for (const k of Object.keys(s.elves.assign)) s.elves.assign[k] = 0;
  s.letters.nextAt = Infinity;
  s.events.nextAt = Infinity;
  return s;
}
