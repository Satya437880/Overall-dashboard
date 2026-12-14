import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';

// Optional one-line login helper: values are kept only in this browser (localStorage), never in the code.
function useSaved(key, fallback = '') {
  const [v, setV] = useState(() => localStorage.getItem(key) || fallback);
  return [v, (x, temp) => { setV(x); if (!temp) localStorage.setItem(key, x); }];
}

const DEFAULTS = {
  linkedin: [import.meta.env.VITE_LINKEDIN_USER, import.meta.env.VITE_LINKEDIN_PASS],
  email: [import.meta.env.VITE_EMAIL_USER, import.meta.env.VITE_EMAIL_PASS],
};

const LOGIN_PAGES = /^\/(login|signup|forgot)(\/|$)/;

export default function Embed({ title, url, creds }) {
  const [du, dp] = DEFAULTS[creds] || [];
  const [user, setUser] = useSaved(`cc.${creds}.user`, du);
  const [pass, setPass] = useSaved(`cc.${creds}.pass`, dp);
  const [onLogin, setOnLogin] = useState(true);
  // On the live site the saved login comes from the server, and only after the dashboard sign-in.
  useEffect(() => {
    if (!creds || !supabase || (user && pass)) return;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) return;
      const r = await fetch(`/api/creds?tool=${creds}`, { headers: { authorization: `Bearer ${token}` } });
      if (!r.ok) return;
      const c = await r.json();
      if (c.user && !user) setUser(c.user, true);
      if (c.pass && !pass) setPass(c.pass, true);
    })();
  }, [creds]); // eslint-disable-line
  const frame = useRef(null);
  const copy = (t) => navigator.clipboard?.writeText(t);

  // The embedded tool is served from this app's own address, so we can see which page it is on:
  // the login page shows the details, any other page (logged in) hides them. Logging out brings them back.
  useEffect(() => {
    if (!creds) return;
    const id = setInterval(() => {
      try {
        const path = frame.current?.contentWindow?.location.pathname;
        if (path) setOnLogin(LOGIN_PAGES.test(path));
      } catch {
        // cross-origin: the page reports its path by message (or the details simply stay available)
      }
    }, 400);
    // Apps on another local port report their page through the dev proxy instead.
    const onMsg = (e) => {
      if (e.source === frame.current?.contentWindow && typeof e.data?.ccPath === 'string') setOnLogin(LOGIN_PAGES.test(e.data.ccPath));
    };
    window.addEventListener('message', onMsg);
    return () => { clearInterval(id); window.removeEventListener('message', onMsg); };
  }, [creds]);

  return (
    <section className="panel embed">
      {creds && onLogin && (
        <div className="credbar">
          <input type="text" autoComplete="off" placeholder="User name" value={user} onChange={(e) => setUser(e.target.value)} />
          <button className="chip" onClick={() => copy(user)} disabled={!user}>Copy</button>
          <input type="password" autoComplete="off" placeholder="Password" value={pass} onChange={(e) => setPass(e.target.value)} />
          <button className="chip" onClick={() => copy(pass)} disabled={!pass}>Copy</button>
        </div>
      )}
      <iframe ref={frame} title={title} src={url} className="frame" />
    </section>
  );
}
