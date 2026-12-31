import { useEffect, useState } from 'react';
import { EMAIL_ORIGINAL_URL, LINKEDIN_URL } from '../lib/site.js';
import Members from './Members.jsx';
import TeamCalendars from './TeamCalendars.jsx';
import EmailSettings from './EmailSettings.jsx';
import { LEAD_TIMES, NOTIFY_TYPES, readNotify, writeNotify, allowNotifications, canNotify } from '../lib/notify.js';
import { useSettings, writeSettings, resetSettings, defaultSettings, getIcsUrl, setIcsUrl, getGoogleIcsUrl, setGoogleIcsUrl, calendarAuth } from '../lib/settings.js';

const LINKS = [
  ['website', 'Website tab'],
  ['crm', 'CRM tab'],
];

// Can the browser reach this address at all? (No-cors: it cannot read the page, but a network failure is detected.)
async function reach(url) {
  if (!url) return ['off', 'No link added'];
  try {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 8000);
    await fetch(url, { mode: 'no-cors', signal: c.signal });
    clearTimeout(t);
    return ['ok', 'Reachable'];
  } catch { return ['bad', 'Unreachable']; }
}

async function calendarStatus(headers) {
  try {
    const r = await fetch('/api/outlook?when=upcoming', { headers: { ...headers, ...(await calendarAuth()) } });
    if (r.ok) return (await r.json()).notConfigured ? ['off', 'Not connected'] : ['ok', 'Connected'];
    return ['bad', 'Link not working'];
  } catch { return ['bad', 'Unreachable']; }
}

function useStatus(links, sheets, tick) {
  const [st, setSt] = useState({});
  useEffect(() => {
    const set = (k, v) => setSt((s) => ({ ...s, [k]: v }));
    fetch('/api/calendly?when=types').then((r) => set('calendly', r.ok ? ['ok', 'Connected'] : r.status === 503 ? ['off', 'Token not set'] : ['bad', 'Token rejected'])).catch(() => set('calendly', ['bad', 'Unreachable']));
    fetch('/api/linkedin-leads').then((r) => r.json()).then((d) => set('linkedin', d.loggedIn ? ['ok', 'Logged in'] : ['off', 'Not logged in'])).catch(() => set('linkedin', ['bad', 'Unreachable']));
    fetch('/v1/me').then((r) => set('email', r.ok ? ['ok', 'Logged in'] : ['off', 'Not logged in'])).catch(() => set('email', ['bad', 'Unreachable']));
    // A link of your own is checked directly; otherwise the link the admin shared with the team is reported.
    (async () => {
      let team = {};
      try { const { supabase } = await import('../lib/supabase.js'); const { data } = await supabase.auth.getSession(); const r = await fetch('/api/calendar-settings', { headers: { authorization: `Bearer ${data?.session?.access_token || ''}` } }); if (r.ok) team = await r.json(); } catch { /* none */ }
      const shared = ['ok', 'Shared by your admin'];
      calendarStatus(getIcsUrl() ? { 'x-ics-url': getIcsUrl() } : {}).then((v) => set('outlook', getIcsUrl() ? v : team.outlook ? shared : ['off', 'Not connected']));
      calendarStatus(getGoogleIcsUrl() ? { 'x-google-ics-url': getGoogleIcsUrl() } : {}).then((v) => set('google', getGoogleIcsUrl() ? v : team.google ? shared : ['off', 'Not connected']));
    })();
    reach(links.crm).then((v) => set('crm', v));
    reach(links.website).then((v) => set('website', v));
    const filled = sheets.filter((x) => x.url).length;
    set('sheets', filled === 0 ? ['off', 'No links added'] : filled === sheets.length ? ['ok', `${filled} of ${sheets.length} linked`] : ['off', `${filled} of ${sheets.length} linked`]);
  }, [tick]); // checked when the tab opens, and again after a reset
  return st;
}

function Status({ s }) {
  const [tone, text] = s || ['off', 'Checking…'];
  const color = { ok: 'green', off: 'amber', bad: 'red' }[tone];
  return <span className="status"><span className={'dot ' + color} />{text}</span>;
}

const I = {
  team: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></>,
  email: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  notifications: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" /></>,
  appearance: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  connections: <><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>,
  calendars: <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  links: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 21V9" /></>,
  sheets: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18M9 3v18" /></>,
  logins: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  advanced: <><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /><circle cx="12" cy="12" r="3" /></>,
};
const NAV = [
  ['team', 'Team members', 'Who can sign in'],
  ['email', 'Email', 'Invite sender (Zoho)'],
  ['notifications', 'Notifications', 'Desktop alerts'],
  ['appearance', 'Appearance', 'Light or dark'],
  ['connections', 'Connections', 'Status of each tool'],
  ['calendars', 'Calendars', 'Outlook, Teams, Google, Zoom'],
  ['links', 'Links & tabs', 'Tab addresses and extra tabs'],
  ['sheets', 'Sheets', 'Google Sheet buttons'],
  ['logins', 'Tool sign-in', 'Email and LinkedIn'],
  ['advanced', 'Advanced', 'Reset'],
];

function Section({ title, desc, children }) {
  return (
    <section className="st-section">
      <header className="st-head"><h2>{title}</h2>{desc && <p>{desc}</p>}</header>
      {children}
    </section>
  );
}
const Card = ({ children, className = '' }) => <div className={'st-card ' + className}>{children}</div>;
const Row = ({ title, help, children }) => (
  <div className="st-row">
    <div className="st-rowtext"><div className="st-rowtitle">{title}</div>{help && <div className="st-help">{help}</div>}</div>
    {children && <div className="st-ctl">{children}</div>}
  </div>
);

export default function Settings() {
  const settings = useSettings();
  const [section, setSection] = useState(() => localStorage.getItem('cc.settings.section') || 'team');
  const go = (id) => { setSection(id); localStorage.setItem('cc.settings.section', id); };
  const [tick, setTick] = useState(0);
  const status = useStatus(settings.links, settings.sheets, tick);
  const [links, setLinks] = useState(settings.links);
  const [sheets, setSheets] = useState(settings.sheets);
  const [custom, setCustom] = useState(settings.custom);
  const [saved, setSaved] = useState('');
  const [notify, setNotify] = useState(readNotify);
  const [perm, setPerm] = useState(canNotify() ? Notification.permission : 'unsupported');
  const toggleNotify = async (k) => {
    const next = { ...notify, [k]: !notify[k] };
    if (next[k]) { const p = await allowNotifications(); setPerm(p); if (p !== 'granted') return; }
    setNotify(next); writeNotify(next);
  };
  const [theme, setThemeNow] = useState(() => localStorage.getItem('cc.theme') || 'light');
  const chooseTheme = (v) => { localStorage.setItem('cc.theme', v); setThemeNow(v); window.dispatchEvent(new Event('cc-theme')); };
  const [off, setLoginsOff] = useState(() => localStorage.getItem('cc.logins.off') === '1');
  const [ics, setIcs] = useState(getIcsUrl());
  const [gics, setGics] = useState(getGoogleIcsUrl());
  const connectIcs = () => { setIcsUrl(ics); setGoogleIcsUrl(gics); location.reload(); };

  // Unsaved changes are the links, extra tabs and sheets on this page.
  const dirty = JSON.stringify({ links, sheets, custom }) !== JSON.stringify({ links: settings.links, sheets: settings.sheets, custom: settings.custom });
  const flash = (m) => { setSaved(m); setTimeout(() => setSaved(''), 2500); };
  const save = () => { writeSettings({ links, sheets, custom }); flash('Changes saved'); };
  const discard = () => { setLinks(settings.links); setSheets(settings.sheets); setCustom(settings.custom); };
  const clearLogins = async () => {
    Object.keys(localStorage).filter((k) => /^cc\.(linkedin|email)\./.test(k)).forEach((k) => localStorage.removeItem(k));
    localStorage.setItem('cc.logins.off', '1');
    setLoginsOff(true);
    window.dispatchEvent(new Event('cc-logins'));
    await fetch('/api/tool-logout', { method: 'POST' }).catch(() => {});
    window.dispatchEvent(new Event('cc-logout'));
    setTick((n) => n + 1);
  };
  const reset = async () => {
    if (!window.confirm('Reset links, extra tabs and sheets to the built-in ones, and sign out of the Email and LinkedIn tools in this browser?')) return;
    resetSettings(); setLinks(defaultSettings.links); setSheets(defaultSettings.sheets.map((s) => ({ ...s }))); setCustom([]);
    await clearLogins();
  };
  const turnLoginsOn = () => { localStorage.removeItem('cc.logins.off'); setLoginsOff(false); flash('Auto sign-in is on. Reload the page.'); };
  const setSheet = (i, patch) => setSheets((a) => a.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  const cur = NAV.find(([id]) => id === section) || NAV[0];

  const connection = (label, s) => <Row key={label} title={label}><Status s={s} /></Row>;

  return (
    <div className="st">
      <header className="st-top"><h1>Settings</h1><p>Manage your team, alerts, connections and links.</p></header>
      <div className="st-body">
        <nav className="st-nav" aria-label="Settings sections">
          <div className="st-navlabel">SETTINGS</div>
          {NAV.map(([id, label, hint]) => (
            <button key={id} className={'st-navitem' + (section === id ? ' on' : '')} onClick={() => go(id)} aria-current={section === id ? 'page' : undefined} title={hint}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{I[id]}</svg>
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="st-main">
          {section === 'team' && <Members />}

          {section === 'email' && <EmailSettings />}

          {section === 'notifications' && (
            <Section title="Notifications" desc="Get alerted when things need your attention. Alerts arrive while the dashboard is open in a browser tab.">
              <Card>
                <Row title="New email reply" help="Desktop notification when the Email tool gets a new reply.">
                  <button role="switch" aria-checked={!!notify.reply} className={'switch' + (notify.reply ? ' on' : '')} onClick={() => toggleNotify('reply')}><i /></button>
                </Row>
                <Row title="New hot lead on LinkedIn" help="Desktop notification when a new hot lead appears.">
                  <button role="switch" aria-checked={!!notify.lead} className={'switch' + (notify.lead ? ' on' : '')} onClick={() => toggleNotify('lead')}><i /></button>
                </Row>
                <Row title="Meeting starting soon" help="Desktop notification before a Calendly or calendar meeting.">
                  <select className="st-select" value={Number(notify.meetingMins) || 15} onChange={(e) => { const next = { ...notify, meetingMins: Number(e.target.value) }; setNotify(next); writeNotify(next); }}>
                    {LEAD_TIMES.map(([m, label]) => <option key={m} value={m}>{label} before</option>)}
                  </select>
                  <button role="switch" aria-checked={!!notify.meeting} className={'switch' + (notify.meeting ? ' on' : '')} onClick={() => toggleNotify('meeting')}><i /></button>
                </Row>
              </Card>
              {perm === 'denied' && <p className="st-note warn">Notifications are blocked for this site in your browser. Allow them from the lock icon next to the address, then switch these on.</p>}
              {perm === 'unsupported' && <p className="st-note warn">This browser does not support desktop notifications.</p>}
            </Section>
          )}

          {section === 'appearance' && (
            <Section title="Appearance" desc="Choose how the dashboard looks. The tools shown inside tabs keep their own look.">
              <div className="st-themes">
                {[['light', 'Light'], ['dark', 'Dark']].map(([v, label]) => (
                  <button key={v} className={'st-theme' + (theme === v ? ' on' : '')} onClick={() => chooseTheme(v)} aria-pressed={theme === v}>
                    <span className={'st-swatch ' + v}><i /><i /><i /></span>
                    <span className="st-themelabel">{label}</span>
                  </button>
                ))}
              </div>
            </Section>
          )}

          {section === 'connections' && (
            <Section title="Connections" desc="Whether each tool is reachable right now.">
              <Card>
                {connection('Calendly (Meetings)', status.calendly)}
                {connection('LinkedIn dashboard (leads)', status.linkedin)}
                {connection('Email tool', status.email)}
                {connection('Outlook / Teams calendar', status.outlook)}
                {connection('Google Calendar and Zoom', status.google)}
                {connection('CRM', status.crm)}
                {connection('Website', status.website)}
                {connection('Sheets', status.sheets)}
              </Card>
              <div><button className="btn" onClick={() => setTick((n) => n + 1)}>Check again</button></div>
            </Section>
          )}

          {section === 'calendars' && (
            <Section title="Calendars" desc="Connect a calendar so meetings blocked in Teams, Outlook, Google Calendar or Zoom appear next to your Calendly meetings.">
              <TeamCalendars onChange={() => setTick((n) => n + 1)} />
              <Card className="st-pad">
                <div className="st-cal">
                  <div className="st-calhead"><h3>Outlook / Teams</h3><Status s={status.outlook} /></div>
                  <label className="st-label" htmlFor="ics">Published calendar link (ICS)</label>
                  <input id="ics" type="password" autoComplete="off" value={ics} placeholder="https://outlook.office365.com/owa/calendar/.../reachcalendar.ics" onChange={(e) => setIcs(e.target.value)} />
                  <details className="st-how"><summary>Where do I find this link?</summary>Outlook → Settings → Calendar → Shared calendars → Publish a calendar → choose the calendar, set "Can view all details", click Publish and copy the ICS link.</details>
                  <div className="st-actions"><button className="btn primary-btn" onClick={connectIcs}>Connect</button><button className="btn" onClick={() => { setIcsUrl(''); location.reload(); }}>Disconnect</button></div>
                </div>
              </Card>
              <Card className="st-pad">
                <div className="st-cal">
                  <div className="st-calhead"><h3>Google Calendar and Zoom</h3><Status s={status.google} /></div>
                  <label className="st-label" htmlFor="gics">Secret address in iCal format</label>
                  <input id="gics" type="password" autoComplete="off" value={gics} placeholder="https://calendar.google.com/calendar/ical/.../basic.ics" onChange={(e) => setGics(e.target.value)} />
                  <details className="st-how"><summary>Where do I find this link?</summary>Google Calendar → Settings → your calendar → Integrate calendar → Secret address in iCal format. Zoom meetings appear here when they are scheduled in this calendar.</details>
                  <div className="st-actions"><button className="btn primary-btn" onClick={connectIcs}>Connect</button><button className="btn" onClick={() => { setGoogleIcsUrl(''); location.reload(); }}>Disconnect</button></div>
                </div>
              </Card>
            </Section>
          )}

          {section === 'links' && (
            <Section title="Links & tabs" desc="The address each tab opens, and any extra tools you want as their own tab.">
              <Card className="st-pad">
                <div className="st-form">
                  {LINKS.map(([k, label]) => (
                    <div key={k} className="st-field"><label className="st-label" htmlFor={'l-' + k}>{label}</label><input id={'l-' + k} value={links[k]} onChange={(e) => setLinks({ ...links, [k]: e.target.value })} /></div>
                  ))}
                  <div className="st-field"><span className="st-label">Email tool</span><div className="st-inline"><input value={EMAIL_ORIGINAL_URL} readOnly /><a className="btn" href={EMAIL_ORIGINAL_URL} target="_blank" rel="noreferrer">Open</a></div></div>
                  <div className="st-field"><span className="st-label">LinkedIn dashboard</span><div className="st-inline"><input value={LINKEDIN_URL} readOnly /><a className="btn" href={LINKEDIN_URL} target="_blank" rel="noreferrer">Open</a></div></div>
                </div>
              </Card>
              <header className="st-sub"><h3>Extra tabs</h3><p>Each link becomes its own tab in the top bar, opened inside the dashboard.</p></header>
              <Card className="st-pad">
                {custom.length === 0 && <p className="st-empty">No extra tabs yet.</p>}
                {custom.map((c, i) => (
                  <div key={i} className="st-line">
                    <input className="nm" value={c.name} placeholder="Tab name" onChange={(e) => setCustom((a) => a.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)))} aria-label="Tab name" />
                    <input value={c.url} placeholder="https://…" onChange={(e) => setCustom((a) => a.map((x, n) => (n === i ? { ...x, url: e.target.value } : x)))} aria-label="Tab address" />
                    <button className="btn ghost" onClick={() => setCustom((a) => a.filter((_, n) => n !== i))} aria-label="Remove tab">Remove</button>
                  </div>
                ))}
                <div><button className="btn" onClick={() => setCustom((a) => [...a, { name: '', url: '' }])}>+ Add tab</button></div>
              </Card>
            </Section>
          )}

          {section === 'sheets' && (
            <Section title="Sheets" desc="The name and link for each button on the Sheets tab. A button with no link shows “No link added yet”.">
              <Card className="st-pad">
                {sheets.map((s, i) => (
                  <div key={i} className="st-line">
                    <input className="nm" value={s.name} onChange={(e) => setSheet(i, { name: e.target.value })} aria-label="Sheet name" />
                    <input value={s.url} placeholder="Paste the Google Sheet link" onChange={(e) => setSheet(i, { url: e.target.value })} aria-label="Sheet link" />
                    <button className="btn ghost" onClick={() => setSheets((a) => a.filter((_, n) => n !== i))} aria-label="Remove sheet">Remove</button>
                  </div>
                ))}
                <div><button className="btn" onClick={() => setSheets((a) => [...a, { name: `Sheet ${a.length + 1}`, url: '' }])}>+ Add sheet</button></div>
              </Card>
            </Section>
          )}

          {section === 'logins' && (
            <Section title="Tool sign-in" desc="After you sign in here, the dashboard signs in to the Email and LinkedIn tools for you.">
              <Card>
                <Row title="Automatic sign-in" help={off ? 'Off. The tools will not be signed in for you.' : 'On. The tools open already signed in.'}>
                  {off ? <button className="btn primary-btn" onClick={turnLoginsOn}>Switch on</button> : <button className="btn" onClick={clearLogins}>Clear and sign out</button>}
                </Row>
              </Card>
              <p className="st-note">Clearing removes the saved details from this browser, signs the tools out here, and turns automatic sign-in off.</p>
            </Section>
          )}

          {section === 'advanced' && (
            <Section title="Advanced" desc="Actions that change more than one setting.">
              <Card className="st-danger">
                <Row title="Reset to defaults" help="Sets links, extra tabs and sheets back to the built-in ones, and signs out of the Email and LinkedIn tools in this browser.">
                  <button className="btn danger" onClick={reset}>Reset</button>
                </Row>
              </Card>
            </Section>
          )}
        </div>
      </div>

      {(dirty || saved) && (
        <div className="st-savebar" role="status">
          {dirty ? <><span>You have unsaved changes</span><span className="st-sp" /><button className="btn" onClick={discard}>Discard</button><button className="btn primary-btn" onClick={save}>Save changes</button></> : <span className="ok">✓ {saved}</span>}
        </div>
      )}
    </div>
  );
}
