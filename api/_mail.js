// Mail sender for invites: a Zoho mailbox the admin connects in Settings → Email.
// The login is stored encrypted in a private Supabase Storage file, never in the page's JavaScript.
import crypto from 'crypto';
import nodemailer from 'nodemailer';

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

export async function loadMail() {
  const r = await fetch(`${base()}/storage/v1/object/${BUCKET}/${FILE}`, { headers: hdr() });
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  if (!j) return null;
  try { return { ...j, pass: unseal(j.pass) }; } catch { return { ...j, pass: '', broken: true }; }
}

export async function saveMail({ email, pass, host, region, siteUrl }) {
  await fetch(`${base()}/storage/v1/bucket`, { method: 'POST', headers: hdr({ 'content-type': 'application/json' }), body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }) }).catch(() => {});
  const r = await fetch(`${base()}/storage/v1/object/${BUCKET}/${FILE}`, {
    method: 'POST', headers: hdr({ 'content-type': 'application/json', 'x-upsert': 'true' }),
    body: JSON.stringify({ email, pass: seal(pass), host, region, siteUrl }),
  });
  if (!r.ok) throw new Error(`Could not save the mail login (${r.status}).`);
}

export async function clearMail() {
  await fetch(`${base()}/storage/v1/object/${BUCKET}/${FILE}`, { method: 'DELETE', headers: hdr() });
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

// Small shared settings kept in the same private bucket, every value encrypted (used for the team calendar links).
export async function loadShared(file) {
  const r = await fetch(`${base()}/storage/v1/object/${BUCKET}/${file}`, { headers: hdr() });
  if (!r.ok) return {};
  const j = await r.json().catch(() => ({}));
  const out = {};
  for (const [k, v] of Object.entries(j || {})) { try { out[k] = unseal(v); } catch { /* unreadable: skipped */ } }
  return out;
}
export async function saveShared(file, obj) {
  await fetch(`${base()}/storage/v1/bucket`, { method: 'POST', headers: hdr({ 'content-type': 'application/json' }), body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }) }).catch(() => {});
  const sealed = {};
  for (const [k, v] of Object.entries(obj)) if (v) sealed[k] = seal(v);
  const r = await fetch(`${base()}/storage/v1/object/${BUCKET}/${file}`, {
    method: 'POST', headers: hdr({ 'content-type': 'application/json', 'x-upsert': 'true' }), body: JSON.stringify(sealed),
  });
  if (!r.ok) throw new Error(`Could not save (${r.status}).`);
}
