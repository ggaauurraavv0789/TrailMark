import { useEffect, useState } from 'react';
import { T, Tmade } from '../lib/i18n.js';
import { listGates, saveGate, deleteGate, privacyProblem } from '../lib/trails.js';
import { newSecret, codeAt, secondsLeft } from '../lib/gatecode.js';
import { uid } from '../lib/db.js';
import { keepAwake } from '../lib/walk.js';
import { useBack } from '../lib/useBack.js';
import { serverReady, user, registerGate } from '../lib/server.js';

/** For the gate guard's phone: a code that changes every 30 seconds. Riders type it when they start recording. */
export default function Guard({ back }) {
  useBack(back);
  const [gates, setGates] = useState(null);
  const [showing, setShowing] = useState(null);
  const [form, setForm] = useState({ place: '', gate: '' });
  const [err, setErr] = useState('');
  useEffect(() => { listGates().then(setGates); }, []);
  async function add() {
    setErr('');
    try {
      let id = uid(), secret = newSecret(), onServer = false;
      if (serverReady && (await user().catch(() => null))) { const r = await registerGate(form.place.trim(), form.gate.trim()); id = r.id; secret = r.secret; onServer = true; }
      const g = await saveGate({ id, place: form.place.trim(), gate: form.gate.trim(), secret, onServer, createdAt: Date.now() }); setGates([...(gates || []), g]); setForm({ place: '', gate: '' }); }
    catch (e) { setErr(Tmade(e.message)); }
  }
  async function remove(g) { if (!window.confirm(T('Remove {gate}? Codes from this phone stop working for it.', { gate: g.gate }))) return; await deleteGate(g.id); setGates(gates.filter((x) => x.id !== g.id)); }
  if (showing) return <Code gate={showing} close={() => setShowing(null)} />;
  const problem = privacyProblem(form.place) || privacyProblem(form.gate);
  return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={back}>← {T('Back')}</button><h1>{T('Guard screen')}</h1></header>
      <p className="muted">{T("For the guard's phone at the gate. It shows a code that changes every 30 seconds. A rider who records a trail types the code, which shows they were really at this gate.")}</p>
      {(gates || []).map((g) => (
        <div key={g.id} className="trail-card">
          <span className="tc-top"><b>{g.gate}</b><button className="small-btn" onClick={() => remove(g)}>{T('Remove')}</button></span>
          <span className="muted small">{g.place}{` · ${g.onServer ? T('registered on the server') : T('only on this phone')}`}</span>
          <button className="big go" onClick={() => setShowing(g)}>{T('Show the code')}</button>
        </div>
      ))}
      <section className="actions">
        <h2>{T('Add a gate')}</h2>
        <label className="field">{T('Society name')}<input value={form.place} maxLength={60} placeholder={T('Green Park Society')} onChange={(e) => setForm({ ...form, place: e.target.value })} /></label>
        <label className="field">{T('Gate')}<input value={form.gate} maxLength={60} placeholder={T('Gate 2')} onChange={(e) => setForm({ ...form, gate: e.target.value })} /></label>
        {(problem || err) && <p className="err">{Tmade(problem || err)}</p>}
        <button className="big" disabled={!form.place.trim() || !form.gate.trim() || !!problem} onClick={add}>{T('Add gate')}</button>
        <p className="muted small">{T("The gate key stays on this phone. Once the server is set up, it is also stored there, so riders' codes can be checked.")}</p>
      </section>
    </main>
  );
}

function Code({ gate, close }) {
  useBack(close);
  const [code, setCode] = useState('······'), [left, setLeft] = useState(secondsLeft());
  useEffect(() => {
    keepAwake(true);
    let gone = false;
    const tick = async () => { const c = await codeAt(gate.secret, Date.now() / 1000); if (!gone) { setCode(c); setLeft(secondsLeft()); } };
    tick(); const t = setInterval(tick, 1000);
    return () => { gone = true; clearInterval(t); keepAwake(false); };
  }, [gate.secret]);
  return (
    <main className="screen guard-code">
      <p className="muted">{gate.place}</p>
      <h1>{gate.gate}</h1>
      <div className="code" aria-live="polite" aria-label={T('Gate code {code}', { code: code.split('').join(' ') })}>{code.slice(0, 3)} {code.slice(3)}</div>
      <div className="code-bar"><span style={{ width: `${(left / 30) * 100}%` }} /></div>
      <p className="muted">{T('New code in {s} s.', { s: left })}</p>
      <button className="link" onClick={close}>{T('Close')}</button>
    </main>
  );
}
