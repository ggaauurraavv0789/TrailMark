import { useEffect, useMemo, useRef, useState } from 'react';
import { Track } from '../lib/geo.js';
import { get, set } from '../lib/db.js';
import { deviceInfo } from '../lib/device.js';
import { startWalk, guardBack, locationState, openSettings, openLocationSettings, defaultSource, native, DEMO_SPEEDUP } from '../lib/walk.js';
import { WALKS, READY_M, accState, testResult, reportText } from '../lib/gpstest.js';
import WalkMap, { WALK_COLOURS } from '../WalkMap.jsx';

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
  const leaveRef = useRef(null);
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
      if (!window.confirm(`Walk ${r.slot + 1} is still recording. Stop it, save it and leave?\n\nTap Cancel to keep walking.`)) return;
      await stop(true);
    }
    onBack();
  }
  leaveRef.current = leave;
  async function clearAll() {
    if (!window.confirm('Delete all walks of this test and start again?')) return;
    const next = empty(); setWalks(next); setRedo(null); await set(key(source), next);
  }
  const { stats, used, result } = useMemo(() => (walks ? testResult(walks) : { stats: [], used: [], result: null }), [walks]);
  const report = walks ? reportText({ walks, device, source }) : '';
  async function copy() {
    try { await navigator.clipboard.writeText(report); }
    catch { const t = document.createElement('textarea'); t.value = report; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
    setCopied('Copied. Paste it into a message or a note.'); setTimeout(() => setCopied(''), 4000);
  }

  const age = fix ? Math.round((now - fix.seen) / 1000) : null;
  const fresh = fix && age <= 5, state = fresh ? accState(fix.acc) : 'none';
  const waited = onSince ? (now - onSince) / 1000 : 0;
  const done = walks ? walks.filter(Boolean).length : 0;
  const secs = rec ? Math.round((now - rec.startedAt) / 1000) * (source === 'demo' ? DEMO_SPEEDUP : 1) : 0;

  return (
    <main className="screen">
      <header className="bar">
        <button className="link" onClick={leave}>← Back</button>
        <h1>GPS test</h1>
        {source === 'demo' && <span className="badge">DEMO</span>}
      </header>

      <p className="muted">Pick a route of 100 to 300 m outside, ideally between towers. Walk it {WALKS} times, starting and ending at the same spots. This tells us how well GPS works there.</p>

      {perm !== 'on' && <Permission perm={perm} source={source} onAllow={listen} onDemo={() => setSource('demo')} />}

      {perm === 'on' && (
        <section className={`acc acc-${state}`} aria-live="polite">
          <div className="acc-num">{fresh ? `±${metres(fix.acc)} m` : '—'}</div>
          <div className="acc-text">
            {state === 'ready' && 'GPS ready'}
            {state === 'wait' && `Wait: needs ±${READY_M} m or better`}
            {state === 'weak' && 'GPS weak: move away from walls and roofs'}
            {state === 'none' && (fix ? `No new reading for ${age} s` : 'Waiting for GPS… stand in the open')}
          </div>
          {fix?.mock && <div className="acc-warn">A fake GPS app is on. Turn it off for a real test.</div>}
          {sensors && !sensors.steps && <div className="acc-small">Step counter off, so steps are not counted. The test still works.</div>}
        </section>
      )}

      {perm === 'on' && walks && (rec ? (
        <section className="rec">
          <button className="big stop" onClick={() => stop(true)}>Stop walk {rec.slot + 1}</button>
          <p className="rec-line">{clock(secs)} · {Math.round(rec.track.length)} m{rec.steps != null ? ` · ${rec.steps} steps` : ''}</p>
          <p className="muted small">Keep the app open and the screen on while you walk.</p>
          <button className="link" onClick={() => stop(false)}>Throw this walk away</button>
        </section>
      ) : nextSlot >= 0 ? (
        <section className="rec">
          {state === 'ready'
            ? <button className="big go" onClick={start}>{redo != null ? `Walk ${redo + 1} again` : `Start walk ${nextSlot + 1}`}</button>
            : <button className="big" disabled>Wait for GPS ready</button>}
          {state !== 'ready' && waited > 60 && <button className="link" onClick={start}>Start anyway (the result may be poor)</button>}
          {redo != null && <button className="link" onClick={() => setRedo(null)}>Cancel redo</button>}
        </section>
      ) : <p className="done">All {WALKS} walks done. Tap Redo on a walk to walk it again.</p>)}

      {walks && (done > 0 || rec) && <>
        <WalkMap walks={stats.map((s) => s?.points)} live={rec ? [...rec.track.points] : null} best={result?.ref} />
        {done > 0 && <Result result={result} used={used.length} done={done} />}
      </>}

      {walks && (
        <ol className="walks">
          {stats.map((s, i) => (
            <li key={i} className={rec?.slot === i ? 'now' : ''}>
              <span className="dot" style={{ background: WALK_COLOURS[i] }} />
              <span className="w-name">Walk {i + 1}</span>
              <span className="w-info">
                {rec?.slot === i ? 'recording…' : !s ? 'not walked yet' : `${Math.round(s.length)} m · ${clock(s.secs)} · ±${metres(s.acc)} m`}
                {s?.problem && <em> · not counted: {s.problem}</em>}
                {s?.interrupted && !s.problem && <em> · app closed during this walk</em>}
              </span>
              {s && !rec && <button className="small-btn" onClick={() => setRedo(i)}>Redo</button>}
            </li>
          ))}
        </ol>
      )}

      {walks && done > 0 && !rec && (
        <section className="share">
          <button className="big" onClick={copy}>Copy result</button>
          {copied && <p className="ok" role="status">{copied}</p>}
          <details><summary>See what will be copied</summary><pre>{report}</pre></details>
          <button className="link danger" onClick={clearAll}>Delete all walks and start again</button>
        </section>
      )}

      {!rec && (
        <p className="muted small source">
          {source === 'demo'
            ? <>Using pretend GPS, {DEMO_SPEEDUP}× faster than walking. <button className="link" onClick={() => setSource(defaultSource)}>Use real GPS</button></>
            : <>Indoors or just showing someone? <button className="link" onClick={() => setSource('demo')}>Use demo GPS</button></>}
        </p>
      )}
    </main>
  );
}

function Permission({ perm, source, onAllow, onDemo }) {
  const settings = native ? 'Tap Open settings, then Permissions, then Location. Choose "Allow only while using the app" and turn on "Use precise location". Come back and tap Try again.'
    : 'Tap the lock or settings icon next to the web address, allow Location, then tap Try again.';
  const text = {
    checking: 'Checking location permission…',
    starting: 'Starting GPS…',
    ask: 'This test needs your precise location while the app is open. Your walks stay on this phone. Nothing is uploaded.',
    denied: `Location is not allowed, so the GPS test cannot run. ${settings}`,
    approximate: `Only approximate location was allowed. That can be off by more than a kilometre, which is useless for this test. ${settings}`,
    off: 'Location is turned off on this phone. Tap Turn on location, switch it on, then come back and tap Try again.',
    unsupported: 'This browser cannot give a location. Use the TRAILMARK app on an Android phone.',
    failed: 'GPS could not start. Tap Try again. If it keeps failing, restart the phone.',
  }[perm] || '';
  const busy = perm === 'checking' || perm === 'starting';
  return (
    <section className={`perm ${['ask', 'checking', 'starting'].includes(perm) ? '' : 'perm-bad'}`}>
      <p>{text}</p>
      {perm === 'ask' && native && <p className="muted small">Android will ask next. Choose "While using the app" and keep "Precise" on. It may also ask about physical activity: that lets us count steps. You can refuse that one.</p>}
      {!busy && <button className="big go" onClick={onAllow}>{perm === 'ask' ? 'Allow location' : 'Try again'}</button>}
      {native && (perm === 'denied' || perm === 'approximate') && <button className="big" onClick={() => openSettings()}>Open settings</button>}
      {native && perm === 'off' && <button className="big" onClick={() => openLocationSettings()}>Turn on location</button>}
      {!busy && perm !== 'ask' && source !== 'demo' && <button className="link" onClick={onDemo}>Use demo GPS instead</button>}
    </section>
  );
}

function Result({ result, used, done }) {
  if (!result) return <p className="muted result-wait">The result appears after 2 walks. Walk all {WALKS} for the final result.</p>;
  const say = {
    good: 'GPS here is steady enough for the radar to show the path as planned.',
    usable: 'GPS here wanders a bit. The radar will need wider limits on this route.',
    poor: 'GPS here wanders too much. The radar as designed would mislead a rider on this route.',
  }[result.verdict];
  return (
    <section className={`result result-${result.verdict}`}>
      <div className="result-word">{result.verdict === 'good' ? 'Good' : result.verdict === 'usable' ? 'Usable' : 'Poor'}</div>
      <p>90% of points were within <b>{metres(result.worst)} m</b> of your best walk; half were within {metres(result.typical)} m.</p>
      <p className="muted small">{say} Good is up to 8 m, usable up to 15 m. {done < WALKS ? `From ${used} walks so far; walk all ${WALKS} for the final result.` : `From ${used} of ${WALKS} walks.`}</p>
    </section>
  );
}
