// Team members of the dashboard, stored as Supabase users. Only an admin can use this.
// Needs SUPABASE_SERVICE_ROLE_KEY as a server setting (never a VITE_ one). Roles live in each user's app_metadata.
const base = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const anon = () => process.env.VITE_SUPABASE_ANON_KEY;
const svc = () => process.env.SUPABASE_SERVICE_ROLE_KEY;
const ROLES = ['admin', 'member'];

// Supabase's new secret keys (sb_secret_...) are not JWTs, so they go in apikey only; the older service_role key also goes in Authorization.
const admin = (path, init = {}) => fetch(`${base()}/auth/v1/admin/${path}`, {
  ...init, headers: { apikey: svc(), ...(svc().startsWith('sb_') ? {} : { authorization: `Bearer ${svc()}` }), 'content-type': 'application/json' },
});
const nameOf = (u) => u.user_metadata?.full_name || u.user_metadata?.name || (u.email || '').split('@')[0].replace(/^./, (c) => c.toUpperCase());
const shape = (u, me) => ({ id: u.id, name: nameOf(u), email: u.email, role: u.app_metadata?.role === 'admin' ? 'admin' : 'member', you: u.id === me, joined: u.created_at || null, lastSignIn: u.last_sign_in_at || null });

async function whoIsAsking(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const r = await fetch(`${base()}/auth/v1/user`, { headers: { apikey: anon(), authorization: `Bearer ${token}` } });
  return r.ok ? r.json() : null;
}

async function listUsers() {
  const r = await admin('users?per_page=200');
  if (!r.ok) throw new Error(`Supabase answered ${r.status} when listing users`);
  return (await r.json()).users || [];
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!base() || !svc() || !anon()) return res.status(503).json({ error: 'not_configured' });
  try {
    const caller = await whoIsAsking(req);
    if (!caller) return res.status(401).json({ error: 'sign in required' });
    let users = await listUsers();
    const named = (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
    let isAdmin = caller.app_metadata?.role === 'admin' || named.includes((caller.email || '').toLowerCase());
    // First use: when nobody is an admin yet, the person asking becomes the admin.
    if (!isAdmin && !users.some((u) => u.app_metadata?.role === 'admin')) {
      const r = await admin(`users/${caller.id}`, { method: 'PUT', body: JSON.stringify({ app_metadata: { ...(caller.app_metadata || {}), role: 'admin' } }) });
      if (r.ok) { isAdmin = true; users = await listUsers(); }
    }
    if (!isAdmin) return res.status(403).json({ error: 'admin only' });

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (req.method === 'GET') return res.status(200).json({ members: users.map((u) => shape(u, caller.id)) });

    if (req.method === 'POST') {
      const { email, password, name } = body;
      if (body.invite) {
        // Email invite: Supabase mails a link; the person chooses their own password on arrival.
        const to = process.env.PUBLIC_SITE_URL || req.headers.origin || '';
        const r = await fetch(`${base()}/auth/v1/invite${to ? `?redirect_to=${encodeURIComponent(to)}` : ''}`, {
          method: 'POST', headers: { apikey: svc(), ...(svc().startsWith('sb_') ? {} : { authorization: `Bearer ${svc()}` }), 'content-type': 'application/json' },
          body: JSON.stringify({ email, data: { full_name: name || '' } }),
        });
        const j = await r.json();
        if (!r.ok) return res.status(400).json({ error: j.msg || j.message || 'Could not send the invite.' });
        const role = ROLES.includes(body.role) ? body.role : 'member';
        await admin(`users/${j.id}`, { method: 'PUT', body: JSON.stringify({ app_metadata: { role } }) });
        return res.status(200).json({ member: shape({ ...j, app_metadata: { role } }, caller.id) });
      }
      const role = ROLES.includes(body.role) ? body.role : 'member';
      if (!email || !password || String(password).length < 8) return res.status(400).json({ error: 'Enter an email and a password of at least 8 characters.' });
      const r = await admin('users', { method: 'POST', body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: name || '' }, app_metadata: { role } }) });
      const j = await r.json();
      if (!r.ok) return res.status(400).json({ error: j.msg || j.message || 'Could not create the user.' });
      return res.status(200).json({ member: shape(j, caller.id) });
    }

    if (req.method === 'PATCH') {
      const target = users.find((u) => u.id === body.id);
      if (!target || !ROLES.includes(body.role)) return res.status(400).json({ error: 'bad request' });
      const admins = users.filter((u) => u.app_metadata?.role === 'admin');
      if (body.role !== 'admin' && target.app_metadata?.role === 'admin' && admins.length <= 1) return res.status(400).json({ error: 'There must be at least one admin.' });
      const r = await admin(`users/${target.id}`, { method: 'PUT', body: JSON.stringify({ app_metadata: { ...(target.app_metadata || {}), role: body.role } }) });
      return r.ok ? res.status(200).json({ ok: true }) : res.status(400).json({ error: 'Could not change the role.' });
    }

    if (req.method === 'DELETE') {
      if (body.id === caller.id) return res.status(400).json({ error: 'You cannot remove your own account.' });
      const r = await admin(`users/${body.id}`, { method: 'DELETE' });
      return r.ok ? res.status(200).json({ ok: true }) : res.status(400).json({ error: 'Could not remove the user.' });
    }
    return res.status(405).end();
  } catch (e) {
    return res.status(502).json({ error: 'Could not reach Supabase.', detail: `${String(e.message || e).slice(0, 160)} (key in use: starts "${(svc() || '').slice(0, 4)}", ${(svc() || '').length} characters)` });
  }
}
