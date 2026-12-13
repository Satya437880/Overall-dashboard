import { emailSequences, emailReplies } from '../lib/sampleData.js';
import { Src } from '../components.jsx';
const pct = (v) => (v * 100).toFixed(1) + '%';

export default function Email() {
  return (
    <>
      <section className="panel">
        <h2>Sequences</h2>
        <div className="tablewrap"><table>
          <thead><tr><th>Sequence</th><th>Step</th><th className="r">Sent</th><th className="r">Open rate</th><th className="r">Reply rate</th><th className="r">Bounce rate</th></tr></thead>
          <tbody>
            {emailSequences.flatMap((s) => s.steps.map((st) => (
              <tr key={s.name + st.step}>
                <td data-l="Sequence">{s.name}</td><td data-l="Step">{st.step}</td>
                <td className="r" data-l="Sent">{st.sent}</td><td className="r" data-l="Open rate">{pct(st.openRate)}</td>
                <td className="r" data-l="Reply rate">{pct(st.replyRate)}</td><td className="r" data-l="Bounce rate">{pct(st.bounceRate)}</td>
              </tr>
            )))}
          </tbody>
        </table></div>
        <Src>Email tool</Src>
      </section>
      <section className="panel">
        <h2>Recent replies</h2>
        <div className="tablewrap"><table>
          <thead><tr><th>Person</th><th>Company</th><th>Reply type</th><th>Date</th></tr></thead>
          <tbody>{emailReplies.map((r) => (
            <tr key={r.person}><td data-l="Person">{r.person}</td><td data-l="Company">{r.company}</td><td data-l="Reply type">{r.type}</td><td data-l="Date">{r.date}</td></tr>
          ))}</tbody>
        </table></div>
        <Src>Email tool</Src>
      </section>
    </>
  );
}
