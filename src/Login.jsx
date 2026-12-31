import { useEffect, useRef, useState } from 'react';
import { supabase } from './lib/supabase.js';
import { saveSso } from './lib/sso.js';

const Eye = ({ off }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
    {off && <path d="M4 4l16 16" />}
  </svg>
);

const FEATURES = [
  ['Email sequences', 'Campaigns, replies and inbox in one place'],
  ['LinkedIn pipeline', 'Prospects, replies and follow-ups at a glance'],
  ['Meetings and calendars', 'Calendly, Outlook and Google together'],
];

function Shell({ title, sub, children }) {
  return (
    <main className="lg">
      <aside className="lg-side" aria-hidden="true">
        <div className="lg-side-top">
          <span className="lg-logo"><img src="/maple-mark.png" alt="" /></span>
          <span className="lg-side-name">Maple MPSS</span>
        </div>
        <div>
          <h2>Overall Dashboard</h2>
          <p className="lg-lead">Everything your team runs every day, together on one screen.</p>
          <ul className="lg-feats">
            {FEATURES.map(([t, d]) => <li key={t}><b>{t}</b><span>{d}</span></li>)}
          </ul>
        </div>
        <small>© Maple MPSS</small>
      </aside>
      <section className="lg-main">
        <div className="lg-card">
          <div className="lg-brand"><img src="/maple-mark.png" alt="" /><span>Maple MPSS</span></div>
          <h1>{title}</h1>
          {sub && <p className="lg-sub">{sub}</p>}
          {children}
        </div>
      </section>
    </main>
  );
}

function PasswordBox({ id, value, onChange, show, setShow, invalid, describedBy, inputRef, onKeyUp, onBlur, autoComplete }) {
  return (
    <div className="lg-pass">
      <input id={id} ref={inputRef} type={show ? 'text' : 'password'} autoComplete={autoComplete} aria-invalid={invalid} aria-describedby={describedBy} value={value} onChange={onChange} onKeyUp={onKeyUp} onBlur={onBlur} required />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}><Eye off={show} /></button>
    </div>
  );
}

// Shown after someone opens the "reset password" link from their email.
export function SetPassword({ onDone }) {
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (pw.length < 8) return setErr('Use at least 8 characters.');
    if (pw !== again) return setErr('The two passwords do not match.');
    setBusy(true); setErr('');
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setErr('Could not save the new password. Open the link from your email again.');
    onDone();
  }
  return (
    <Shell title="Choose a new password">
      <form className="lg-form" onSubmit={submit}>
        <label htmlFor="np1">New password</label>
        <PasswordBox id="np1" value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} show={show} setShow={setShow} autoComplete="new-password" />
        <label htmlFor="np2">Confirm password</label>
        <PasswordBox id="np2" value={again} onChange={(e) => { setAgain(e.target.value); setErr(''); }} show={show} setShow={setShow} autoComplete="new-password" />
        {err && <p className="lg-err" role="alert">{err}</p>}
        <button className="lg-btn" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
      </form>
    </Shell>
  );
}

export default function Login() {
  const [mode, setMode] = useState('login'); // login | forgot | sent
  const [email, setEmail] = useState(() => localStorage.getItem('cc.last.email') || '');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [caps, setCaps] = useState(false);
  const first = useRef(null);
  const pass = useRef(null);
  // Start where the person needs to type: the email, or the password when the email is remembered.
  useEffect(() => { (email ? pass : first).current?.focus(); }, []); // eslint-disable-line

  async function submit(e) {
    e.preventDefault();
    if (!supabase) return setErr('Sign-in is off on this computer. This page is a preview.');
    setBusy(true); setErr('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) { setErr('That email or password is not correct. Check them and try again.'); pass.current?.select(); }
    else { localStorage.setItem('cc.last.email', email.trim()); saveSso(email, password); }
    setBusy(false);
  }

  async function sendReset(e) {
    e.preventDefault();
    if (!supabase) return setErr('Sign-in is off on this computer. This page is a preview.');
    setBusy(true); setErr('');
    await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
    setBusy(false);
    setMode('sent'); // the same answer whether or not the email has an account
  }

  if (mode === 'sent') {
    return (
      <Shell title="Check your email">
        <p className="lg-text">If <b>{email}</b> has an account, we have sent a link to choose a new password.</p>
        <button className="lg-btn" onClick={() => { setMode('login'); setErr(''); }}>Back to log in</button>
      </Shell>
    );
  }

  if (mode === 'forgot') {
    return (
      <Shell title="Reset your password">
        <form className="lg-form" onSubmit={sendReset}>
          <p className="lg-text">Enter your email and we will send you a link to choose a new password.</p>
          <label htmlFor="lg-email">Email</label>
          <input id="lg-email" ref={first} type="email" autoComplete="username" value={email} onChange={(e) => { setEmail(e.target.value); setErr(''); }} required />
          {err && <p className="lg-err" role="alert">{err}</p>}
          <button className="lg-btn" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
          <p className="lg-foot"><button type="button" className="lg-link" onClick={() => { setMode('login'); setErr(''); }}>Back to log in</button></p>
        </form>
      </Shell>
    );
  }

  return (
    <Shell title="Welcome back" sub="Sign in to the Overall Dashboard to continue.">
      <form className="lg-form" onSubmit={submit}>
        <label htmlFor="lg-email">Email</label>
        <input id="lg-email" ref={first} type="email" autoComplete="username" inputMode="email" aria-invalid={!!err} value={email} onChange={(e) => { setEmail(e.target.value); setErr(''); }} required />
        <label htmlFor="lg-pass">Password</label>
        <PasswordBox id="lg-pass" inputRef={pass} autoComplete="current-password" invalid={!!err} describedBy={err ? 'lg-err' : undefined} value={password}
          onChange={(e) => { setPassword(e.target.value); setErr(''); }} onKeyUp={(e) => setCaps(e.getModifierState?.('CapsLock') || false)} onBlur={() => setCaps(false)} show={show} setShow={setShow} />
        <div className="lg-row"><button type="button" className="lg-link" onClick={() => { setMode('forgot'); setErr(''); }}>Forgot password?</button></div>
        {caps && <p className="lg-hint">Caps Lock is on.</p>}
        {err && <p className="lg-err" id="lg-err" role="alert">{err}</p>}
        <button className="lg-btn" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        <p className="lg-foot">Don't have an account? <b>Ask your admin to add you</b></p>
      </form>
    </Shell>
  );
}
