// Who is asking, and the calendar links the admin shared with the whole team.
import { loadShared } from './_mail.js';

const base = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const anon = () => process.env.VITE_SUPABASE_ANON_KEY;

export async function whoIsAsking(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token || !base() || !anon()) return null;
  const r = await fetch(`${base()}/auth/v1/user`, { headers: { apikey: anon(), authorization: `Bearer ${token}` } });
  return r.ok ? r.json() : null;
}
export const isAdmin = (u) => {
  const named = (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  return u.app_metadata?.role === 'admin' || named.includes((u.email || '').toLowerCase());
};

let memo = { at: 0, data: {} };
export async function teamCalendars(force) {
  if (!force && Date.now() - memo.at < 60_000) return memo.data;
  let data = {};
  try { if (process.env.SUPABASE_SERVICE_ROLE_KEY && base()) data = await loadShared('calendar.json'); } catch { /* none shared */ }
  memo = { at: Date.now(), data };
  return data;
}
export const forgetTeamCalendars = () => { memo = { at: 0, data: {} }; };
