// Wish lists and the current trend.
import { giftById } from '../config.js';
import { $, esc, setHTML } from './dom.js';
import { t, getLanguage } from './i18n.js';
import { icon, gift } from './sprites.js';
import { formatNumber, formatDuration } from '../core/format.js';
import { computeModifiers } from '../core/modifiers.js';
import { letterReward } from '../core/letters.js';
import { trendAt } from '../core/trends.js';

export class LettersView {
  constructor(app, { compact = false } = {}) {
    this.app = app;
    this.compact = compact;
  }

  mount(root) {
    this.root = root;
    const h = this.compact ? 'h2' : 'h1';
    root.innerHTML = `
      <${h} ${this.compact ? '' : 'id="h-letters"'} class="screen-title">${icon('letter')} ${esc(t('nav_letters'))}</${h}>
      <div data-f="trend"></div>
      <div data-f="letters"></div>`;
  }

  update() {
    const app = this.app;
    const s = app.state;
    const now = app.now();
    const lang = getLanguage();
    const mods = computeModifiers(s, now);
    const tr = trendAt(now);
    const f = (k) => this.root.querySelector(`[data-f="${k}"]`);
    const trendText = tr.phase === 'active'
      ? t('trend_active', { gift: t('gift_' + tr.gift) }) + ` · ${formatDuration((tr.endsAt - now) / 1000, lang)}`
      : tr.phase === 'warning'
        ? t('trend_soon', { gift: t('gift_' + tr.gift), time: formatDuration((tr.startsAt - now) / 1000, lang) })
        : t('trend_next', { gift: t('gift_' + tr.gift), time: formatDuration((tr.startsAt - now) / 1000, lang) });
    setHTML(f('trend'), `<div class="card trend ${tr.phase}">${gift(tr.gift, 'gift big')}<div><b>${esc(t('trend'))}</b><p>${esc(trendText)}</p><small>${esc(t('trend_explain'))}</small></div></div>`);

    const letters = [...s.letters.open].sort((a, b) => a.deadline - b.deadline);
    if (!letters.length) {
      const wait = Math.max(0, (s.letters.nextAt - now) / 1000);
      setHTML(f('letters'), `<p class="card hint">${esc(t('no_letters', { time: formatDuration(wait, lang), max: mods.letterSlots }))}</p>`);
      return;
    }
    const html = letters.map((l) => {
      const r = letterReward(l, mods);
      const left = Math.max(0, (l.deadline - now) / 1000);
      const urgent = left < 60;
      return `<article class="letter-card ${l.kind}" aria-label="${esc(t('letter_from', { kid: l.kid, age: l.age, town: l.town }))}">
        <header>
          <b>${esc(l.kid)}, ${l.age}</b> <small>${esc(l.town)}</small>
          ${l.kind !== 'normal' ? `<span class="tag tag-${l.kind}">${esc(t('letter_' + l.kind))}</span>` : ''}
        </header>
        <p class="letter-text">${esc(t('letter_intro'))} ${l.wants.map((w) => esc(`${w.qty}× ${t('gift_' + w.gift)}`)).join(` ${esc(t('and'))} `)}</p>
        <ul class="wants">${l.wants.map((w) => {
          const pct = Math.min(100, (w.got / w.qty) * 100);
          return `<li>${gift(w.gift, 'gift tiny')}<span>${w.got}/${w.qty}</span><span class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${w.qty}" aria-valuenow="${w.got}" aria-label="${esc(t('gift_' + w.gift))}"><i style="width:${pct}%"></i></span></li>`;
        }).join('')}</ul>
        <footer>
          <span class="${urgent ? 'urgent' : ''}">${icon('clock', 'icon tiny')} ${formatDuration(left, lang)}</span>
          <span>${icon('gingerbread', 'icon tiny')} ${formatNumber(r.gb, lang)} · ${icon('star', 'icon tiny')} ${formatNumber(r.stars, lang)}${r.ticket ? ` · ${icon('ticket', 'icon tiny')} 1` : ''}</span>
        </footer>
      </article>`;
    }).join('');
    setHTML(f('letters'), html + `<p class="hint">${esc(t('letters_hint'))}</p>`);
  }
}
