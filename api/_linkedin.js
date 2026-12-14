// Reads the LinkedIn dashboard's replies using the signed-in user's own session cookie.
// No database access: if the user is not logged in to the LinkedIn dashboard, nothing is returned.
export const LINKEDIN_BASE = 'https://linkedin-dashboard-git-supabase-vercel-emilyjohson502-7467.vercel.app';
const COOKIE = 'mpss_session';
const PER_PAGE = 25;
const MAX_PAGES = 8;


export function sessionCookie(cookieHeader = '') {
  const m = cookieHeader.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  return m || null;
}

// The page streams its table in pieces; running its own inline scripts in a DOM puts the rows back together.
async function parseRows(html) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true });
  const doc = dom.window.document;
  const rows = [...doc.querySelectorAll('table:not([hidden]) tbody tr')].map((tr) => {
    const td = [...tr.querySelectorAll(':scope > td')];
    if (td.length < 10) return null;
    const t = (i) => td[i].textContent.replace(/\s+/g, ' ').trim();
    const clean = (v) => (v === '-' || /^(No reply yet|Not captured)$/.test(v) ? null : v);
    const id = (td[1].querySelector('a')?.getAttribute('href') || '').match(/\/prospects\/(\d+)/)?.[1];
    return {
      id, name: t(1), linkedinUrl: td[2].querySelector('a[href^="http"]')?.getAttribute('href') || null,
      reply: clean(t(4)), category: t(5), company: clean(t(6)), designation: clean(t(7)),
      status: t(8), repliedAt: clean(t(9)),
    };
  }).filter((r) => r && r.id);
  // The filter chips carry the totals, e.g. "Hot lead 28".
  const counts = {};
  for (const a of doc.querySelectorAll('nav[aria-label="Filter by category"] a')) {
    const m = a.textContent.replace(/\s+/g, ' ').trim().match(/^(.*?)\s+(\d+)$/);
    if (m) counts[m[1]] = Number(m[2]);
  }
  dom.window.close();
  return { rows, counts };
}

async function fetchStatus(cookie, status) {
  const out = [];
  let counts = {};
  for (let page = 1; page <= MAX_PAGES; page++) {
    const r = await fetch(`${LINKEDIN_BASE}/prospects?status=${status}&page=${page}`, { headers: { cookie }, redirect: 'manual' });
    if (r.status >= 300 && r.status < 400) return { loggedOut: true, rows: [], counts: {} };
    if (!r.ok) throw new Error(`LinkedIn dashboard ${r.status}`);
    const { rows, counts: c } = await parseRows(await r.text());
    counts = c;
    out.push(...rows);
    if (rows.length < PER_PAGE) break;
  }
  return { loggedOut: false, rows: out, counts };
}

const seen = new Map();
export async function getLinkedinLeads(cookieHeader) {
  const cookie = sessionCookie(cookieHeader);
  if (!cookie) return { loggedIn: false };
  const hit = seen.get(cookie);
  if (hit && Date.now() - hit.at < 60000) return hit.data;
  const data = await readLeads(cookie);
  seen.set(cookie, { at: Date.now(), data });
  if (seen.size > 20) seen.delete(seen.keys().next().value);
  return data;
}

async function readLeads(cookie) {
  const [hot, positive] = await Promise.all([fetchStatus(cookie, 'hot'), fetchStatus(cookie, 'warm')]);
  if (hot.loggedOut || positive.loggedOut) return { loggedIn: false };
  return { loggedIn: true, hot: hot.rows, positive: positive.rows, counts: hot.counts };
}
