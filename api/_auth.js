// Sign-in for the dashboard, kept entirely in Neon: bcrypt passwords and signed session tokens.
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { q } from './_db.js';

const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET is not set');
  return s;
};
const b64 = (x) => Buffer.from(x).toString('base64url');
const DAYS = 14;

export const hashPassword = (p) => bcrypt.hash(String(p), 10);
export const checkPassword = (p, h) => (h ? bcrypt.compare(String(p), h) : Promise.resolve(false));

export function signToken(user) {
  const head = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64(JSON.stringify({ sub: user.id, email: user.email, exp: Math.floor(Date.now() / 1000) + DAYS * 86400 }));
  const sig = crypto.createHmac('sha256', secret()).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}
function readToken(token) {
  const [h, b, s] = String(token || '').split('.');
  if (!h || !b || !s) return null;
  const want = crypto.createHmac('sha256', secret()).update(`${h}.${b}`).digest();
  const got = Buffer.from(s, 'base64url');
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(b, 'base64url').toString());
    return p.exp * 1000 > Date.now() ? p : null;
  } catch { return null; }
}

const named = () => (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
export const effectiveRole = (row) => (row.role === 'admin' || named().includes(String(row.email).toLowerCase()) ? 'admin' : 'member');
export const nameOf = (row) => row.name || String(row.email || '').split('@')[0].replace(/^./, (c) => c.toUpperCase());
export const publicUser = (row) => ({ id: row.id, email: row.email, name: nameOf(row), role: effectiveRole(row) });

// The signed-in person for a request, read fresh from the database (so a removed user loses access at once).
export async function whoIsAsking(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const p = token && readToken(token);
  if (!p) return null;
  const r = await q('select * from mpss_users where id = $1', [p.sub]);
  const row = r.rows[0];
  return row ? { ...row, role: effectiveRole(row) } : null;
}
export const isAdmin = (u) => !!u && u.role === 'admin';

// One-time links (invite, password reset). Only a hash is stored.
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
export async function makeLink(userId, kind, hours) {
  const raw = crypto.randomBytes(32).toString('base64url');
  await q('delete from mpss_tokens where user_id = $1 and kind = $2', [userId, kind]);
  await q("insert into mpss_tokens (hash, user_id, kind, expires_at) values ($1, $2, $3, now() + ($4 || ' hours')::interval)", [sha(raw), userId, kind, String(hours)]);
  return raw;
}
export async function useLink(raw, kinds) {
  const r = await q('delete from mpss_tokens where hash = $1 and kind = any($2) and expires_at > now() returning user_id, kind', [sha(String(raw || '')), kinds]);
  return r.rows[0] || null;
}
export const siteUrl = (req, mail) => (mail?.siteUrl || req.headers.origin || (req.headers.host ? `${/localhost|127\.0\.0\.1/.test(req.headers.host) ? 'http' : 'https'}://${req.headers.host}` : '')).replace(/\/+$/, '');
