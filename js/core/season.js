// Season, week and calendar logic. All "wall clock" rules (final sprint,
// weekly reset, advent doors) use Europe/Berlin, independent of the device.
import { CONFIG } from '../config.js';

const TZ = CONFIG.season.timeZone;
const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ, hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short',
});

/** Wall-clock parts of a UTC timestamp in Europe/Berlin. */
export function berlinParts(ms) {
  const out = {};
  for (const p of partsFmt.formatToParts(new Date(ms))) out[p.type] = p.value;
  const weekdays = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  return {
    year: +out.year, month: +out.month, day: +out.day,
    hour: +out.hour % 24, minute: +out.minute, second: +out.second,
    weekday: weekdays[out.weekday],
  };
}

/** UTC timestamp for a Berlin wall-clock time (handles DST). */
export function berlinToUtc(year, month, day, hour = 0, minute = 0, second = 0) {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  // Berlin is UTC+1 or UTC+2; correct the guess by the offset at that moment (twice for DST edges).
  let ts = guess;
  for (let i = 0; i < 2; i++) {
    const p = berlinParts(ts);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    ts += guess - asUtc;
  }
  return ts;
}

/** Berlin calendar date string YYYY-MM-DD, used for daily limits. */
export function berlinDay(ms) {
  const p = berlinParts(ms);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Start (UTC ms) of the leaderboard week: Monday 00:00 Europe/Berlin. */
export function weekStart(ms) {
  const p = berlinParts(ms);
  const back = p.weekday - 1;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day - back));
  return berlinToUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 0, 0, 0);
}

function normalise(s) {
  return { ...s, startMs: Date.parse(s.start), endMs: Date.parse(s.end) };
}

/** The season after `prev`, following the same rule as the SQL function next_season(). */
export function nextSeason(prev, cfg = CONFIG.season) {
  const p = berlinParts(prev.endMs);
  let endMs;
  if (p.month === 12 && p.day === 24) {
    const [mm, dd] = cfg.afterChristmasEnd.split('-').map(Number);
    endMs = berlinToUtc(p.year + 1, mm, dd, 23, 59, 59);
  } else {
    endMs = prev.endMs + cfg.defaultLengthDays * 86400000;
  }
  const start = new Date(prev.endMs).toISOString();
  return { id: prev.id + 1, key: `season-${prev.id + 1}`, start, end: new Date(endMs).toISOString(), startMs: prev.endMs, endMs };
}

/** Season active at `now`. Seasons beyond the known list are generated automatically. */
let KNOWN = CONFIG.season.known;

/** Replace the built-in season list with the server's (the server is the source of truth). */
export function setKnownSeasons(list) {
  if (Array.isArray(list) && list.length) KNOWN = list.map(({ id, key, start, end }) => ({ id, key, start, end }));
}

export function seasonAt(now, known = KNOWN) {
  const list = known.map(normalise).sort((a, b) => a.startMs - b.startMs);
  if (now < list[0].startMs) return list[0];
  for (const s of list) if (now >= s.startMs && now < s.endMs) return s;
  let s = list[list.length - 1];
  let guard = 0;
  while (now >= s.endMs && guard++ < 1000) s = nextSeason(s);
  return s;
}

export function secondsLeft(season, now) {
  return Math.max(0, (season.endMs - now) / 1000);
}

/** Final sprint ("Endspurt"): last hour of a season, production doubled. */
export function isFinalSprint(season, now, cfg = CONFIG.season) {
  return now < season.endMs && season.endMs - now <= cfg.finalSprintSeconds * 1000;
}

/** Advent day (1..24) if `now` is in December 1st-24th Berlin time, else 0. */
export function adventToday(now) {
  const p = berlinParts(now);
  if (p.month !== 12 || p.day > 24) return 0;
  return p.day;
}

/** Stardust earned for a finished season (rank is 1-based, null for guests). */
export function stardustFor(stars, rank = null, players = 0) {
  let dust = Math.floor(10 * Math.log10(1 + stars / 1000));
  if (rank === 1) dust += 10;
  else if (rank === 2) dust += 7;
  else if (rank === 3) dust += 5;
  else if (rank && players > 0 && rank <= Math.ceil(players * 0.1)) dust += 3;
  return Math.max(0, dust);
}
