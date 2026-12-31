// The calendar links the admin shared with the whole team.
import { loadShared } from './_mail.js';

let memo = { at: 0, data: {} };
export async function teamCalendars(force) {
  if (!force && Date.now() - memo.at < 60_000) return memo.data;
  let data = {};
  try { if (process.env.DATABASE_URL) data = await loadShared('calendar.json'); } catch { /* none shared */ }
  memo = { at: Date.now(), data };
  return data;
}
export const forgetTeamCalendars = () => { memo = { at: 0, data: {} }; };
