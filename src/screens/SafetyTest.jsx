import { useEffect, useRef, useState } from 'react';
import { T } from '../lib/i18n.js';
import { CrashGuard, GUARD, ready } from '../lib/crashGuard.js';
import { getSafety, addLog } from '../lib/safety.js';
import { useBack } from '../lib/useBack.js';
import { Alarm, label } from '../CrashGuard.jsx';

/** The two tests in the side menu. The real logic gets a made-up ride. Nothing is opened unless "Live test" is on, and that starts off each time. */
export default function SafetyTest({ kind, back, setup }) {
  const [s, setS] = useState(null), [live, setLive] = useState(false), [bump, setBump] = useState(null), [stage, setStage] = useState('IDLE'), [busy, setBusy] = useState(false), [, redraw] = useState(0);
  const guard = useRef(null), alarm = ['COUNTDOWN', 'ESCALATED'].includes(stage), crash = kind === 'crash';
  useBack(() => { if (!alarm) back(); });
  useEffect(() => { getSafety().then(setS); }, []);
  useEffect(() => { if (!alarm) return undefined; const t = setInterval(() => { guard.current?.tick(Date.now()); redraw((n) => n + 1); }, 250); return () => clearInterval(t); }, [alarm]);

  async function start() {
    setBusy(true); setBump(null);
    const { play, TEST_RIDES } = await import('../lib/crashSim.js'); let reached = false;
    const g = guard.current = new CrashGuard({ on: (state, i) => {
      if (i?.outcome) addLog({ ...i, test: true }).catch(() => {});
      if (state === 'COUNTDOWN') reached = true;
      if (state !== 'VERIFYING') setStage(state);
    } });
    g.arm();
    // The ride is played at once. From the countdown on it is real time.
    play(TEST_RIDES[kind], 3, { motion: (...a) => !reached && g.motion(...a), fix: (...a) => !reached && g.fix(...a), tick: (...a) => !reached && g.tick(...a) });
    if (reached) { const t = Date.now(); g.until = t + GUARD.countdown * 1000; g.last.seen = t; } else setBump(g.lastBump || g.incident);
    setBusy(false);
  }
  if (!s) return <main className="screen"><p className="muted">{T('Loading…')}</p></main>;
  const g = guard.current, set = ready(s.profile), profile = set ? s.profile : { name: T('Test rider'), family: T('(family number)'), store: T('(store number)'), blood: 'B+' };
  if (alarm) return <Alarm stage={stage} secs={g.secondsLeft(Date.now())} incident={g.incident} profile={profile} dry={!live} test onSafe={() => { g.safe(Date.now()); back(); }} onHelp={() => g.escalate()} />;
  return (
    <main className="screen fixed-screen">
      <header className="bar"><button className="link" onClick={back}>← {T('Back')}</button><h1>{crash ? T('Test: crash check-in') : T('Test: pothole (ignored)')}</h1></header>
      <p className="muted small">{label()}</p>
      <p>{crash ? T('A made-up ride at 40 km/h with a fall. The countdown starts at once. The place in the message is made up too.') : T('A made-up ride at 40 km/h over a deep pothole. The phone shakes but stays upright, so there must be no countdown.')}</p>
      {crash && <>
        <div className="result"><b>{T('What would be prepared')}</b><span>{T('SMS for family and store')}: {profile.family}, {profile.store}</span><span>{T('Then the dialer with the family number')}</span></div>
        {set ? <button className="menu-row" role="switch" aria-checked={live} onClick={() => setLive(!live)}><span><b>{T('Live test (opens SMS app and dialer)')}</b><small>{live ? T('On: nothing goes out until you press send or call') : T('Off: nothing is opened')}</small></span><i className="switch" aria-hidden="true" /></button>
          : <button className="big" onClick={setup}>{T('Set up names and numbers')}</button>}
      </>}
      {bump && <div className="result result-good" role="status"><span className="result-word">{T('Bump ignored')}</span><span>{T('The bump was {g} g, strong enough to look at. The phone tilted {deg}°, less than {limit}°.', { g: bump.peak.toFixed(1), deg: Math.round(bump.turned), limit: GUARD.tilt })}</span></div>}
      <button className={`big push ${crash && live ? 'stop' : 'go'}`} disabled={busy} onClick={start}>{crash && live ? T('Start the live test') : T('Start the test')}</button>
    </main>
  );
}
