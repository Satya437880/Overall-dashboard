import { useEffect, useState } from 'react';
import { supabase, demoMode } from './lib/supabase.js';
import Login from './Login.jsx';
import Overview from './screens/Overview.jsx';
import Embed from './screens/Embed.jsx';
import Sheets from './screens/Sheets.jsx';
import Meetings from './screens/Meetings.jsx';
import Settings from './screens/Settings.jsx';
import { useSettings } from './lib/settings.js';
import { SITE, LINKEDIN_FRAME_URL, EMAIL_URL, CRM_URL, PROSPECT_URL } from './lib/site.js';
import Placeholder from './screens/Placeholder.jsx';

const TABS = [
  ['overview', 'Overview'], ['email', 'Email'], ['linkedin', 'LinkedIn'],
  ['website', 'Website'], ['pipeline', 'Meetings'], ['people', 'CRM'], ['prospect', 'Prospect'], ['sheets', 'Sheets'], ['settings', 'Settings'],
];
const RANGES = [['today', 'Today'], ['7d', '7 days'], ['30d', '30 days'], ['quarter', 'Quarter']];

export default function App() {
  const [session, setSession] = useState(demoMode ? { demo: true } : null);
  const [ready, setReady] = useState(demoMode);
  const settings = useSettings();
  const [tab, setTab] = useState('overview');
  const [range]  = useState('7d');
  const [line]  = useState('All');

  useEffect(() => {
    if (demoMode) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!ready) return null;
  if (!session) return <Login />;

  const custom = settings.custom.filter((c) => c.name && c.url);
  const allTabs = [...TABS.slice(0, -1), ...custom.map((c, i) => [`custom-${i}`, c.name]), TABS[TABS.length - 1]];
  return (
    <>
      <header className="nav">
        <div className="nav-in">
          <a className="brand" href={SITE} target="_blank" rel="noreferrer" title="Open maplempss.com"><img src="/maple-mark.png" alt="" />Maple MPSS</a>
          <nav>
            {allTabs.map(([id, label]) => (
              <button key={id} className={'tab' + (tab === id ? ' on' : '')} onClick={() => setTab(id)}>{label}</button>
            ))}
          </nav>
          <div className="filters">
            {!demoMode && <button className="link" onClick={() => supabase.auth.signOut()}>Sign out</button>}
          </div>
        </div>
      </header>
      <main className="page">
        {tab === 'overview' && <Overview />}
        {tab === 'email' && <Embed title="Email sequences" url={EMAIL_URL} creds="email" />}
        {tab === 'linkedin' && <Embed title="LinkedIn dashboard" url={LINKEDIN_FRAME_URL} creds="linkedin" />}
        {tab === 'people' && <Embed title="CRM" url={settings.links.crm} />}
        {tab === 'prospect' && <Embed title="Prospect" url={settings.links.prospect} />}
        {tab === 'sheets' && <Sheets />}
        {tab === 'settings' && <Settings />}
        {tab === 'pipeline' && <Meetings />}
        {tab === 'website' && <Embed title="Maple MPSS website" url={settings.links.website} />}
        {tab.startsWith('custom-') && custom[Number(tab.slice(7))] && <Embed title={custom[Number(tab.slice(7))].name} url={custom[Number(tab.slice(7))].url} />}
        {!['overview', 'email', 'linkedin', 'website', 'people', 'prospect', 'sheets', 'pipeline', 'settings'].includes(tab) && !tab.startsWith('custom-') && (
          <Placeholder title={TABS.find(([id]) => id === tab)[1]} />
        )}
      </main>
    </>
  );
}
