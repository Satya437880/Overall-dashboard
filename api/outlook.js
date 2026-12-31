import { getOutlookEvents } from './_outlook.js';
import { whoIsAsking } from './_auth.js';
import { teamCalendars } from './_team.js';

// GET /api/outlook?when=upcoming|past
export default async function handler(req, res) {
  // The links the admin shared with the team are used for anyone signed in who has no link of their own.
  const shared = req.headers.authorization && (await whoIsAsking(req)) ? await teamCalendars() : {};
  const feeds = [
    ['Outlook', req.headers['x-ics-url'] || process.env.OUTLOOK_ICS_URL || shared.outlook],
    ['Google', req.headers['x-google-ics-url'] || process.env.GOOGLE_ICS_URL || shared.google],
  ].filter(([, u]) => u);
  if (!feeds.length) return res.status(200).json({ meetings: [], notConfigured: true });
  const when = req.query?.when === 'past' ? 'past' : 'upcoming';
  try {
    const lists = await Promise.all(feeds.map(([label, u]) => getOutlookEvents(u, when, label)));
    res.status(200).json({ meetings: lists.flat() });
  } catch { res.status(502).json({ error: 'A calendar could not be read' }); }
}
