// GET /api/creds?tool=linkedin|email: returns the saved tool login, only to someone signed in to this dashboard.
// The values live in server settings (LINKEDIN_USER/PASS, EMAIL_USER/PASS), never in the page's JavaScript.
// A saved value that is really a key (a long token starting "eyJ", or the Supabase service key) is never handed out.
const looksLikeKey = (v) => !!v && (/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(v) || v === process.env.SUPABASE_SERVICE_ROLE_KEY || v === process.env.VITE_SUPABASE_ANON_KEY);
const safe = (v) => (looksLikeKey(v) ? '' : v || '');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const tool = String(req.query?.tool || '');
  const all = { linkedin: ['LINKEDIN_USER', 'LINKEDIN_PASS'], email: ['EMAIL_USER', 'EMAIL_PASS'] };
  const t = all[tool];
  if (!t && tool !== 'status') return res.status(400).json({ error: 'unknown tool' });
  const base = process.env.VITE_SUPABASE_URL, anon = process.env.VITE_SUPABASE_ANON_KEY;
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!base || !anon || !token) return res.status(401).json({ error: 'sign in required' });
  try {
    const r = await fetch(`${base}/auth/v1/user`, { headers: { apikey: anon, authorization: `Bearer ${token}` } });
    if (!r.ok) return res.status(401).json({ error: 'sign in required' });
  } catch { return res.status(502).json({ error: 'could not verify sign in' }); }
  // 'status' only says whether each tool's login is saved on the server; it never returns the values.
  if (tool === 'status') return res.status(200).json(Object.fromEntries(Object.entries(all).map(([k, [u, p]]) => [k, !!(safe(process.env[u]) && safe(process.env[p]))])));
  res.status(200).json({ user: safe(process.env[t[0]]), pass: safe(process.env[t[1]]) });
}
