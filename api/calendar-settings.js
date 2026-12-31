// GET/POST/DELETE /api/calendar-settings: calendar links the admin shares with everyone who signs in.
// Anyone signed in can see whether a link is shared (never the link itself); only an admin can change it.
import { saveShared } from './_mail.js';
import { whoIsAsking, isAdmin } from './_auth.js';
import { teamCalendars, forgetTeamCalendars } from './_team.js';
import { isCalendarLink } from './_outlook.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.DATABASE_URL || !process.env.SESSION_SECRET) return res.status(503).json({ error: 'not_configured' });
  try {
    const caller = await whoIsAsking(req);
    if (!caller) return res.status(401).json({ error: 'sign in required' });
    const admin = isAdmin(caller);
    const state = (d) => ({ admin, outlook: !!d.outlook, google: !!d.google });
    if (req.method === 'GET') return res.status(200).json(state(await teamCalendars(true)));
    if (!admin) return res.status(403).json({ error: 'Only an admin can change the team calendar.' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const cur = await teamCalendars(true);
    const next = { ...cur };
    if (req.method === 'DELETE') { for (const k of ['outlook', 'google']) if (!body.which || body.which === k) delete next[k]; }
    else if (req.method === 'POST') {
      for (const k of ['outlook', 'google']) {
        const v = String(body[k] || '').trim();
        if (!v) continue;
        if (!isCalendarLink(v)) return res.status(400).json({ error: 'That is not an Outlook or Google calendar link.' });
        next[k] = v;
      }
    } else return res.status(405).end();
    await saveShared('calendar.json', next);
    forgetTeamCalendars();
    return res.status(200).json(state(next));
  } catch (e) {
    return res.status(502).json({ error: 'Could not save the team calendar.', detail: String(e.message || e).slice(0, 160) });
  }
}
