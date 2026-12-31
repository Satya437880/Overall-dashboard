// Mail sender for invites: a Zoho mailbox the admin connects in Settings → Email.
// The login is stored encrypted in a private Supabase Storage file, never in the page's JavaScript.
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { ensure, pool_ } from './_db.js';

const base = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const svc = () => process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const hdr = (extra = {}) => ({ apikey: svc(), ...(svc().startsWith('sb_') ? {} : { authorization: `Bearer ${svc()}` }), ...extra });
const BUCKET = 'mpss-config';
const FILE = 'email.json';

const key = () => crypto.createHash('sha256').update('mpss-email:' + svc()).digest();
const seal = (text) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
};
const unseal = (s) => {
  const [iv, tag, data] = String(s).split('.').map((x) => Buffer.from(x, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString('utf8');
};

// Where the small settings files live. With DATABASE_URL set they are kept in a Neon table (and an older copy in
// Supabase Storage is still read until it has been moved); without it they stay in the private Supabase Storage bucket.
async function neon() {
  if (!process.env.DATABASE_URL) return null;
  await ensure();
  return pool_();
}
async function storageGet(file) {
  if (!svc() || !base()) return null;
  const r = await fetch(`${base()}/storage/v1/object/${BUCKET}/${file}`, { headers: hdr() });
  if (!r.ok) return null;
  return r.json().catch(() => null);
}
export async function rawGet(file) {
  const db = await neon();
  if (db) {
    const r = await db.query('select value from mpss_config where name = $1', [file]);
    if (r.rows[0]) return r.rows[0].value;
  }
  return storageGet(file);
}
export async function rawPut(file, obj) {
  const db = await neon();
  if (db) {
    await db.query('insert into mpss_config (name, value) values ($1, $2) on conflict (name) do update set value = excluded.value, updated_at = now()', [file, JSON.stringify(obj)]);
    return;
  }
  await fetch(`${base()}/storage/v1/bucket`, { method: 'POST', headers: hdr({ 'content-type': 'application/json' }), body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }) }).catch(() => {});
  const r = await fetch(`${base()}/storage/v1/object/${BUCKET}/${file}`, {
    method: 'POST', headers: hdr({ 'content-type': 'application/json', 'x-upsert': 'true' }), body: JSON.stringify(obj),
  });
  if (!r.ok) throw new Error(`Could not save (${r.status}).`);
}
export async function rawDel(file) {
  const db = await neon();
  if (db) await db.query('delete from mpss_config where name = $1', [file]);
  // An older Supabase copy, if there is one, is removed too so it cannot come back after a delete.
  if (svc() && base()) await fetch(`${base()}/storage/v1/object/${BUCKET}/${file}`, { method: 'DELETE', headers: hdr() }).catch(() => {});
}

export async function loadMail() {
  const j = await rawGet(FILE);
  if (!j) return null;
  try { return { ...j, pass: unseal(j.pass) }; } catch { return { ...j, pass: '', broken: true }; }
}

export async function saveMail({ email, pass, host, region, siteUrl }) {
  await rawPut(FILE, { email, pass: seal(pass), host, region, siteUrl });
}

export async function clearMail() {
  await rawDel(FILE);
}

const DOMAINS = { com: 'zoho.com', eu: 'zoho.eu', in: 'zoho.in', 'com.au': 'zoho.com.au', jp: 'zoho.jp', ca: 'zohocloud.ca' };
export const hostsFor = (region) => {
  const order = [region, ...Object.keys(DOMAINS).filter((k) => k !== region)].filter((k) => DOMAINS[k]);
  return order.flatMap((k) => [`smtp.${DOMAINS[k]}`, `smtppro.${DOMAINS[k]}`]);
};
const transport = (host, user, pass) => nodemailer.createTransport({ host, port: 465, secure: true, auth: { user, pass }, connectionTimeout: 7000, greetingTimeout: 7000, socketTimeout: 9000 });

// Tries the chosen region first, then the others, and returns the first server that accepts the login.
export async function findHost(email, pass, region) {
  const hosts = hostsFor(region);
  let last = 'Zoho refused the login.';
  try {
    return await Promise.any(hosts.map(async (h) => { try { await transport(h, email, pass).verify(); return h; } catch (e) { last = e.responseCode === 535 || /auth|535/i.test(e.message) ? 'Zoho refused the login. Check the address and the app password.' : last; throw e; } }));
  } catch { throw new Error(last); }
}

export async function sendMail(cfg, { to, subject, text, html }) {
  await transport(cfg.host, cfg.email, cfg.pass).sendMail({ from: `"Maple MPSS" <${cfg.email}>`, to, subject, text, html });
}

// Small shared settings, every value encrypted (used for the team calendar links).
export async function loadShared(file) {
  const j = await rawGet(file);
  const out = {};
  for (const [k, v] of Object.entries(j || {})) { try { out[k] = unseal(v); } catch { /* unreadable: skipped */ } }
  return out;
}
export async function saveShared(file, obj) {
  const sealed = {};
  for (const [k, v] of Object.entries(obj)) if (v) sealed[k] = seal(v);
  await rawPut(file, sealed);
}
