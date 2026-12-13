import { useState } from 'react';
import { supabase } from './lib/supabase.js';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  async function submit(e) {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setErr('Sign in failed. Check your email and password.');
  }
  return (
    <form className="login panel" onSubmit={submit}>
      <img className="login-logo" src="/maple-mark.png" alt="" />
      <h1>Maple MPSS Command Centre</h1>
      <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
      <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
      {err && <p className="red">{err}</p>}
      <button className="primary">Sign in</button>
      <p className="muted">Accounts are created by the admin. There is no public sign-up.</p>
    </form>
  );
}
