import { useEffect, useMemo, useRef, useState } from 'react';
import { Track, Line, metres } from '../lib/geo.js';
import { defaultSource, openMaps } from '../lib/walk.js';
import { get, set } from '../lib/db.js';
import { speak, buzz } from '../lib/device.js';
import { rideCue } from '../lib/voice.js';
import { useLive } from '../lib/useLive.js';
import { useBack } from '../lib/useBack.js';
import { turnTo, wayWord } from '../lib/radar.js';
import { Motion, facingOf } from '../lib/motion.js';
import { Ride, Speed } from '../lib/ride.js';
import { rideInstruction } from '../lib/instruction.js';
import { T, getLang } from '../lib/i18n.js';
import { Sheet } from '../Sheet.jsx';
import Permission from '../Permission.jsx';
import FollowMap from '../FollowMap.jsx';
import { GpsChip } from '../GpsChip.jsx';
import { RideGuard } from '../CrashGuard.jsx';
import { IconClose, IconTarget, IconVoice, IconMute, IconUp } from '../brand/Icons.jsx';

const source = defaultSource, online = () => navigator.onLine !== false;

/** A ride to a place from the search, where nobody has recorded a trail yet. The same Ride mode that goes to a gate, without the walk after it. */
export default function RideTo({ place, back, home, record }) {
  const [me, setMe] = useState(null), [motion, setMotion] = useState(null), [r, setR] = useState(null), [done, setDone] = useState(false);
  const [lang, setLang] = useState('en'), [free, setFree] = useState(false), [asking, setAsking] = useState(false), [note, setNote] = useState('');
  const track = useRef(new Track()), mover = useRef(new Motion()), pace = useRef(new Speed()), said = useRef(new Map()), here = useRef(null), ride = useRef(null), recentre = useRef(null);
  const crash = useRef(null), alarm = useRef(false);   // Impact check-in: while it is up, nothing else speaks
  const flash = (msg) => { setNote(msg); setTimeout(() => setNote(''), 5000); };
  const name = place.name.length > 40 ? `${place.name.slice(0, 38)}…` : place.name;
  useEffect(() => { get('voice', getLang()).then(setLang); }, []);
  useEffect(() => {
    ride.current = new Ride(place, { onRoute: () => { const p = here.current; if (p && ride.current) setR(ride.current.result(p, metres(p, place), online())); } });
    return () => { ride.current?.clear(); ride.current = null; };
  }, [place]);
  const live = useLive(source, (f) => {
    const paced = pace.current.add(f); crash.current?.fix(paced);
    const n = track.current.add(paced), m = mover.current.update(f, n); if (!n || !ride.current || done) return;
    here.current = { ...n, ...m }; setMe(n); setMotion(m);
    const x = ride.current.update(here.current, online()); setR(x); if (x.arrived) arrive();
  });
  function arrive() { setDone(true); ride.current?.clear(); buzz('right'); if (lang !== 'off' && !alarm.current) speak(lang === 'hi' ? 'आप पहुँच गए हैं।' : 'You have arrived.', lang); }

  const heading = motion?.course ?? facingOf(motion ?? {}, live.heading), turn = me ? turnTo(me, place, heading ?? 0) : 0, way = wayWord(turn);
  useEffect(() => {
    if (done || alarm.current) return;
    const c = rideCue(r, { way, place: true }, said.current, lang); if (!c) return;
    said.current.set(c.key, Date.now()); speak(c.text, lang); if (/^ride:(new|behind)/.test(c.key)) buzz('wrong');
  }, [r]); // eslint-disable-line react-hooks/exhaustive-deps
  function nextVoice() { const l = { en: 'hi', hi: 'off', off: 'en' }[lang]; setLang(l); set('voice', l); said.current = new Map(); }
  useBack(() => { if (alarm.current) return; if (done || live.perm !== 'on') back(); else setAsking((x) => !x); });

  const pinOnly = useMemo(() => new Line([place, place]), [place]);
  const onRoad = r?.state === 'route' && !done, line = (onRoad && ride.current?.route?.line) || pinOnly;
  const { say, detail, tone, arrow } = done ? { say: T('You have arrived'), detail: name, tone: 'done' } : rideInstruction({ r, gate: name, way, place: true });

  if (!['on', 'idle', 'checking', 'starting'].includes(live.perm)) return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={back}>← {T('Back')}</button><h1>{name}</h1></header>
      <Permission follow perm={live.perm} source={source} onAllow={live.listen} why={T('Riding to a place needs your precise location while the app is open.')} />
    </main>
  );
  return (
    <main className="nav">
      <FollowMap line={line} at={(onRoad && r.at) || 0} me={(onRoad && r.shown) || me} heading={heading} stops={[]} lost={!onRoad && !done} way={onRoad || !me || done ? null : [me, place]} riding pose="ride" recentreRef={recentre} onFree={setFree} />
      <div className="nav-top">
        <section className={`nav-card ${tone ? `nav-${tone}` : ''} ${arrow ? 'nav-turn' : ''}`} aria-live="assertive">
          {arrow && <span className="gate-arrow" style={{ transform: `rotate(${turn}deg)` }}><IconUp /></span>}
          <div><div className="say-big">{say}</div>{detail && <div className="say-small">{detail}</div>}</div>
        </section>
        <div className="nav-chips">
          <button className="nav-pill" onClick={() => (done ? back() : setAsking(true))}><IconClose />{done ? T('Back') : T('Stop the ride')}</button>
          <GpsChip live={live} />
          {!done && <button className="nav-pill nav-small" onClick={() => openMaps(place.lat, place.lng)}>{T('Open in Google Maps')}</button>}
        </div>
      </div>
      <div className="nav-bottom">
        <div className="nav-buttons">
          <button className={`fab ${free ? 'fab-on' : ''}`} onClick={() => recentre.current?.()} aria-label={T('Recentre')}><IconTarget /></button>
          <RideGuard ref={crash} active={!done} trail={null} steps={live.recentSteps} onAlarm={(on) => { alarm.current = on; }} onNote={flash} />
          <button className="fab fab-voice" onClick={nextVoice} aria-label={T('Voice: {v}', { v: { en: 'English', hi: 'हिंदी', off: T('Voice off') }[lang] })}>{lang === 'off' ? <IconMute /> : <IconVoice />}<small>{lang === 'off' ? T('Off') : lang === 'hi' ? 'हिंदी' : 'English'}</small></button>
        </div>
        {note && <p className="nav-note" role="status">{note}</p>}
        {r?.state === 'end' && !done && <button className="big go" onClick={arrive}>{T('I have arrived')}</button>}
        {done && <section className="nav-note ride-done"><p><b>{T('No walking trail here yet')}</b><br />{T('Stand at the gate and record the way to the tower.')}</p>
          <button className="big gold" onClick={record}>{T('Record the first trail')}</button><button className="big" onClick={home}>{T('Done')}</button></section>}
      </div>
      {asking && !done && <Sheet title={T('Stop the ride?')} onClose={() => setAsking(false)}>
        <div className="row"><button className="big" onClick={() => setAsking(false)}>{T('Keep going')}</button><button className="big stop" onClick={back}>{T('Stop')}</button></div>
      </Sheet>}
    </main>
  );
}
