import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { readSso } from '../lib/sso.js';

// Optional one-line login helper: values are kept only in this browser (localStorage), never in the code.
function useSaved(key, fallback = '') {
  const [v, setV] = useState(() => localStorage.getItem(key) || fallback);
  return [v, (x, temp) => { setV(x); if (!temp) localStorage.setItem(key, x); }];
}

const DEFAULTS = {
  linkedin: [import.meta.env.VITE_LINKEDIN_USER, import.meta.env.VITE_LINKEDIN_PASS],
  email: [import.meta.env.VITE_EMAIL_USER, import.meta.env.VITE_EMAIL_PASS],
};


// Fills a login form and submits it. Works on any page we can script (same address, or via the dev proxy's message).
export const FILL = `function(u,p){var f=document.querySelector('input[type=password]');if(!f)return false;var form=f.form;if(!form)return false;
var t=form.querySelector('input[type=email],input[name=email],input[name=username],input[type=text]');
function set(el,v){var d=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;d.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}
if(t)set(t,u);set(f,p);setTimeout(function(){if(form.requestSubmit)form.requestSubmit();else form.submit();},150);return true;}`;

// Set from Settings: stop filling in the tool logins (built-in defaults and the server copy) until it is switched back on.
export const loginsOff = () => localStorage.getItem('cc.logins.off') === '1';

const LOGIN_PAGES = /^\/(login|signup|forgot)(\/|$)/;

export default function Embed({ title, url, creds }) {
  const [du, dp] = loginsOff() ? [] : DEFAULTS[creds] || [];
  const [user, setUser] = useSaved(`cc.${creds}.user`, du);
  const [pass, setPass] = useSaved(`cc.${creds}.pass`, dp);
  const [onLogin, setOnLogin] = useState(true);
  // On the live site the saved login comes from the server, and only after the dashboard sign-in.
  useEffect(() => {
    if (!creds || !supabase || loginsOff() || (user && pass)) return;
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
  // Clearing the details in Settings empties the fields at once.
  useEffect(() => {
    const on = () => { if (loginsOff()) { setUser('', true); setPass('', true); } };
    window.addEventListener('cc-logins', on);
    return () => window.removeEventListener('cc-logins', on);
  }, []); // eslint-disable-line
  // After a logout from Settings the framed tool is reloaded so it shows its login page.
  useEffect(() => {
    const on = () => { if (creds && frame.current) frame.current.src = frame.current.src; };
    window.addEventListener('cc-logout', on);
    return () => window.removeEventListener('cc-logout', on);
  }, [creds]);
  const creds_ = useRef({});
  creds_.current = { user, pass };
  const wasLogin = useRef(false);
  // Tells the rest of the dashboard (the Overview numbers) when this tool has just signed in.
  const seenPath = (path) => {
    if (LOGIN_PAGES.test(path)) wasLogin.current = true;
    else if (wasLogin.current) { wasLogin.current = false; window.dispatchEvent(new Event('cc-logged-in')); }
  };
  const attempt = useRef(0);
  const lastAt = useRef(0);
  // The same login as the dashboard is tried first, then the login saved for the tool. At most two tries, so a wrong
  // password cannot lock the account.
  const candidates = () => {
    if (loginsOff()) return [];
    const list = [];
    const s = readSso();
    if (s?.email && s?.password) list.push([s.email, s.password]);
    const { user: u, pass: p } = creds_.current;
    if (u && p && !(s && s.email.toLowerCase() === u.toLowerCase() && s.password === p)) list.push([u, p]);
    return list;
  };
  const autoLogin = (win, viaMessage) => {
    const list = candidates();
    if (attempt.current >= list.length || Date.now() - lastAt.current < 4000) return;
    const [u, p] = list[attempt.current++];
    lastAt.current = Date.now();
    if (viaMessage) win.postMessage({ ccLogin: { user: u, pass: p } }, '*');
    else win.eval(`(${FILL})(${JSON.stringify(u)},${JSON.stringify(p)})`);
  };
  const copy = (t) => navigator.clipboard?.writeText(t);

  // The embedded tool is served from this app's own address, so we can see which page it is on:
  // the login page shows the details, any other page (logged in) hides them. Logging out brings them back.
  useEffect(() => {
    if (!creds) return;
    const id = setInterval(() => {
      try {
        const path = frame.current?.contentWindow?.location.pathname;
        if (path) { setOnLogin(LOGIN_PAGES.test(path)); seenPath(path); }
        if (path === '/login' && frame.current.contentDocument?.querySelector('input[type=password]')) autoLogin(frame.current.contentWindow, false);
      } catch {
        // cross-origin: the page reports its path by message (or the details simply stay available)
      }
    }, 400);
    // Apps on another local port report their page through the dev proxy instead.
    const onMsg = (e) => {
      if (e.source === frame.current?.contentWindow && typeof e.data?.ccPath === 'string') {
        setOnLogin(LOGIN_PAGES.test(e.data.ccPath));
        seenPath(e.data.ccPath);
        if (e.data.ccPath === '/login') autoLogin(e.source, true);
      }
    };
    window.addEventListener('message', onMsg);
    return () => { clearInterval(id); window.removeEventListener('message', onMsg); };
  }, [creds]);

  return (
    <section className="panel embed">
      <iframe ref={frame} title={title} src={url} className="frame" />
    </section>
  );
}
