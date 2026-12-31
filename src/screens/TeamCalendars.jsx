import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';

async function call(method, body) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch('/api/calendar-settings', {
    method, headers: { authorization: `Bearer ${data?.session?.access_token || ''}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let j = {};
  try { j = await r.json(); } catch { /* empty */ }
  return { ok: r.ok, status: r.status, ...j };
}

// Calendar links the admin shares with everyone who signs in (kept on the server, encrypted, never sent to the browser).
export default function TeamCalendars({ onChange }) {
  const [t, setT] = useState(null);
  const [form, setForm] = useState({ outlook: '', google: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: '', bad: false });
  useEffect(() => { if (supabase) call('GET').then((r) => r.ok && setT(r)); }, []);
  if (!t) return null;
  const say = (text, bad = false) => setMsg({ text, bad });
  const apply = (r) => { setT(r); onChange?.(r); };
  const share = async () => {
    if (!form.outlook.trim() && !form.google.trim()) return say('Paste a calendar link first.', true);
    setBusy(true); say('');
    const r = await call('POST', form);
    setBusy(false);
    if (!r.ok) return say(r.error || 'Could not save.', true);
    apply(r); setForm({ outlook: '', google: '' }); say('Shared with everyone who signs in.');
  };
  const remove = async (which) => {
    setBusy(true);
    const r = await call('DELETE', { which });
    setBusy(false);
    if (r.ok) { apply(r); say('Removed.'); } else say(r.error || 'Could not remove.', true);
  };
  const on = (v) => <span className="status"><span className={'dot ' + (v ? 'green' : 'amber')} />{v ? 'Shared with the team' : 'Not shared'}</span>;

  if (!t.admin) {
    return (t.outlook || t.google) ? <div className="st-card st-pad"><p className="ze-note">Your admin has shared a team calendar. Its meetings appear in Meetings for you automatically.</p></div> : null;
  }
  return (
    <div className="st-card st-pad">
      <div className="st-cal">
        <div className="st-calhead"><h3>Share with the whole team</h3></div>
        <p className="ze-note">Paste a calendar link here once and every signed-in user sees those meetings. The link is stored encrypted on the server and is never shown again.</p>
        <label className="st-label" htmlFor="tc-o">Outlook / Teams link (ICS)</label>
        <input id="tc-o" type="password" autoComplete="off" value={form.outlook} placeholder={t.outlook ? 'A link is already shared. Paste a new one to replace it' : 'https://outlook.office365.com/owa/calendar/.../reachcalendar.ics'} onChange={(e) => setForm({ ...form, outlook: e.target.value })} />
        <div className="st-calhead">{on(t.outlook)}{t.outlook && <button className="btn" disabled={busy} onClick={() => remove('outlook')}>Remove</button>}</div>
        <label className="st-label" htmlFor="tc-g">Google Calendar / Zoom link (iCal)</label>
        <input id="tc-g" type="password" autoComplete="off" value={form.google} placeholder={t.google ? 'A link is already shared. Paste a new one to replace it' : 'https://calendar.google.com/calendar/ical/.../basic.ics'} onChange={(e) => setForm({ ...form, google: e.target.value })} />
        <div className="st-calhead">{on(t.google)}{t.google && <button className="btn" disabled={busy} onClick={() => remove('google')}>Remove</button>}</div>
        <div className="st-actions"><button className="btn primary-btn" disabled={busy} onClick={share}>{busy ? 'Saving…' : 'Share with everyone'}</button></div>
        {msg.text && <p className={msg.bad ? 'lg-err' : 'ze-note'} role="status">{msg.text}</p>}
      </div>
    </div>
  );
}
