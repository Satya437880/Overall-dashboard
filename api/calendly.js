import { getEventTypes, getMeetings } from './_calendly.js';

// Vercel function: GET /api/calendly
export default async function handler(req, res) {
  const token = process.env.CALENDLY_TOKEN;
  if (!token) return res.status(503).json({ error: 'not_configured' });
  try {
    res.setHeader('Cache-Control', 's-maxage=60');
    if (req.query?.when === 'types') return res.status(200).json({ types: await getEventTypes(token) });
    res.status(200).json({ meetings: await getMeetings(token, req.query?.when === 'past' ? 'past' : 'upcoming') });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
}
