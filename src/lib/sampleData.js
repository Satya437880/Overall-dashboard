// Sample data for demo mode. Replace with Supabase views once the sync jobs exist.
export const RANGES = { today: 1, '7d': 7, '30d': 30, quarter: 90 };

const base = {
  emails: 42, linkedin: 31, replies: 6, meetings: 1, rfqs: 1, quotes: 2,
};
const prev = { emails: 38, linkedin: 35, replies: 4, meetings: 1, rfqs: 0, quotes: 2 };

export function getOverview(days, line) {
  const f = days * (line === 'All' ? 1 : 0.5);
  const s = (v) => Math.round(v * f);
  const kpis = [
    ['Emails sent', s(base.emails), s(prev.emails), 'Email tool'],
    ['LinkedIn messages sent', s(base.linkedin), s(prev.linkedin), 'LinkedIn sheet'],
    ['Total replies', s(base.replies), s(prev.replies), 'Email tool + LinkedIn sheet'],
    ['Meetings booked', s(base.meetings), s(prev.meetings), 'Calendly'],
    ['RFQs received', s(base.rfqs), s(prev.rfqs), 'Website form'],
    ['Open quotes', base.quotes, prev.quotes, 'CRM'],
  ].map(([label, value, previous, source]) => ({ label, value, previous, source }));
  const funnel = [
    ['Prospect', 420], ['Contacted', 260], ['Replied', 38], ['Meeting', 12],
    ['RFQ received', 7], ['Quote sent', 5], ['Won', 2],
  ].map(([stage, n]) => ({ stage, n: Math.max(1, Math.round(n * (line === 'All' ? 1 : 0.5))) }));
  return {
    kpis, funnel,
    repliesByChannel: [
      { label: 'Email', n: s(4), source: 'Email tool' },
      { label: 'LinkedIn', n: s(2), source: 'LinkedIn sheet' },
      { label: 'Website', n: s(1), source: 'RFQ form' },
    ],
  };
}

export const actions = [
  { id: 1, kind: 'Reply due', person: 'Alex Morin', company: 'Nordic Fab Ltd', detail: 'Replied by email 2 days ago', status: 'overdue' },
  { id: 2, kind: 'Follow-up due', person: 'Priya Shah', company: 'Gearworks Inc', detail: 'Message 3 due today', status: 'due' },
  { id: 3, kind: 'New RFQ', person: 'Jon Weiss', company: 'Apex Hydraulics', detail: 'Bracket, qty 500, DWG attached', status: 'due' },
  { id: 4, kind: 'Quote no response', person: 'Lena Ortiz', company: 'Delta Valve Co', detail: 'Quote sent 6 days ago', status: 'overdue' },
];

export const sources = [
  { name: 'Email tool', minutes: 0, every: 0, ok: true },
  { name: 'LinkedIn sheets', minutes: 35, every: 60, ok: true },
  { name: 'Other Google Sheets', minutes: 140, every: 60, ok: true },
  { name: 'GA4 / Search Console', minutes: 0, every: 0, ok: true, notConnected: true },
  { name: 'CRM', minutes: 0, every: 0, ok: true, notConnected: true },
  { name: 'Calendly', minutes: 0, every: 0, ok: true, notConnected: true },
];

export const emailSequences = [
  { name: 'Sourcing intro', steps: [
    { step: 1, sent: 210, openRate: 0.54, replyRate: 0.031, bounceRate: 0.018 },
    { step: 2, sent: 188, openRate: 0.49, replyRate: 0.026, bounceRate: 0.005 },
    { step: 3, sent: 171, openRate: 0.44, replyRate: 0.018, bounceRate: 0.004 },
  ] },
  { name: 'AI services intro', steps: [
    { step: 1, sent: 96, openRate: 0.51, replyRate: 0.042, bounceRate: 0.02 },
    { step: 2, sent: 88, openRate: 0.47, replyRate: 0.023, bounceRate: 0.011 },
  ] },
];
export const emailReplies = [
  { person: 'Alex Morin', company: 'Nordic Fab Ltd', type: 'Interested', date: '2026-12-11' },
  { person: 'Sam Kerr', company: 'Boreal Metals', type: 'Not this time', date: '2026-12-10' },
  { person: 'Dana Wu', company: 'Pinecrest Tooling', type: 'Question', date: '2026-12-09' },
];

export const linkedinStats = {
  kpis: [
    { label: 'Connection requests sent', value: 120 }, { label: 'Accepted', value: 47 },
    { label: 'First messages sent', value: 41 }, { label: 'Replies', value: 9 },
  ],
  stages: [
    { label: 'Message 2', n: 22 }, { label: 'Message 3', n: 14 },
    { label: 'Message 4', n: 8 }, { label: 'Closed loop', n: 5 },
  ],
  noNextStep: [
    { person: 'Priya Shah', company: 'Gearworks Inc', replied: '2026-12-12' },
    { person: 'Tom Reyes', company: 'Cascade Castings', replied: '2026-12-08' },
  ],
};
