import { useEffect, useState } from 'react';
import { listTrails } from '../lib/trails.js';
import { ensureDemoTrail } from '../lib/demo.js';
import { trailLength, metresText, isChecked } from '../lib/format.js';

export default function Home({ go }) {
  const [trails, setTrails] = useState(null);
  useEffect(() => { listTrails().then(setTrails).catch(() => setTrails([])); }, []);
  return (
    <main className="screen home">
      <header className="home-head">
        <img src="./icon.svg" alt="" width="44" />
        <div><h1>TRAILMARK</h1><p className="muted small">Only the first rider should ever get lost.</p></div>
      </header>

      <section className="trails" aria-label="Trails on this phone">
        <h2>Trails on this phone</h2>
        {trails == null && <p className="muted">Loading…</p>}
        {trails?.length === 0 && <p className="muted">No trails yet. Record one from a society gate to a tower.</p>}
        {trails?.map((t) => (
          <button key={t.id} className="trail-card" onClick={() => go('trail', t.id)}>
            <span className="tc-top"><b>{t.place}</b>{t.demo ? <span className="badge">DEMO</span> : <span className={`tag ${isChecked(t) ? 'tag-ok' : ''}`}>{isChecked(t) ? 'Checked' : 'New'}</span>}</span>
            <span className="muted small">{t.gate} → {t.tower} · {metresText(trailLength(t))} · {(t.stops || []).length} photo{(t.stops || []).length === 1 ? '' : 's'}</span>
          </button>
        ))}
      </section>

      <section className="home-tools">
        <button className="big go" onClick={() => go('record')}>Record a trail</button>
        <button className="big" onClick={() => go('gps')}>GPS test</button>
        <button className="big" onClick={async () => go('trail', await ensureDemoTrail())}>Try the demo trail</button>
        <p className="muted small">Walk one route 5 times to see how well GPS works there.</p>
      </section>
    </main>
  );
}
