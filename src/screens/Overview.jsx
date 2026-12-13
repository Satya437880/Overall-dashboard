import { getOverview, RANGES, actions, sources } from '../lib/sampleData.js';
import { Src, Bars } from '../components.jsx';

function Kpi({ k }) {
  const diff = k.value - k.previous;
  const pct = k.previous ? Math.round((diff / k.previous) * 100) : null;
  return (
    <div className="panel kpi">
      <span className="label">{k.label}</span>
      <span className="num">{k.value}</span>
      <span className="muted small">{pct === null ? 'no prior data' : `${diff >= 0 ? '+' : ''}${pct}% vs previous`}</span>
      <Src>{k.source}</Src>
    </div>
  );
}

function health(s) {
  if (s.notConnected) return ['Not connected', 'grey'];
  if (!s.ok) return ['Failed', 'red'];
  if (s.every && s.minutes > s.every * 2) return [`${s.minutes} min ago`, 'amber'];
  return [s.every ? `${s.minutes} min ago` : 'Live', 'green'];
}

export default function Overview({ range, line }) {
  const d = getOverview(RANGES[range], line);
  const max = d.funnel[0].n;
  return (
    <>
      <div className="kpis">{d.kpis.map((k) => <Kpi key={k.label} k={k} />)}</div>
      <div className="grid">
        <section className="panel actions">
          <h2>Needs action today</h2>
          <ul className="rows">
            {actions.map((a) => (
              <li key={a.id}>
                <span className={'dot ' + (a.status === 'overdue' ? 'red' : 'amber')} />
                <div><strong>{a.person}</strong> <span className="muted">· {a.company}</span>
                  <div className="small muted">{a.kind}: {a.detail}</div></div>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel funnel">
          <h2>Pipeline funnel</h2>
          {d.funnel.map((f, i) => {
            const prev = d.funnel[i - 1];
            return (
              <div className="frow" key={f.stage}>
                <span className="flabel">{f.stage}</span>
                <div className="fbar"><i style={{ width: `${(f.n / max) * 100}%` }} /></div>
                <span className="fnum">{f.n}</span>
                <span className="small muted fdrop">{prev ? `-${Math.round((1 - f.n / prev.n) * 100)}%` : ''}</span>
              </div>
            );
          })}
          <Src>Email tool, LinkedIn sheet, CRM</Src>
        </section>
        <section className="panel">
          <h2>Replies by channel</h2>
          <Bars items={d.repliesByChannel} />
        </section>
        <section className="panel">
          <h2>Source health</h2>
          <ul className="rows">
            {sources.map((s) => {
              const [text, c] = health(s);
              return <li key={s.name}><span className={'dot ' + c} /><span>{s.name}</span><span className="muted small right">{text}</span></li>;
            })}
          </ul>
        </section>
      </div>
    </>
  );
}
