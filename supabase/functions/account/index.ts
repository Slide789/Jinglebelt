// Edge function "account": registration and password reset with a recovery code.
// Runs with the service key, which exists only as a Supabase secret.
//
// POST { action: "register", username, password }          -> { recoveryCode }
// POST { action: "recover", username, code, password }       -> { recoveryCode }
//
// Both actions are rate limited per IP (hashed) and per user name.
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? (() => {
  try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default; } catch { return undefined; }
})();
const EMAIL_DOMAIN = Deno.env.get('PLAYER_EMAIL_DOMAIN') ?? 'players.jinglebelt.invalid';
const ALLOWED_ORIGIN = Deno.env.get('ALLOWED_ORIGIN') ?? '*';
const SALT = Deno.env.get('RATE_LIMIT_SALT') ?? 'jinglebelt';

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

const cors = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Vary': 'Origin',
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  if (!SERVICE_KEY) return reply(500, { error: 'server_misconfigured' });

  const admin = createClient(URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  let body: Record<string, string>;
  try { body = await req.json(); } catch { return reply(400, { error: 'bad_request' }); }

  const username = String(body.username ?? '').trim();
  const password = String(body.password ?? '');
  if (!USERNAME_RE.test(username)) return reply(400, { error: 'username_invalid' });
  if (password.length < 8 || password.length > 72) return reply(400, { error: 'password_short' });

  // IPs are only used as hashed rate-limit keys and never stored in clear text
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  const ipKey = await sha256(`${SALT}:${ip}`);
  const limit = async (key: string, max: number, seconds: number) => {
    const { data, error } = await admin.rpc('admin_rate_limit', { p_key: key, p_max: max, p_window_seconds: seconds });
    return !error && data === true;
  };

  if (body.action === 'register') {
    if (!(await limit(`register:ip:${ipKey}`, 5, 3600))) return reply(429, { error: 'rate_limited' });
    const { data: allowed } = await admin.rpc('name_allowed', { p: username });
    if (allowed !== true) return reply(400, { error: 'username_invalid' });
    const { data: taken } = await admin.from('profiles').select('id').ilike('username', username.replace(/_/g, '\\_')).maybeSingle();
    if (taken) return reply(409, { error: 'username_taken' });

    const { data, error } = await admin.auth.admin.createUser({
      email: `${username.toLowerCase()}@${EMAIL_DOMAIN}`,
      password,
      email_confirm: true, // no e-mail is ever sent
      user_metadata: { username },
    });
    if (error || !data.user) {
      const msg = String(error?.message ?? '');
      if (/already|exists|taken/i.test(msg)) return reply(409, { error: 'username_taken' });
      if (/password/i.test(msg)) return reply(400, { error: 'password_short' });
      console.error('createUser failed', msg);
      return reply(500, { error: 'error' });
    }
    const { data: code, error: codeErr } = await admin.rpc('admin_new_recovery_code', { p_user: data.user.id });
    if (codeErr) return reply(500, { error: 'error' });
    return reply(200, { recoveryCode: code });
  }

  if (body.action === 'recover') {
    const nameKey = await sha256(`${SALT}:${username.toLowerCase()}`);
    if (!(await limit(`recover:ip:${ipKey}`, 20, 3600)) || !(await limit(`recover:user:${nameKey}`, 5, 900))) {
      return reply(429, { error: 'rate_limited' });
    }
    const { data: userId } = await admin.rpc('admin_verify_recovery', { p_username: username, p_code: String(body.code ?? '') });
    if (!userId) return reply(401, { error: 'invalid_code' });
    const { error } = await admin.auth.admin.updateUserById(userId, { password });
    if (error) return reply(400, { error: /password/i.test(error.message) ? 'password_short' : 'error' });
    // a used code is replaced by a fresh one
    const { data: code } = await admin.rpc('admin_new_recovery_code', { p_user: userId });
    return reply(200, { recoveryCode: code });
  }

  return reply(400, { error: 'bad_request' });
});
