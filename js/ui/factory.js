// The factory screen: three stations stacked vertically, joined by conveyor
// belts on which the gifts visibly travel and pile up when a station jams.
import { CONFIG, GIFT_IDS, giftById } from '../config.js';
import { $, $$, esc, setText, prefersReducedMotion } from './dom.js';
import { t, getLanguage } from './i18n.js';
import { icon, gift, present, elf, sleigh, machine, snowPile } from './sprites.js';
import { formatNumber, formatDuration } from '../core/format.js';
import { freeElves } from '../core/state.js';
import { elfCost, machineCost, machineMultiplier } from '../core/costs.js';
import { computeModifiers } from '../core/modifiers.js';
import { stationRates, bufferUsed } from '../core/sim.js';
import { assignPlus, assignMinus, buyMachine, unlockWorkshop, helpStation, handHelpAvailable, hireElf } from '../core/game.js';
import { toast } from './modal.js';

const ITEM_PX = 22;

function itemScale(size) {
  return 0.85 + 0.22 * Math.sqrt(size);
}

export class FactoryView {
  constructor(app) {
    this.app = app;
    this.workshop = 'teddy';
    this.beltItems = { made: new Map(), packed: new Map() };
  }

  mount(root) {
    this.root = root;
    root.innerHTML = `
      <h1 id="h-factory" class="sr-only">${esc(t('nav_factory'))}</h1>
      <div class="free-elves card-row">
        <span class="free-label">${elf({ cls: 'elf mini' })}<span data-f="free"></span></span>
        <button class="btn btn-small" data-action="hire" data-tut="hire"><span data-f="hire-label"></span></button>
      </div>

      <section class="station station-make" aria-labelledby="st-make">
        <div class="station-head">
          <h2 id="st-make">${esc(t('station_make'))}</h2>
          <div class="ws-nav">
            <button class="icon-btn" data-action="ws-prev" aria-label="${esc(t('prev_workshop'))}">${icon('arrowLeft')}</button>
            <span class="ws-name" data-f="ws-name" aria-live="polite"></span>
            <button class="icon-btn" data-action="ws-next" aria-label="${esc(t('next_workshop'))}">${icon('arrowRight')}</button>
          </div>
        </div>
        <div class="ws-track" tabindex="0" aria-label="${esc(t('workshops'))}">
          ${GIFT_IDS.map((id) => `
            <div class="ws-card" data-ws="${id}">
              <button class="workbench" data-action="help" data-station="make" data-gift="${id}" data-tut="help-make" aria-label="${esc(t('help_make', { gift: t('gift_' + id) }))}">
                ${elf({ cls: 'elf worker' })}${gift(id, 'gift big')}
                <span class="progress-ring" data-f="mk-${id}"></span>
              </button>
              <div class="ws-info">
                <div class="ws-title">${gift(id, 'gift tiny')}<b>${esc(t('gift_' + id))}</b></div>
                <div class="ws-stats"><span>${icon('star', 'icon tiny')} ${giftById[id].value}</span><span>${esc(t('size'))} ${giftById[id].size}</span></div>
                <div class="elf-row">
                  <span>${esc(t('elves'))} <b data-f="n-${id}">0</b></span>
                  <button class="round-btn" data-action="minus" data-target="${id}" aria-label="${esc(t('remove_elf_from', { target: t('gift_' + id) }))}">–</button>
                  <button class="round-btn plus" data-action="plus" data-target="${id}" data-tut="plus-make" aria-label="${esc(t('add_elf_to', { target: t('gift_' + id) }))}">+</button>
                </div>
              </div>
              <div class="ws-lock" data-f="lock-${id}" hidden>
                ${icon('lock')}
                <button class="btn btn-primary" data-action="unlock" data-gift="${id}">${esc(t('unlock'))} ${icon('gingerbread', 'icon tiny')} ${formatNumber(giftById[id].unlock)}</button>
              </div>
            </div>`).join('')}
        </div>
        <div class="station-foot">
          ${this.machineButton('make')}
          <span class="rate" data-f="rate-make"></span>
        </div>
      </section>

      <div class="belt-wrap" aria-label="${esc(t('belt_made'))}">
        <div class="belt" data-belt="made"><div class="belt-surface"></div><div class="belt-items"></div></div>
        <div class="belt-meta"><span data-f="cap-made"></span><span class="jam-flag" data-f="jam-make" hidden>${icon('warning', 'icon tiny')} ${esc(t('jam'))}</span></div>
      </div>

      <section class="station station-pack" aria-labelledby="st-pack">
        <div class="station-head">
          <h2 id="st-pack">${esc(t('station_pack'))}</h2>
          <span class="jam-badge" data-f="jam-pack-badge" hidden>${icon('warning', 'icon tiny')} ${esc(t('jam'))}!</span>
        </div>
        <div class="station-body">
          <button class="workbench" data-action="help" data-station="pack" aria-label="${esc(t('help_pack'))}">${elf({ cls: 'elf worker', tunic: '#3E7CE0' })}${present('teddy', 'present big')}</button>
          <div class="elf-row">
            <span>${esc(t('elves'))} <b data-f="n-pack">0</b></span>
            <button class="round-btn" data-action="minus" data-target="pack" aria-label="${esc(t('remove_elf_from', { target: t('target_pack') }))}">–</button>
            <button class="round-btn plus" data-action="plus" data-target="pack" data-tut="plus-pack" aria-label="${esc(t('add_elf_to', { target: t('target_pack') }))}">+</button>
          </div>
        </div>
        <div class="snow-layer" data-f="snow" hidden>
          ${snowPile()}
          <button class="btn btn-snow" data-action="shovel">${icon('snowball', 'icon tiny')} <span data-f="shovel-label"></span></button>
        </div>
        <div class="station-foot">
          ${this.machineButton('pack')}
          <span class="rate" data-f="rate-pack"></span>
        </div>
      </section>

      <div class="belt-wrap" aria-label="${esc(t('belt_packed'))}">
        <div class="belt" data-belt="packed"><div class="belt-surface"></div><div class="belt-items"></div></div>
        <div class="belt-meta"><span data-f="cap-packed"></span><span class="jam-flag" data-f="jam-pack" hidden>${icon('warning', 'icon tiny')} ${esc(t('jam'))}</span></div>
      </div>

      <section class="station station-ship" aria-labelledby="st-ship">
        <div class="station-head">
          <h2 id="st-ship">${esc(t('station_ship'))}</h2>
          <span class="sleigh-load" data-f="sleigh-load"></span>
        </div>
        <div class="dock" data-tut="dock">
          <div class="sky" aria-hidden="true"></div>
          <button class="workbench dock-sleigh" data-action="help" data-station="ship" aria-label="${esc(t('help_ship'))}">
            ${sleigh('sleigh')}
            <span class="sleigh-fill"><i data-f="sleigh-bar"></i></span>
          </button>
          <span class="dock-status" data-f="dock-status"></span>
        </div>
        <div class="elf-row">
          <span>${esc(t('elves'))} <b data-f="n-ship">0</b></span>
          <button class="round-btn" data-action="minus" data-target="ship" aria-label="${esc(t('remove_elf_from', { target: t('target_ship') }))}">–</button>
          <button class="round-btn plus" data-action="plus" data-target="ship" data-tut="plus-ship" aria-label="${esc(t('add_elf_to', { target: t('target_ship') }))}">+</button>
        </div>
        <div class="station-foot">
          ${this.machineButton('ship')}
          <span class="rate" data-f="rate-ship"></span>
        </div>
      </section>

      <a class="letters-strip" href="#letters" data-tut="letters">${icon('letter')}<span data-f="letters-strip"></span></a>
      <p class="sr-only" aria-live="polite" data-f="sr-status"></p>`;

    const track = $('.ws-track', root);
    track.addEventListener('scroll', () => {
      clearTimeout(this._scrollT);
      this._scrollT = setTimeout(() => {
        const idx = Math.round(track.scrollLeft / track.clientWidth);
        const id = GIFT_IDS[Math.max(0, Math.min(GIFT_IDS.length - 1, idx))];
        if (id !== this.workshop) { this.workshop = id; this.update(null, true); }
      }, 80);
    }, { passive: true });
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { this.shiftWorkshop(1); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { this.shiftWorkshop(-1); e.preventDefault(); }
    });
  }

  machineButton(station) {
    return `<button class="machine-btn" data-action="machine" data-station="${station}" data-tut="machine-${station}">
      ${machine(station, 1, 'machine')}<span><b data-f="lvl-${station}"></b><small data-f="mcost-${station}"></small></span></button>`;
  }

  shiftWorkshop(dir) {
    const i = GIFT_IDS.indexOf(this.workshop);
    const next = GIFT_IDS[Math.max(0, Math.min(GIFT_IDS.length - 1, i + dir))];
    this.scrollTo(next);
  }

  scrollTo(id) {
    this.workshop = id;
    const track = $('.ws-track', this.root);
    const idx = GIFT_IDS.indexOf(id);
    track.scrollTo({ left: idx * track.clientWidth, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    this.update(null, true);
  }

  onAction(action, data, e, el) {
    const app = this.app;
    switch (action) {
      case 'plus': app.act(assignPlus, data.target); app.tutorial?.event('plus', data.target); break;
      case 'minus': app.act(assignMinus, data.target); break;
      case 'hire': app.act(hireElf); break;
      case 'machine': app.act(buyMachine, data.station); app.tutorial?.event('machine'); break;
      case 'unlock': if (!app.act(unlockWorkshop, data.gift)) app.sound.play('fanfare'); break;
      case 'ws-prev': this.shiftWorkshop(-1); break;
      case 'ws-next': this.shiftWorkshop(1); break;
      case 'help': {
        if (!handHelpAvailable(app.state)) return;
        helpStation(app.state, data.station, data.gift);
        app.sound.play('tap');
        this.puff(el);
        app.tutorial?.event('help', data.station);
        break;
      }
      case 'shovel': this.shovel(); break;
      default: break;
    }
  }

  puff(el) {
    if (prefersReducedMotion()) return;
    const p = document.createElement('span');
    p.className = 'puff';
    p.textContent = '+';
    el.appendChild(p);
    setTimeout(() => p.remove(), 600);
  }

  shovel() {
    const app = this.app;
    const snow = app.state.buffs.find((b) => b.kind === 'snow' && !b.cleared && b.until > app.now());
    if (!snow) return;
    snow.taps = (snow.taps || 0) + 1;
    app.sound.play('shovel');
    if (snow.taps >= CONFIG.friends.shovelTaps) {
      snow.cleared = true;
      app.state.lifetime.shoveled += 1;
      app.sound.play('fanfare');
      toast(app, t('snow_cleared'), 'success');
      app.backend.shovelSnow?.(snow.actionId).catch(() => {});
      app.persist();
    }
    this.update(null, true);
  }

  update(out, full) {
    if (this.root.hidden) return;
    const app = this.app;
    const s = app.state;
    const lang = getLanguage();
    const now = app.now();
    const mods = out?.mods ?? computeModifiers(s, now);
    const f = (k) => this.root.querySelector(`[data-f="${k}"]`);

    // free elves / hiring
    const free = freeElves(s);
    setText(f('free'), t('free_elves', { n: free, total: s.elves.total }));
    const hc = elfCost(s.elves.hired);
    setText(f('hire-label'), `${t('hire')} · ${formatNumber(hc, lang)}`);
    $('[data-action="hire"]', this.root).disabled = s.gb < hc;
    for (const b of $$('[data-action="plus"]', this.root)) {
      b.classList.toggle('costs', free <= 0);
      b.disabled = free <= 0 && s.gb < hc;
      b.title = free > 0 ? t('assign_free') : t('hire_and_assign', { cost: formatNumber(hc, lang) });
    }

    // workshops
    setText(f('ws-name'), t('gift_' + this.workshop));
    for (const id of GIFT_IDS) {
      setText(f(`n-${id}`), s.elves.assign[id]);
      const lock = f(`lock-${id}`);
      const locked = !s.workshops[id];
      lock.hidden = !locked;
      if (locked) {
        const prevOpen = GIFT_IDS.indexOf(id) === 0 || s.workshops[GIFT_IDS[GIFT_IDS.indexOf(id) - 1]];
        const btn = $('button', lock);
        btn.disabled = !prevOpen || s.gb < giftById[id].unlock;
      }
      const ring = f(`mk-${id}`);
      const pct = Math.min(1, s.progress.make[id] / giftById[id].make);
      ring.style.setProperty('--p', pct.toFixed(3));
    }
    for (const st of ['pack', 'ship']) setText(f(`n-${st}`), s.elves.assign[st]);

    // machines
    for (const st of ['make', 'pack', 'ship']) {
      const lvl = s.machines[st];
      const cost = machineCost(st, lvl);
      setText(f(`lvl-${st}`), `${t('machine')} ${t('level_short')}${lvl} · ×${machineMultiplier(lvl).toFixed(1)}`);
      setText(f(`mcost-${st}`), Number.isFinite(cost) ? `${t('upgrade')} ${formatNumber(cost, lang)}` : t('max_level'));
      const btn = $(`[data-action="machine"][data-station="${st}"]`, this.root);
      btn.disabled = !Number.isFinite(cost) || s.gb < cost;
      const lvlText = btn.querySelector('svg text');
      if (lvlText && lvlText.textContent !== String(lvl)) lvlText.textContent = lvl;
      btn.setAttribute('aria-label', `${t('station_' + st)}: ${t('machine')} ${lvl}. ${Number.isFinite(cost) ? t('upgrade_for', { cost: formatNumber(cost, lang) }) : t('max_level')}`);
    }

    // rates
    const rates = stationRates(s, mods);
    setText(f('rate-make'), t('per_minute', { n: formatNumber(rates.make * 60, lang) }));
    setText(f('rate-pack'), t('per_minute', { n: formatNumber(rates.pack * 60, lang) }));
    setText(f('rate-ship'), t('per_minute', { n: formatNumber(rates.ship * 60, lang) }));

    // belts and jams
    this.renderBelt('made', s.bufMade, mods.bufferMade, app.visual.madeConsumed, s.jam.make);
    this.renderBelt('packed', s.bufPacked, mods.bufferPacked, app.visual.packedConsumed, s.jam.pack);
    setText(f('cap-made'), `${bufferUsed(s.bufMade)}/${mods.bufferMade}`);
    setText(f('cap-packed'), `${bufferUsed(s.bufPacked)}/${mods.bufferPacked}`);
    f('jam-make').hidden = !s.jam.make;
    f('jam-pack').hidden = !s.jam.pack;
    f('jam-pack-badge').hidden = !s.jam.make;
    this.root.querySelector('.station-make').classList.toggle('jammed', s.jam.make);
    this.root.querySelector('.station-pack').classList.toggle('jammed', s.jam.pack);
    const status = s.jam.make ? t('sr_jam_make') : s.jam.pack ? t('sr_jam_pack') : '';
    setText(f('sr-status'), status);

    // sleigh
    const sl = s.sleigh;
    setText(f('sleigh-load'), t('sleigh_loaded', { used: sl.used, cap: mods.sleighCapacity }));
    f('sleigh-bar').style.width = `${Math.min(100, (sl.used / mods.sleighCapacity) * 100)}%`;
    const dock = $('.dock', this.root);
    dock.classList.toggle('away', sl.cooldown > 0);
    setText(f('dock-status'), sl.cooldown > 0 ? t('sleigh_returning', { s: Math.ceil(sl.cooldown) })
      : sl.used > 0 ? t('sleigh_departs_in', { s: Math.max(0, Math.ceil(mods.sleighWait - sl.waited)) }) : t('sleigh_waiting'));
    if (out?.departures?.length) for (const d of out.departures) this.takeOff(d);

    // snow from a friend's snowball
    const snow = s.buffs.find((b) => b.kind === 'snow' && !b.cleared && b.until > now);
    f('snow').hidden = !snow;
    if (snow) setText(f('shovel-label'), t('shovel', { n: CONFIG.friends.shovelTaps - (snow.taps || 0) }));

    // hand help only early on
    this.root.classList.toggle('no-help', !handHelpAvailable(s));

    // letters strip
    const open = s.letters.open.length;
    setText(f('letters-strip'), open ? t('letters_open', { n: open }) : t('letters_none'));

    if (full) {
      const track = $('.ws-track', this.root);
      const idx = GIFT_IDS.indexOf(this.workshop);
      for (const c of $$('.ws-card', this.root)) c.classList.toggle('current', c.dataset.ws === this.workshop);
      if (Math.abs(track.scrollLeft - idx * track.clientWidth) > track.clientWidth / 2) track.scrollLeft = idx * track.clientWidth;
    }
  }

  /**
   * Draw the items of a buffer on its belt. The oldest item sits at the right
   * end; each item keeps its DOM node (keyed by a running serial number) so
   * CSS transitions move it smoothly when the queue advances. When the belt is
   * full, items pile up in a second and third row.
   */
  renderBelt(kind, buf, capacity, consumed, jammed) {
    const belt = $(`[data-belt="${kind}"]`, this.root);
    const layer = $('.belt-items', belt);
    const width = belt.clientWidth || 300;
    const items = this.beltItems[kind];
    const seen = new Set();
    let x = 6;
    let row = 0;
    for (let k = 0; k < buf.length; k++) {
      const serial = consumed + k;
      const id = buf[k];
      const sc = itemScale(giftById[id].size);
      const w = ITEM_PX * sc;
      if (x + w > width - 6) { row++; x = 6 + row * 7; }
      let el = items.get(serial);
      if (!el) {
        el = document.createElement('span');
        el.className = 'belt-item entering';
        el.innerHTML = kind === 'made' ? gift(id, 'gift') : present(id, 'present');
        el.style.setProperty('--s', sc.toFixed(2));
        layer.appendChild(el);
        items.set(serial, el);
        requestAnimationFrame(() => el.classList.remove('entering'));
      }
      el.style.setProperty('--x', `${(width - x - w).toFixed(1)}px`);
      el.style.setProperty('--y', `${-row * 15}px`);
      x += w * 0.92;
      seen.add(serial);
    }
    for (const [serial, el] of items) {
      if (!seen.has(serial)) {
        items.delete(serial);
        el.classList.add('leaving');
        setTimeout(() => el.remove(), 300);
      }
    }
    belt.classList.toggle('jammed', jammed);
    belt.classList.toggle('moving', buf.length > 0 && !jammed);
    belt.setAttribute('aria-label', t('belt_status', { n: buf.length, used: bufferUsed(buf), cap: capacity }));
  }

  takeOff(dep) {
    const dock = $('.dock', this.root);
    const lang = getLanguage();
    const gain = document.createElement('span');
    gain.className = 'float-gain';
    gain.textContent = `+${formatNumber(dep.stars, lang)} ★`;
    dock.appendChild(gain);
    setTimeout(() => gain.remove(), 1600);
    if (prefersReducedMotion()) return;
    const fly = document.createElement('div');
    fly.className = 'flying-sleigh';
    fly.innerHTML = sleigh('sleigh');
    dock.appendChild(fly);
    setTimeout(() => fly.remove(), 2200);
  }
}
