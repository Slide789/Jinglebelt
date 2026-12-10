// The online backend behind one small interface. The game talks only to this
// interface, so it runs without Supabase (offline guest mode) and the end-to-end
// tests can swap in a mock implementation.
import { usernameToEmail } from '../core/names.js';

export class BackendError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

/** Used when no Supabase project is configured: guest mode only. */
export class OfflineBackend {
  available = false;
  async getSession() { return null; }
  async loadSave() { return null; }
  async sync() { return null; }
  async hallOfFame() { return []; }
}

/** Map database / auth errors to short codes the UI can translate. */
function toError(err) {
  if (!err) return new BackendError('error');
  const msg = String(err.message || err.error_description || err);
  const m = msg.match(/JB:([a-z_]+)/);
  if (m) return new BackendError(m[1], msg);
  if (/invalid login credentials/i.test(msg) || err.code === 'invalid_credentials') return new BackendError('invalid_login', msg);
  if (/fetch|network|Failed to fetch/i.test(msg)) return new BackendError('network', msg);
  if (/rate limit|too many/i.test(msg) || err.status === 429) return new BackendError('rate_limited', msg);
  return new BackendError(err.code && /^[a-z_]+$/.test(err.code) ? err.code : 'error', msg);
}

export class SupabaseBackend {
  available = true;

  constructor(config, createClient) {
    this.config = config;
    this.client = createClient(config.url, config.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'jb.auth', detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 5 } },
    });
    this.notifyHandlers = [];
    this.boardHandlers = [];
    this.session = null;
  }

  sessionFrom(s) {
    if (!s?.user) return null;
    this.session = s;
    return { userId: s.user.id, username: s.user.user_metadata?.username ?? s.user.email.split('@')[0] };
  }

  async rpc(name, args = {}) {
    const { data, error } = await this.client.rpc(name, args);
    if (error) throw toError(error);
    return data;
  }

  async fn(body) {
    const res = await fetch(`${this.config.url}/functions/v1/account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: this.config.publishableKey },
      body: JSON.stringify(body),
    }).catch((e) => { throw new BackendError('network', e.message); });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new BackendError(data.error || (res.status === 429 ? 'rate_limited' : 'error'), data.message);
    return data;
  }

  // ---------------------------------------------------------------- auth
  async getSession() {
    const { data } = await this.client.auth.getSession();
    return this.sessionFrom(data.session);
  }

  onAuthChange(cb) {
    this.client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') cb(null);
      else if (session) this.sessionFrom(session);
    });
  }

  async register(username, password) {
    const res = await this.fn({ action: 'register', username, password });
    const session = await this.login(username, password);
    return { session, recoveryCode: res.recoveryCode };
  }

  async login(username, password) {
    const { data, error } = await this.client.auth.signInWithPassword({ email: usernameToEmail(username, this.config.playerEmailDomain), password });
    if (error) throw toError(error);
    return this.sessionFrom(data.session);
  }

  async logout() {
    this.unsubscribe();
    await this.client.auth.signOut();
    this.session = null;
  }

  recover(username, code, password) {
    return this.fn({ action: 'recover', username, code, password });
  }

  regenerateRecoveryCode() { return this.rpc('regenerate_recovery_code'); }

  async deleteAccount() {
    await this.rpc('delete_my_account');
    this.unsubscribe();
  }

  // ---------------------------------------------------------------- saves
  async loadSave() {
    const r = await this.rpc('load_save');
    return r ? { save: r.save, acceptedStars: r.accepted_stars, stardust: r.stardust } : null;
  }

  async sync(save, view, { beacon = false } = {}) {
    const args = { p_save: save, p_view: view };
    if (beacon && this.session?.access_token) {
      // the page is closing: fire-and-forget request that survives unload
      fetch(`${this.config.url}/rest/v1/rpc/sync_progress`, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', apikey: this.config.publishableKey, Authorization: `Bearer ${this.session.access_token}` },
        body: JSON.stringify(args),
      }).catch(() => {});
      return null;
    }
    const r = await this.rpc('sync_progress', args);
    return { status: r.status, acceptedStars: r.accepted_stars, effects: r.effects ?? [], unread: r.unread ?? 0, stardust: r.stardust };
  }

  async seasons() {
    const rows = await this.rpc('get_seasons');
    return rows.map((r) => ({ id: r.id, key: r.key, start: r.starts_at, end: r.ends_at }));
  }

  // ---------------------------------------------------------------- boards
  leaderboard(kind, { groupId = null, limit = 50 } = {}) {
    return this.rpc('get_leaderboard', { p_kind: kind, p_group: groupId, p_limit: limit });
  }

  hallOfFame() { return this.rpc('get_hall_of_fame'); }

  seasonPodium(seasonId) { return this.rpc('season_podium', { p_season: seasonId }); }

  // ---------------------------------------------------------------- groups
  myGroups() { return this.rpc('my_groups'); }
  createGroup(name) { return this.rpc('create_group', { p_name: name }); }
  joinGroup(code) { return this.rpc('join_group', { p_code: code }); }
  leaveGroup(groupId) { return this.rpc('leave_group', { p_group: groupId }); }
  groupMembers(groupId) { return this.rpc('group_members', { p_group: groupId }); }
  claimGroupGoal(groupId) { return this.rpc('claim_group_goal', { p_group: groupId }); }

  // ---------------------------------------------------------------- friends
  myDailyActions() { return this.rpc('my_daily_actions'); }
  sendCocoa(groupId, to) { return this.rpc('send_cocoa', { p_group: groupId, p_to: to }); }
  throwSnowball(groupId, to) { return this.rpc('throw_snowball', { p_group: groupId, p_to: to }); }
  shovelSnow(actionId) { return this.rpc('shovel_snow', { p_action: actionId }); }
  myEffects() { return this.rpc('my_effects'); }

  async factoryOf(userId) {
    const { data, error } = await this.client.from('factory_views').select('view').eq('user_id', userId).maybeSingle();
    if (error) throw toError(error);
    return data?.view ?? null;
  }

  async notifications() {
    const { data, error } = await this.client.from('notifications').select('id, kind, payload, created_at, read').order('created_at', { ascending: false }).limit(50);
    if (error) throw toError(error);
    return data;
  }

  markNotificationsRead() { return this.rpc('mark_notifications_read'); }

  // ---------------------------------------------------------------- realtime
  onNotification(cb) { this.notifyHandlers.push(cb); }
  onLeaderboard(cb) { this.boardHandlers.push(cb); }

  subscribe(userId) {
    this.unsubscribe();
    this.channel = this.client.channel(`user-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (p) => this.notifyHandlers.forEach((h) => h(p.new)))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leaderboard' },
        (p) => this.boardHandlers.forEach((h) => h(p.new)))
      .subscribe();
  }

  unsubscribe() {
    if (this.channel) this.client.removeChannel(this.channel);
    this.channel = null;
  }
}
