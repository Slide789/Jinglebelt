// Advent calendar: doors 1-24 in December (Europe/Berlin). A door opens on its
// day; missed doors can be opened later, once each.
import { CONFIG } from '../config.js';
import { adventToday } from './season.js';
import { grantItem } from './wardrobe.js';

export function doorStatus(state, day, now) {
  if (state.advent.opened.includes(day)) return 'opened';
  const today = adventToday(now);
  if (!today || day > today) return 'locked';
  return day === today ? 'today' : 'missed';
}

/** @param incomePerMinute gingerbread per minute right now (for scaled rewards) */
export function openDoor(state, day, now, incomePerMinute) {
  const status = doorStatus(state, day, now);
  if (status === 'opened') return { error: 'already_open' };
  if (status === 'locked') return { error: 'locked' };
  const r = CONFIG.advent.doors[day - 1];
  state.advent.opened.push(day);
  const reward = { ...r };
  if (r.gbMinutes) {
    reward.gb = Math.max(r.min, Math.round(incomePerMinute * r.gbMinutes));
    state.gb += reward.gb;
  }
  if (r.ticket) state.tickets += r.ticket;
  if (r.boost) {
    const until = Math.max(now, ...state.buffs.filter((b) => b.kind === 'boost').map((b) => b.until)) + r.boost * 1000;
    state.buffs = state.buffs.filter((b) => b.kind !== 'boost');
    state.buffs.push({ kind: 'boost', until });
  }
  if (r.outfit) grantItem(state, r.outfit);
  return { reward };
}
