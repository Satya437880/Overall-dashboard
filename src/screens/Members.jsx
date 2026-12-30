import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';

// Dashboard members: shown to admins only (the server decides). Accounts are Supabase users.
async function call(method, body) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch('/api/members', {
    method, headers: { authorization: `Bearer ${data?.session?.access_token || ''}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let j = {};
  try { j = await r.json(); } catch { /* empty */ }
  return { ok: r.ok, status: r.status, ...j };
}

const Person = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>;
const Bin = () => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" /></svg>;

const WHY = {
  401: 'Your sign-in has expired. Sign out and sign in again, then open this page.',
  403: 'This account is not an admin. Another account was made admin first. Ask that person to make you an admin, or add your email to ADMIN_EMAILS in Vercel and redeploy.',
  500: 'The server could not reach Supabase to list the team. Check that SUPABASE_SERVICE_ROLE_KEY in Vercel is the real service_role key, then redeploy.',
};

export default function Members() {
  const [state, setState] = useState('loading'); // loading | list | hidden | setup
  const [members, setMembers] = useState([]);
  const [msg, setMsg] = useState('');
  const [problem, setProblem] = useState(0);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'member' });

  const load = async () => {
    if (!supabase) return setState('off');
    const r = await call('GET');
    if (r.status === 503) return setState('setup');
    if (!r.ok) { setProblem(r.status); return setState('hidden'); }
    setMembers(r.members); setState('list');
  };
  useEffect(() => { load(); }, []);

  const flash = (m) => { setMsg(m); setTimeout(() => setMsg(''), 3500); };
  const add = async (e) => {
    e.preventDefault();
    const r = await call('POST', form);
    if (!r.ok) return flash(r.error || 'Could not add the user.');
    setForm({ name: '', email: '', password: '', role: 'member' }); setAdding(false); flash('User added. Send them the site address, their email and the password.'); load();
  };
  const setRole = async (m, role) => {
    const r = await call('PATCH', { id: m.id, role });
    if (!r.ok) flash(r.error || 'Could not change the role.');
    load();
  };
  const remove = async (m) => {
    if (!window.confirm(`Remove ${m.name}? They will no longer be able to sign in.`)) return;
    const r = await call('DELETE', { id: m.id });
    if (!r.ok) flash(r.error || 'Could not remove the user.');
    load();
  };

  if (state === 'loading') return <p className="muted">Loading…</p>;
  if (state === 'hidden') {
    return (
      <section className="st-section"><header className="st-head"><h2>Team members</h2><p>{WHY[problem] || WHY[500]}</p></header></section>
    );
  }
  if (state === 'off') {
    return (
      <section className="panel">
        <h2>Workspace members</h2>
        <p className="muted small">Sign-in is off on this computer, so there are no members to show. Add VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY to <b>.env.local</b> and restart the server to manage members here. On the live site this section appears for admins.</p>
      </section>
    );
  }
  if (state === 'setup') {
    return (
      <section className="panel">
        <h2>Workspace members</h2>
        <p className="muted small">To manage members here, add <b>SUPABASE_SERVICE_ROLE_KEY</b> (Supabase → Project Settings → API → service_role) as an environment variable in Vercel, without a VITE_ prefix, then redeploy.</p>
      </section>
    );
  }
  return (
    <section className="members">
      <div className="members-head">
        <div><h2>Workspace members</h2><p className="muted small">Manage your team and change roles.</p></div>
        <button className="primary" onClick={() => setAdding((a) => !a)}>{adding ? 'Cancel' : '+ Add new user'}</button>
      </div>
      {adding && (
        <form className="panel members-form" onSubmit={add}>
          <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input type="email" required placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input type="text" required minLength={8} placeholder="Password (8+ characters)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="member">Member</option><option value="admin">Admin</option></select>
          <button className="primary">Create user</button>
        </form>
      )}
      <div className="panel members-table">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th /></tr></thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <td><span className="pi"><Person /></span>{m.name}{m.you && <span className="muted"> (you)</span>}</td>
                <td className="muted">{m.email}</td>
                <td><select value={m.role} onChange={(e) => setRole(m, e.target.value)}><option value="admin">Admin</option><option value="member">Member</option></select></td>
                <td className="r"><button className="icon" title={m.you ? 'You cannot remove yourself' : 'Remove'} disabled={m.you} onClick={() => remove(m)}><Bin /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small members-legend"><b>Member:</b> Can use the dashboard tabs <span /> <b>Admin:</b> Everything, including members</p>
      {msg && <p className="muted small">{msg}</p>}
    </section>
  );
}
