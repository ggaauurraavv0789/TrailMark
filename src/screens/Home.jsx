import { useEffect, useState } from 'react';
import { listTrails } from '../lib/trails.js';
import { ensureDemoTrail } from '../lib/demo.js';
import { importTrail } from '../lib/share.js';
import { trailLength, metresText, isChecked } from '../lib/format.js';

export default function Home({ go }) {
  const [trails, setTrails] = useState(null);
  const [msg, setMsg] = useState('');
  async function openFile(e) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    try { const t = await importTrail(JSON.parse(await f.text())); go('trail', t.id); }
    catch (err) { setMsg(err instanceof SyntaxError ? 'This file could not be read. Is it a TRAILMARK trail?' : err.message); }
  }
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
        <label className="big file-btn">Open a shared trail<input type="file" accept=".json,application/json" onChange={openFile} hidden /></label>
        {msg && <p className="err" role="alert">{msg}</p>}
        <button className="big" onClick={async () => go('trail', await ensureDemoTrail())}>Try the demo trail</button>
        <button className="link" onClick={() => go('account')}>Account, points and checks</button>
        <button className="link" onClick={() => go('guard')}>Guard screen (for the gate guard's phone)</button>
        <p className="muted small">Walk one route 5 times to see how well GPS works there.</p>
      </section>
    </main>
  );
}
