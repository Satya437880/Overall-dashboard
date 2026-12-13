export const Src = ({ children }) => <span className="src">{children}</span>;

export function Bars({ items }) {
  const max = Math.max(1, ...items.map((i) => i.n));
  const top = items.reduce((a, b) => (b.n > a.n ? b : a), items[0]);
  return (
    <div>
      {items.map((i) => (
        <div className="frow" key={i.label}>
          <span className="flabel">{i.label}</span>
          <div className="fbar"><i className={i === top ? 'hot' : ''} style={{ width: `${(i.n / max) * 100}%` }} /></div>
          <span className="fnum">{i.n}</span>
        </div>
      ))}
    </div>
  );
}
