// The dashboard sign-in is also tried on the Email and LinkedIn tools, so one login opens everything.
// It is kept only for this browser tab (sessionStorage) and is removed on sign out.
const KEY = 'cc.sso';
export const saveSso = (email, password) => { try { sessionStorage.setItem(KEY, JSON.stringify({ email: String(email).trim(), password })); } catch { /* private mode */ } };
export const readSso = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } };
export const clearSso = () => { try { sessionStorage.removeItem(KEY); } catch { /* nothing to clear */ } };
