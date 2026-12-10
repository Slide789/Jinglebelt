// The elf lab: a research tree. Research runs in real time (also offline),
// elves assigned to the lab speed it up but are missing in production.
import { CONFIG, researchById } from '../config.js';

export function labSpeed(state, mods) {
  return (1 + state.elves.assign.lab * CONFIG.lab.labElfBonus) * mods.lab;
}

export function researchStatus(state, id) {
  if (state.research.done.includes(id)) return 'done';
  if (state.research.active.some((r) => r.id === id)) return 'active';
  const r = researchById[id];
  if (!r.req.every((x) => state.research.done.includes(x))) return 'locked';
  return 'available';
}

export function canStartResearch(state, id, mods) {
  const r = researchById[id];
  if (!r) return 'unknown';
  if (researchStatus(state, id) !== 'available') return 'not_available';
  if (state.research.active.length >= mods.labSlots) return 'lab_busy';
  if (state.gb < r.cost) return 'too_expensive';
  return null;
}

export function startResearch(state, id, mods) {
  const err = canStartResearch(state, id, mods);
  if (err) return err;
  state.gb -= researchById[id].cost;
  state.research.active.push({ id, progress: 0 });
  return null;
}

export function tickResearch(state, dt, mods, out) {
  if (!state.research.active.length) return;
  const speed = labSpeed(state, mods);
  for (const r of state.research.active) r.progress += dt * speed;
  const finished = state.research.active.filter((r) => r.progress >= researchById[r.id].time);
  if (!finished.length) return;
  state.research.active = state.research.active.filter((r) => !finished.includes(r));
  for (const r of finished) {
    state.research.done.push(r.id);
    if (out) (out.researchDone ||= []).push(r.id);
  }
}

export function researchRemaining(state, active, mods) {
  const r = researchById[active.id];
  return Math.max(0, (r.time - active.progress) / labSpeed(state, mods));
}
