// POST /api/auth  { action: 'login' | 'forgot' | 'reset' }   GET /api/auth → the signed-in person
import bcrypt from 'bcryptjs';
import { q } from './_db.js';
import { checkPassword, hashPassword, signToken, publicUser, whoIsAsking, makeLink, useLink, siteUrl } from './_auth.js';
import { loadMail, sendMail } from './_mail.js';

const DUMMY = bcrypt.hashSync('not-a-real-password', 10); // keeps the timing the same for unknown emails
const session = (row) => ({ token: signToken(row), user: publicUser(row) });

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.DATABASE_URL || !process.env.SESSION_SECRET) return res.status(503).json({ error: 'not_configured' });
  try {
    if (req.method === 'GET') {
      const me = await whoIsAsking(req);
      return me ? res.status(200).json({ user: publicUser(me) }) : res.status(401).json({ error: 'sign in required' });
    }
    if (req.method !== 'POST') return res.status(405).end();
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const email = String(body.email || '').trim();

    if (body.action === 'login') {
      const bad = () => res.status(401).json({ error: 'That email or password is not correct.' });
      const row = (await q('select * from mpss_users where lower(email) = lower($1)', [email])).rows[0];
      if (!row) { await checkPassword('x', DUMMY); return bad(); }
      if (row.locked_until && new Date(row.locked_until) > new Date()) return res.status(429).json({ error: 'Too many wrong attempts. Try again in a few minutes.' });
      if (!(await checkPassword(body.password, row.password_hash))) {
        await q("update mpss_users set locked_until = case when failed + 1 >= 8 then now() + interval '10 minutes' else locked_until end, failed = case when failed + 1 >= 8 then 0 else failed + 1 end where id = $1", [row.id]);
        return bad();
      }
      await q('update mpss_users set failed = 0, locked_until = null, last_sign_in_at = now() where id = $1', [row.id]);
      return res.status(200).json(session(row));
    }

    if (body.action === 'forgot') {
      // The same answer whether or not the address has an account.
      const row = (await q("select * from mpss_users where lower(email) = lower($1) and password_hash <> ''", [email])).rows[0];
      const mail = row ? await loadMail().catch(() => null) : null;
      if (row && mail?.pass) {
        const link = `${siteUrl(req, mail)}/?type=recovery&token=${await makeLink(row.id, 'recovery', 2)}`;
        await sendMail(mail, {
          to: row.email, subject: 'Reset your Overall Dashboard password',
          text: `Open this link to choose a new password (valid for 2 hours):\n${link}\n\nIf you did not ask for this, ignore this email.`,
          html: `<p>Open the link to choose a new password. It is valid for 2 hours.</p><p><a href="${link}">Choose a new password</a></p><p style="color:#697386;font-size:12px">If the button does not work, paste this link in your browser:<br>${link}<br>If you did not ask for this, ignore this email.</p>`,
        }).catch(() => {});
      }
      return res.status(200).json({ ok: true });
    }

    if (body.action === 'reset') {
      const password = String(body.password || '');
      if (password.length < 8) return res.status(400).json({ error: 'Use at least 8 characters.' });
      const hit = await useLink(body.token, ['invite', 'recovery']);
      if (!hit) return res.status(400).json({ error: 'This link has expired or was already used. Ask for a new one.' });
      const r = await q('update mpss_users set password_hash = $2, failed = 0, locked_until = null, last_sign_in_at = now() where id = $1 returning *', [hit.user_id, await hashPassword(password)]);
      return res.status(200).json(session(r.rows[0]));
    }
    return res.status(400).json({ error: 'unknown action' });
  } catch (e) {
    return res.status(502).json({ error: 'Sign-in is unavailable right now.', detail: String(e.message || e).slice(0, 160) });
  }
}
