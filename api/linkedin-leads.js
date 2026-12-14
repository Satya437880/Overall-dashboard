import { getLinkedinLeads } from './_linkedin.js';

// GET /api/linkedin-leads: needs the LinkedIn dashboard's session cookie on this host.
export default async function handler(req, res) {
  try { res.status(200).json(await getLinkedinLeads(req.headers.cookie || '')); }
  catch (e) { res.status(502).json({ error: 'LinkedIn data could not be read', why: String(e && e.message || e).slice(0, 300) }); }
}
