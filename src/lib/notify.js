import { useEffect } from 'react';
import { fetchMeetings } from './meetings.js';

// Desktop notifications while the dashboard is open in a browser tab. Choices are kept in this browser only.
const KEY = 'cc.notify';
export const NOTIFY_TYPES = [
  ['reply', 'New email reply', 'Desktop notification when the Email tool gets a new reply.'],
  ['lead', 'New hot lead on LinkedIn', 'Desktop notification when a new hot lead appears.'],
  ['meeting', 'Meeting starting soon', 'Desktop notification before a meeting starts.'],
];

// Choices for "how long before a meeting" (minutes).
export const LEAD_TIMES = [[5, '5 minutes'], [10, '10 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [120, '2 hours'], [1440, '1 day']];

export const readNotify = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
export function writeNotify(next) { localStorage.setItem(KEY, JSON.stringify(next)); window.dispatchEvent(new Event('cc-notify')); }
export const canNotify = () => typeof Notification !== 'undefined';

// Asks the browser for permission the first time a switch is turned on.
export async function allowNotifications() {
  if (!canNotify()) return 'unsupported';
  if (Notification.permission === 'default') return Notification.requestPermission();
  return Notification.permission;
}

const show = (title, body) => { try { new Notification(title, { body, icon: '/maple-mark.png' }); } catch { /* blocked */ } };
const json = async (url) => { const r = await fetch(url); return r.ok ? r.json() : null; };

async function emailReplies() {
  const me = await json('/v1/me');
  const slug = me?.workspaces?.[0]?.slug;
  if (!slug) return null;
  const a = await json(`/v1/workspaces/${slug}/analytics?from=${encodeURIComponent(new Date(Date.now() - 30 * 864e5).toISOString())}`);
  return a?.totals?.replied ?? null;
}

async function hotLeads() {
  const d = await json('/api/linkedin-leads');
  return d?.loggedIn ? new Set((d.hot || []).map((l) => l.id)) : null;
}

// Runs once for the whole app. The first look only records what is already there, so nothing old is announced.
export function useNotifications() {
  useEffect(() => {
    const seen = { replies: null, leads: null, meetings: new Set() };
    const on = (k) => readNotify()[k] && canNotify() && Notification.permission === 'granted';
    const tick = async () => {
      try {
        if (on('reply')) {
          const n = await emailReplies();
          if (n != null) { if (seen.replies != null && n > seen.replies) show('New email reply', `${n - seen.replies} new ${n - seen.replies === 1 ? 'reply' : 'replies'} in the Email tool.`); seen.replies = n; }
        }
        if (on('lead')) {
          const s = await hotLeads();
          if (s) { if (seen.leads) [...s].filter((id) => !seen.leads.has(id)).forEach(() => show('New hot lead', 'A new hot lead is waiting on LinkedIn.')); seen.leads = s; }
        }
        if (on('meeting')) {
          const d = await fetchMeetings('upcoming');
          (d.meetings || []).forEach((m) => {
            const mins = (new Date(m.start) - Date.now()) / 60000;
            const lead = Number(readNotify().meetingMins) || 15;
            if (mins > 0 && mins <= lead && !seen.meetings.has(m.id)) { seen.meetings.add(m.id); show('Meeting starting soon', `${(m.invitee?.name || m.name || 'Meeting').trim()} at ${new Date(m.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`); }
          });
        }
      } catch { /* try again next time */ }
    };
    tick();
    const id = setInterval(tick, 120000);
    return () => clearInterval(id);
  }, []);
}
