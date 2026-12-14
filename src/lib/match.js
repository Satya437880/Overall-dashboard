// Tells whether a LinkedIn lead already has a Calendly meeting (past or upcoming).
// Names differ between the tools ("Kinjalkumar Patel, E.Eng" vs "Kinjal Patel"), so match on last name plus the start of the first name.
const words = (n) => String(n || '').split(',')[0].toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);

function sameName(a, b) {
  const x = words(a), y = words(b);
  if (x.length < 2 || y.length < 2) return false;
  const [fa, la] = [x[0], x[x.length - 1]];
  const [fb, lb] = [y[0], y[y.length - 1]];
  return la === lb && fa.length >= 3 && fb.length >= 3 && (fa.startsWith(fb) || fb.startsWith(fa));
}

export function hasMeeting(person, meetings) {
  return meetings.some((m) => {
    const inv = m.invitee;
    if (!inv) return false;
    if (inv.email && person.reply && person.reply.toLowerCase().includes(inv.email.toLowerCase())) return true;
    return sameName(person.name, inv.name);
  });
}
