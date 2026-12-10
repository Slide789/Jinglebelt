// Random events. They only happen while the player is actively looking at the
// factory, which rewards active play without punishing idle play.
import { CONFIG } from '../config.js';

const EV = CONFIG.events;

export function tickEvents(state, now, mods, out, rand = Math.random) {
  const e = state.events;
  if (e.active && e.active.until <= now) {
    if (out) out.eventEnded = e.active.id;
    e.active = null;
  }
  if (!e.active && now >= e.nextAt) {
    const def = EV.list[Math.floor(rand() * EV.list.length) % EV.list.length];
    const duration = def.duration * mods.eventDuration;
    e.active = { id: def.id, since: now, until: now + duration * 1000 };
    e.nextAt = e.active.until + (EV.intervalMin + rand() * (EV.intervalMax - EV.intervalMin)) * 1000;
    if (out) out.eventStarted = def.id;
  }
}

/** Called when the player comes back: never fire an event for time spent away. */
export function resetEventClock(state, now, rand = Math.random) {
  if (state.events.active && state.events.active.until <= now) state.events.active = null;
  if (state.events.nextAt < now) state.events.nextAt = now + (EV.intervalMin + rand() * (EV.intervalMax - EV.intervalMin)) * 1000;
}
