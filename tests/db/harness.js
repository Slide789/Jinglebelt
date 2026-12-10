// Starts a throw-away PostgreSQL server, loads the Supabase stub and all
// migrations, and offers helpers to run SQL as anon / authenticated / service.
//   DATABASE_URL=postgres://...         use an existing empty database instead
//   PG_BIN=/usr/lib/postgresql/16/bin   where initdb/pg_ctl live
//   PG_RUN_AS=someuser                  run the server as this OS user (needed when tests run as root)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, existsSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const ROOT = new URL('../../', import.meta.url).pathname;

function findBin(name) {
  if (process.env.PG_BIN) return join(process.env.PG_BIN, name);
  for (const v of ['17', '16', '15', '14']) {
    const p = `/usr/lib/postgresql/${v}/bin/${name}`;
    if (existsSync(p)) return p;
  }
  return name;
}

function run(bin, args) {
  const runAs = process.env.PG_RUN_AS;
  if (runAs) return execFileSync('runuser', ['-u', runAs, '--', bin, ...args], { stdio: 'pipe' });
  return execFileSync(bin, args, { stdio: 'pipe' });
}

export async function startDb() {
  let url = process.env.DATABASE_URL;
  let stop = async () => {};
  if (!url) {
    // the temporary directory stays behind in the OS temp folder; the OS cleans it up
    const dir = mkdtempSync(join(tmpdir(), 'jb-pg-'));
    chmodSync(dir, 0o777);
    const data = join(dir, 'data');
    const port = 55000 + Math.floor(Math.random() * 5000);
    run(findBin('initdb'), ['-D', data, '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--locale=C']);
    run(findBin('pg_ctl'), ['-D', data, '-o', `-p ${port} -k ${dir} -c listen_addresses=''`, '-l', join(dir, 'log'), '-w', 'start']);
    url = `postgresql://postgres@/postgres?host=${dir}&port=${port}`;
    stop = async () => {
      try { run(findBin('pg_ctl'), ['-D', data, '-m', 'immediate', 'stop']); } catch { /* already stopped */ }
    };
  }
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query(readFileSync(join(ROOT, 'tests/db/stub.sql'), 'utf8'));
  const dirM = join(ROOT, 'supabase/migrations');
  for (const f of readdirSync(dirM).filter((x) => x.endsWith('.sql')).sort()) {
    try {
      await client.query(readFileSync(join(dirM, f), 'utf8'));
    } catch (e) {
      throw new Error(`${f}: ${e.message}`);
    }
  }
  return new Db(client, async () => { await client.end(); await stop(); });
}

export class Db {
  constructor(client, close) {
    this.client = client;
    this.close = close;
  }

  /** Run SQL as the database owner (like the SQL editor). */
  query(sql, params) {
    return this.client.query(sql, params);
  }

  /** Run SQL as a signed-in player (role authenticated, auth.uid() = userId) or as anon. */
  as(userId, sql, params = []) {
    return this.asRole(userId ? 'authenticated' : 'anon', userId, sql, params);
  }

  async asRole(role, userId, sql, params = []) {
    const c = this.client;
    await c.query('begin');
    try {
      await c.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', $2, true)`, [userId ?? '', role]);
      await c.query(`set local role ${role}`);
      const res = await c.query(sql, params);
      await c.query('commit');
      return res;
    } catch (e) {
      await c.query('rollback');
      throw e;
    }
  }

  /** Call a function like PostgREST does (named arguments). */
  rpc(userId, fn, args = {}, role = null) {
    const names = Object.keys(args);
    const sql = `select * from public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')})`;
    const values = names.map((n) => (args[n] !== null && typeof args[n] === 'object' ? JSON.stringify(args[n]) : args[n]));
    return role ? this.asRole(role, userId, sql, values) : this.as(userId, sql, values);
  }

  /** Create an account the way the edge function does (auth.users insert fires the profile trigger). */
  async createUser(username) {
    const id = randomUUID();
    await this.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)',
      [id, `${username.toLowerCase()}@players.jinglebelt.invalid`, { username }]);
    return id;
  }
}

/** Expect a JB:<code> error. */
export async function rejectsWith(promise, code) {
  try {
    await promise;
  } catch (e) {
    if (String(e.message).includes(`JB:${code}`)) return true;
    throw new Error(`expected JB:${code}, got: ${e.message}`);
  }
  throw new Error(`expected JB:${code}, but it succeeded`);
}
