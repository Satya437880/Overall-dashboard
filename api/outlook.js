import { getOutlookEvents } from './_outlook.js';

// GET /api/outlook?when=upcoming|past
export default async function handler(req, res) {
  const feeds = [
    ['Outlook', req.headers['x-ics-url'] || process.env.OUTLOOK_ICS_URL],
    ['Google', req.headers['x-google-ics-url'] || process.env.GOOGLE_ICS_URL],
  ].filter(([, u]) => u);
  if (!feeds.length) return res.status(200).json({ meetings: [], notConfigured: true });
  const when = req.query?.when === 'past' ? 'past' : 'upcoming';
  try {
    const lists = await Promise.all(feeds.map(([label, u]) => getOutlookEvents(u, when, label)));
    res.status(200).json({ meetings: lists.flat() });
  } catch { res.status(502).json({ error: 'A calendar could not be read' }); }
}
