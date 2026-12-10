// The application controller: owns the save game, runs the game loop,
// persists locally, syncs with the cloud and routes between screens.
import { CONFIG } from '../config.js';
import { createState, migrate, factoryView } from '../core/state.js';
import { tick, catchUp, incomePerMinute } from '../core/game.js';
import { seasonAt, secondsLeft, setKnownSeasons } from '../core/season.js';
import { t, setLanguage, getLanguage } from './i18n.js';
import { $, $$, esc, setText } from './dom.js';
import { icon } from './sprites.js';
import { formatNumber, formatDuration } from '../core/format.js';
import { Sound } from './audio.js';
import { FactoryView } from './factory.js';
import { LabView } from './lab.js';
import { LettersView } from './letters.js';
import { FriendsView } from './friends.js';
import { MoreView } from './more.js';
import { Tutorial } from './tutorial.js';
import { openModal, closeModal, toast } from './modal.js';
import { trendAt } from '../core/trends.js';

const TICK_MS = 100;
const SETTINGS_KEY = 'jb.settings';
const SCREENS = ['factory', 'lab', 'letters', 'friends', 'more'];

export class App {
  constructor({ backend, storage = localStorage, clock = () => Date.now() }) {
    this.backend = backend;
    this.storage = storage;
    this.now = clock;
    this.session = null;
    this.screen = 'factory';
    this.settings = { volume: 0.25, muted: false, music: false, ...JSON.parse(storage.getItem(SETTINGS_KEY) || '{}') };
    this.sound = new Sound(this.settings);
    this.visual = { madeConsumed: 0, packedConsumed: 0 };
    this.syncState = { lastOk: 0, pending: false, lastError: null, accepted: null };
    this.listeners = new Set();
    this.views = {};
  }

  // ------------------------------------------------------------ storage
  saveKey() {
    return this.session ? `jb.save.${this.session.userId}` : 'jb.save.guest';
  }

  loadLocal(key = this.saveKey()) {
    try {
      const raw = this.storage.getItem(key);
      return raw ? migrate(JSON.parse(raw), this.now()) : null;
    } catch {
      return null;
    }
  }

  persist() {
    if (!this.state) return;
    this.state.savedAt = this.now();
    try {
      this.storage.setItem(this.saveKey(), JSON.stringify(this.state));
    } catch (e) {
      console.warn('save failed', e);
    }
  }

  saveSettings() {
    this.storage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    this.sound.configure(this.settings);
  }

  // ------------------------------------------------------------ boot
  async start(root) {
    this.root = root;
    this.buildShell();
    if (this.backend.seasons) {
      try { setKnownSeasons(await this.backend.seasons()); } catch { /* offline: built-in list */ }
    }
    this.session = await this.backend.getSession().catch(() => null);
    let state = this.loadLocal();
    if (this.session) {
      state = await this.pickCloudOrLocal(state);
    }
    this.useState(state ?? createState(this.now()), true);
    this.tutorial = new Tutorial(this);
    this.go(location.hash.replace('#', '') || 'factory', false);
    this.startLoop();
    this.backend.onNotification?.((n) => this.onNotification(n));
    this.backend.onAuthChange?.((session) => this.onAuthChange(session));
    if (this.session) this.afterLogin();
    window.addEventListener('hashchange', () => this.go(location.hash.replace('#', '') || 'factory', false));
    this.emit();
  }

  /** Install a save, catch up with the time since it was saved, show summaries. */
  useState(state, showWelcome) {
    const before = state.seasonId;
    const { state: s, summary, seasonEnded } = catchUp(state, this.now(), {});
    this.state = s;
    this.visual = { madeConsumed: 0, packedConsumed: 0 };
    this.persist();
    if (seasonEnded) this.showSeasonEnd(seasonEnded, before);
    else if (showWelcome && summary && summary.seconds >= CONFIG.offline.minSecondsForSummary) this.showWelcomeBack(summary);
  }

  buildShell() {
    const r = this.root;
    r.innerHTML = `
      <a class="skip-link" href="#main">${esc(t('skip_to_game'))}</a>
      <header class="hud" role="banner">
        <div class="hud-item" title="${esc(t('gingerbread'))}">${icon('gingerbread')}<span class="sr-only">${esc(t('gingerbread'))}</span><b data-hud="gb">0</b></div>
        <div class="hud-item" title="${esc(t('stars'))}">${icon('star')}<span class="sr-only">${esc(t('stars'))}</span><b data-hud="stars">0</b></div>
        <div class="hud-item hud-season" title="${esc(t('season_ends_in'))}">${icon('clock')}<span class="sr-only">${esc(t('season_ends_in'))}</span><b data-hud="season">0</b></div>
        <button class="hud-sound" data-action="toggle-mute" aria-label="${esc(t('toggle_sound'))}"></button>
      </header>
      <div class="banners" aria-live="polite"></div>
      <div class="layout">
        <main id="main" tabindex="-1">
          ${SCREENS.map((s) => `<section class="screen" data-screen="${s}" hidden aria-labelledby="h-${s}"></section>`).join('')}
        </main>
        <aside class="side" aria-label="${esc(t('side_panel'))}">
          <section class="side-letters"></section>
          <section class="side-friends"></section>
        </aside>
      </div>
      <nav class="tabbar" aria-label="${esc(t('navigation'))}">
        ${SCREENS.map((s) => `<a href="#${s}" data-nav="${s}">${icon({ factory: 'factory', lab: 'lab', letters: 'letter', friends: 'friends', more: 'more' }[s])}<span>${esc(t('nav_' + s))}</span><i class="badge" data-badge="${s}" hidden></i></a>`).join('')}
      </nav>
      <div class="toasts" role="status" aria-live="polite"></div>
      <dialog class="modal" aria-labelledby="modal-title"></dialog>
      <div class="tutorial-layer" hidden></div>`;
    r.addEventListener('submit', (e) => e.preventDefault());
    r.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (btn && !btn.disabled) this.onAction(btn.dataset.action, btn.dataset, e, btn);
      this.sound.unlock();
    });
    const factory = new FactoryView(this);
    this.views = {
      factory,
      lab: new LabView(this),
      letters: new LettersView(this),
      friends: new FriendsView(this),
      more: new MoreView(this),
    };
    for (const s of SCREENS) this.views[s].mount($(`[data-screen="${s}"]`, r));
    this.sideLetters = new LettersView(this, { compact: true });
    this.sideLetters.mount($('.side-letters', r));
    this.sideFriends = new FriendsView(this, { compact: true });
    this.sideFriends.mount($('.side-friends', r));
    this.updateSoundButton();
  }

  go(screen, push = true) {
    if (!SCREENS.includes(screen)) screen = 'factory';
    this.screen = screen;
    for (const el of $$('.screen', this.root)) el.hidden = el.dataset.screen !== screen;
    for (const a of $$('[data-nav]', this.root)) {
      if (a.dataset.nav === screen) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    this.root.dataset.screen = screen;
    if (push && location.hash !== `#${screen}`) history.replaceState(null, '', `#${screen}`);
    this.views[screen].show?.();
    this.render(null, true);
    this.tutorial?.onScreen(screen);
  }

  // ------------------------------------------------------------ loop
  startLoop() {
    let last = this.now();
    const run = () => {
      if (document.hidden) return;
      const now = this.now();
      let dt = (now - last) / 1000;
      last = now;
      if (dt <= 0) return;
      if (dt > 5) {
        // the timer was throttled: treat as offline time
        const { summary } = catchUp(this.state, now, {});
        if (summary && summary.seconds >= CONFIG.offline.minSecondsForSummary) this.showWelcomeBack(summary);
        return;
      }
      this.advance(dt, now);
    };
    this.timer = setInterval(run, TICK_MS);
    this.saveTimer = setInterval(() => this.persist(), 5000);
    this.syncTimer = setInterval(() => this.sync(), CONFIG.sync.intervalSeconds * 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.persist();
        this.sync({ beacon: true });
      } else {
        const { state, summary, seasonEnded } = catchUp(this.state, this.now(), {});
        const prevSeason = this.state.seasonId;
        this.state = state;
        last = this.now();
        if (seasonEnded) this.showSeasonEnd(seasonEnded, prevSeason);
        else if (summary && summary.seconds >= CONFIG.offline.minSecondsForSummary) this.showWelcomeBack(summary);
        this.render(null, true);
        this.sync();
      }
    });
    window.addEventListener('pagehide', () => { this.persist(); this.sync({ beacon: true }); });
  }

  advance(dt, now) {
    const s = this.state;
    const packedBefore = s.bufPacked.length;
    if (seasonAt(now).id !== s.seasonId) {
      const prev = s.seasonId;
      const { state, seasonEnded } = catchUp(s, now, {});
      this.state = state;
      if (seasonEnded) this.showSeasonEnd(seasonEnded, prev);
      return;
    }
    const out = tick(s, dt, now);
    this.visual.madeConsumed += out.packed;
    this.visual.packedConsumed += Math.max(0, packedBefore + out.packed - s.bufPacked.length);
    this.handleOut(out);
    this.render(out);
  }

  handleOut(out) {
    for (const d of out.departures) this.sound.play('sleigh');
    if (out.lettersDone) for (const l of out.lettersDone) {
      this.sound.play('coin');
      toast(this, t('toast_letter_done', { kid: l.letter.kid, gb: formatNumber(l.reward.gb, getLanguage()), stars: formatNumber(l.reward.stars, getLanguage()) }), 'success');
    }
    if (out.newLetters) for (const l of out.newLetters) {
      this.sound.play('letter');
      toast(this, t(l.kind === 'golden' ? 'toast_letter_golden' : l.kind === 'rush' ? 'toast_letter_rush' : 'toast_letter_new', { kid: l.letter?.kid ?? l.kid }));
    }
    if (out.researchDone) for (const id of out.researchDone) {
      this.sound.play('fanfare');
      toast(this, t('toast_research_done', { name: t(`r_${id}`) }), 'success');
    }
    if (out.eventStarted) {
      this.sound.play('event');
      toast(this, `${t('ev_' + out.eventStarted)}: ${t('ev_' + out.eventStarted + '_desc')}`, 'event');
    }
    if (out.achievements?.length) for (const a of out.achievements) {
      this.sound.play('fanfare');
      toast(this, t('toast_achievement', { name: t('ach_' + a) }), 'success');
    }
    if (out.autoMoved) toast(this, t('toast_auto_moved', { from: t('target_' + out.autoMoved.from), to: t('target_' + out.autoMoved.to) }));
    const jam = this.state.jam.make || this.state.jam.pack;
    if (jam && !this._jam) this.sound.play('jam');
    this._jam = jam;
  }

  // ------------------------------------------------------------ rendering
  render(out = null, full = false) {
    const s = this.state;
    const lang = getLanguage();
    const now = this.now();
    setText($('[data-hud="gb"]', this.root), formatNumber(s.gb, lang));
    setText($('[data-hud="stars"]', this.root), formatNumber(s.stars, lang));
    setText($('[data-hud="season"]', this.root), formatDuration(secondsLeft(seasonAt(now), now), lang));
    const lettersBadge = $('[data-badge="letters"]', this.root);
    lettersBadge.hidden = !s.letters.open.length;
    setText(lettersBadge, s.letters.open.length);
    const friendsBadge = $('[data-badge="friends"]', this.root);
    const unread = this.unreadCount ?? 0;
    friendsBadge.hidden = !unread;
    setText(friendsBadge, unread);
    this.renderBanners(now);
    const v = this.views[this.screen];
    v.update(out, full);
    if (this.isWide()) {
      this.sideLetters.update(out, full);
      this.sideFriends.update(out, full);
    }
    this.tutorial?.update();
  }

  isWide() {
    return globalThis.matchMedia?.('(min-width: 1000px)').matches;
  }

  renderBanners(now) {
    const s = this.state;
    const parts = [];
    const ev = s.events.active && s.events.active.until > now ? s.events.active : null;
    if (ev) parts.push(`<div class="banner banner-event">${icon('bell')}<span><b>${esc(t('ev_' + ev.id))}</b> ${esc(t('ev_' + ev.id + '_desc'))} · ${formatDuration((ev.until - now) / 1000)}</span></div>`);
    const trend = trendAt(now);
    if (trend.phase === 'active') parts.push(`<div class="banner banner-trend">${icon('flame')}<span>${esc(t('trend_active', { gift: t('gift_' + trend.gift) }))} · ${formatDuration((trend.endsAt - now) / 1000)}</span></div>`);
    else if (trend.phase === 'warning') parts.push(`<div class="banner banner-trend">${icon('flame')}<span>${esc(t('trend_soon', { gift: t('gift_' + trend.gift), time: formatDuration((trend.startsAt - now) / 1000) }))}</span></div>`);
    const season = seasonAt(now);
    if (now >= season.endMs - CONFIG.season.finalSprintSeconds * 1000) parts.push(`<div class="banner banner-sprint">${icon('star')}<span>${esc(t('final_sprint'))} · ${formatDuration(secondsLeft(season, now))}</span></div>`);
    for (const b of s.buffs) {
      if (b.until <= now) continue;
      if (b.kind === 'cocoa') parts.push(`<div class="banner banner-cocoa">${icon('cocoa')}<span>${esc(t('buff_cocoa', { name: b.from ?? '' }))} · ${formatDuration((b.until - now) / 1000)}</span></div>`);
      if (b.kind === 'boost') parts.push(`<div class="banner banner-boost">${icon('star')}<span>${esc(t('buff_boost'))} · ${formatDuration((b.until - now) / 1000)}</span></div>`);
      if (b.kind === 'snow' && !b.cleared) parts.push(`<div class="banner banner-snow">${icon('snowball')}<span>${esc(t('buff_snow', { name: b.from ?? '?' }))} · ${formatDuration((b.until - now) / 1000)}</span></div>`);
    }
    const el = $('.banners', this.root);
    const html = parts.join('');
    if (el._html !== html) { el.innerHTML = html; el._html = html; }
  }

  // ------------------------------------------------------------ actions
  onAction(action, data, event, el) {
    const handler = this.actions[action];
    if (handler) handler.call(this, data, event, el);
    else for (const v of Object.values(this.views)) v.onAction?.(action, data, event, el);
  }

  /** Run a core action, give feedback, persist, re-render. */
  act(fn, ...args) {
    const err = fn(this.state, ...args);
    if (err) {
      this.sound.play('error');
      toast(this, t('err_' + err), 'error');
    } else {
      this.sound.play('click');
      this.persist();
    }
    this.render(null, true);
    this.emit();
    return err;
  }

  actions = {
    'toggle-mute'() {
      this.settings.muted = !this.settings.muted;
      this.saveSettings();
      this.updateSoundButton();
    },
    'close-modal'() {
      closeModal(this);
    },
  };

  updateSoundButton() {
    const b = $('.hud-sound', this.root);
    if (!b) return;
    b.innerHTML = icon(this.settings.muted ? 'mute' : 'sound');
    b.setAttribute('aria-pressed', String(!this.settings.muted));
  }

  onChange(fn) {
    this.listeners.add(fn);
  }

  emit() {
    for (const fn of this.listeners) fn(this);
  }

  // ------------------------------------------------------------ summaries
  showWelcomeBack(summary) {
    const lang = getLanguage();
    const research = summary.research.map((id) => `<li>${esc(t('r_' + id))}</li>`).join('');
    openModal(this, {
      title: t('welcome_back'),
      body: `
        <p>${esc(t('welcome_back_text', { time: formatDuration(summary.seconds, lang) }))}</p>
        <ul class="summary">
          <li>${icon('star')} <b>+${formatNumber(summary.stars, lang)}</b> ${esc(t('stars'))}</li>
          <li>${icon('gingerbread')} <b>+${formatNumber(summary.gb, lang)}</b> ${esc(t('gingerbread'))}</li>
          <li>${icon('sleigh')} <b>${formatNumber(summary.sleighs, lang)}</b> ${esc(t('sleighs_flew'))} · ${formatNumber(summary.gifts, lang)} ${esc(t('gifts'))}</li>
        </ul>
        ${summary.capped ? `<p class="hint">${esc(t('offline_capped'))}</p>` : ''}
        ${research ? `<p>${esc(t('research_finished'))}</p><ul>${research}</ul>` : ''}`,
      actions: [{ label: t('lets_go'), action: 'close-modal', primary: true }],
    });
  }

  async showSeasonEnd(info, prevSeasonId) {
    let podium = null;
    try { podium = await this.backend.seasonPodium?.(prevSeasonId); } catch { podium = null; }
    const lang = getLanguage();
    const list = (rows) => rows?.length
      ? `<ol class="podium">${rows.slice(0, 3).map((r, i) => `<li class="p${i + 1}"><span class="place">${i + 1}</span><b>${esc(r.username)}</b><small>${formatNumber(r.stars, lang)} ★</small></li>`).join('')}</ol>`
      : `<p class="hint">${esc(t('podium_offline'))}</p>`;
    openModal(this, {
      title: t('season_over'),
      body: `
        <p>${esc(t('season_over_text', { stars: formatNumber(info.stars, lang), dust: info.stardust }))}</p>
        <h3>${esc(t('podium_global'))}</h3>${list(podium?.global)}
        ${podium?.groups?.length ? podium.groups.map((g) => `<h3>${esc(g.name)}</h3>${list(g.rows)}`).join('') : ''}
        <p>${esc(t('new_season_text'))}</p>`,
      actions: [{ label: t('start_new_season'), action: 'close-modal', primary: true }],
    });
    this.sound.play('fanfare');
  }

  // ------------------------------------------------------------ cloud
  async pickCloudOrLocal(local) {
    try {
      const cloud = await this.backend.loadSave();
      if (!cloud?.save) return local;
      const remote = migrate(cloud.save, this.now());
      remote.stars = Math.min(remote.stars, Number(cloud.acceptedStars ?? remote.stars));
      if (typeof cloud.stardust === 'number') remote.stardust = cloud.stardust;
      if (!local || local.seasonId !== remote.seasonId) return remote.seasonId >= (local?.seasonId ?? -1) ? remote : local;
      // same season: the further one wins, ties go to the newer save
      if (remote.stars > local.stars || (remote.stars === local.stars && remote.savedAt > local.savedAt)) return remote;
      return local;
    } catch {
      return local;
    }
  }

  async sync({ beacon = false } = {}) {
    if (!this.session || !this.backend.available || this.syncState.pending) return;
    this.syncState.pending = true;
    try {
      this.persist();
      const res = await this.backend.sync(this.state, factoryView(this.state), { beacon });
      if (res && !beacon) this.applySyncResult(res);
      this.syncState.lastOk = this.now();
      this.syncState.lastError = null;
    } catch (e) {
      this.syncState.lastError = String(e.message || e);
    } finally {
      this.syncState.pending = false;
      this.emit();
    }
  }

  applySyncResult(res) {
    const s = this.state;
    this.syncState.accepted = res;
    const accepted = Number(res.acceptedStars);
    if (res.status === 'clamped' && Number.isFinite(accepted) && accepted < s.stars) {
      s.stars = accepted;
      toast(this, t('sync_clamped'), 'error');
    }
    if (res.status === 'rejected') toast(this, t('sync_rejected'), 'error');
    if (res.status === 'season_mismatch' && this.backend.seasons) {
      this.backend.seasons().then((list) => { setKnownSeasons(list); }).catch(() => {});
    }
    if (typeof res.stardust === 'number' && res.stardust !== s.stardust) s.stardust = res.stardust;
    if (Array.isArray(res.effects)) this.applyEffects(res.effects);
    if (typeof res.unread === 'number') this.unreadCount = res.unread;
  }

  /** Server-side friend effects (hot chocolate, snowballs) become local buffs. */
  applyEffects(effects) {
    const s = this.state;
    for (const e of effects) {
      const id = `fx-${e.id}`;
      if (s.buffs.some((b) => b.id === id)) continue;
      const until = Date.parse(e.until);
      if (until <= this.now()) continue;
      s.buffs.push({ id, kind: e.kind === 'cocoa' ? 'cocoa' : 'snow', until, from: e.from, actionId: e.id, cleared: !!e.cleared, taps: 0 });
      if (e.kind === 'snowball' && !e.cleared) this.sound.play('splat');
    }
  }

  onNotification(n) {
    this.unreadCount = (this.unreadCount ?? 0) + 1;
    const text = t('notif_' + n.kind, n.payload ?? {});
    toast(this, text, n.kind === 'snowball' ? 'error' : 'info');
    if (n.kind === 'snowball' || n.kind === 'cocoa') this.refreshEffects();
    this.views.friends.onNotification?.(n);
    this.render(null, true);
  }

  async refreshEffects() {
    try {
      const effects = await this.backend.myEffects();
      this.applyEffects(effects);
    } catch { /* offline: next sync will catch up */ }
  }

  async onAuthChange(session) {
    if (!session && this.session) {
      this.session = null;
      this.useState(this.loadLocal() ?? createState(this.now()), false);
      this.emit();
      this.render(null, true);
    }
  }

  /** After login/registration: load the cloud save (or upload the guest save). */
  async adoptSession(session, { importGuest = false } = {}) {
    const guest = this.state;
    this.persist();
    this.session = session;
    let state = this.loadLocal();
    const cloud = await this.backend.loadSave().catch(() => null);
    if (cloud?.save) state = await this.pickCloudOrLocal(state);
    else if (importGuest) state = guest;
    this.useState(state ?? createState(this.now()), false);
    this.persist();
    await this.sync();
    this.afterLogin();
    this.emit();
    this.render(null, true);
  }

  afterLogin() {
    this.refreshEffects();
    this.backend.subscribe?.(this.session.userId);
  }

  async logout() {
    await this.sync();
    await this.backend.logout();
    this.session = null;
    this.useState(this.loadLocal() ?? createState(this.now()), false);
    this.emit();
    this.render(null, true);
  }

  income() {
    return incomePerMinute(this.state);
  }
}
