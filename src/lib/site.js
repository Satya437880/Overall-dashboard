export const SITE = 'https://www.maplempss.com';
export const PAGES = [
  ['Home', ''], ['Sourcing', '/sourcing'], ['AI services', '/ai-services'], ['About', '/about'],
  ['Contact', '/contact'], ['FAQ', '/faq'], ['Privacy', '/privacy'], ['Terms', '/terms'],
];
export const LINKEDIN_URL = 'https://linkedin-dashboard-git-supabase-vercel-emilyjohson502-7467.vercel.app/login';
export const EMAIL_URL = '/maplempss-e81359/sequences';
export const CRM_URL = 'https://crm.maplempss.com/?iss=https%3A%2F%2Faccounts.google.com';
export const PROSPECT_URL = 'https://prospectiq.purplepond-0ee93f5f.centralindia.azurecontainerapps.io/#/company-extractor';
// In dev the LinkedIn dashboard is served through a local proxy (see vite.config.js) so its login sticks.
export const LINKEDIN_FRAME_URL = import.meta.env.DEV ? 'http://127.0.0.1:5174/login' : LINKEDIN_URL;

// Sheets tab: one button per sheet. Paste each Google Sheet link into `url`.
export const SHEETS = [
  { name: 'Marketing sheet', url: 'https://docs.google.com/spreadsheets/d/117OQd8-Y89JiSYpDylXG7XTjxbPv8R2ZDCYekmbMs-E/edit?gid=1064594377#gid=1064594377' },
  { name: 'Credential sheet', url: 'https://docs.google.com/spreadsheets/d/1FNfpeJkGTq8oDCw-nkbsLQh1KZbPRVyd2x4LqRFSN-E/edit?gid=0#gid=0' },
  { name: 'Data 1', url: '' },
  { name: 'Data 2', url: '' },
  { name: 'Data 3', url: '' },
  { name: 'Data 4', url: '' },
];
export const CALENDLY_URL = 'https://calendly.com/app/calendar/user/me?period=upcoming&meetings_preset=upcoming';
export const EMAIL_ORIGINAL_URL = 'https://email-marketings.vercel.app/maplempss-e81359/sequences';
