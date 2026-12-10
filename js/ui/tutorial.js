// Guided first minutes: a speech bubble with an arrow that points at the
// next thing to do. Non-blocking, skippable, can be restarted in settings.
import { $, esc } from './dom.js';
import { t } from './i18n.js';
import { elf } from './sprites.js';

const STEPS = [
  { id: 'welcome', target: '[data-ws="teddy"] [data-tut="help-make"]', done: (s, ev) => ev?.type === 'help' && (s._tutTaps = (s._tutTaps || 0) + 1) >= 3 },
  { id: 'plus', target: '[data-ws="teddy"] [data-tut="plus-make"]', done: (s, ev) => ev?.type === 'plus' },
  { id: 'pack', target: '[data-tut="plus-pack"]', done: (s, ev) => ev?.type === 'plus' && ev.arg === 'pack' },
  { id: 'sleigh', target: '[data-tut="dock"]', done: (s) => s.lifetime.sleighs >= 1 },
  { id: 'jam', target: '.belt-wrap', next: true },
  { id: 'machine', target: '[data-tut="machine-make"]', done: (s, ev) => ev?.type === 'machine', next: true },
  { id: 'letters', target: '[data-nav="letters"]', done: (s, ev) => ev?.type === 'screen' && ev.arg === 'letters' },
  { id: 'done', target: null, next: true },
];

export class Tutorial {
  constructor(app) {
    this.app = app;
    this.layer = $('.tutorial-layer', app.root);
    this.layer.addEventListener('click', (e) => {
      const a = e.target.closest('[data-tut-action]');
      if (!a) return;
      if (a.dataset.tutAction === 'skip') this.finish();
      if (a.dataset.tutAction === 'next') this.advance();
    });
    window.addEventListener('resize', () => this.position());
  }

  get state() { return this.app.state; }

  active() {
    return !this.state.tutorial.done && this.state.tutorial.step < STEPS.length;
  }

  event(type, arg) {
    if (!this.active()) return;
    const step = STEPS[this.state.tutorial.step];
    if (step.done?.(this.state, { type, arg })) this.advance();
  }

  onScreen(screen) {
    this.event('screen', screen);
    this.update(true);
  }

  advance() {
    this.state.tutorial.step += 1;
    if (this.state.tutorial.step >= STEPS.length) this.finish();
    this.app.persist();
    this.update(true);
  }

  finish() {
    this.state.tutorial.done = true;
    this.state.tutorial.step = STEPS.length;
    this.layer.hidden = true;
    this.app.root.querySelector('.tut-target')?.classList.remove('tut-target');
    this.app.persist();
  }

  restart() {
    this.state.tutorial = { step: 0, done: false };
    this.update(true);
  }

  update(force = false) {
    if (!this.active()) { this.layer.hidden = true; return; }
    const step = STEPS[this.state.tutorial.step];
    if (step.done && !step.next && step.done(this.state, null)) { this.advance(); return; }
    if (!force && this.rendered === step.id) { this.position(); return; }
    this.rendered = step.id;
    this.layer.hidden = false;
    this.layer.innerHTML = `
      <div class="tut-bubble" role="dialog" aria-live="polite" aria-label="${esc(t('tutorial'))}">
        ${elf({ cls: 'elf tut-elf', outfit: { hat: 'hat_zipfel', scarf: 'scarf_candy' } })}
        <div><p>${esc(t('tut_' + step.id))}</p>
        <div class="tut-actions">
          ${step.next ? `<button class="btn btn-small btn-primary" data-tut-action="next">${esc(step.id === 'done' ? t('lets_go') : t('next'))}</button>` : ''}
          ${step.id !== 'done' ? `<button class="btn btn-small btn-ghost" data-tut-action="skip">${esc(t('skip_tutorial'))}</button>` : ''}
        </div></div>
      </div>
      <div class="tut-arrow" aria-hidden="true"></div>`;
    this.position();
  }

  position() {
    if (this.layer.hidden) return;
    const step = STEPS[this.state.tutorial.step];
    const arrow = $('.tut-arrow', this.layer);
    this.app.root.querySelector('.tut-target')?.classList.remove('tut-target');
    const target = step?.target ? this.app.root.querySelector(step.target) : null;
    if (!target || target.closest('[hidden]') || !arrow) { if (arrow) arrow.hidden = true; return; }
    target.classList.add('tut-target');
    const r = target.getBoundingClientRect();
    arrow.hidden = false;
    arrow.style.left = `${r.left + r.width / 2}px`;
    arrow.style.top = `${r.top - 6}px`;
    const bubble = $('.tut-bubble', this.layer);
    // keep the bubble away from the target: top half -> bubble at bottom
    bubble.classList.toggle('at-top', r.top > window.innerHeight * 0.55);
  }
}
