// The elf lab: research tree, active research and lab elves.
import { CONFIG, researchById } from '../config.js';
import { $, esc, setHTML } from './dom.js';
import { t, getLanguage } from './i18n.js';
import { icon, elf } from './sprites.js';
import { formatNumber, formatDuration } from '../core/format.js';
import { computeModifiers } from '../core/modifiers.js';
import { researchStatus, startResearch, labSpeed, researchRemaining } from '../core/research.js';
import { assignPlus, assignMinus } from '../core/game.js';

export class LabView {
  constructor(app) {
    this.app = app;
  }

  mount(root) {
    this.root = root;
    root.innerHTML = `
      <h1 id="h-lab" class="screen-title">${icon('lab')} ${esc(t('nav_lab'))}</h1>
      <div class="card lab-head">
        ${elf({ cls: 'elf mini', tunic: '#8E7CFF' })}
        <div>
          <div class="elf-row">
            <span>${esc(t('lab_elves'))} <b data-f="n-lab">0</b></span>
            <button class="round-btn" data-action="minus" data-target="lab" aria-label="${esc(t('remove_elf_from', { target: t('target_lab') }))}">–</button>
            <button class="round-btn plus" data-action="plus" data-target="lab" aria-label="${esc(t('add_elf_to', { target: t('target_lab') }))}">+</button>
          </div>
          <small data-f="lab-speed"></small>
        </div>
      </div>
      <div data-f="active"></div>
      <h2 class="section-title">${esc(t('research_tree'))}</h2>
      <ul class="research-list" data-f="list"></ul>`;
  }

  onAction(action, data) {
    if (action === 'research') this.app.act((s) => startResearch(s, data.id, computeModifiers(s, this.app.now())));
    if (action === 'plus' && data.target === 'lab' && this.root.hidden === false) { /* handled by factory view */ }
  }

  update(out, full) {
    const app = this.app;
    const s = app.state;
    const lang = getLanguage();
    const mods = out?.mods ?? computeModifiers(s, app.now());
    const f = (k) => this.root.querySelector(`[data-f="${k}"]`);
    f('n-lab').textContent = s.elves.assign.lab;
    f('lab-speed').textContent = t('lab_speed', { pct: Math.round(labSpeed(s, mods) * 100), slots: mods.labSlots });

    const active = s.research.active.map((r) => {
      const def = researchById[r.id];
      const pct = Math.min(100, (r.progress / def.time) * 100);
      return `<div class="card research-active">
        <b>${esc(t('r_' + r.id))}</b>
        <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct.toFixed(0)}" aria-label="${esc(t('r_' + r.id))}"><i style="width:${pct.toFixed(1)}%"></i></div>
        <small>${esc(t('time_left', { time: formatDuration(researchRemaining(s, r, mods), lang) }))}</small>
      </div>`;
    }).join('');
    const free = mods.labSlots - s.research.active.length;
    setHTML(f('active'), active + (free > 0 ? `<p class="hint card">${esc(t('lab_free_slot', { n: free }))}</p>` : ''));

    if (!full && Math.floor(app.now() / 1000) === this._lastFull) return;
    this._lastFull = Math.floor(app.now() / 1000);
    const items = CONFIG.research.map((r) => {
      const st = researchStatus(s, r.id);
      const can = st === 'available' && free > 0 && s.gb >= r.cost;
      const req = r.req.length ? `<small class="req">${esc(t('requires'))}: ${r.req.map((x) => esc(t('r_' + x))).join(', ')}</small>` : '';
      return `<li class="research ${st}">
        <div><b>${esc(t('r_' + r.id))}</b><p>${esc(t('r_' + r.id + '_desc'))}</p>${st === 'locked' ? req : ''}</div>
        <div class="research-side">
          ${st === 'done' ? `<span class="done-tag">${esc(t('done'))}</span>`
            : st === 'active' ? `<span class="tag">${esc(t('running'))}</span>`
              : `<small>${icon('clock', 'icon tiny')} ${formatDuration(r.time, lang)}</small>
                 <button class="btn btn-small" data-action="research" data-id="${r.id}" ${can ? '' : 'disabled'}>${icon('gingerbread', 'icon tiny')} ${formatNumber(r.cost, lang)}</button>`}
        </div></li>`;
    }).join('');
    setHTML(f('list'), items);
  }
}
