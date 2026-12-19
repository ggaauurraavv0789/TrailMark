import { useRef, useState } from 'react';
import { T, Tn, Tmade } from '../lib/i18n.js';
import { Track, simplify, realWalk } from '../lib/geo.js';
import { saveTrail, saveMedia, privacyProblem, me, listGates } from '../lib/trails.js';
import { checkCode } from '../lib/gatecode.js';
import { uid } from '../lib/db.js';
import { defaultSource as source, scanWifi } from '../lib/walk.js';
import { scramble } from '../lib/wifi.js';
import { useLive } from '../lib/useLive.js';
import { useBack } from '../lib/useBack.js';
import { metresText, clock } from '../lib/format.js';
import { LIMITS } from '../lib/limits.js';
import Permission from '../Permission.jsx';
import { useStepsAsk } from '../Sheet.jsx';
import WalkMap from '../WalkMap.jsx';
import { Snap } from '../Camera.jsx';
import { ClipRecorder, ClipPlayer } from '../Clip.jsx';
import { places, name as signName } from '../lib/signs.js';
import { NoticeScan, RuleEditor } from '../Rules.jsx';

/** Record a trail: names, wait for good GPS at the gate, walk with stop photos, arrive, review, save. */
export default function Record({ back, done }) {
  const [step, setStep] = useState('names');           // names, gate, walk, review
  const [names, setNames] = useState({ place: '', gate: '', tower: '' });
  const [stops, setStops] = useState([]);              // { id, at, photo (data URL until saved), sign, note }
  const [camera, setCamera] = useState(false);       // false, 'stop', 'lift', 'clip' or 'notice'
  const [rules, setRules] = useState(null);          // from the notice board: lib/rules.js
  const [inside, setInside] = useState([]);          // { id, kind: 'clip' | 'photo', data, note }
  const [error, setError] = useState('');
  const [gateCode, setGateCode] = useState('');
  const [gateProof, setGateProof] = useState(null);  // { code, at, result: 'own_gate' | 'server' | 'none' }
  const [codeErr, setCodeErr] = useState('');
  const [, redraw] = useState(0);
  const rec = useRef(null);                            // { track, raw, startedAt, steps0 }
  const live = useLive(step === 'names' ? null : source, (f) => {
    const r = rec.current; if (!r) return;
    r.raw.push(f); r.track.add(f); redraw((n) => n + 1);
  });

  const stepsAsk = useStepsAsk(source, step !== 'names' && live.perm === 'on');

  useBack(() => (stepsAsk.open ? stepsAsk.answer(false) : leave()));
  function leave() {
    if ((step === 'walk' || step === 'review') && !window.confirm(T('Throw away this recording and leave?'))) return;
    rec.current = null; back();
  }

  const problems = Object.fromEntries(Object.entries(names).map(([k, v]) => [k, privacyProblem(v)]));
  const namesOk = Object.values(names).every((v) => v.trim()) && !Object.values(problems).some(Boolean);

  /** The guard's code, typed when recording starts. Checked here only if this phone holds that gate's key. */
  async function checkGateAndStart() {
    setCodeErr('');
    const code = gateCode.replace(/\D/g, ''), at = Date.now();
    if (!code) { setGateProof({ code: null, at, result: 'none' }); startWalk(); return; }
    if (code.length !== 6) { setCodeErr(T('The code has 6 digits.')); return; }
    const norm = (x) => x.trim().toLowerCase();
    const local = (await listGates()).find((g) => norm(g.place) === norm(names.place) && norm(g.gate) === norm(names.gate));
    if (local) {
      if (!(await checkCode(local.secret, code, at / 1000))) { setCodeErr(T("That code does not match. Look at the guard's screen and type the code shown now.")); return; }
      // This phone holds the gate's secret, so it could make any code: the code cannot prove the maker was at the gate.
      setGateProof({ code, at, result: 'own_gate', gateId: local.id });
    } else setGateProof({ code, at, result: 'server' });
    startWalk();
  }
  function startWalk() {
    rec.current = { track: new Track(), raw: [], startedAt: Date.now(), steps0: live.steps.current, wifi: {} };
    const r0 = rec.current; scanWifi(source).then((w) => { r0.wifi.gate = w; });
    setStops([]); setStep('walk'); live.go();
  }
  const stepsNow = () => { const r = rec.current; return r && live.steps.current != null ? live.steps.current - (r.steps0 ?? 0) : null; };
  function addStop({ photo, text }) {
    const r = rec.current; setCamera(false); if (!r) return;
    const sign = [...new Set(places(text || '').map(signName))].slice(0, 2).join(' · ');
    setStops((s) => [...s, { id: uid(), at: Math.round(r.track.length), photo, sign, note: '' }]);
  }
  function arrive() { const r = rec.current; if (r) scanWifi(source).then((w) => { r.wifi.tower = w; }); setStep('review'); }

  async function save() {
    const r = rec.current; setError('');
    try {
      const id = uid(), by = await me();
      const saved = [];
      for (const s of stops) saved.push({ id: s.id, at: s.at, sign: s.sign, note: s.note.trim(), photo: await saveMedia(s.photo) });
      const indoor = [];
      for (const x of inside) indoor.push({ id: x.id, kind: x.kind, note: x.note, media: await saveMedia(x.data) });
      const t = {
        id, place: names.place.trim(), gate: names.gate.trim(), tower: names.tower.trim(),
        line: simplify(r.track.points).map((p) => ({ lat: p.lat, lng: p.lng })), stops: saved, inside: indoor,
        createdBy: by, createdAt: Date.now(), demo: false,
        proof: { gate: gateProof, startedAt: r.startedAt, endedAt: Date.now(), steps: stepsNow(), secs: Math.round((Date.now() - r.startedAt) / 1000), checks: realWalk(r.raw, stepsNow()), raw: r.raw },
        checks: [], rules,
        wifi: { gate: await scramble(r.wifi.gate, id), tower: await scramble(r.wifi.tower, id) },
      };
      await saveTrail(t); rec.current = null; done(id);
    } catch (e) { setError(e.message); }
  }

  if (camera === 'stop') return <Snap title={T('Stop photo at {m}', { m: metresText(rec.current?.track.length || 0) })} onPhoto={addStop} onCancel={() => setCamera(false)} />;
  if (camera === 'lift') return <Snap title={T('Lift or entrance photo')} onPhoto={({ photo }) => { setInside((x) => [...x, { id: uid(), kind: 'photo', data: photo, note: 'Lift' }]); setCamera(false); }} onCancel={() => setCamera(false)} />;
  if (camera === 'clip') return <ClipRecorder title={T('5 seconds: entrance to the lift')} onClip={(blob) => { setInside((x) => [...x.filter((y) => y.kind !== 'clip'), { id: uid(), kind: 'clip', data: blob, note: 'Entrance to the lift' }]); setCamera(false); }} onCancel={() => setCamera(false)} />;
  if (camera === 'notice') return <NoticeScan old={rules} onSave={(x) => { setRules(x); setCamera(false); }} onCancel={() => setCamera(false)} />;
  const r = rec.current, len = r ? r.track.length : 0;
  const secs = r ? Math.round((Date.now() - r.startedAt) / 1000) : 0;
  const checks = step === 'review' && r ? realWalk(r.raw, stepsNow()) : [];
  const fakeGps = checks.some((c) => c.id === 'mock' && c.state === 'fail');
  const tooShort = step === 'review' && (r?.track.points.length < 2 || len < LIMITS.minWalk);

  return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={leave}>← {T('Back')}</button><h1>{T('Record a trail')}</h1></header>
      {stepsAsk.sheet}

      {step === 'names' && (
        <section className="actions">
          <p className="muted">{T('Stand at the society gate. You will walk to the tower entrance while the app records the path.')}</p>
          {[['place', T('Society name'), T('Green Park Society')], ['gate', T('Gate'), T('Gate 2, near the school')], ['tower', T('Tower'), T('Tower B')]].map(([k, label, eg]) => (
            <label key={k} className="field">{label}
              <input value={names[k]} placeholder={eg} maxLength={60} onChange={(e) => setNames({ ...names, [k]: e.target.value })} />
              {problems[k] && <span className="err">{Tmade(problems[k])}</span>}
            </label>
          ))}
          <p className="muted small">{T('Never type a customer name, phone number or flat number. Trails end at the tower.')}</p>
          <button className="big go" disabled={!namesOk} onClick={() => setStep('gate')}>{T('Next: wait for GPS')}</button>
        </section>
      )}

      {step !== 'names' && live.perm !== 'on' && <Permission perm={live.perm} source={source} onAllow={live.listen} why={T('Recording a trail needs your precise location while the app is open.')} />}

      {step === 'gate' && live.perm === 'on' && (
        <section className="actions">
          <Accuracy live={live} />
          <p className="muted">{T('Stand at {gate}. Start when GPS is ready (±{n} m or better).', { gate: names.gate, n: LIMITS.readyAcc })}</p>
          <label className="field">{T('Gate code from the guard (optional)')}
            <input value={gateCode} inputMode="numeric" maxLength={7} placeholder="123 456" onChange={(e) => setGateCode(e.target.value)} />
            {codeErr && <span className="err">{codeErr}</span>}
          </label>
          <p className="muted small">{T('If the guard has the TRAILMARK guard screen, ask for the code. It shows you were really at this gate.')}</p>
          <p className="muted small">{T('Is there a notice board for delivery riders? Scan it, so the next rider knows the rules.')}</p>
          <RuleEditor rules={rules} onChange={setRules} onScan={() => setCamera('notice')} />
          <button className="big go" disabled={live.state !== 'ready'} onClick={checkGateAndStart}>{live.state === 'ready' ? T("I'm at the gate: start") : T('Wait for GPS ready')}</button>
        </section>
      )}

      {step === 'walk' && (
        <section className="actions">
          <Accuracy live={live} />
          <p className="rec-line">{clock(secs)} · {metresText(len)}{stepsNow() != null ? ` · ${T('{n} steps', { n: stepsNow() })}` : ''}</p>
          <WalkMap walks={[]} live={r ? [...r.track.points] : null} />
          <button className="big" onClick={() => setCamera('stop')}>{T('Add a stop photo')}</button>
          <p className="muted small">{T('Take a photo at each turn and at anything a rider should look for: a sign, a gate, a ramp.')}</p>
          {stops.length > 0 && <Stops stops={stops} />}
          <button className="big go" onClick={arrive}>{T("I've arrived at {tower}", { tower: names.tower })}</button>
        </section>
      )}

      {step === 'review' && (
        <section className="actions">
          <h2>{names.gate} → {names.tower}</h2>
          <WalkMap walks={[r ? [...r.track.points] : []]} />
          <p>{metresText(len)}, {Tn(stops.length, '{n} stop photo', '{n} stop photos')}</p>
          {stops.length > 0 && <Stops stops={stops} onNote={(id, note) => setStops((s) => s.map((x) => (x.id === id ? { ...x, note } : x)))} />}
          <h2>{T('Society rules')}</h2>
          <RuleEditor rules={rules} onChange={setRules} onScan={() => setCamera('notice')} />
          <h2>{T('Inside the tower')}</h2>
          <p className="muted small">{T('GPS is weak inside, so the next rider needs pictures. Record 5 seconds from the entrance towards the lift, and take a photo of the lift.')}</p>
          {inside.length > 0 && <div className="inside">{inside.map((x) => <figure key={x.id}>{x.kind === 'clip' ? <ClipPlayer blob={x.data} label={T('Entrance clip')} /> : <img src={x.data} alt={T('Lift')} />}<figcaption className="muted small">{Tmade(x.note)}</figcaption></figure>)}</div>}
          <button className="big" onClick={() => setCamera('clip')}>{inside.some((x) => x.kind === 'clip') ? T('Record the clip again') : T('Record a 5-second clip')}</button>
          <button className="big" onClick={() => setCamera('lift')}>{T('Take a lift photo')}</button>
          <ul className="checks">
            {gateProof && <li className="skip">{gateProof.result === 'own_gate' ? `– ${T("This phone shows this gate's codes, so the code does not count")}` : gateProof.result === 'server' ? `– ${T('Gate code saved, the server checks it later')}` : `– ${T('No gate code')}`}</li>}
          </ul>
          <ul className="checks">{checks.map((c) => <li key={c.id} className={c.state}>{c.state === 'pass' ? '✓' : c.state === 'fail' ? '✗' : '–'} {Tmade(c.text)}</li>)}</ul>
          {tooShort && <p className="err">{T('The path is too short to save. Walk from the gate to the tower.')}</p>}
          {fakeGps && <p className="err">{T('A fake GPS app was on. This trail cannot be saved.')}</p>}
          {error && <p className="err" role="alert">{Tmade(error)}</p>}
          <button className="big go" disabled={tooShort || fakeGps} onClick={save}>{T('Save trail')}</button>
          <p className="muted small">{T('It is saved as New. It becomes Checked when a second person follows it.')}</p>
          <button className="link" onClick={() => setStep('walk')}>{T('Keep walking')}</button>
          <button className="link danger" onClick={leave}>{T('Throw it away')}</button>
        </section>
      )}
    </main>
  );
}

export function Accuracy({ live }) {
  const { fix, fresh, state, age } = live;
  return (
    <div className={`acc acc-${state}`} aria-live="polite">
      <div className="acc-num">{fresh ? `±${fix.acc < 10 ? fix.acc.toFixed(1) : Math.round(fix.acc)} m` : '—'}</div>
      <div className="acc-text">{state === 'ready' ? T('GPS ready') : state === 'wait' ? T('GPS still settling') : state === 'weak' ? T('GPS weak: move into the open') : fix ? T('No new reading for {s} s', { s: age }) : T('Waiting for GPS…')}</div>
      {fix?.mock && <div className="acc-warn">{T('A fake GPS app is on.')}</div>}
    </div>
  );
}

function Stops({ stops, onNote }) {
  return (
    <div className="stops">
      {stops.map((s) => (
        <figure key={s.id}>
          <img src={s.photo} alt={T('Stop at {m} m', { m: s.at })} />
          <figcaption>{s.at} m{s.sign ? ` · ${s.sign}` : ''}</figcaption>
          {onNote && <input className="note" aria-label={T('Note for the stop at {m} m', { m: s.at })} placeholder={T('Note (optional)')} maxLength={60} value={s.note} onChange={(e) => onNote(s.id, e.target.value)} />}
        </figure>
      ))}
    </div>
  );
}
