// Reads upcoming meetings from the Calendly API. Runs on the server only: the token never reaches the browser.
const BASE = 'https://api.calendly.com';

// Small in-memory cache: your profile never changes, and meeting lists are reused for 60 seconds.
let meUri = null;
const cache = new Map();
const TTL = 60_000;
async function cached(key, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return value;
}
async function userUri(get) {
  if (!meUri) meUri = (await get(`${BASE}/users/me`)).resource.uri;
  return meUri;
}

export function getMeetings(token, when = 'upcoming') {
  return cached(`m:${when}`, () => loadMeetings(token, when));
}

async function loadMeetings(token, when) {
  const headers = { Authorization: `Bearer ${token}` };
  const get = async (url) => {
    const r = await fetch(url, { headers });
    if (!r.ok) throw new Error(`Calendly ${r.status}`);
    return r.json();
  };
  const past = when === 'past';
  const now = new Date().toISOString();
  const q = new URLSearchParams({
    user: await userUri(get), status: 'active', count: '50',
    sort: past ? 'start_time:desc' : 'start_time:asc',
    ...(past ? { max_start_time: now } : { min_start_time: now }),
  });
  const events = (await get(`${BASE}/scheduled_events?${q}`)).collection;
  return Promise.all(events.map(async (e) => {
    let invitee = null;
    try { invitee = (await get(`${e.uri}/invitees?count=1`)).collection[0] || null; } catch { /* keep the meeting without invitee */ }
    return {
      id: e.uri.split('/').pop(),
      name: e.name,
      start: e.start_time,
      end: e.end_time,
      joinUrl: e.location?.join_url || null,
      location: e.location?.location || e.location?.type || null,
      invitee: invitee ? { name: invitee.name, email: invitee.email } : null,
    };
  }));
}

// Meeting types you can book (name, length, public booking link).
export function getEventTypes(token) {
  return cached('types', () => loadEventTypes(token));
}

async function loadEventTypes(token) {
  const headers = { Authorization: `Bearer ${token}` };
  const get = async (url) => {
    const r = await fetch(url, { headers });
    if (!r.ok) throw new Error(`Calendly ${r.status}`);
    return r.json();
  };
  const q = new URLSearchParams({ user: await userUri(get), active: 'true', count: '50' });
  return (await get(`${BASE}/event_types?${q}`)).collection.map((t) => ({
    id: t.uri.split('/').pop(), name: t.name, duration: t.duration, url: t.scheduling_url,
  }));
}
