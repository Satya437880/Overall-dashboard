import { linkedinStats as L } from '../lib/sampleData.js';
import { Src, Bars } from '../components.jsx';

export default function LinkedIn() {
  return (
    <>
      <div className="kpis four">
        {L.kpis.map((k) => (
          <div className="panel kpi" key={k.label}><span className="label">{k.label}</span><span className="num">{k.value}</span><Src>LinkedIn sheet</Src></div>
        ))}
      </div>
      <div className="grid">
        <section className="panel"><h2>Follow-up stages</h2><Bars items={L.stages} /><Src>LinkedIn sheet</Src></section>
        <section className="panel">
          <h2>Replied, no next step</h2>
          <ul className="rows">
            {L.noNextStep.map((p) => (
              <li key={p.person}><span className="dot amber" /><div><strong>{p.person}</strong> <span className="muted">· {p.company}</span>
                <div className="small muted">Replied {p.replied}</div></div></li>
            ))}
          </ul>
          <Src>LinkedIn sheet</Src>
        </section>
      </div>
    </>
  );
}
