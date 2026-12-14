import { useState } from 'react';
import { useSettings } from '../lib/settings.js';

export default function Sheets() {
  const SHEETS = useSettings().sheets;
  const [i, setI] = useState(0);
  const cur = SHEETS[Math.min(i, SHEETS.length - 1)];
  return (
    <section className="panel embed">
      <div className="credbar">
        {SHEETS.map((s, n) => (
          <button key={s.name} className={'chip' + (n === i ? ' on' : '')} onClick={() => setI(n)}>{s.name}</button>
        ))}
      </div>
      {cur.url
        ? <iframe key={cur.url} title={cur.name} src={cur.url} className="frame" />
        : <p className="muted" style={{ padding: 24 }}>No link added yet for “{cur.name}”.</p>}
    </section>
  );
}
