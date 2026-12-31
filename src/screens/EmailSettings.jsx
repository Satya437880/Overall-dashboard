import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';

// The Zoho mailbox that sends invites. Only an admin can see it (the server decides).
async function call(method, body) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch('/api/email-settings', {
    method, headers: { authorization: `Bearer ${data?.session?.access_token || ''}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let j = {};
  try { j = await r.json(); } catch { /* empty */ }
  return { ok: r.ok, status: r.status, ...j };
}

const REGIONS = [['com', 'United States (zoho.com)'], ['eu', 'Europe (zoho.eu)'], ['in', 'India (zoho.in)'], ['com.au', 'Australia (zoho.com.au)'], ['jp', 'Japan (zoho.jp)'], ['ca', 'Canada (zohocloud.ca)']];
const Eye = ({ off }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{off && <path d="M3 3l18 18" />}</svg>;

export default function EmailSettings() {
  const [state, setState] = useState('loading'); // loading | ok | off | hidden
  const [cfg, setCfg] = useState({ connected: false, email: '', region: 'com', siteUrl: '' });
  const [form, setForm] = useState({ email: '', password: '', region: 'com', siteUrl: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState('');
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState({ text: '', bad: false });

  const load = async () => {
    if (!supabase) return setState('off');
    const r = await call('GET');
    if (r.status === 503) return setState('off');
    if (!r.ok) return setState('hidden');
    setCfg(r); setForm((f) => ({ ...f, email: r.email, region: r.region, siteUrl: r.siteUrl })); setState('ok');
  };
  useEffect(() => { load(); }, []);
  const say = (text, bad = false) => { setMsg({ text, bad }); if (!bad) setTimeout(() => setMsg({ text: '', bad: false }), 4000); };

  const connect = async (e) => {
    e.preventDefault(); setBusy('connect'); say('');
    const r = await call('POST', form);
    setBusy('');
    if (!r.ok) return say(r.error || 'Could not connect.', true);
    setCfg(r); setForm((f) => ({ ...f, password: '' })); setEditing(false); setMsg({ text: '', bad: false });
  };
  const test = async () => {
    setBusy('test'); say('');
    const r = await call('POST', { action: 'test' });
    setBusy('');
    r.ok ? say(`Test email sent to ${r.sentTo}. Check that inbox.`) : say(r.error || 'The test email could not be sent.', true);
  };
  const disconnect = async () => {
    if (!window.confirm('Disconnect Zoho mail? Invites by email will stop until you connect it again.')) return;
    const r = await call('DELETE');
    if (r.ok) { setCfg(r); setEditing(false); setForm({ email: '', password: '', region: 'com', siteUrl: '' }); say('Disconnected.'); }
  };

  if (state === 'loading') return <p className="muted">Loading…</p>;
  if (state === 'off') return <section className="st-section"><header className="st-head"><h2>Zoho mail</h2><p>Sign-in must be on, with DATABASE_URL and SESSION_SECRET set, to connect a mailbox.</p></header></section>;
  if (state === 'hidden') return <section className="st-section"><header className="st-head"><h2>Zoho mail</h2><p>Only an admin can connect the mailbox that sends invites.</p></header></section>;

  const connected = cfg.connected;
  const regionName = (REGIONS.find(([v]) => v === cfg.region) || [])[1] || '';
  if (connected && !editing) {
    return (
      <section className="st-section">
        <div className="ze-head">
          <div><h2 className="ze-title">Zoho mail</h2><p className="ze-sub">Log in the mailbox that sends invites. People get an email with a link, and choose their own password.</p></div>
          <span className="ze-pill on">Connected</span>
        </div>
        <div className="st-card ze-card ze-done">
          <p className="ze-ok">Zoho mail connected. Invites will be sent from this mailbox.</p>
          <dl className="ze-list">
            <div><dt>Sends from</dt><dd className="mono">{cfg.email}</dd></div>
            <div><dt>Zoho server</dt><dd>{cfg.host}{regionName ? ` (${regionName})` : ''}</dd></div>
            <div><dt>Invite link</dt><dd className={cfg.siteUrl ? 'mono' : 'mono'}>{cfg.siteUrl || 'the address you open this page from'}</dd></div>
            <div><dt>Saved in</dt><dd>Neon database (password stored encrypted)</dd></div>
          </dl>
          {msg.text && <p className={'st-note' + (msg.bad ? ' warn' : '')} role="status">{msg.text}</p>}
          <div className="st-actions">
            <button type="button" className="btn ze-outline" onClick={test} disabled={busy === 'test'}>{busy === 'test' ? 'Sending…' : 'Send test email to me'}</button>
            <button type="button" className="btn ghost" onClick={() => setEditing(true)}>Change login</button>
            <button type="button" className="btn ze-disc" onClick={disconnect}>Disconnect</button>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="st-section">
      <div className="ze-head">
        <div><h2 className="ze-title">Zoho mail</h2><p className="ze-sub">Log in the mailbox that sends invites. People get an email with a link, and choose their own password.</p></div>
        <span className={'ze-pill' + (connected ? ' on' : '')}>{connected ? 'Connected' : 'Not connected'}</span>
      </div>
      <form className="st-card ze-card" onSubmit={connect}>
        <h3>{connected ? 'Connected to Zoho mail' : 'Log in to Zoho mail'}</h3>
        {cfg.broken && <p className="st-note warn">The saved login can no longer be read. Enter the app password again.</p>}
        <label className="st-label" htmlFor="ze-email">Zoho email address</label>
        <input id="ze-email" type="email" required autoComplete="off" placeholder="you@yourdomain.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <label className="st-label" htmlFor="ze-pass">App password</label>
        <div className="ze-pass">
          <input id="ze-pass" type={show ? 'text' : 'password'} autoComplete="new-password" placeholder={connected ? 'Saved. Leave empty to keep it.' : ''} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <button type="button" className="ze-eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide' : 'Show'}><Eye off={show} /></button>
        </div>
        <p className="ze-help">Not your normal password. In Zoho: Accounts, then Security, then App Passwords, then Generate. Two-factor sign-in must be on, and IMAP/SMTP access must be enabled in Zoho Mail settings.</p>
        <label className="st-label" htmlFor="ze-region">Zoho region</label>
        <select id="ze-region" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>{REGIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <p className="ze-help">Start with the ending of the address you open Zoho Mail with. If the login is refused, the app also tries the other regions and server types by itself.</p>
        <label className="st-label" htmlFor="ze-site">Invite link address <span className="muted">(optional)</span></label>
        <input id="ze-site" type="url" placeholder="https://your-dashboard.vercel.app" value={form.siteUrl} onChange={(e) => setForm({ ...form, siteUrl: e.target.value })} />
        <p className="ze-help">What people open from the invite. Leave empty to use the address you are on now.</p>
        {msg.text && <p className={'st-note' + (msg.bad ? ' warn' : '')} role="status">{msg.text}</p>}
        <div className="st-actions">
          <button className="btn primary-btn ze-go" disabled={busy === 'connect'}>{busy === 'connect' ? 'Connecting…' : connected ? 'Save and reconnect' : 'Connect Zoho mail'}</button>
          {connected && <button type="button" className="btn ghost" onClick={() => setEditing(false)}>Cancel</button>}
        </div>
      </form>
    </section>
  );
}
