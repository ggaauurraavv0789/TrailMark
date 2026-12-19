import { useEffect, useMemo, useRef, useState } from 'react';
import { T, Tmade } from '../lib/i18n.js';
import { Track } from '../lib/geo.js';
import { get, set } from '../lib/db.js';
import { deviceInfo } from '../lib/device.js';
import { startWalk, guardBack, locationState, defaultSource, DEMO_SPEEDUP } from '../lib/walk.js';
import { WALKS, READY_M, accState, testResult, reportText } from '../lib/gpstest.js';
import WalkMap from '../WalkMap.jsx';
import { DRAW, useTheme } from '../lib/theme.js';
import Permission from '../Permission.jsx';
import { useStepsAsk } from '../Sheet.jsx';

const empty = () => Array(WALKS).fill(null);
const key = (source) => `gpstest:${source}`;
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const metres = (x) => (x == null ? '?' : x < 10 ? x.toFixed(1) : Math.round(x));

/** Saved walks, plus a walk that was still recording when the app closed. */
async function load(source) {
  const walks = (await get(key(source), null)) || empty();
  const cur = await get(key(source) + ':current', null);
  if (cur && !walks[cur.slot]) { walks[cur.slot] = { ...cur.walk, interrupted: true }; await set(key(source), walks); }
  if (cur) await set(key(source) + ':current', null);
  return walks;
}

export default function GpsTest({ onBack }) {
  const theme = useTheme();
  const [source, setSource] = useState(defaultSource);
  const [walks, setWalks] = useState(null);           // 5 slots, null = not walked
  const [perm, setPerm] = useState('checking');       // checking, ask, starting, on, denied, approximate, off, unsupported, failed
  const [fix, setFix] = useState(null);               // latest reading
  const [sensors, setSensors] = useState(null);       // what the phone said it can do
  const [rec, setRec] = useState(null);               // { slot, startedAt } while recording
  const [redo, setRedo] = useState(null);             // slot to walk again
  const [now, setNow] = useState(Date.now());
  const [onSince, setOnSince] = useState(null);
  const [copied, setCopied] = useState('');
  const [device, setDevice] = useState({});
  const stopRef = useRef(null), recRef = useRef(null), stepsRef = useRef(null), savedAt = useRef(0);

  useEffect(() => { deviceInfo().then(setDevice); }, []);
  // The phone's Back button goes through leave(), so a walk is never lost by accident.
  const leaveRef = useRef(null), stepsAsk = useStepsAsk(source, perm === 'on', (steps) => setSensors((s) => ({ ...s, steps })));
  useEffect(() => guardBack(() => leaveRef.current?.()), []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  // Load saved walks and check permission whenever the source changes.
  useEffect(() => {
    let gone = false;
    setWalks(null); setFix(null); setRec(null); recRef.current = null; setRedo(null);
    load(source).then((w) => !gone && setWalks(w));
    locationState(source).then((s) => { if (gone) return; if (s === 'granted') listen(); else setPerm(s === 'denied' ? 'denied' : 'ask'); });
    return () => { gone = true; stopRef.current?.(); stopRef.current = null; };
  }, [source]); // eslint-disable-line react-hooks/exhaustive-deps

  async function listen() {
    stopRef.current?.(); stopRef.current = null;
    setPerm('starting'); setSensors(null); stepsRef.current = null;
    try {
      stopRef.current = await startWalk(source, {
        fix: onFix,
        steps: (n) => { stepsRef.current = n; },
        info: setSensors,
        error: (e) => { stopRef.current?.(); stopRef.current = null; setPerm(e.code || 'failed'); },
      });
      setPerm((p) => (p === 'starting' ? 'on' : p)); setOnSince(Date.now());
    } catch (e) { setPerm(e.code || 'failed'); }
  }

  function onFix(f) {
    setFix({ ...f, seen: Date.now() });
    const r = recRef.current; if (!r) return;
    r.raw.push(f); r.track.add(f);
    if (r.steps0 == null && stepsRef.current != null) r.steps0 = stepsRef.current;
    r.steps = stepsRef.current != null && r.steps0 != null ? stepsRef.current - r.steps0 : null;
    setRec({ ...r });
    if (Date.now() - savedAt.current > 3000) {  // keep the walk safe in case the app is closed
      savedAt.current = Date.now();
      set(key(source) + ':current', { slot: r.slot, walk: { raw: r.raw, steps: r.steps, startedAt: r.startedAt, provider: r.provider } });
    }
  }

  const nextSlot = redo ?? walks?.findIndex((w) => !w);
  function start() {
    if (nextSlot == null || nextSlot < 0) return;
    recRef.current = { slot: nextSlot, raw: [], track: new Track(), startedAt: Date.now(), provider: sensors?.provider ?? null, steps0: stepsRef.current, steps: stepsRef.current != null ? 0 : null };
    setRec({ ...recRef.current }); stopRef.current?.go?.();
  }
  async function stop(keep = true) {
    const r = recRef.current; recRef.current = null; setRec(null);
    if (keep && r) {
      const next = [...walks]; next[r.slot] = { raw: r.raw, steps: r.steps, startedAt: r.startedAt, endedAt: Date.now(), provider: r.provider };
      setWalks(next); setRedo(null); await set(key(source), next);
    }
    await set(key(source) + ':current', null);
  }
  async function leave() {
    const r = recRef.current;
    if (r) {
      if (!window.confirm(`${T('Walk {n} is still recording. Stop it, save it and leave?', { n: r.slot + 1 })}\n\n${T('Tap Cancel to keep walking.')}`)) return;
      await stop(true);
    }
    onBack();
  }
  leaveRef.current = () => (stepsAsk.open ? stepsAsk.answer(false) : leave());
  async function clearAll() {
    if (!window.confirm(T('Delete all walks of this test and start again?'))) return;
    const next = empty(); setWalks(next); setRedo(null); await set(key(source), next);
  }
  const { stats, used, result } = useMemo(() => (walks ? testResult(walks) : { stats: [], used: [], result: null }), [walks]);
  const report = walks ? reportText({ walks, device, source }) : '';
  async function copy() {
    try { await navigator.clipboard.writeText(report); }
    catch { const t = document.createElement('textarea'); t.value = report; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
    setCopied(T('Copied. Paste it into a message or a note.')); setTimeout(() => setCopied(''), 4000);
  }

  const age = fix ? Math.round((now - fix.seen) / 1000) : null;
  const fresh = fix && age <= 5, state = fresh ? accState(fix.acc) : 'none';
  const waited = onSince ? (now - onSince) / 1000 : 0;
  const done = walks ? walks.filter(Boolean).length : 0;
  const secs = rec ? Math.round((now - rec.startedAt) / 1000) * (source === 'demo' ? DEMO_SPEEDUP : 1) : 0;

  return (
    <main className="screen">
      <header className="bar">
        <button className="link" onClick={leave}>← {T('Back')}</button>
        <h1>{T('GPS test')}</h1>
        {source === 'demo' && <span className="badge">{T('DEMO')}</span>}
      </header>

      {stepsAsk.sheet}
      <p className="muted">{T('Pick a route of 100 to 300 m outside, ideally between towers. Walk it {n} times, starting and ending at the same spots. This tells us how well GPS works there.', { n: WALKS })}</p>

      {perm !== 'on' && <Permission perm={perm} source={source} onAllow={listen} onDemo={() => setSource('demo')} />}

      {perm === 'on' && (
        <section className={`acc acc-${state}`} aria-live="polite">
          <div className="acc-num">{fresh ? `±${metres(fix.acc)} m` : '—'}</div>
          <div className="acc-text">
            {state === 'ready' && T('GPS ready')}
            {state === 'wait' && T('Wait: needs ±{n} m or better', { n: READY_M })}
            {state === 'weak' && T('GPS weak: move away from walls and roofs')}
            {state === 'none' && (fix ? T('No new reading for {s} s', { s: age }) : T('Waiting for GPS… stand in the open'))}
          </div>
          {fix?.mock && <div className="acc-warn">{T('A fake GPS app is on. Turn it off for a real test.')}</div>}
          {sensors && !sensors.steps && <div className="acc-small">{T('Step counter off, so steps are not counted. The test still works.')}</div>}
        </section>
      )}

      {perm === 'on' && walks && (rec ? (
        <section className="rec">
          <button className="big stop" onClick={() => stop(true)}>{T('Stop walk {n}', { n: rec.slot + 1 })}</button>
          <p className="rec-line">{clock(secs)} · {Math.round(rec.track.length)} m{rec.steps != null ? ` · ${T('{n} steps', { n: rec.steps })}` : ''}</p>
          <p className="muted small">{T('Keep the app open and the screen on while you walk.')}</p>
          <button className="link" onClick={() => stop(false)}>{T('Throw this walk away')}</button>
        </section>
      ) : nextSlot >= 0 ? (
        <section className="rec">
          {state === 'ready'
            ? <button className="big go" onClick={start}>{redo != null ? T('Walk {n} again', { n: redo + 1 }) : T('Start walk {n}', { n: nextSlot + 1 })}</button>
            : <button className="big" disabled>{T('Wait for GPS ready')}</button>}
          {state !== 'ready' && waited > 60 && <button className="link" onClick={start}>{T('Start anyway (the result may be poor)')}</button>}
          {redo != null && <button className="link" onClick={() => setRedo(null)}>{T('Cancel redo')}</button>}
        </section>
      ) : <p className="done">{T('All {n} walks done. Tap Redo on a walk to walk it again.', { n: WALKS })}</p>)}

      {walks && (done > 0 || rec) && <>
        <WalkMap walks={stats.map((s) => s?.points)} live={rec ? [...rec.track.points] : null} best={result?.ref} />
        {done > 0 && <Result result={result} used={used.length} done={done} />}
      </>}

      {walks && (
        <ol className="walks">
          {stats.map((s, i) => (
            <li key={i} className={rec?.slot === i ? 'now' : ''}>
              <span className="dot" style={{ background: DRAW[theme].walks[i] }} />
              <span className="w-name">{T('Walk {n}', { n: i + 1 })}</span>
              <span className="w-info">
                {rec?.slot === i ? T('recording…') : !s ? T('not walked yet') : `${Math.round(s.length)} m · ${clock(s.secs)} · ±${metres(s.acc)} m`}
                {s?.problem && <em> · {T('not counted: {why}', { why: Tmade(s.problem) })}</em>}
                {s?.interrupted && !s.problem && <em> · {T('app closed during this walk')}</em>}
              </span>
              {s && !rec && <button className="small-btn" onClick={() => setRedo(i)}>{T('Redo')}</button>}
            </li>
          ))}
        </ol>
      )}

      {walks && done > 0 && !rec && (
        <section className="share">
          <button className="big" onClick={copy}>{T('Copy result')}</button>
          {copied && <p className="ok" role="status">{copied}</p>}
          <details><summary>{T('See what will be copied')}</summary><pre>{report}</pre></details>
          <button className="link danger" onClick={clearAll}>{T('Delete all walks and start again')}</button>
        </section>
      )}

      {!rec && (
        <p className="muted small source">
          {source === 'demo'
            ? <>{T('Using pretend GPS, {n}× faster than walking.', { n: DEMO_SPEEDUP })} <button className="link" onClick={() => setSource(defaultSource)}>{T('Use real GPS')}</button></>
            : <>{T('Indoors or just showing someone?')} <button className="link" onClick={() => setSource('demo')}>{T('Use demo GPS')}</button></>}
        </p>
      )}
    </main>
  );
}

function Result({ result, used, done }) {
  if (!result) return <p className="muted result-wait">{T('The result appears after 2 walks. Walk all {n} for the final result.', { n: WALKS })}</p>;
  const say = {
    good: 'GPS here is steady enough for the map to show the path as planned.',
    usable: 'GPS here wanders a bit. The map will need wider limits on this route.',
    poor: 'GPS here wanders too much. The map as designed would mislead a rider on this route.',
  }[result.verdict];
  return (
    <section className={`result result-${result.verdict}`}>
      <div className="result-word">{T(result.verdict === 'good' ? 'Good' : result.verdict === 'usable' ? 'Usable' : 'Poor')}</div>
      <p>{T('90% of points were within {worst} m of your best walk; half were within {typical} m.', { worst: metres(result.worst), typical: metres(result.typical) })}</p>
      <p className="muted small">{T(say)} {T('Good is up to 8 m, usable up to 15 m.')} {done < WALKS ? T('From {used} walks so far; walk all {n} for the final result.', { used, n: WALKS }) : T('From {used} of {n} walks.', { used, n: WALKS })}</p>
    </section>
  );
}
