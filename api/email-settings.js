// GET/POST/DELETE /api/email-settings: the Zoho mailbox that sends invites. Admins only.
import { loadMail, saveMail, clearMail, findHost, sendMail } from './_mail.js';

const base = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const anon = () => process.env.VITE_SUPABASE_ANON_KEY;

async function whoIsAsking(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const r = await fetch(`${base()}/auth/v1/user`, { headers: { apikey: anon(), authorization: `Bearer ${token}` } });
  return r.ok ? r.json() : null;
}
const isAdmin = (u) => {
  const named = (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  return u.app_metadata?.role === 'admin' || named.includes((u.email || '').toLowerCase());
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!base() || !anon() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return res.status(503).json({ error: 'not_configured' });
  try {
    const caller = await whoIsAsking(req);
    if (!caller) return res.status(401).json({ error: 'sign in required' });
    if (!isAdmin(caller)) return res.status(403).json({ error: 'admin only' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const state = (c) => ({ connected: !!(c && c.email && c.pass), broken: !!c?.broken, email: c?.email || '', region: c?.region || 'com', siteUrl: c?.siteUrl || '', host: c?.host || '' });

    if (req.method === 'GET') return res.status(200).json(state(await loadMail()));

    if (req.method === 'DELETE') { await clearMail(); return res.status(200).json(state(null)); }

    if (req.method === 'POST' && body.action === 'test') {
      const cfg = await loadMail();
      if (!cfg?.pass) return res.status(400).json({ error: 'Connect Zoho mail first.' });
      await sendMail(cfg, { to: caller.email, subject: 'Maple MPSS test email', text: 'Zoho mail is connected. Invites will be sent from this address.' });
      return res.status(200).json({ ok: true, sentTo: caller.email });
    }

    if (req.method === 'POST') {
      const old = await loadMail();
      const email = String(body.email || '').trim();
      const pass = String(body.password || '').replace(/\s+/g, '') || (old && old.email === email ? old.pass : '');
      const region = String(body.region || 'com');
      const siteUrl = String(body.siteUrl || '').trim().replace(/\/+$/, '');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Enter the Zoho email address.' });
      if (!pass) return res.status(400).json({ error: 'Enter the app password.' });
      if (siteUrl && !/^https?:\/\//.test(siteUrl)) return res.status(400).json({ error: 'The invite link address must start with https://' });
      let host;
      try { host = await findHost(email, pass, region); } catch (e) { return res.status(400).json({ error: e.message }); }
      await saveMail({ email, pass, host, region, siteUrl });
      return res.status(200).json(state({ email, pass, region, siteUrl, host }));
    }
    return res.status(405).end();
  } catch (e) {
    return res.status(502).json({ error: 'Could not save the mail settings.', detail: String(e.message || e).slice(0, 160) });
  }
}
