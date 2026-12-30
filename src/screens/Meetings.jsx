import { useEffect, useState } from 'react';
import { Src } from '../components.jsx';
import { hasMeeting } from '../lib/match.js';
import { fetchMeetings } from '../lib/meetings.js';

const day = (iso) => new Date(iso).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const embedUrl = (u) => `${u}${u.includes('?') ? '&' : '?'}embed_domain=${location.hostname}&embed_type=Inline&hide_gdpr_banner=1`;

// Fetched once and shared, so switching buttons is instant after the first load.
const store = {};
function load(when) {
  const job = when === 'types'
    ? fetch('/api/calendly?when=types').then(async (r) => {
        if (r.status === 503) return { demo: true };
        if (!r.ok) throw new Error('Calendly could not be reached. Check the token.');
        return r.json();
      })
    : fetchMeetings(when).then((d) => (d.off ? { demo: true } : d));
  return (store[when] = store[when] || job.catch((e) => { delete store[when]; throw e; }));
}

const initials = (n) => n.replace(/[^A-Za-z\s]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
const clip = (t, n) => (t && t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);

function LeadCard({ p, tone, booked }) {
  return (
    <article className={'lead ' + tone}>
      <header>
        <span className="avatar">{initials(p.name)}</span>
        <div className="who">
          <strong title={p.name}>{p.name}{booked && <span className="badge">Meeting booked</span>}</strong>
          {p.designation && <span className="role" title={p.designation}>{clip(p.designation, 90)}</span>}
          {p.company && <span className="co" title={p.company}>{clip(p.company, 60)}</span>}
        </div>
      </header>
      {p.reply && <blockquote>{clip(p.reply, 260)}</blockquote>}
      <footer>
        <span className="date">{p.when || (p.repliedAt ? `Replied ${p.repliedAt}` : '')}</span>
        {p.linkedinUrl && <a href={p.linkedinUrl} target="_blank" rel="noreferrer">Profile ↗</a>}
      </footer>
    </article>
  );
}

const SECTIONS = [
  ['upcoming', 'Upcoming meetings', 'green'],
  ['hot', 'Hot leads', 'red'],
  ['positive', 'Positive leads', 'amber'],
];

function LinkedinLeads() {
  const [st, setSt] = useState({ loading: true });
  const [upcoming, setUpcoming] = useState([]);
  const [past, setPast] = useState([]);
  const [show, setShow] = useState('all');
  const [q, setQ] = useState('');
  useEffect(() => {
    // Uses your own LinkedIn dashboard login: if you are not signed in there, nothing is shown.
    fetch('/api/linkedin-leads', { credentials: 'same-origin' })
      .then(async (r) => {
        if (!r.ok) throw new Error('LinkedIn data could not be read.');
        setSt({ data: await r.json() });
      })
      .catch((e) => setSt({ error: e.message }));
    load('upcoming').then((d) => setUpcoming(d.meetings || [])).catch(() => {});
    load('past').then((d) => setPast(d.meetings || [])).catch(() => {});
  }, []);
  if (st.loading) return <p className="muted">Loading…</p>;
  if (st.error) return <p className="red">{st.error}</p>;
  if (!st.data.loggedIn) return <p className="muted">Log in to the LinkedIn tab to see your hot and positive leads here. Nothing is shown until you are logged in.</p>;

  const lists = {
    upcoming: upcoming.map((m) => ({
      id: m.id, name: m.source ? m.name : m.invitee?.name || 'Meeting', designation: m.source ? `${m.source} meeting` : m.name.trim(), when: `${new Date(m.start).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ${time(m.start)}`,
    })),
    hot: st.data.hot,
    positive: st.data.positive,
  };
  const term = q.trim().toLowerCase();
  const match = (p) => !term || [p.name, p.company, p.designation, p.reply].some((v) => v && v.toLowerCase().includes(term));

  return (
    <>
      <div className="stats">
        <button className={'stat' + (show === 'all' ? ' on' : '')} onClick={() => setShow('all')}>
          <b>{lists.upcoming.length + lists.hot.length + lists.positive.length}</b><span>All</span>
        </button>
        {SECTIONS.map(([k, label, tone]) => (
          <button key={k} className={`stat ${tone}` + (show === k ? ' on' : '')} onClick={() => setShow(k)}>
            <b>{lists[k].length}</b><span>{label}</span>
          </button>
        ))}
        <input className="search" placeholder="Search name, company or reply" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {SECTIONS.filter(([k]) => show === 'all' || show === k).map(([k, label, tone]) => {
        const items = lists[k].filter(match);
        return (
          <section key={k} className="lead-section">
            <h3><span className={'dot ' + tone} />{label}<em>{items.length}</em></h3>
            {items.length === 0 ? <p className="muted small">None right now.</p> : (
              <div className="lead-grid">{items.map((p) => <LeadCard key={k + p.id} p={p} tone={tone} booked={k !== 'upcoming' && hasMeeting(p, [...upcoming, ...past])} />)}</div>
            )}
          </section>
        );
      })}
      <Src>LinkedIn dashboard, Calendly</Src>
    </>
  );
}

const VIEWS = [['past', 'Past meetings'], ['upcoming', 'Upcoming meetings'], ['book', 'Book a new meeting'], ['linkedin', 'LinkedIn meeting']];

export default function Meetings() {
  const [view, setView] = useState('upcoming');
  const [state, setState] = useState({ loading: true, items: [], demo: false, error: '' });
  const [type, setType] = useState(null);

  useEffect(() => { ['upcoming', 'past', 'types'].forEach((w) => load(w).catch(() => {})); }, []);

  useEffect(() => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    setType(null);
    if (view === 'linkedin') return setState({ loading: false, items: [], demo: false, error: '' });
    const when = view === 'book' ? 'types' : view;
    load(when)
      .then((d) => {
        if (d.demo) return setState({ loading: false, items: [], demo: true, error: '' });
        setState({ loading: false, items: d.types || d.meetings, demo: false, error: '' });
        if (d.types) setType(d.types[0] || null); // open the first booking page straight away
      })
      .catch((e) => setState({ loading: false, items: [], demo: false, error: e.message }));
  }, [view]);

  const groups = view !== 'past' && view !== 'upcoming' ? {} : state.items.reduce((acc, m) => {
    const k = day(m.start);
    (acc[k] = acc[k] || []).push(m);
    return acc;
  }, {});

  return (
    <section className="panel">
      <h2>Meetings</h2>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
        {VIEWS.map(([id, label]) => (
          <button key={id} className={'chip' + (view === id ? ' on' : '')} onClick={() => setView(id)}>{label}</button>
        ))}
      </div>
      {state.demo && <p className="muted small">Calendly is not connected. Add CALENDLY_TOKEN to .env.local.</p>}
      {state.error && <p className="red">{state.error}</p>}
      {state.loading && <p className="muted">Loading…</p>}

      {view === 'linkedin' && <LinkedinLeads />}

      {view === 'book' && !state.loading && !state.error && (
        <>
          {state.items.length > 1 && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            {state.items.map((t) => (
              <button key={t.id} className={'chip' + (type?.id === t.id ? ' on' : '')} onClick={() => setType(t)}>
                {t.name.trim()} · {t.duration} min
              </button>
            ))}
          </div>}
          {state.items.length === 0 && !state.demo && <p className="muted">No active meeting types found.</p>}
          {type && <iframe key={type.id} title={type.name} src={embedUrl(type.url)} style={{ width: '100%', height: 'calc(100vh - 150px)', minHeight: 900, border: 0, background: '#fff', marginTop: 8 }} />}
        </>
      )}

      {(view === 'past' || view === 'upcoming') && !state.loading && !state.error && state.items.length === 0 && (
        <p className="muted">{view === 'past' ? 'No past meetings.' : 'No upcoming meetings.'}</p>
      )}
      {Object.entries(groups).map(([k, list]) => (
        <div key={k} style={{ marginTop: 12 }}>
          <div className="kpi"><span className="label">{k}</span></div>
          <ul className="rows" style={{ marginTop: 8 }}>
            {list.map((m) => (
              <li key={m.id}>
                <span className={'dot ' + (view === 'past' ? 'grey' : 'green')} />
                <div>
                  <strong>{time(m.start)}</strong> · {m.name.trim()}{m.source && <span className="badge teams">{m.source}</span>}{m.via && <span className="badge">{m.via}</span>}
                  <div className="small muted">
                    {m.invitee ? [m.invitee.name, m.invitee.email].filter(Boolean).join(' · ') : m.source ? 'From your calendar' : 'No invitee'}
                    {view === 'upcoming' && m.joinUrl && <> · <a href={m.joinUrl} target="_blank" rel="noreferrer">Join</a></>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {view !== 'book' && view !== 'linkedin' && <Src>Calendly</Src>}
    </section>
  );
}
