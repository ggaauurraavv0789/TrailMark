import { useEffect, useState } from 'react';
import { listTrails } from '../lib/trails.js';
import { ensureDemoTrail } from '../lib/demo.js';
import { importTrail } from '../lib/share.js';
import { trailLength, metresText, isChecked } from '../lib/format.js';
import { T } from '../lib/i18n.js';
import Menu from '../Menu.jsx';
import { HouseMark, Wordmark } from '../brand/Logo.jsx';
import { IconRecord, IconSignal, IconFile, IconMenu, IconUser, IconShield, IconChevron, IconPin } from '../brand/Icons.jsx';

export default function Home({ go }) {
  const [trails, setTrails] = useState(null);
  const [msg, setMsg] = useState('');
  const [menu, setMenu] = useState(false);
  async function openFile(e) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    try { const t = await importTrail(JSON.parse(await f.text())); go('trail', t.id); }
    catch (err) { setMsg(err instanceof SyntaxError ? 'This file could not be read. Is it a TRAILMARK trail?' : err.message); }
  }
  useEffect(() => { listTrails().then(setTrails).catch(() => setTrails([])); }, []);
  const demo = async () => go('trail', await ensureDemoTrail());
  return (
    <main className="screen home">
      <header className="home-head">
        <button className="icon-btn" onClick={() => setMenu(true)} aria-label={T('Open the menu')}><IconMenu /></button>
        <HouseMark className="home-mark" />
        <Wordmark />
        <button className="icon-btn" onClick={() => go('account')} aria-label="Account, points and checks"><IconUser /></button>
      </header>

      <section className="hero-card">
        <p className="eyebrow">Maps stop at the gate</p>
        <h1>Find the right tower, first time.</h1>
        <p className="hero-sub">Follow a path someone has walked, and a second person has checked.</p>
        <button className="big gold" onClick={() => go('record')}><IconRecord />Record a trail</button>
      </section>

      <section className="trails" aria-label="Trails on this phone">
        <div className="sec-head"><h2>Your trails</h2>{trails?.length > 0 && <span className="count">{trails.length}</span>}</div>
        {trails == null && <p className="muted">Loading…</p>}
        {trails?.length === 0 && <div className="empty"><IconPin /><p>No trails yet. Record one from a society gate to a tower.</p></div>}
        {trails?.map((t) => (
          <button key={t.id} className="trail-card" onClick={() => go('trail', t.id)}>
            <span className="tc-top"><b>{t.place}</b>{t.demo ? <span className="badge">DEMO</span> : <span className={`tag ${isChecked(t) ? 'tag-ok' : ''}`}>{isChecked(t) ? 'Checked' : 'New'}</span>}</span>
            <span className="tc-route"><span>{t.gate}</span><i aria-hidden="true" /><span>{t.tower}</span></span>
            <span className="muted small">{metresText(trailLength(t))} · {(t.stops || []).length} photo{(t.stops || []).length === 1 ? '' : 's'}</span>
          </button>
        ))}
      </section>

      <section className="tools" aria-label="More">
        <h2>Tools</h2>
        <button className="tool" onClick={() => go('gps')}><IconSignal /><span><b>GPS test</b><small>Walk a route 5 times to see how well GPS works there</small></span><IconChevron /></button>
        <label className="tool file-btn"><IconFile /><span><b>Open a shared trail</b><small>A trail file sent by another rider</small></span><IconChevron /><input type="file" accept=".json,application/json" onChange={openFile} hidden /></label>
        {msg && <p className="err" role="alert">{msg}</p>}
        <button className="tool" onClick={() => go('guard')}><IconShield /><span><b>Guard screen</b><small>For the gate guard's phone</small></span><IconChevron /></button>
        <button className="tool" onClick={() => go('account')}><IconUser /><span><b>Account, points and checks</b><small>Sign in to share trails and earn points</small></span><IconChevron /></button>
      </section>
      <p className="foot">Team Cyprus · iQOO Builders Cup 2026</p>
      {menu && <Menu onClose={() => setMenu(false)} onSample={demo} />}
    </main>
  );
}
