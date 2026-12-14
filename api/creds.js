// GET /api/creds?tool=linkedin|email: returns the saved tool login, only to someone signed in to this dashboard.
// The values live in server settings (LINKEDIN_USER/PASS, EMAIL_USER/PASS), never in the page's JavaScript.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const tool = String(req.query?.tool || '');
  const t = { linkedin: ['LINKEDIN_USER', 'LINKEDIN_PASS'], email: ['EMAIL_USER', 'EMAIL_PASS'] }[tool];
  if (!t) return res.status(400).json({ error: 'unknown tool' });
  const base = process.env.VITE_SUPABASE_URL, anon = process.env.VITE_SUPABASE_ANON_KEY;
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!base || !anon || !token) return res.status(401).json({ error: 'sign in required' });
  try {
    const r = await fetch(`${base}/auth/v1/user`, { headers: { apikey: anon, authorization: `Bearer ${token}` } });
    if (!r.ok) return res.status(401).json({ error: 'sign in required' });
  } catch { return res.status(502).json({ error: 'could not verify sign in' }); }
  res.status(200).json({ user: process.env[t[0]] || '', pass: process.env[t[1]] || '' });
}
