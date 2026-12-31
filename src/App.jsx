import { lazy, Suspense, useEffect, useState } from 'react';
import { supabase, demoMode } from './lib/supabase.js';
import Login, { SetPassword } from './Login.jsx';
import Overview from './screens/Overview.jsx';
import Embed from './screens/Embed.jsx';
import { useNotifications } from './lib/notify.js';
import { clearSso } from './lib/sso.js';
const Sheets = lazy(() => import('./screens/Sheets.jsx'));
const Meetings = lazy(() => import('./screens/Meetings.jsx'));
const Settings = lazy(() => import('./screens/Settings.jsx'));
import { useSettings } from './lib/settings.js';
import { SITE, LINKEDIN_FRAME_URL, EMAIL_URL, CRM_URL } from './lib/site.js';
import Placeholder from './screens/Placeholder.jsx';

const TABS = [
  ['overview', 'Overview'], ['email', 'Email'], ['linkedin', 'LinkedIn'],
  ['website', 'Website'], ['pipeline', 'Meetings'], ['people', 'CRM'], ['sheets', 'Sheets'], ['settings', 'Settings'],
];
const RANGES = [['today', 'Today'], ['7d', '7 days'], ['30d', '30 days'], ['quarter', 'Quarter']];

// Same colour rule as the email tool's avatars, so a person has the same colour in both.
const hue = (name) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };

export default function App() {
  const [session, setSession] = useState(demoMode ? { demo: true } : null);
  const [recovering, setRecovering] = useState(() => /type=(invite|recovery)/.test(window.location.hash));
  const [ready, setReady] = useState(demoMode);
  const settings = useSettings();
  const [tab, setTab] = useState('overview');
  // Embedded tools stay loaded once opened, so switching tabs does not reload them or ask for a login again.
  // /login and the logo files exist in both tools, so the server is told which one is on screen.
  const pick = (id) => { document.cookie = `ctx=${id === 'linkedin' ? 'linkedin' : 'email'}; path=/; SameSite=Lax`; setTab(id); };
  const [theme, setTheme] = useState(() => localStorage.getItem('cc.theme') || 'light');
  useEffect(() => {
    const on = () => setTheme(localStorage.getItem('cc.theme') || 'light');
    window.addEventListener('cc-theme', on);
    return () => window.removeEventListener('cc-theme', on);
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('cc.theme', theme); }, [theme]);
  useNotifications();
  const [opened, setOpened] = useState({});
  // Once signed in, the Email and LinkedIn tools are opened quietly in the background (one after the other, because
  // both have a /login page) so they sign in by themselves and the Overview numbers appear without visiting those tabs.
  useEffect(() => {
    if (!ready || !session || recovering) return;
    const t1 = setTimeout(() => { document.cookie = 'ctx=email; path=/; SameSite=Lax'; setOpened((o) => ({ ...o, email: true })); }, 300);
    const t2 = setTimeout(() => { document.cookie = 'ctx=linkedin; path=/; SameSite=Lax'; setOpened((o) => ({ ...o, linkedin: true })); }, 4500);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [ready, session, recovering]);
  useEffect(() => { setOpened((o) => (o[tab] ? o : { ...o, [tab]: true })); }, [tab]);
  const keep = (id, node) => (opened[id] || tab === id) ? <div key={id} className={'keep' + (tab === id ? '' : ' off')}>{node}</div> : null;
  const [range]  = useState('7d');
  const [line]  = useState('All');

  useEffect(() => {
    if (demoMode) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((ev, s) => { if (ev === 'PASSWORD_RECOVERY') setRecovering(true); if (!s) clearSso(); setSession(s); });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!ready) return null;
  if (recovering && session) return <SetPassword onDone={() => setRecovering(false)} />;
  // On this computer sign-in is off; /?login previews the sign-in page.
  if (!session || (demoMode && new URLSearchParams(location.search).has('login'))) return <Login />;

  const email = session?.user?.email || '';
  const meta = session?.user?.user_metadata || {};
  const first = String(meta.full_name || meta.name || email.split('@')[0] || 'User').trim().split(/[\s._-]+/)[0] || 'User';
  const shown = { name: first.charAt(0).toUpperCase() + first.slice(1) };
  const custom = settings.custom.filter((c) => c.name && c.url);
  const allTabs = [...TABS, ...custom.map((c, i) => [`custom-${i}`, c.name])];
  return (
    <>
      <header className="nav">
        <div className="nav-in">
          <a className="brand" href={SITE} target="_blank" rel="noreferrer" title="Open maplempss.com"><img src="/maple-mark.png" alt="" />Maple MPSS</a>
          <nav>
            {allTabs.map(([id, label]) => (
              <button key={id} className={'tab' + (tab === id ? ' on' : '')} onClick={() => pick(id)}>{label}</button>
            ))}
          </nav>
          <div className="filters">
            <div className="me">
              {(demoMode || session?.user) && (
                <div className="usercard">
                  <span className="av" style={{ background: `hsl(${hue(demoMode ? 'Guest' : shown.name)} 45% 48%)` }}>{(demoMode ? 'G' : shown.name[0]).toUpperCase()}</span>
                  <span className="who2"><strong>{demoMode ? 'Guest' : shown.name}</strong>{!demoMode && <span title={email}>{email}</span>}</span>
                  <button className="logout" onClick={() => !demoMode && supabase.auth.signOut()} title="Sign out">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
      <main className="page">
        {tab === 'overview' && <Overview />}
        {keep('email', <Embed title="Email sequences" url={EMAIL_URL} creds="email" />)}
        {keep('linkedin', <Embed title="LinkedIn dashboard" url={LINKEDIN_FRAME_URL} creds="linkedin" />)}
        {keep('people', <Embed title="CRM" url={settings.links.crm} />)}
        <Suspense fallback={null}>
          {tab === 'sheets' && <Sheets />}
          {tab === 'settings' && <Settings />}
          {tab === 'pipeline' && <Meetings />}
        </Suspense>
        {keep('website', <Embed title="Maple MPSS website" url={settings.links.website} />)}
        {custom.map((c, i) => keep(`custom-${i}`, <Embed title={c.name} url={c.url} />))}
        {!['overview', 'email', 'linkedin', 'website', 'people', 'sheets', 'pipeline', 'settings'].includes(tab) && !tab.startsWith('custom-') && (
          <Placeholder title={TABS.find(([id]) => id === tab)[1]} />
        )}
      </main>
    </>
  );
}
