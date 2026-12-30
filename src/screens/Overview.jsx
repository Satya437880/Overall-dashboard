import { useEffect, useState } from 'react';
import { Src, Bars } from '../components.jsx';
import { fetchMeetings } from '../lib/meetings.js';

const DAYS = 30;
const iso = (d) => new Date(d).toISOString();
const dayMs = 864e5;

// Every number on this screen comes from a connected tool. A tool that is not connected or not logged in shows as such.
async function getJson(url) {
  const r = await fetch(url);
  if (r.status === 401 || r.status === 503) return { off: true };
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

async function loadEmail() {
  const me = await getJson('/v1/me');
  if (me.off) return { off: true };
  const slug = me.workspaces?.[0]?.slug;
  if (!slug) return { off: true };
  const now = Date.now();
  const q = (from, to) => `/v1/workspaces/${slug}/analytics?from=${encodeURIComponent(iso(from))}${to ? `&to=${encodeURIComponent(iso(to))}` : ''}`;
  const [cur, prev] = await Promise.all([getJson(q(now - DAYS * dayMs)), getJson(q(now - 2 * DAYS * dayMs, now - DAYS * dayMs))]);
  return { cur, prev };
}

// Last result is kept for the session, so coming back to Overview shows at once and refreshes in the background.
let cache = null;
let cachedAt = 0;
if (typeof window !== 'undefined') window.addEventListener('cc-logout', () => { cache = null; });

function useOverview() {
  const [d, setD] = useState(cache || { loading: true });
  const [tick, setTick] = useState(0);
  // A tool finished signing in (automatically) in the background: read the numbers again.
  useEffect(() => {
    const on = () => { cache = null; setTick((n) => n + 1); };
    window.addEventListener('cc-logged-in', on);
    return () => window.removeEventListener('cc-logged-in', on);
  }, []);
  useEffect(() => {
    if (cache && Date.now() - cachedAt < 60000) return;
    let live = true;
    const settle = (p) => p.then((v) => ({ v })).catch(() => ({ error: true }));
    Promise.all([
      settle(loadEmail()),
      settle(getJson('/api/linkedin-leads')),
      settle(fetchMeetings('upcoming').then((d) => (d.off ? { off: true } : d))),
      settle(fetchMeetings('past').then((d) => (d.off ? { off: true } : d))),
    ]).then(([email, linkedin, up, past]) => {
      cache = { email, linkedin, up, past };
      cachedAt = Date.now();
      if (live) setD(cache);
    });
    return () => { live = false; };
  }, [tick]);
  return d;
}

function delta(cur, prev) {
  if (prev == null) return null;
  if (!prev) return cur ? 'new' : 'no change';
  const p = Math.round(((cur - prev) / prev) * 100);
  return `${p >= 0 ? '+' : ''}${p}% vs previous ${DAYS} days`;
}

function Kpi({ label, value, note, source, off }) {
  return (
    <div className="panel kpi">
      <span className="label">{label}</span>
      <span className="num">{off ? '–' : value}</span>
      <span className="muted small">{off ? off : note || ' '}</span>
      {source && <Src>{source}</Src>}
    </div>
  );
}

const state = (r) => (!r || r.error ? 'Could not load' : r.v?.off ? 'Not connected' : null);
const lead = (r) => (!r || r.error ? 'Could not load' : r.v?.loggedIn === false ? 'Log in to LinkedIn tab' : null);

export default function Overview() {
  const d = useOverview();
  if (d.loading) return <p className="muted">Loading…</p>;

  const email = d.email.v && !d.email.v.off ? d.email.v : null;
  const emailOff = state(d.email) === 'Not connected' ? 'Log in on the Email tab' : state(d.email);
  const li = d.linkedin.v?.loggedIn ? d.linkedin.v : null;
  const liOff = lead(d.linkedin);
  const calOff = state(d.up) === 'Not connected' ? 'Token not set' : state(d.up);
  const up = d.up.v?.meetings || [];
  const monthAgo = Date.now() - DAYS * dayMs;
  const pastMonth = (d.past.v?.meetings || []).filter((m) => new Date(m.start).getTime() >= monthAgo);

  const sent = email?.cur.totals.sent, replied = email?.cur.totals.replied;

  const funnel = email ? [
    ['Added', email.cur.funnel.added], ['Contacted', email.cur.totals.contacted], ['Replied', email.cur.totals.replied],
    ['Positive', email.cur.funnel.positive], ['Meetings', email.cur.funnel.meetings],
  ] : [];
  const fmax = Math.max(1, ...funnel.map((f) => f[1]));
  const daily = email?.cur.daily || [];
  const dmax = Math.max(1, ...daily.map((x) => x.sent));
  const cats = li ? ['Hot lead', 'Positive', 'Not at this time', 'Cold', 'Negative'].map((k) => ({ label: k, n: li.counts?.[k] ?? 0 })) : [];

  return (
    <>
      <p className="muted small" style={{ margin: 0 }}>Last {DAYS} days. Numbers come straight from each tool.</p>
      <div className="kpis">
        <Kpi label="Emails sent" value={sent} note={email && delta(sent, email.prev.totals.sent)} off={emailOff} />
        <Kpi label="Email replies" value={replied} note={email && delta(replied, email.prev.totals.replied)} off={emailOff} />
        <Kpi label="LinkedIn prospects" value={li?.counts?.All} note="all time" source="LinkedIn dashboard" off={liOff} />
        <Kpi label="Hot leads" value={li?.counts?.['Hot lead']} note="LinkedIn, all time" source="LinkedIn dashboard" off={liOff} />
        <Kpi label="Positive leads" value={li?.counts?.Positive} note="LinkedIn, all time" source="LinkedIn dashboard" off={liOff} />
        <Kpi label="Upcoming meetings" value={up.length} note={`${pastMonth.length} held in last ${DAYS} days`} source="Calendly" off={calOff} />
      </div>

      <div className="grid">
        <section className="panel actions">
          <h2>Upcoming meetings</h2>
          {calOff ? <p className="muted small">{calOff}</p> : up.length === 0 ? <p className="muted small">No upcoming meetings.</p> : (
            <ul className="rows">
              {up.map((m) => (
                <li key={m.id}>
                  <span className="dot green" />
                  <div>
                    <strong>{m.source ? m.name : m.invitee?.name || 'Meeting'}{m.source && <span className="badge teams">{m.source}</span>}{m.via && <span className="badge">{m.via}</span>}</strong>
                    <div className="small muted">
                      {new Date(m.start).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · {new Date(m.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {m.source ? `${m.source} meeting` : m.name.trim()}
                      {m.joinUrl && <> · <a href={m.joinUrl} target="_blank" rel="noreferrer">Join</a></>}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Src>Calendly, Teams</Src>
        </section>

        <section className="panel funnel">
          <h2>Email funnel</h2>
          {!email ? <p className="muted small">{emailOff}</p> : funnel.map(([stage, n], i) => (
            <div className="frow" key={stage}>
              <span className="flabel">{stage}</span>
              <div className="fbar"><i style={{ width: `${(n / fmax) * 100}%` }} /></div>
              <span className="fnum">{n}</span>
              <span className="small muted fdrop">{i && funnel[i - 1][1] ? `-${Math.round((1 - n / funnel[i - 1][1]) * 100)}%` : ''}</span>
            </div>
          ))}
        </section>

        <section className="panel">
          <h2>LinkedIn replies by category</h2>
          {!li ? <p className="muted small">{liOff}</p> : <Bars items={cats} />}
          <Src>LinkedIn dashboard</Src>
        </section>

        <section className="panel">
          <h2>Emails sent per day</h2>
          {!email ? <p className="muted small">{emailOff}</p> : (
            <div className="spark" role="img" aria-label="Emails sent per day">
              {daily.map((x) => <i key={x.day} title={`${x.day}: ${x.sent} sent`} style={{ height: `${Math.max(2, (x.sent / dmax) * 100)}%` }} />)}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
