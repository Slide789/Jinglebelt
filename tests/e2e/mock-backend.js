// In-browser stand-in for the Supabase backend, used by the Playwright tests.
// It implements the same interface as js/net/backend.js (SupabaseBackend) and
// mirrors the rules of the SQL functions (daily limits, group checks, recovery
// codes), keeping its data in localStorage so reloads behave like a server.
// Test helpers are exposed as window.__mock.
import { BackendError } from '../../js/net/backend.js';
import { validateUsername, normaliseRecoveryCode } from '../../js/core/names.js';
import { berlinDay, weekStart } from '../../js/core/season.js';
import { CONFIG } from '../../js/config.js';

const KEY = 'jb.mockdb';
const SESSION = 'jb.mocksession';

function load() {
  return JSON.parse(localStorage.getItem(KEY) || 'null') ?? { users: {}, saves: {}, board: {}, groups: {}, members: [], actions: [], notes: [], seq: 1 };
}

function uid() {
  return crypto.randomUUID();
}

export class MockBackend {
  available = true;

  constructor() {
    this.db = load();
    this.handlers = [];
    this.boardHandlers = [];
    globalThis.__mock = this.helpers();
  }

  save() { localStorage.setItem(KEY, JSON.stringify(this.db)); }
  me() { return JSON.parse(localStorage.getItem(SESSION) || 'null'); }
  need() {
    const s = this.me();
    if (!s) throw new BackendError('not_authenticated');
    return s;
  }
  byName(name) { return Object.entries(this.db.users).find(([, u]) => u.username.toLowerCase() === name.toLowerCase()); }
  isMember(g, u) { return this.db.members.some((m) => m.group === g && m.user === u); }
  notify(user, kind, payload) {
    const n = { id: this.db.seq++, user, kind, payload, created_at: new Date().toISOString(), read: false };
    this.db.notes.push(n);
    this.save();
    if (this.me()?.userId === user) this.handlers.forEach((h) => h(n));
  }
  code() { return `SNOW-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}-ELF-${String(Math.floor(Math.random() * 100)).padStart(2, '0')}`; }

  // ---- auth
  async getSession() { return this.me(); }
  onAuthChange() {}
  async register(username, password) {
    if (validateUsername(username)) throw new BackendError('username_invalid');
    if (this.byName(username)) throw new BackendError('username_taken');
    const id = uid();
    const code = this.code();
    this.db.users[id] = { username, password, code: normaliseRecoveryCode(code), created: Date.now() };
    this.save();
    return { session: await this.login(username, password), recoveryCode: code };
  }
  async login(username, password) {
    const hit = this.byName(username);
    if (!hit || hit[1].password !== password) throw new BackendError('invalid_login');
    const s = { userId: hit[0], username: hit[1].username };
    localStorage.setItem(SESSION, JSON.stringify(s));
    return s;
  }
  async logout() { localStorage.removeItem(SESSION); }
  async recover(username, code, password) {
    const hit = this.byName(username);
    if (!hit || hit[1].code !== normaliseRecoveryCode(code)) throw new BackendError('invalid_code');
    const next = this.code();
    hit[1].password = password;
    hit[1].code = normaliseRecoveryCode(next);
    this.save();
    return { recoveryCode: next };
  }
  async regenerateRecoveryCode() {
    const s = this.need();
    const next = this.code();
    this.db.users[s.userId].code = normaliseRecoveryCode(next);
    this.save();
    return next;
  }
  async deleteAccount() {
    const s = this.need();
    delete this.db.users[s.userId];
    delete this.db.saves[s.userId];
    delete this.db.board[s.userId];
    this.db.members = this.db.members.filter((m) => m.user !== s.userId);
    this.save();
  }

  // ---- saves
  async loadSave() {
    const s = this.need();
    const sv = this.db.saves[s.userId];
    return sv ? { save: sv.data, acceptedStars: sv.data.stars } : null;
  }
  async sync(state, view) {
    const s = this.need();
    const now = Date.now();
    const prev = this.db.board[s.userId];
    const week = weekStart(now);
    const stars = Math.max(prev?.stars ?? 0, Math.floor(state.stars));
    this.db.saves[s.userId] = { data: { ...state, stars }, view };
    this.db.board[s.userId] = {
      username: s.username, stars, sps: Math.max(prev?.sps ?? 0, state.sps?.best ?? 0),
      week, weekly: prev && prev.week === week ? prev.weekly + (stars - prev.stars) : stars,
    };
    this.save();
    return { status: 'ok', acceptedStars: stars, effects: await this.myEffects(), unread: this.db.notes.filter((n) => n.user === s.userId && !n.read).length };
  }

  // ---- boards
  async leaderboard(kind, { groupId = null } = {}) {
    let rows = Object.entries(this.db.board).map(([user_id, r]) => ({ user_id, username: r.username, stars: r.stars, sps: r.sps, weekly: r.weekly }));
    if (groupId) rows = rows.filter((r) => this.isMember(groupId, r.user_id));
    const key = kind === 'fastest' ? 'sps' : kind === 'weekly' ? 'weekly' : 'stars';
    rows.sort((a, b) => b[key] - a[key]);
    return rows.map((r, i) => ({ ...r, rank: i + 1 }));
  }
  async hallOfFame() { return []; }
  async seasonPodium() { return null; }

  // ---- groups
  async myGroups() {
    const s = this.need();
    return this.db.members.filter((m) => m.user === s.userId).map((m) => {
      const g = this.db.groups[m.group];
      const members = this.db.members.filter((x) => x.group === g.id);
      return {
        id: g.id, name: g.name, invite_code: g.code, member_count: members.length,
        goal_target: CONFIG.groups.goalPerMember * Math.max(3, members.length),
        goal_progress: members.reduce((sum, x) => sum + (this.db.board[x.user]?.stars ?? 0), 0),
        goal_reached: false, claimed: false,
      };
    });
  }
  async createGroup(name) {
    const s = this.need();
    const id = uid();
    const code = Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[01OI]/g, 'X');
    this.db.groups[id] = { id, name, code };
    this.db.members.push({ group: id, user: s.userId });
    this.save();
    return { id, name, invite_code: code };
  }
  async joinGroup(code, userId = this.need().userId) {
    const g = Object.values(this.db.groups).find((x) => x.code === code.toUpperCase());
    if (!g) throw new BackendError('group_not_found');
    if (this.isMember(g.id, userId)) throw new BackendError('already_member');
    this.db.members.push({ group: g.id, user: userId });
    this.save();
    for (const m of this.db.members.filter((x) => x.group === g.id && x.user !== userId)) this.notify(m.user, 'joined', { name: this.db.users[userId].username, group: g.name });
    return { id: g.id, name: g.name, invite_code: g.code };
  }
  async leaveGroup(groupId) {
    const s = this.need();
    this.db.members = this.db.members.filter((m) => !(m.group === groupId && m.user === s.userId));
    this.save();
  }
  async groupMembers(groupId) {
    const s = this.need();
    if (!this.isMember(groupId, s.userId)) throw new BackendError('not_member');
    const day = berlinDay(Date.now());
    return this.db.members.filter((m) => m.group === groupId).map((m) => ({
      user_id: m.user, username: this.db.users[m.user]?.username ?? '?', stars: this.db.board[m.user]?.stars ?? 0, sps: 0,
      hits_today: this.db.actions.filter((a) => a.to === m.user && a.kind === 'snowball' && a.day === day).length,
    })).sort((a, b) => b.stars - a.stars);
  }
  async claimGroupGoal() { throw new BackendError('goal_not_reached'); }

  // ---- friend actions
  async myDailyActions() {
    const s = this.need();
    const day = berlinDay(Date.now());
    const mine = this.db.actions.filter((a) => a.from === s.userId && a.day === day);
    return { cocoaSent: mine.some((a) => a.kind === 'cocoa'), snowballThrown: mine.some((a) => a.kind === 'snowball') };
  }
  act(kind, groupId, to, from = this.need().userId) {
    if (to === from) throw new BackendError('self');
    if (!this.isMember(groupId, from)) throw new BackendError('not_member');
    if (!this.isMember(groupId, to)) throw new BackendError('not_same_group');
    const day = berlinDay(Date.now());
    if (this.db.actions.some((a) => a.from === from && a.kind === kind && a.day === day)) throw new BackendError('daily_limit');
    if (kind === 'snowball' && this.db.actions.filter((a) => a.to === to && a.kind === 'snowball' && a.day === day).length >= CONFIG.friends.maxHitsPerDay) throw new BackendError('target_limit');
    const secs = kind === 'cocoa' ? CONFIG.friends.cocoaSeconds : CONFIG.friends.snowballSeconds;
    const a = { id: this.db.seq++, kind, from, to, day, until: new Date(Date.now() + secs * 1000).toISOString(), cleared: false };
    this.db.actions.push(a);
    this.save();
    this.notify(to, kind, { name: this.db.users[from].username });
    return { id: a.id };
  }
  async sendCocoa(groupId, to) { return this.act('cocoa', groupId, to); }
  async throwSnowball(groupId, to) { return this.act('snowball', groupId, to); }
  async shovelSnow(id) {
    const s = this.need();
    const a = this.db.actions.find((x) => x.id === id && x.to === s.userId);
    if (a) { a.cleared = true; this.save(); }
  }
  async myEffects() {
    const s = this.need();
    return this.db.actions.filter((a) => a.to === s.userId && Date.parse(a.until) > Date.now())
      .map((a) => ({ id: a.id, kind: a.kind, from: this.db.users[a.from]?.username, until: a.until, cleared: a.cleared }));
  }
  async factoryOf(userId) { return this.db.saves[userId]?.view ?? null; }
  async notifications() {
    const s = this.need();
    return this.db.notes.filter((n) => n.user === s.userId).reverse();
  }
  async markNotificationsRead() {
    const s = this.need();
    for (const n of this.db.notes) if (n.user === s.userId) n.read = true;
    this.save();
  }
  onNotification(cb) { this.handlers.push(cb); }
  onLeaderboard(cb) { this.boardHandlers.push(cb); }
  subscribe() {}

  // ---- test helpers
  helpers() {
    return {
      addUser: (username, stars = 0) => {
        const id = uid();
        this.db.users[id] = { username, password: 'password123', code: 'X' };
        this.db.board[id] = { username, stars, sps: 1, week: weekStart(Date.now()), weekly: stars };
        this.db.saves[id] = { data: {}, view: { stars, elves: 12, assign: { teddy: 4, pack: 3, ship: 3, lab: 2 }, workshops: ['teddy'], machines: { make: 2, pack: 1, ship: 1 }, starElves: [], research: 1, sleighs: 20, bestSps: 1 } };
        this.save();
        return id;
      },
      joinAs: (username, code) => this.joinGroup(code, this.byName(username)[0]),
      throwAs: (username, targetName) => {
        const from = this.byName(username)[0];
        const to = this.byName(targetName)[0];
        const g = this.db.members.find((m) => m.user === from && this.isMember(m.group, to)).group;
        return this.act('snowball', g, to, from);
      },
      db: () => this.db,
    };
  }
}
