// "More": star elves & wardrobe, advent calendar, achievements, hall of fame,
// account and settings.
import { CONFIG, STAR_STATIONS } from '../config.js';
import { $, esc, setHTML } from './dom.js';
import { t, getLanguage, setLanguage, LANGUAGES } from './i18n.js';
import { icon, elf, logo } from './sprites.js';
import { formatNumber, formatDuration } from '../core/format.js';
import { computeModifiers } from '../core/modifiers.js';
import { startInterview, hireApplicant, placeStarElf, renameStarElf, dismissStarElf, rosterLimit } from '../core/staff.js';
import { ITEMS, SLOTS, LABELS, itemById, equip } from '../core/wardrobe.js';
import { ACHIEVEMENTS } from '../core/achievements.js';
import { doorStatus, openDoor } from '../core/advent.js';
import { validateUsername, validatePassword } from '../core/names.js';
import { openModal, closeModal, toast } from './modal.js';

const PAGES = ['staff', 'wardrobe', 'advent', 'achievements', 'hall', 'account', 'settings'];
const PAGE_ICONS = { staff: 'user', wardrobe: 'hanger', advent: 'calendar', achievements: 'trophy', hall: 'trophy', account: 'shield', settings: 'settings' };

export class MoreView {
  constructor(app) {
    this.app = app;
    this.page = null;
    this.selectedElf = null;
  }

  mount(root) {
    this.root = root;
    root.innerHTML = `<div data-f="content"></div>`;
    this.bindChanges();
  }

  open(page) {
    this.page = page;
    this.app.go('more');
    this.render(true);
    $('h1', this.root)?.focus();
  }

  show() {
    this.render(true);
  }

  update(out, full) {
    // the advent/interview pages have timers; re-render once per second
    const sec = Math.floor(this.app.now() / 1000);
    if (full || sec !== this._sec) { this._sec = sec; this.render(full); }
  }

  render(full) {
    const el = this.root.querySelector('[data-f="content"]');
    if (!this.page) {
      setHTML(el, `<h1 id="h-more" class="screen-title" tabindex="-1">${icon('more')} ${esc(t('nav_more'))}</h1>
        <ul class="menu">${PAGES.map((p) => `<li><button class="menu-item" data-action="more-page" data-page="${p}">${icon(PAGE_ICONS[p])}<span><b>${esc(t('page_' + p))}</b><small>${esc(t('page_' + p + '_desc'))}</small></span>${icon('arrowRight', 'icon tiny')}</button></li>`).join('')}
          <li><a class="menu-item" href="privacy.html">${icon('shield')}<span><b>${esc(t('privacy'))}</b><small>${esc(t('privacy_desc'))}</small></span>${icon('arrowRight', 'icon tiny')}</a></li>
        </ul>
        <p class="about">${logo('logo small')} Jinglebelt · MIT · <a href="https://github.com/Slide789/Jinglebelt">GitHub</a></p>`);
      return;
    }
    // forms keep focus: do not re-render account/settings while the user types
    if (!full && ['account', 'settings', 'hall'].includes(this.page)) return;
    const back = `<button class="btn btn-ghost back" data-action="more-back">${icon('arrowLeft', 'icon tiny')} ${esc(t('back'))}</button>`;
    const title = `<h1 id="h-more" class="screen-title" tabindex="-1">${icon(PAGE_ICONS[this.page])} ${esc(t('page_' + this.page))}</h1>`;
    const body = this[`page_${this.page}`]();
    setHTML(el, back + title + body);
  }

  // ------------------------------------------------------------ star elves
  page_staff() {
    const s = this.app.state;
    const mods = computeModifiers(s, this.app.now());
    const lang = getLanguage();
    const nextTicket = Math.max(0, (s.ticketClock + mods.ticketEvery * 1000 - this.app.now()) / 1000);
    const slots = STAR_STATIONS.map((st) => {
      const n = s.starElves.filter((e) => e.station === st).length;
      return `<span class="slot-chip">${esc(t('target_' + st))} ${n}/${mods.starSlots}</span>`;
    }).join('');
    const full = s.starElves.length >= rosterLimit(mods);
    const interview = s.applicants
      ? `<div class="card"><p>${esc(t('interview_pick'))}</p><div class="elf-grid">${s.applicants.map((a, i) => this.elfCard(a, `<button class="btn btn-primary" data-action="hire-star" data-i="${i}" ${full ? 'disabled' : ''}>${esc(t('hire_this'))}</button>`)).join('')}</div>${full ? `<p class="error">${esc(t('roster_full'))}</p>` : ''}</div>`
      : `<div class="card interview-card">${icon('ticket')}<div><b>${esc(t('interview'))}</b><p>${esc(t('interview_text'))}</p>
          <small>${esc(t('tickets_left', { n: s.tickets }))}${s.tickets < CONFIG.starElves.maxStoredTickets ? ' · ' + esc(t('next_ticket', { time: formatDuration(nextTicket, lang) })) : ''}</small></div>
          <button class="btn btn-primary" data-action="interview" ${s.tickets < 1 ? 'disabled' : ''}>${esc(t('start_interview'))}</button></div>`;
    const roster = s.starElves.length
      ? `<div class="elf-grid">${s.starElves.map((e) => this.elfCard(e, `
          <label class="sr-only" for="st-${e.id}">${esc(t('station'))}</label>
          <select id="st-${e.id}" data-change="place" data-id="${e.id}">
            <option value="">${esc(t('bench'))}</option>
            ${STAR_STATIONS.map((st) => `<option value="${st}" ${e.station === st ? 'selected' : ''}>${esc(t('target_' + st))}</option>`).join('')}
          </select>
          <div class="btn-row"><button class="btn btn-small" data-action="rename" data-id="${e.id}">${esc(t('rename'))}</button>
          <button class="btn btn-small" data-action="dress" data-id="${e.id}">${esc(t('wardrobe'))}</button></div>`)).join('')}</div>`
      : `<p class="card hint">${esc(t('no_star_elves'))}</p>`;
    return `${interview}<h2 class="section-title">${esc(t('your_star_elves'))}</h2><div class="slots">${slots}</div>${roster}<p class="hint">${esc(t('star_elves_hint'))}</p>`;
  }

  elfCard(e, extra = '') {
    return `<figure class="elf-card ${esc(e.rarity)}">
      ${elf({ outfit: e.outfit ?? {}, look: e.look ?? 0, cls: 'elf' })}
      <figcaption><b>${esc(e.name)}</b>
        <small class="rarity">${esc(t('rarity_' + e.rarity))} · +${Math.round(CONFIG.starElves.rarityBoost[e.rarity] * 100)}%</small>
        <small><b>${esc(t('trait_' + e.trait))}</b>: ${esc(t('trait_' + e.trait + '_desc'))}</small>
        ${extra}
      </figcaption></figure>`;
  }

  // ------------------------------------------------------------ wardrobe
  page_wardrobe() {
    const s = this.app.state;
    const owned = new Set(s.wardrobe.owned);
    const elves = s.starElves;
    const sel = elves.find((e) => e.id === this.selectedElf) ?? elves[0];
    const picker = elves.length
      ? `<div class="chips">${elves.map((e) => `<button class="chip" aria-pressed="${sel?.id === e.id}" data-action="pick-elf" data-id="${e.id}">${esc(e.name)}</button>`).join('')}</div>`
      : `<p class="card hint">${esc(t('wardrobe_need_elf'))}</p>`;
    const preview = sel ? `<div class="card wardrobe-preview">${elf({ outfit: sel.outfit, look: sel.look ?? 0, cls: 'elf big' })}<b>${esc(sel.name)}</b></div>` : '';
    const groups = SLOTS.map((slot) => `<h2 class="section-title">${esc(t('slot_' + slot))}</h2><div class="items">
      ${sel ? `<button class="item ${sel.outfit[slot] ? '' : 'worn'}" data-action="equip" data-item="none:${slot}" data-id="${sel.id}" aria-pressed="${!sel.outfit[slot]}">${esc(t('nothing'))}</button>` : ''}
      ${ITEMS.filter((i) => i.slot === slot).map((i) => {
        const has = owned.has(i.id);
        const worn = sel?.outfit[slot] === i.id;
        return `<button class="item ${has ? '' : 'locked'} ${worn ? 'worn' : ''}" ${has && sel ? '' : 'disabled'} data-action="equip" data-item="${i.id}" data-id="${sel?.id ?? ''}" aria-pressed="${worn}">
          ${elf({ outfit: { hat: slot === 'hat' ? i.id : null, scarf: slot === 'scarf' ? i.id : null, shoes: slot === 'shoes' ? i.id : null, acc: slot === 'acc' ? i.id : null }, cls: 'elf tiny' })}
          <b>${esc(t('item_' + i.id))}</b><small>${esc(LABELS[i.label])}</small>
          ${has ? '' : `<small class="src">${icon('lock', 'icon tiny')} ${esc(t('source_' + i.source))}</small>`}
        </button>`;
      }).join('')}</div>`).join('');
    return `<p class="hint">${esc(t('wardrobe_hint'))}</p>${picker}${preview}${groups}`;
  }

  // ------------------------------------------------------------ advent
  page_advent() {
    const s = this.app.state;
    const now = this.app.now();
    const doors = CONFIG.advent.doors.map((r, i) => {
      const d = i + 1;
      const st = doorStatus(s, d, now);
      const label = st === 'opened' ? this.rewardText(r) : st === 'locked' ? t('door_locked') : st === 'today' ? t('door_today') : t('door_missed');
      return `<button class="door ${st}" data-action="door" data-day="${d}" ${st === 'locked' || st === 'opened' ? 'disabled' : ''} aria-label="${esc(t('door_n', { n: d }))}: ${esc(label)}">
        <span class="num">${d}</span><small>${esc(label)}</small></button>`;
    }).join('');
    return `<p class="hint">${esc(t('advent_hint'))}</p><div class="advent">${doors}</div>`;
  }

  rewardText(r) {
    if (r.gbMinutes) return t('reward_gb_minutes', { n: r.gbMinutes });
    if (r.ticket) return t('reward_ticket', { n: r.ticket });
    if (r.boost) return t('reward_boost', { n: Math.round(r.boost / 60) });
    if (r.outfit) return t('item_' + r.outfit);
    return '';
  }

  // ------------------------------------------------------------ achievements
  page_achievements() {
    const s = this.app.state;
    return `<ul class="achievements">${ACHIEVEMENTS.map((a) => {
      const got = !!s.achievements[a.id];
      return `<li class="${got ? 'got' : ''}">${icon(got ? 'trophy' : 'lock')}<span><b>${esc(t('ach_' + a.id))}</b><small>${esc(t('ach_' + a.id + '_desc'))}</small>${a.reward ? `<small class="reward">${esc(t('reward'))}: ${esc(t('item_' + a.reward))}</small>` : ''}</span></li>`;
    }).join('')}</ul>`;
  }

  // ------------------------------------------------------------ hall of fame
  page_hall() {
    if (!this.app.backend.available) return `<p class="card hint">${esc(t('online_unavailable'))}</p>`;
    if (!this._hall) {
      this.app.backend.hallOfFame().then((rows) => { this._hall = rows; this.render(true); }).catch(() => { this._hall = []; this.render(true); });
      return `<p class="hint">${esc(t('loading'))}</p>`;
    }
    const fv = this.app.views.friends;
    const saved = fv.data.hall;
    fv.data.hall = this._hall;
    const html = fv.renderHall();
    fv.data.hall = saved;
    return html;
  }

  // ------------------------------------------------------------ account
  page_account() {
    const app = this.app;
    if (!app.backend.available) return `<p class="card hint">${esc(t('online_unavailable'))}</p>`;
    if (app.session) {
      const sync = app.syncState;
      const syncText = sync.lastError ? t('sync_error') : sync.lastOk ? t('sync_ok', { time: new Date(sync.lastOk).toLocaleTimeString(getLanguage()) }) : t('sync_pending');
      return `
        <div class="card"><p>${esc(t('logged_in_as'))} <b>${esc(app.session.username)}</b></p><small>${esc(syncText)}</small>
          <div class="btn-row"><button class="btn" data-action="sync-now">${esc(t('sync_now'))}</button><button class="btn" data-action="logout">${esc(t('logout'))}</button></div></div>
        <div class="card"><h2>${esc(t('recovery_code'))}</h2><p>${esc(t('recovery_regen_text'))}</p><button class="btn" data-action="regen-code">${esc(t('recovery_regen'))}</button></div>
        <div class="card danger"><h2>${esc(t('delete_account'))}</h2><p>${esc(t('delete_account_text'))}</p>
          <form class="stack" data-form="delete">
            <label for="del-name">${esc(t('type_username_to_confirm'))}</label>
            <input id="del-name" name="confirm" autocomplete="off">
            <button class="btn btn-danger" data-action="delete-account">${esc(t('delete_account'))}</button>
          </form></div>`;
    }
    return `
      <div class="card"><p>${esc(t('guest_text'))}</p></div>
      <div class="tabs" role="tablist">${['register', 'login', 'recover'].map((x) => `<button role="tab" aria-selected="${(this.authTab ?? 'register') === x}" data-action="auth-tab" data-tab="${x}">${esc(t('auth_' + x))}</button>`).join('')}</div>
      ${this.authForm(this.authTab ?? 'register')}`;
  }

  authForm(kind) {
    const pw = (id, label, ac) => `<label for="${id}">${esc(label)}</label><input id="${id}" name="${id}" type="password" minlength="8" required autocomplete="${ac}">`;
    const user = `<label for="a-user">${esc(t('username'))}</label><input id="a-user" name="username" required minlength="3" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" autocomplete="username" autocapitalize="off" spellcheck="false"><small class="hint">${esc(t('username_rules'))}</small>`;
    if (kind === 'register') {
      return `<form class="card stack" data-form="register">${user}${pw('a-pass', t('password'), 'new-password')}<small class="hint">${esc(t('password_rules'))}</small>
        <label class="check"><input type="checkbox" name="import" checked> ${esc(t('import_guest'))}</label>
        <p class="hint">${esc(t('register_privacy'))} <a href="privacy.html">${esc(t('privacy'))}</a></p>
        <p class="error" data-f="form-error" role="alert"></p>
        <button class="btn btn-primary" data-action="register">${esc(t('auth_register'))}</button></form>`;
    }
    if (kind === 'login') {
      return `<form class="card stack" data-form="login">${user}${pw('a-pass', t('password'), 'current-password')}
        <p class="error" data-f="form-error" role="alert"></p>
        <button class="btn btn-primary" data-action="login">${esc(t('auth_login'))}</button></form>`;
    }
    return `<form class="card stack" data-form="recover">${user}
      <label for="a-code">${esc(t('recovery_code'))}</label><input id="a-code" name="code" required autocomplete="off" autocapitalize="characters" placeholder="SNOW-4821-ELF-73">
      ${pw('a-pass', t('new_password'), 'new-password')}
      <p class="error" data-f="form-error" role="alert"></p>
      <button class="btn btn-primary" data-action="recover">${esc(t('auth_recover'))}</button></form>`;
  }

  showRecoveryCode(code) {
    openModal(this.app, {
      title: t('recovery_code'),
      body: `<p>${esc(t('recovery_show_text'))}</p><p class="big-code" tabindex="0">${esc(code)}</p><p class="hint">${esc(t('recovery_show_hint'))}</p>`,
      actions: [{ label: t('copy'), action: 'copy-code', data: { code } }, { label: t('saved_it'), action: 'close-modal', primary: true }],
    });
  }

  // ------------------------------------------------------------ settings
  page_settings() {
    const st = this.app.settings;
    return `<div class="card stack">
      <label for="set-lang">${esc(t('language'))}</label>
      <select id="set-lang" data-change="lang">${LANGUAGES.map((l) => `<option value="${l}" ${getLanguage() === l ? 'selected' : ''}>${l === 'de' ? 'Deutsch' : 'English'}</option>`).join('')}</select>
      <label class="check"><input type="checkbox" data-change="muted" ${st.muted ? 'checked' : ''}> ${esc(t('mute'))}</label>
      <label for="set-vol">${esc(t('volume'))}</label>
      <input id="set-vol" type="range" min="0" max="1" step="0.05" value="${st.volume}" data-change="volume">
      <label class="check"><input type="checkbox" data-change="music" ${st.music ? 'checked' : ''}> ${esc(t('music'))}</label>
      <label class="check"><input type="checkbox" data-change="autodist" ${this.app.state.autoDistribute ? 'checked' : ''} ${computeModifiers(this.app.state, this.app.now()).autoDistributor ? '' : 'disabled'}> ${esc(t('auto_distributor'))}</label>
      <button class="btn" data-action="restart-tutorial">${esc(t('restart_tutorial'))}</button>
    </div>`;
  }

  // ------------------------------------------------------------ events
  bindChanges() {
    if (this._bound) return;
    this._bound = true;
    this.root.addEventListener('change', (e) => {
      const k = e.target.dataset.change;
      if (!k) return;
      const app = this.app;
      if (k === 'place') {
        app.act((s) => placeStarElf(s, e.target.dataset.id, e.target.value || null, computeModifiers(s, app.now())));
        this.render(true);
      }
      if (k === 'lang') { setLanguage(e.target.value); location.reload(); }
      if (k === 'muted') { app.settings.muted = e.target.checked; app.saveSettings(); app.updateSoundButton(); }
      if (k === 'volume') { app.settings.volume = +e.target.value; app.saveSettings(); }
      if (k === 'music') { app.settings.music = e.target.checked; app.saveSettings(); }
      if (k === 'autodist') { app.state.autoDistribute = e.target.checked; app.persist(); }
    });
  }

  formError(form, key) {
    const el = form.querySelector('[data-f="form-error"]');
    if (el) el.textContent = key ? t(key) : '';
  }

  async onAction(action, data, e, el) {
    this.bindChanges();
    const app = this.app;
    const b = app.backend;
    switch (action) {
      case 'more-page': this.page = data.page; this._hall = null; this.render(true); $('h1', this.root)?.focus(); break;
      case 'more-back': this.page = null; this.render(true); break;
      case 'interview': app.act(startInterview); this.render(true); break;
      case 'hire-star': {
        const mods = computeModifiers(app.state, app.now());
        if (app.state.starElves.length >= rosterLimit(mods)) return;
        app.act(hireApplicant, +data.i);
        this.render(true);
        break;
      }
      case 'rename': this.renameDialog(data.id); break;
      case 'rename-save': {
        const input = $('#rename-input', app.root);
        const err = renameStarElf(app.state, data.id, input.value);
        if (err) { $('#rename-error', app.root).textContent = t(err); return; }
        app.persist();
        closeModal(app);
        this.render(true);
        break;
      }
      case 'dismiss': dismissStarElf(app.state, data.id); app.persist(); closeModal(app); this.render(true); break;
      case 'dress': this.selectedElf = data.id; this.page = 'wardrobe'; this.render(true); break;
      case 'pick-elf': this.selectedElf = data.id; this.render(true); break;
      case 'equip': app.act((s) => equip(s, data.id, data.item)); this.render(true); break;
      case 'door': {
        const res = openDoor(app.state, +data.day, app.now(), app.income());
        if (res.error) { toast(app, t('err_' + res.error), 'error'); return; }
        app.sound.play('fanfare');
        app.persist();
        toast(app, `${t('door_n', { n: data.day })}: ${this.rewardText(CONFIG.advent.doors[data.day - 1])}${res.reward.gb ? ` (+${formatNumber(res.reward.gb, getLanguage())})` : ''}`, 'success');
        this.render(true);
        break;
      }
      case 'auth-tab': this.authTab = data.tab; this.render(true); break;
      case 'register': case 'login': case 'recover': {
        e.preventDefault();
        const form = el.closest('form');
        const fd = new FormData(form);
        const username = String(fd.get('username') || '').trim();
        const password = String(fd.get('a-pass') || '');
        const uErr = action === 'register' ? validateUsername(username) : (username.length < 3 ? 'err_username_format' : null);
        if (uErr) return this.formError(form, uErr);
        const pErr = validatePassword(password);
        if (pErr) return this.formError(form, pErr);
        this.formError(form, null);
        el.disabled = true;
        try {
          if (action === 'register') {
            const res = await b.register(username, password);
            await app.adoptSession(res.session, { importGuest: fd.get('import') === 'on' });
            this.showRecoveryCode(res.recoveryCode);
          } else if (action === 'login') {
            const session = await b.login(username, password);
            await app.adoptSession(session, { importGuest: false });
            toast(app, t('welcome_user', { name: session.username }), 'success');
          } else {
            const res = await b.recover(username, String(fd.get('code') || ''), password);
            const session = await b.login(username, password);
            await app.adoptSession(session, { importGuest: false });
            this.showRecoveryCode(res.recoveryCode);
          }
          this.render(true);
        } catch (err) {
          this.formError(form, 'srv_' + (err.code || 'error'));
        } finally {
          el.disabled = false;
        }
        break;
      }
      case 'logout': await app.logout(); this.render(true); break;
      case 'sync-now': await app.sync(); this.render(true); break;
      case 'regen-code':
        try { this.showRecoveryCode(await b.regenerateRecoveryCode()); } catch (err) { toast(app, t('srv_' + (err.code || 'error')), 'error'); }
        break;
      case 'copy-code':
        try { await navigator.clipboard.writeText(data.code); toast(app, t('copied'), 'success'); } catch { /* ignore */ }
        break;
      case 'delete-account': {
        e.preventDefault();
        const form = el.closest('form');
        const v = form.querySelector('input').value.trim();
        if (v.toLowerCase() !== app.session.username.toLowerCase()) { toast(app, t('type_username_to_confirm'), 'error'); return; }
        try {
          await b.deleteAccount();
          app.storage.removeItem(app.saveKey());
          app.session = null;
          await b.logout().catch(() => {});
          app.useState(app.loadLocal() ?? (await import('../core/state.js')).createState(app.now()), false);
          toast(app, t('account_deleted'), 'success');
          this.page = null;
          app.emit();
          this.render(true);
        } catch (err) {
          toast(app, t('srv_' + (err.code || 'error')), 'error');
        }
        break;
      }
      case 'restart-tutorial': app.tutorial.restart(); app.go('factory'); break;
      default: break;
    }
  }

  renameDialog(id) {
    const e = this.app.state.starElves.find((x) => x.id === id);
    if (!e) return;
    openModal(this.app, {
      title: t('rename'),
      body: `<form class="stack" data-form="rename"><label for="rename-input">${esc(t('new_name'))}</label>
        <input id="rename-input" value="${esc(e.name)}" maxlength="16" autocomplete="off" autofocus>
        <p class="error" id="rename-error" role="alert"></p></form>
        <p class="hint">${esc(t('dismiss_hint'))}</p>`,
      actions: [{ label: t('dismiss'), action: 'dismiss', data: { id } }, { label: t('save'), action: 'rename-save', primary: true, data: { id } }],
    });
  }
}
