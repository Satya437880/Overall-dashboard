// Team members of the dashboard, stored in Neon. Only an admin can use this.
import { q } from './_db.js';
import { whoIsAsking, hashPassword, nameOf, effectiveRole, makeLink, siteUrl } from './_auth.js';
import { loadMail, sendMail } from './_mail.js';

const ROLES = ['admin', 'member'];
const shape = (u, me) => ({ id: u.id, name: nameOf(u), email: u.email, role: effectiveRole(u), you: u.id === me, joined: u.created_at || null, lastSignIn: u.last_sign_in_at || null });
const list = async () => (await q('select * from mpss_users order by created_at')).rows;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.DATABASE_URL || !process.env.SESSION_SECRET) return res.status(503).json({ error: 'not_configured' });
  try {
    const caller = await whoIsAsking(req);
    if (!caller) return res.status(401).json({ error: 'sign in required' });
    let users = await list();
    let admin = caller.role === 'admin';
    // First use: when nobody is an admin yet, the person asking becomes the admin.
    if (!admin && !users.some((u) => u.role === 'admin')) {
      await q("update mpss_users set role = 'admin' where id = $1", [caller.id]);
      admin = true; users = await list();
    }
    if (!admin) return res.status(403).json({ error: 'admin only' });

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (req.method === 'GET') return res.status(200).json({ members: users.map((u) => shape(u, caller.id)) });

    if (req.method === 'POST') {
      const email = String(body.email || '').trim();
      const name = String(body.name || '').trim();
      const role = ROLES.includes(body.role) ? body.role : 'member';
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email.' });
      if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) return res.status(400).json({ error: 'That email already has an account.' });
      if (body.invite) {
        // Email invite: the link is sent from the Zoho mailbox connected in Settings → Email. The person chooses their own password.
        const mail = await loadMail();
        if (!mail?.pass) return res.status(400).json({ error: 'Connect your Zoho mail first: Settings → Email.' });
        const row = (await q('insert into mpss_users (email, name, role, invited_at) values ($1, $2, $3, now()) returning *', [email, name, role])).rows[0];
        const link = `${siteUrl(req, mail)}/?type=invite&token=${await makeLink(row.id, 'invite', 24 * 7)}`;
        const who = nameOf(caller);
        try {
          await sendMail(mail, {
            to: email, subject: 'You are invited to the Overall Dashboard',
            text: `${who} invited you to the Overall Dashboard.\n\nOpen this link and choose your password:\n${link}\n`,
            html: `<p>${who} invited you to the <b>Overall Dashboard</b>.</p><p><a href="${link}">Open the invite and choose your password</a></p><p style="color:#697386;font-size:12px">If the button does not work, paste this link in your browser:<br>${link}</p>`,
          });
        } catch (e) {
          await q('delete from mpss_users where id = $1', [row.id]);
          return res.status(502).json({ error: 'The invite email could not be sent from Zoho. Check Settings → Email.', detail: String(e.message || e).slice(0, 160) });
        }
        return res.status(200).json({ member: shape(row, caller.id) });
      }
      const password = String(body.password || '');
      if (password.length < 8) return res.status(400).json({ error: 'Enter an email and a password of at least 8 characters.' });
      const row = (await q('insert into mpss_users (email, name, role, password_hash) values ($1, $2, $3, $4) returning *', [email, name, role, await hashPassword(password)])).rows[0];
      return res.status(200).json({ member: shape(row, caller.id) });
    }

    if (req.method === 'PATCH') {
      const target = users.find((u) => u.id === body.id);
      if (!target || !ROLES.includes(body.role)) return res.status(400).json({ error: 'bad request' });
      if (body.role !== 'admin' && target.role === 'admin' && users.filter((u) => u.role === 'admin').length <= 1) return res.status(400).json({ error: 'There must be at least one admin.' });
      await q('update mpss_users set role = $2 where id = $1', [target.id, body.role]);
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'DELETE') {
      if (body.id === caller.id) return res.status(400).json({ error: 'You cannot remove your own account.' });
      const target = users.find((u) => u.id === body.id);
      if (target?.role === 'admin' && users.filter((u) => u.role === 'admin').length <= 1) return res.status(400).json({ error: 'There must be at least one admin.' });
      await q('delete from mpss_users where id = $1', [body.id]);
      return res.status(200).json({ ok: true });
    }
    return res.status(405).end();
  } catch (e) {
    return res.status(502).json({ error: 'Could not reach the database.', detail: String(e.message || e).slice(0, 160) });
  }
}
