// Friends: leaderboards, groups with goals, hot chocolate, snowballs,
// factory visits and the in-game inbox.
import { CONFIG } from '../config.js';
import { $, esc, setHTML } from './dom.js';
import { t, getLanguage } from './i18n.js';
import { icon, elf, gift, machine } from './sprites.js';
import { formatNumber, formatDuration } from '../core/format.js';
import { openModal, closeModal, toast } from './modal.js';
import { grantItem } from '../core/wardrobe.js';

const BOARDS = ['total', 'fastest', 'weekly', 'group'];

export class FriendsView {
  constructor(app, { compact = false } = {}) {
    this.app = app;
    this.compact = compact;
    this.tab = 'boards';
    this.board = 'total';
    this.data = { boards: {}, groups: [], members: {}, inbox: [], hall: [], daily: {} };
    this.groupId = null;
    this.loading = false;
    this.error = null;
    app.onChange(() => this.refreshSoon());
  }

  mount(root) {
    this.root = root;
    root.innerHTML = `<div data-f="content"></div>`;
    this.uid = Math.random().toString(36).slice(2, 7);
  }

  show() {
    this.load();
    clearInterval(this.poll);
    this.poll = setInterval(() => { if (!this.root.closest('[hidden]') || this.compact) this.load(); }, 30000);
  }

  refreshSoon() {
    if (Date.now() - (this._lastLoad || 0) < 5000) return;
    clearTimeout(this._soon);
    this._soon = setTimeout(() => this.load(), 300);
  }

  onNotification(n) {
    if (['overtaken', 'joined', 'goal'].includes(n.kind)) this.load();
    this.data.inbox.unshift({ ...n, read: false });
    this.render();
  }

  async load() {
    const app = this.app;
    if (!app.session || !app.backend.available) { this.render(); return; }
    if (this.loading) return;
    this.loading = true;
    this._lastLoad = Date.now();
    try {
      const b = app.backend;
      const [groups, daily] = await Promise.all([b.myGroups(), b.myDailyActions()]);
      this.data.groups = groups;
      this.data.daily = daily;
      if (!this.groupId || !groups.some((g) => g.id === this.groupId)) this.groupId = groups[0]?.id ?? null;
      const tasks = [];
      const kind = this.board === 'group' ? 'total' : this.board;
      if (this.tab === 'boards') tasks.push(b.leaderboard(kind, { groupId: this.board === 'group' ? this.groupId : null }).then((r) => { this.data.boards[this.board] = r; }));
      if (this.groupId) tasks.push(b.groupMembers(this.groupId).then((r) => { this.data.members[this.groupId] = r; }));
      if (this.tab === 'inbox') tasks.push(b.notifications().then((r) => { this.data.inbox = r; }));
      if (this.tab === 'hall') tasks.push(b.hallOfFame().then((r) => { this.data.hall = r; }));
      await Promise.all(tasks);
      this.error = null;
    } catch (e) {
      this.error = String(e.message || e);
    } finally {
      this.loading = false;
      this.render();
    }
  }

  update(out, full) {
    if (full) this.render();
  }

  render() {
    const app = this.app;
    const el = this.root?.querySelector('[data-f="content"]');
    if (!el) return;
    const h = this.compact ? 'h2' : 'h1';
    const head = `<${h} ${this.compact ? '' : 'id="h-friends"'} class="screen-title">${icon('friends')} ${esc(t('nav_friends'))}</${h}>`;
    if (!app.backend.available) {
      setHTML(el, `${head}<p class="card hint">${esc(t('online_unavailable'))}</p>`);
      return;
    }
    if (!app.session) {
      setHTML(el, `${head}<div class="card guest-card">${elf({ cls: 'elf mini', outfit: { hat: 'hat_beanie' } })}<div><p>${esc(t('guest_friends_text'))}</p><a class="btn btn-primary" href="#more" data-action="open-account">${esc(t('create_account'))}</a></div></div>`);
      return;
    }
    const tabs = ['boards', 'group', 'inbox', 'hall'];
    const tabBar = `<div class="tabs" role="tablist" aria-label="${esc(t('nav_friends'))}">${tabs.map((x) => `<button role="tab" aria-selected="${this.tab === x}" data-action="friends-tab" data-tab="${x}">${esc(t('ftab_' + x))}${x === 'inbox' && app.unreadCount ? ` <i class="badge">${app.unreadCount}</i>` : ''}</button>`).join('')}</div>`;
    let body = '';
    if (this.tab === 'boards') body = this.renderBoards();
    if (this.tab === 'group') body = this.renderGroup();
    if (this.tab === 'inbox') body = this.renderInbox();
    if (this.tab === 'hall') body = this.renderHall();
    const err = this.error ? `<p class="card error">${esc(t('online_error'))}</p>` : '';
    setHTML(el, head + tabBar + err + body);
  }

  renderBoards() {
    const lang = getLanguage();
    const me = this.app.session?.userId;
    const seg = `<div class="segmented" role="group" aria-label="${esc(t('leaderboards'))}">${BOARDS.map((b) => `<button aria-pressed="${this.board === b}" data-action="board" data-board="${b}">${esc(t('board_' + b))}</button>`).join('')}</div>`;
    const groupPicker = this.board === 'group' ? this.groupPicker() : '';
    const rows = this.data.boards[this.board];
    if (this.board === 'group' && !this.groupId) return seg + `<p class="card hint">${esc(t('no_group_yet'))}</p>`;
    if (!rows) return seg + groupPicker + `<p class="hint">${esc(t('loading'))}</p>`;
    if (!rows.length) return seg + groupPicker + `<p class="card hint">${esc(t('board_empty'))}</p>`;
    const value = (r) => this.board === 'fastest' ? `${formatNumber(r.sps, lang)}/s` : this.board === 'weekly' ? formatNumber(r.weekly, lang) : formatNumber(r.stars, lang);
    return seg + groupPicker + `<ol class="board">${rows.map((r) => `<li class="${r.user_id === me ? 'me' : ''} ${r.rank <= 3 ? 'top' + r.rank : ''}"><span class="rank">${r.rank}</span><span class="name">${esc(r.username)}</span><span class="val">${icon(this.board === 'fastest' ? 'flame' : 'star', 'icon tiny')} ${value(r)}</span></li>`).join('')}</ol>
      <p class="hint">${esc(t('board_' + this.board + '_explain'))}</p>`;
  }

  groupPicker() {
    const gs = this.data.groups;
    if (gs.length <= 1) return '';
    return `<div class="chips">${gs.map((g) => `<button class="chip" aria-pressed="${g.id === this.groupId}" data-action="pick-group" data-id="${g.id}">${esc(g.name)}</button>`).join('')}</div>`;
  }

  renderGroup() {
    const lang = getLanguage();
    const g = this.data.groups.find((x) => x.id === this.groupId);
    const forms = `
      <details class="card" ${g ? '' : 'open'}>
        <summary>${esc(t('group_create_or_join'))}</summary>
        <form class="inline-form" data-form="create-group">
          <label for="gname-${this.uid}">${esc(t('group_name'))}</label>
          <input id="gname-${this.uid}" name="name" maxlength="30" required autocomplete="off">
          <button class="btn btn-primary" data-action="create-group">${esc(t('create'))}</button>
        </form>
        <form class="inline-form" data-form="join-group">
          <label for="gcode-${this.uid}">${esc(t('invite_code'))}</label>
          <input id="gcode-${this.uid}" name="code" maxlength="12" required autocomplete="off" autocapitalize="characters">
          <button class="btn" data-action="join-group">${esc(t('join'))}</button>
        </form>
      </details>`;
    if (!g) return this.groupPicker() + forms;
    const members = this.data.members[g.id] ?? [];
    const pct = Math.min(100, (g.goal_progress / Math.max(1, g.goal_target)) * 100);
    const me = this.app.session.userId;
    const d = this.data.daily ?? {};
    const goal = `<div class="card goal">
      <b>${esc(t('group_goal'))}</b>
      <div class="bar big" role="progressbar" aria-valuemin="0" aria-valuemax="${g.goal_target}" aria-valuenow="${Math.floor(g.goal_progress)}" aria-label="${esc(t('group_goal'))}"><i style="width:${pct.toFixed(1)}%"></i></div>
      <small>${formatNumber(g.goal_progress, lang)} / ${formatNumber(g.goal_target, lang)} ${icon('star', 'icon tiny')}</small>
      ${g.goal_reached && !g.claimed ? `<button class="btn btn-primary" data-action="claim-goal" data-id="${g.id}">${esc(t('claim_reward'))}</button>` : ''}
      ${g.claimed ? `<small class="ok">${esc(t('goal_claimed'))}</small>` : `<small>${esc(t('goal_reward_text'))}</small>`}
    </div>`;
    const list = members.map((m) => {
      const self = m.user_id === me;
      return `<li class="member ${self ? 'me' : ''}">
        <span class="name">${esc(m.username)}<small>${formatNumber(m.stars, lang)} ★</small></span>
        ${self ? `<span class="tag">${esc(t('you'))}</span>` : `
        <span class="member-actions">
          <button class="icon-btn" data-action="cocoa" data-id="${m.user_id}" data-name="${esc(m.username)}" ${d.cocoaSent ? 'disabled' : ''} aria-label="${esc(t('send_cocoa_to', { name: m.username }))}" title="${esc(t('send_cocoa_to', { name: m.username }))}">${icon('cocoa')}</button>
          <button class="icon-btn" data-action="snowball" data-id="${m.user_id}" data-name="${esc(m.username)}" ${d.snowballThrown || m.hits_today >= CONFIG.friends.maxHitsPerDay ? 'disabled' : ''} aria-label="${esc(t('throw_snowball_at', { name: m.username }))}" title="${esc(t('throw_snowball_at', { name: m.username }))}">${icon('snowball')}</button>
          <button class="icon-btn" data-action="visit" data-id="${m.user_id}" data-name="${esc(m.username)}" aria-label="${esc(t('visit_factory', { name: m.username }))}" title="${esc(t('visit_factory', { name: m.username }))}">${icon('eye')}</button>
        </span>`}
      </li>`;
    }).join('');
    return this.groupPicker() + `
      <div class="card group-head">
        <h3>${esc(g.name)}</h3>
        <p>${esc(t('invite_code'))}: <code class="code">${esc(g.invite_code)}</code>
          <button class="btn btn-small" data-action="share-code" data-code="${esc(g.invite_code)}" data-name="${esc(g.name)}">${esc(t('share'))}</button></p>
        <small>${esc(t('daily_actions', { cocoa: d.cocoaSent ? t('used') : t('available'), snow: d.snowballThrown ? t('used') : t('available') }))}</small>
      </div>
      ${goal}
      <ul class="members">${list}</ul>
      <button class="btn btn-ghost" data-action="leave-group" data-id="${g.id}">${esc(t('leave_group'))}</button>
      ${forms}`;
  }

  renderInbox() {
    const items = this.data.inbox;
    if (!items.length) return `<p class="card hint">${esc(t('inbox_empty'))}</p>`;
    return `<ul class="inbox">${items.map((n) => `<li class="${n.read ? '' : 'unread'}">${icon({ snowball: 'snowball', cocoa: 'cocoa', overtaken: 'flame', joined: 'friends', goal: 'trophy' }[n.kind] ?? 'bell', 'icon')}<span>${esc(t('notif_' + n.kind, n.payload ?? {}))}<small>${esc(new Date(n.created_at).toLocaleString(getLanguage()))}</small></span></li>`).join('')}</ul>`;
  }

  renderHall() {
    const lang = getLanguage();
    const rows = this.data.hall;
    if (!rows?.length) return `<p class="card hint">${esc(t('hall_empty'))}</p>`;
    const bySeason = new Map();
    for (const r of rows) {
      const key = `${r.season_id}|${r.scope}|${r.group_name ?? ''}`;
      if (!bySeason.has(key)) bySeason.set(key, { ...r, rows: [] });
      bySeason.get(key).rows.push(r);
    }
    return [...bySeason.values()].map((s) => `<div class="card"><h3>${icon('trophy', 'icon tiny')} ${esc(t('season_n', { n: s.season_id }))} · ${esc(s.scope === 'global' ? t('podium_global') : s.group_name)}</h3>
      <ol class="podium">${s.rows.map((r) => `<li class="p${r.rank}"><span class="place">${r.rank}</span><b>${esc(r.username)}</b><small>${formatNumber(r.stars, lang)} ★</small></li>`).join('')}</ol></div>`).join('');
  }

  async onAction(action, data, e, el) {
    const app = this.app;
    const b = app.backend;
    const run = async (fn, okMsg) => {
      try {
        const res = await fn();
        if (okMsg) toast(app, okMsg, 'success');
        app.sound.play('click');
        await this.load();
        return res;
      } catch (err) {
        app.sound.play('error');
        toast(app, t('srv_' + (err.code || 'error'), { msg: err.message }), 'error');
        return null;
      }
    };
    switch (action) {
      case 'friends-tab': this.tab = data.tab; this.render(); this.load(); if (data.tab === 'inbox') { app.unreadCount = 0; b.markNotificationsRead?.().catch(() => {}); } break;
      case 'board': this.board = data.board; this.render(); this.load(); break;
      case 'pick-group': this.groupId = data.id; this.render(); this.load(); break;
      case 'open-account': app.views.more.open('account'); break;
      case 'create-group': {
        e.preventDefault();
        const input = el.closest('form').querySelector('input');
        const name = input.value.trim();
        if (!name) return;
        const g = await run(() => b.createGroup(name), t('group_created'));
        if (g) { this.groupId = g.id; input.value = ''; }
        break;
      }
      case 'join-group': {
        e.preventDefault();
        const input = el.closest('form').querySelector('input');
        const code = input.value.trim().toUpperCase();
        if (!code) return;
        const g = await run(() => b.joinGroup(code), t('group_joined'));
        if (g) { this.groupId = g.id; input.value = ''; }
        break;
      }
      case 'leave-group':
        if (confirmInline(el, t('confirm_leave'))) await run(() => b.leaveGroup(data.id), t('group_left'));
        break;
      case 'share-code': {
        const text = t('share_text', { code: data.code, name: data.name, url: location.origin + location.pathname });
        try {
          if (navigator.share) await navigator.share({ text });
          else { await navigator.clipboard.writeText(data.code); toast(app, t('copied'), 'success'); }
        } catch { /* user cancelled */ }
        break;
      }
      case 'cocoa':
        if (await run(() => b.sendCocoa(this.groupId, data.id), t('cocoa_sent', { name: data.name }))) {
          app.state.lifetime.cocoaSent += 1;
          app.persist();
        }
        break;
      case 'snowball':
        if (await run(() => b.throwSnowball(this.groupId, data.id), t('snowball_thrown', { name: data.name }))) {
          app.state.lifetime.snowballs += 1;
          app.sound.play('splat');
          app.persist();
        }
        break;
      case 'visit': this.visit(data.id, data.name); break;
      case 'claim-goal': {
        const res = await run(() => b.claimGroupGoal(data.id), t('goal_reward_claimed'));
        if (res) {
          app.state.gb += CONFIG.groups.goalRewardGingerbread;
          grantItem(app.state, res.item);
          app.state.groupRewards.push(data.id);
          app.persist();
        }
        break;
      }
      default: break;
    }
  }

  async visit(userId, name) {
    const app = this.app;
    let v;
    try { v = await app.backend.factoryOf(userId); } catch (e) { toast(app, t('online_error'), 'error'); return; }
    if (!v) { toast(app, t('factory_unavailable'), 'error'); return; }
    const lang = getLanguage();
    const a = v.assign ?? {};
    const rows = [...(v.workshops ?? []).map((id) => [t('gift_' + id), a[id] ?? 0, gift(id, 'gift tiny')]), [t('target_pack'), a.pack ?? 0, icon('gear', 'icon tiny')], [t('target_ship'), a.ship ?? 0, icon('sleigh', 'icon tiny')], [t('target_lab'), a.lab ?? 0, icon('lab', 'icon tiny')]];
    const max = Math.max(1, ...rows.map((r) => r[1]));
    openModal(app, {
      title: t('factory_of', { name }),
      wide: true,
      body: `
        <div class="visit-stats">
          <span>${icon('star', 'icon tiny')} ${formatNumber(v.stars, lang)}</span>
          <span>${icon('flame', 'icon tiny')} ${formatNumber(v.bestSps, lang)}/s</span>
          <span>${elf({ cls: 'elf tiny' })} ${v.elves}</span>
          <span>${icon('lab', 'icon tiny')} ${v.research}</span>
          <span>${icon('sleigh', 'icon tiny')} ${formatNumber(v.sleighs, lang)}</span>
        </div>
        <div class="visit-machines">${['make', 'pack', 'ship'].map((st) => `<span>${machine(st, v.machines?.[st] ?? 1)}<small>${esc(t('station_' + st))}</small></span>`).join('')}</div>
        <h3>${esc(t('elf_distribution'))}</h3>
        <ul class="dist">${rows.map(([label, n, ic]) => `<li>${ic}<span>${esc(label)}</span><span class="bar"><i style="width:${(n / max) * 100}%"></i></span><b>${n}</b></li>`).join('')}</ul>
        <h3>${esc(t('star_elves'))}</h3>
        <div class="elf-grid">${(v.starElves ?? []).map((se) => `<figure class="elf-card ${esc(se.rarity)}">${elf({ outfit: se.outfit ?? {}, look: 0, cls: 'elf' })}<figcaption><b>${esc(se.name)}</b><small>${esc(t('trait_' + se.trait))} · ${esc(t('rarity_' + se.rarity))}</small><small>${esc(se.station ? t('target_' + se.station) : t('bench'))}</small></figcaption></figure>`).join('') || `<p class="hint">${esc(t('no_star_elves'))}</p>`}</div>`,
      actions: [{ label: t('close'), action: 'close-modal' }],
    });
  }
}

function confirmInline(el, text) {
  if (el.dataset.confirm === '1') return true;
  el.dataset.confirm = '1';
  const old = el.textContent;
  el.textContent = text;
  setTimeout(() => { el.dataset.confirm = ''; el.textContent = old; }, 4000);
  return false;
}
