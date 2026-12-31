import { calendarHeaders, calendarAuth } from './settings.js';

// Calendly meetings plus the meetings blocked in Teams / Outlook (when the calendar link is set), newest or soonest first.
export async function fetchMeetings(when) {
  const auth = await calendarAuth();
  const [cal, out] = await Promise.all([
    fetch(`/api/calendly?when=${when}`),
    fetch(`/api/outlook?when=${when}`, { headers: { ...calendarHeaders(), ...auth } }).catch(() => null),
  ]);
  const od = out && out.ok ? await out.json() : null;
  if (cal.status === 503 && (!od || od.notConfigured)) return { off: true };
  const a = cal.ok ? ((await cal.json()).meetings || []).map((x) => ({ ...x, via: 'Calendly' })) : [];
  const b = od?.meetings || [];
  // Calendar events that are really Calendly bookings (same start time) are shown once.
  const starts = new Set(a.map((m) => +new Date(m.start)));
  const extra = b.filter((m) => !starts.has(+new Date(m.start)));
  if (!cal.ok && cal.status !== 503 && b.length === 0) throw new Error('Calendly could not be reached. Check the token.');
  const all = [...a, ...extra].sort((x, y) => (when === 'past' ? new Date(y.start) - new Date(x.start) : new Date(x.start) - new Date(y.start)));
  return { meetings: all, teams: b.length > 0 };
}
