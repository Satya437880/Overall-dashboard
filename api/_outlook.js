import ical from 'node-ical';

// Reads your published Outlook / Teams calendar (an ICS link). Server only: the link is a secret, anyone holding it can read the calendar.
// The link can come from the browser (Settings), so only fetch real calendar hosts: never an arbitrary address.
const ALLOWED = /^(https?|webcal):\/\/([a-z0-9-]+\.)*(outlook\.office365\.com|outlook\.office\.com|outlook\.live\.com|calendar\.google\.com)\//i;
export const isCalendarLink = (u) => ALLOWED.test(String(u || '').trim());

let hit = null;
async function load(url) {
  if (hit && hit.url === url && Date.now() - hit.at < 5 * 60_000) return hit.data;
  const data = await ical.async.fromURL(url.replace(/^webcal:/i, 'https:'));
  hit = { url, at: Date.now(), data };
  return data;
}

const JOIN = [
  ['Teams', /https:\/\/teams\.(?:microsoft|live)\.com\/[^\s<>"')]+/i],
  ['Zoom', /https:\/\/[a-z0-9.-]*zoom\.us\/[^\s<>"')]+/i],
  ['Meet', /https:\/\/meet\.google\.com\/[^\s<>"')]+/i],
];

export async function getOutlookEvents(url, when = 'upcoming', label = 'Calendar') {
  if (!isCalendarLink(url)) throw new Error('Not an Outlook or Google calendar link');
  const data = await load(url);
  const now = new Date();
  const span = 90 * 864e5;
  const [from, to] = when === 'past' ? [new Date(+now - span), now] : [now, new Date(+now + span)];
  const out = [];
  for (const ev of Object.values(data)) {
    if (ev.type !== 'VEVENT' || ev.status === 'CANCELLED') continue;
    const length = ev.end && ev.start ? +ev.end - +ev.start : 0;
    const starts = ev.rrule
      ? ev.rrule.between(from, to, true).filter((d) => !(ev.exdate && Object.values(ev.exdate).some((x) => +new Date(x) === +d)))
      : +ev.start >= +from && +ev.start <= +to ? [ev.start] : [];
    for (const s of starts) {
      const start = new Date(s);
      const text = `${ev.description || ''} ${ev.location || ''}`;
      let joinUrl = null, source = label;
      for (const [name, re] of JOIN) { const m = text.match(re); if (m) { joinUrl = m[0]; source = name; break; } }
      out.push({
        id: `cal-${label}-${ev.uid}-${+start}`, source, name: String(ev.summary || 'Busy'),
        start: start.toISOString(), end: new Date(+start + length).toISOString(), joinUrl,
        invitee: ev.organizer?.params?.CN ? { name: String(ev.organizer.params.CN).replace(/^"|"$/g, ''), email: '' } : null,
      });
    }
  }
  out.sort((a, b) => (when === 'past' ? new Date(b.start) - new Date(a.start) : new Date(a.start) - new Date(b.start)));
  return out;
}
