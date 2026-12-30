import { useEffect, useState } from 'react';
import { EMAIL_ORIGINAL_URL, LINKEDIN_URL } from '../lib/site.js';
import Members from './Members.jsx';
import { supabase } from '../lib/supabase.js';
import { LEAD_TIMES, NOTIFY_TYPES, readNotify, writeNotify, allowNotifications, canNotify } from '../lib/notify.js';
import { useSettings, writeSettings, resetSettings, defaultSettings, getIcsUrl, setIcsUrl, getGoogleIcsUrl, setGoogleIcsUrl, calendarHeaders } from '../lib/settings.js';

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
    const r = await fetch('/api/outlook?when=upcoming', { headers });
    if (r.ok) return ['ok', 'Connected'];
    return r.status === 503 ? ['off', 'Not connected'] : ['bad', 'Link not working'];
  } catch { return ['bad', 'Unreachable']; }
}

function useStatus(links, sheets, tick) {
  const [st, setSt] = useState({});
  useEffect(() => {
    const set = (k, v) => setSt((s) => ({ ...s, [k]: v }));
    fetch('/api/calendly?when=types').then((r) => set('calendly', r.ok ? ['ok', 'Connected'] : r.status === 503 ? ['off', 'Token not set'] : ['bad', 'Token rejected'])).catch(() => set('calendly', ['bad', 'Unreachable']));
    fetch('/api/linkedin-leads').then((r) => r.json()).then((d) => set('linkedin', d.loggedIn ? ['ok', 'Logged in'] : ['off', 'Not logged in'])).catch(() => set('linkedin', ['bad', 'Unreachable']));
    fetch('/v1/me').then((r) => set('email', r.ok ? ['ok', 'Logged in'] : ['off', 'Not logged in'])).catch(() => set('email', ['bad', 'Unreachable']));
    calendarStatus(getIcsUrl() ? { 'x-ics-url': getIcsUrl() } : {}).then((v) => set('outlook', getIcsUrl() ? v : ['off', 'Not connected']));
    calendarStatus(getGoogleIcsUrl() ? { 'x-google-ics-url': getGoogleIcsUrl() } : {}).then((v) => set('google', getGoogleIcsUrl() ? v : ['off', 'Not connected']));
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

export default function Settings() {
  const settings = useSettings();
  const [tick, setTick] = useState(0);
  const status = useStatus(settings.links, settings.sheets, tick);
  const [links, setLinks] = useState(settings.links);
  const [sheets, setSheets] = useState(settings.sheets);
  const [custom, setCustom] = useState(settings.custom);
  const [saved, setSaved] = useState('');
  const [saved2, setSaved2] = useState(null); // is each tool's login saved on the server? (live site only)
  useEffect(() => {
    (async () => {
      if (!supabase) return;
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) return;
      const r = await fetch('/api/creds?tool=status', { headers: { authorization: `Bearer ${token}` } });
      if (r.ok) setSaved2(await r.json());
    })();
  }, []);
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

  const flash = (m) => { setSaved(m); setTimeout(() => setSaved(''), 2500); };
  const save = () => { writeSettings({ links, sheets, custom }); flash('Saved'); };
  const clearLogins = async () => {
    Object.keys(localStorage).filter((k) => /^cc\.(linkedin|email)\./.test(k)).forEach((k) => localStorage.removeItem(k));
    localStorage.setItem('cc.logins.off', '1');
    setLoginsOff(true);
    window.dispatchEvent(new Event('cc-logins'));
    // Also log the Email and LinkedIn tools out in this browser, so their status reads "Not logged in".
    await fetch('/api/tool-logout', { method: 'POST' }).catch(() => {});
    window.dispatchEvent(new Event('cc-logout'));
    setTick((n) => n + 1);
  };
  const reset = async () => {
    resetSettings(); setLinks(defaultSettings.links); setSheets(defaultSettings.sheets.map((s) => ({ ...s }))); setCustom([]);
    await clearLogins();
  };
  const turnLoginsOn = () => { localStorage.removeItem('cc.logins.off'); setLoginsOff(false); flash('Login details switched on. Reload the page.'); };
  const setSheet = (i, patch) => setSheets((a) => a.map((s, n) => (n === i ? { ...s, ...patch } : s)));

  return (
    <div className="settings">
      <Members />

      <section className="notify">
        <h2>Notifications</h2>
        <p className="muted small">Get alerted when things need your attention.</p>
        <div className="panel notify-card">
          {NOTIFY_TYPES.map(([k, title, text]) => (
            <div className="notify-row" key={k}>
              <div><div className="notify-title">{title}</div><div className="muted small">{k === 'meeting' ? `Desktop notification ${(LEAD_TIMES.find(([m]) => m === (Number(notify.meetingMins) || 15)) || LEAD_TIMES[2])[1]} before a meeting starts.` : text}</div></div>
              {k === 'meeting' && (
                <select className="notify-select" value={Number(notify.meetingMins) || 15} onChange={(e) => { const next = { ...notify, meetingMins: Number(e.target.value) }; setNotify(next); writeNotify(next); }}>
                  {LEAD_TIMES.map(([m, label]) => <option key={m} value={m}>{label} before</option>)}
                </select>
              )}
              <button role="switch" aria-checked={!!notify[k]} className={'switch' + (notify[k] ? ' on' : '')} onClick={() => toggleNotify(k)}><i /></button>
            </div>
          ))}
        </div>
        {perm === 'denied' && <p className="muted small">Notifications are blocked for this site in your browser. Allow them in the site settings (the lock icon next to the address), then switch these on.</p>}
        {perm === 'unsupported' && <p className="muted small">This browser does not support desktop notifications.</p>}
      </section>

      <section className="panel">
        <h2>Theme</h2>
        <p className="muted small">Light or dark look for the dashboard. The tools shown inside tabs keep their own look.</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className={'chip' + (theme === 'light' ? ' on' : '')} onClick={() => chooseTheme('light')}>Light</button>
          <button className={'chip' + (theme === 'dark' ? ' on' : '')} onClick={() => chooseTheme('dark')}>Dark</button>
        </div>
      </section>

      <section className="panel">
        <h2>Connections</h2>
        <ul className="rows">
          <li><span className="grow">Calendly (Meetings)</span><Status s={status.calendly} /></li>
          <li><span className="grow">LinkedIn dashboard (leads)</span><Status s={status.linkedin} /></li>
          <li><span className="grow">Email tool</span><Status s={status.email} /></li>
          <li><span className="grow">Outlook / Teams calendar</span><Status s={status.outlook} /></li>
          <li><span className="grow">Google Calendar and Zoom</span><Status s={status.google} /></li>
          <li><span className="grow">CRM</span><Status s={status.crm} /></li>
          <li><span className="grow">Website</span><Status s={status.website} /></li>
          <li><span className="grow">Sheets</span><Status s={status.sheets} /></li>
        </ul>
      </section>

      <section className="panel">
        <h2>Tool links</h2>
        {LINKS.map(([k, label]) => (
          <label key={k} className="field">{label}
            <input value={links[k]} onChange={(e) => setLinks({ ...links, [k]: e.target.value })} />
          </label>
        ))}
        <div className="field">
          <span style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <span>Outlook / Teams calendar (ICS link from Outlook &gt; Settings &gt; Calendar &gt; Shared calendars &gt; Publish a calendar)</span>
          </span>
          <div className="sheet-row" style={{ gridTemplateColumns: '1fr auto auto' }}>
            <input type="password" autoComplete="off" value={ics} placeholder="https://outlook.office365.com/owa/calendar/.../reachcalendar.ics" onChange={(e) => setIcs(e.target.value)} aria-label="Outlook calendar link" />
            <button className="chip" onClick={connectIcs}>Connect</button>
            <button className="chip" onClick={() => { setIcsUrl(''); location.reload(); }}>Disconnect</button>
          </div>
        </div>
        <div className="field">
          <span style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <span>Google Calendar and Zoom (Google Calendar &gt; Settings &gt; your calendar &gt; Integrate calendar &gt; Secret address in iCal format). Zoom meetings appear here when they are scheduled in this calendar.</span>
          </span>
          <div className="sheet-row" style={{ gridTemplateColumns: '1fr auto auto' }}>
            <input type="password" autoComplete="off" value={gics} placeholder="https://calendar.google.com/calendar/ical/.../basic.ics" onChange={(e) => setGics(e.target.value)} aria-label="Google calendar link" />
            <button className="chip" onClick={connectIcs}>Connect</button>
            <button className="chip" onClick={() => { setGoogleIcsUrl(''); location.reload(); }}>Disconnect</button>
          </div>
        </div>
        <div className="field">Email tool
          <div className="sheet-row" style={{ gridTemplateColumns: '1fr auto' }}>
            <input value={EMAIL_ORIGINAL_URL} readOnly />
            <a className="chip" href={EMAIL_ORIGINAL_URL} target="_blank" rel="noreferrer">Open ↗</a>
          </div>
        </div>
        <div className="field">LinkedIn dashboard
          <div className="sheet-row" style={{ gridTemplateColumns: '1fr auto' }}>
            <input value={LINKEDIN_URL} readOnly />
            <a className="chip" href={LINKEDIN_URL} target="_blank" rel="noreferrer">Open ↗</a>
          </div>
        </div>
      </section>

      <section className="panel">
        <h2>Added links</h2>
        <p className="muted small">Add any other tool. Each link becomes its own tab in the top bar, opened inside the dashboard. Click Save settings to apply.</p>
        {custom.map((c, i) => (
          <div key={i} className="sheet-row">
            <input className="nm" value={c.name} placeholder="Tab name" onChange={(e) => setCustom((a) => a.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)))} aria-label="Link name" />
            <input value={c.url} placeholder="https://..." onChange={(e) => setCustom((a) => a.map((x, n) => (n === i ? { ...x, url: e.target.value } : x)))} aria-label="Link address" />
            <button className="chip" onClick={() => setCustom((a) => a.filter((_, n) => n !== i))} title="Remove">✕</button>
          </div>
        ))}
        <div><button className="chip" onClick={() => setCustom((a) => [...a, { name: '', url: '' }])}>+ Add link</button></div>
      </section>

      <section className="panel">
        <h2>Sheets</h2>
        <p className="muted small">Name and link for each button on the Sheets tab. Leave a link empty to show "No link added yet".</p>
        {sheets.map((s, i) => (
          <div key={i} className="sheet-row">
            <input className="nm" value={s.name} onChange={(e) => setSheet(i, { name: e.target.value })} aria-label="Sheet name" />
            <input value={s.url} placeholder="Paste the Google Sheet link" onChange={(e) => setSheet(i, { url: e.target.value })} aria-label="Sheet link" />
            <button className="chip" onClick={() => setSheets((a) => a.filter((_, n) => n !== i))} title="Remove">✕</button>
          </div>
        ))}
        <div><button className="chip" onClick={() => setSheets((a) => [...a, { name: `Sheet ${a.length + 1}`, url: '' }])}>+ Add sheet</button></div>
      </section>

      <section className="panel">
        <h2>Saved login details</h2>
        <p className="muted small">The dashboard signs in to the Email and LinkedIn tools for you after you sign in here.</p>
        {saved2 && (
          <ul className="rows">
            <li><span className="grow">LinkedIn login on the server</span><span className="status"><span className={'dot ' + (saved2.linkedin ? 'green' : 'amber')} />{saved2.linkedin ? 'Saved' : 'Not set: add LINKEDIN_USER and LINKEDIN_PASS in Vercel'}</span></li>
            <li><span className="grow">Email login on the server</span><span className="status"><span className={'dot ' + (saved2.email ? 'green' : 'amber')} />{saved2.email ? 'Saved' : 'Not set: add EMAIL_USER and EMAIL_PASS in Vercel'}</span></li>
          </ul>
        )}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button className="chip" onClick={clearLogins}>Clear saved login details</button>
          {off && <><span className="muted small">Off: the tools will not be filled in or signed in automatically.</span><button className="chip" onClick={turnLoginsOn}>Switch back on</button></>}
        </div>
      </section>

      <div className="savebar">
        <button className="primary" onClick={save}>Save settings</button>
        <button className="chip" onClick={reset}>Reset to defaults</button>
        {saved && <span className="muted small">{saved}</span>}
      </div>
    </div>
  );
}
