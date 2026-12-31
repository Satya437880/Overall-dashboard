// Sign-in client for the dashboard. It keeps the old "supabase.auth" shape so the screens did not need to change,
// but everything goes to this app's own /api/auth (accounts live in the Neon database).
const KEY = 'cc.session';
const listeners = new Set();

const read = () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.expires_at * 1000 > Date.now()) return s;
  } catch { /* none */ }
  return null;
};
let session = read();
const emit = (ev) => listeners.forEach((f) => f(ev, session));

const exp = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp; } catch { return 0; } };
const keep = (token, user) => {
  session = { access_token: token, expires_at: exp(token), user: { id: user.id, email: user.email, role: user.role, user_metadata: { full_name: user.name } } };
  localStorage.setItem(KEY, JSON.stringify(session));
};

async function post(body) {
  const r = await fetch('/api/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let j = {};
  try { j = await r.json(); } catch { /* empty */ }
  return { ok: r.ok, status: r.status, ...j };
}

// A link from an invite or reset email opens the dashboard with ?type=invite|recovery&token=...
const params = () => new URLSearchParams(location.search);
export const hasSetPasswordLink = () => /^(invite|recovery)$/.test(params().get('type') || '') && !!params().get('token');

export const supabase = {
  auth: {
    getSession: async () => ({ data: { session } }),
    onAuthStateChange(cb) {
      listeners.add(cb);
      return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
    },
    async signInWithPassword({ email, password }) {
      const r = await post({ action: 'login', email, password });
      if (!r.ok) return { error: { message: r.error || 'Sign-in failed' } };
      keep(r.token, r.user); emit('SIGNED_IN');
      return { data: { session }, error: null };
    },
    async signOut() {
      session = null; localStorage.removeItem(KEY); emit('SIGNED_OUT');
      return { error: null };
    },
    async updateUser({ password }) {
      const r = await post({ action: 'reset', token: params().get('token'), password });
      if (!r.ok) return { error: { message: r.error || 'Could not save the password' } };
      keep(r.token, r.user);
      history.replaceState(null, '', location.pathname);
      emit('SIGNED_IN');
      return { data: { user: session.user }, error: null };
    },
    async resetPasswordForEmail(email) {
      await post({ action: 'forgot', email });
      return { error: null };
    },
  },
};
export const demoMode = false;
