// The Neon Postgres database: users, one-time links and small saved settings.
import pg from 'pg';

let pool = null;
let ready = null;

export function pool_() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8000 });
  return pool;
}

// Creates the tables the first time they are needed (safe to run again).
export function ensure() {
  ready ??= pool_().query(`
    create table if not exists mpss_users (
      id uuid primary key default gen_random_uuid(),
      email text not null,
      name text not null default '',
      role text not null default 'member',
      password_hash text not null default '',
      created_at timestamptz not null default now(),
      invited_at timestamptz,
      last_sign_in_at timestamptz,
      failed int not null default 0,
      locked_until timestamptz
    );
    create unique index if not exists mpss_users_email on mpss_users (lower(email));
    create table if not exists mpss_tokens (
      hash text primary key,
      user_id uuid not null references mpss_users(id) on delete cascade,
      kind text not null,
      expires_at timestamptz not null
    );
    create table if not exists mpss_config (name text primary key, value jsonb not null, updated_at timestamptz not null default now());
  `).catch((e) => { ready = null; throw e; });
  return ready;
}

export async function q(sql, params = []) {
  await ensure();
  return pool_().query(sql, params);
}
