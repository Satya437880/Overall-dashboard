import { useEffect, useState } from 'react';
import { SITE, CRM_URL, SHEETS } from './site.js';

// Links and sheets can be changed on the Settings tab. Changes are saved in this browser and win over the defaults.
const KEY = 'cc.settings.v1';
const DEFAULTS = {
  links: { website: SITE, crm: CRM_URL },
  sheets: SHEETS.map((s) => ({ ...s })),
  custom: [], // extra links added on the Settings tab; each becomes a tab
};

export function readSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      links: { ...DEFAULTS.links, ...(saved.links || {}) },
      sheets: Array.isArray(saved.sheets) && saved.sheets.length ? saved.sheets : DEFAULTS.sheets,
      custom: Array.isArray(saved.custom) ? saved.custom : [],
    };
  } catch {
    return DEFAULTS;
  }
}

export function writeSettings(next) {
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event('cc-settings'));
}

export const resetSettings = () => { localStorage.removeItem(KEY); window.dispatchEvent(new Event('cc-settings')); };
export const defaultSettings = DEFAULTS;

export function useSettings() {
  const [s, setS] = useState(readSettings);
  useEffect(() => {
    const on = () => setS(readSettings());
    window.addEventListener('cc-settings', on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener('cc-settings', on); window.removeEventListener('storage', on); };
  }, []);
  return s;
}

// Outlook / Teams calendar link (kept in this browser, sent to the server with each request).
const ICS = 'cc.outlook.ics';
export const getIcsUrl = () => localStorage.getItem(ICS) || '';
export const setIcsUrl = (u) => (u ? localStorage.setItem(ICS, u.trim()) : localStorage.removeItem(ICS));

const GICS = 'cc.google.ics';
export const getGoogleIcsUrl = () => localStorage.getItem(GICS) || '';
export const setGoogleIcsUrl = (u) => (u ? localStorage.setItem(GICS, u.trim()) : localStorage.removeItem(GICS));
// Proves who is asking, so the server can use the calendar links the admin shared with the team.
export async function calendarAuth() {
  try {
    const { supabase } = await import('./supabase.js');
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token ? { authorization: `Bearer ${data.session.access_token}` } : {};
  } catch { return {}; }
}
export const calendarHeaders = () => ({
  ...(getIcsUrl() ? { 'x-ics-url': getIcsUrl() } : {}),
  ...(getGoogleIcsUrl() ? { 'x-google-ics-url': getGoogleIcsUrl() } : {}),
});
