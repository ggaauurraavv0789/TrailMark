import { useEffect, useMemo, useRef, useState } from 'react';
import { Track, Guide, Line, metres } from '../lib/geo.js';
import { getTrail, getMedia, saveTrail, listTrails, me as myId } from '../lib/trails.js';
import { CHOICES, makeReport, answer, ahead, label, status } from '../lib/reports.js';
import { LIMITS } from '../lib/limits.js';
import { findRoute } from '../lib/route.js';
import { serverReady, submitCheck, reportsOnline, sendReport, sendAnswer, pullReports } from '../lib/server.js';
import { secondPersonCheck, addCheck } from '../lib/checks.js';
import { defaultSource, openMaps, scanWifi } from '../lib/walk.js';
import { scramble } from '../lib/wifi.js';
import { get, set } from '../lib/db.js';
import { speak, buzz } from '../lib/device.js';
import { cue } from '../lib/voice.js';
import { useLive } from '../lib/useLive.js';
import { useBack } from '../lib/useBack.js';
import { metresText } from '../lib/format.js';
import { turnTo, sideWords, wayWord } from '../lib/radar.js';
import { Motion, facingOf } from '../lib/motion.js';
import { FootRoute } from '../lib/footroute.js';
import Permission from '../Permission.jsx';
import FollowMap from '../FollowMap.jsx';
import { Accuracy } from './Record.jsx';

/** Follow a trail on the map (or the offline radar) from the gate to the tower. */
export default function Follow({ id, back, arrived, other }) {
  useBack(back);
  const [trail, setTrail] = useState(undefined);
  const [source, setSource] = useState(null);
  const [g, setG] = useState(null);             // latest Guide result
  const [me, setMe] = useState(null);            // smoothed position
  const [motion, setMotion] = useState(null);    // { moving, course }: the walking direction
  const [, redraw] = useState(0);
  const [lang, setLang] = useState('en');       // en, hi or off
  const [photo, setPhoto] = useState(null);      // { src, at, note } shown full screen
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState('');
  const [skip, setSkip] = useState([]);           // reports this rider will not be asked about again
  const flash = (msg) => { setNote(msg); setTimeout(() => setNote(''), 5000); };
  const [who, setWho] = useState(null);
  const [online, setOnline] = useState(false);     // signed in and the trail is on the server: reports go there
  const [detour, setDetour] = useState(null);     // null, a route from findRoute(), or 'none'
  const [others, setOthers] = useState([]);       // other trails to the same tower, for when the path is closed
  useEffect(() => { myId().then(setWho); }, []);
  useEffect(() => { if (trail) listTrails().then((all) => setOthers(all.filter((x) => x.id !== trail.id && x.tower === trail.tower && x.place === trail.place))); }, [trail?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const track = useRef(new Track()), guide = useRef(null), mover = useRef(new Motion()), street = useRef(null), said = useRef(new Map()), raw = useRef([]), wifiGate = useRef(null);
  useEffect(() => { get('voice', 'en').then(setLang); }, []);
  const pickLang = (l) => { setLang(l); set('voice', l); said.current = new Map(); };

  useEffect(() => { getTrail(id).then((t) => { setTrail(t); if (t) { guide.current = new Guide(t.line); setSource(t.demo ? 'demo' : defaultSource); } }); }, [id]);
  // Other riders' reports from the server, when signed in. Without internet the saved ones are used.
  useEffect(() => { if (!trail?.id) return; reportsOnline(trail).then((on) => { setOnline(on); if (on) pullReports(trail).then(setTrail).catch(() => {}); }).catch(() => {}); }, [trail?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = useLive(source, (f) => {
    raw.current.push(f);
    if (raw.current.length === 1) wifiGate.current = scanWifi(source); // routers near the start, as a supporting signal
    const n = track.current.add(f), m = mover.current.update(f, n); if (!n || !guide.current) return;
    setMe(n); setMotion(m); setG(guide.current.update({ ...n, ...m }));
  });
  useEffect(() => { if (live.perm === 'on' && source === 'demo') live.go(); }, [live.perm, source]); // eslint-disable-line react-hooks/exhaustive-deps
  const line = useMemo(() => guide.current?.line, [trail, detour]); // eslint-disable-line react-hooks/exhaustive-deps

  // Walking: the walking direction. Standing still: the compass.
  const heading = facingOf(motion ?? {}, source === 'demo' ? null : live.heading);
  // Off the path: the dashed line to the nearest place ahead, over streets when the internet allows.
  street.current ||= new FootRoute({ onRoute: () => redraw((n) => n + 1) });
  useEffect(() => () => street.current?.clear(), []);
  const onDetour = !!detour?.points, lost = !!g?.lost && (g.joined || onDetour);
  const way = useMemo(() => {
    if (!lost || !me) { street.current.clear(); return null; }
    return street.current.way({ lat: me.lat, lng: me.lng }, { lat: g.back.lat, lng: g.back.lng }, source !== 'demo' && navigator.onLine !== false);
  }, [g, lost, street.current.line]); // eslint-disable-line react-hooks/exhaustive-deps
  const wayLine = way && metres(way.points[0], way.points.at(-1)) > 1 ? new Line(way.points) : null;
  const wayTo = wayLine ? wayWord(turnTo(me, wayLine.at(15), heading ?? 0)) : null;

  // Speak each new instruction once, and buzz when leaving the path or arriving.
  useEffect(() => {
    if (!g || !trail || !me) return;
    const c = cue(g, { tower: trail.tower, way: wayTo, gateFirst: !detour?.points && !g.joined && metres(me, trail.line[0]) > LIMITS.offPathMin }, said.current, lang);
    if (!c) return;
    said.current.set(c.key, Date.now());
    speak(c.text, lang);
    if (c.key.startsWith('lost') || c.key.startsWith('wrong')) buzz('wrong'); else if (c.key === 'arrived') buzz('right');
  }, [g]); // eslint-disable-line react-hooks/exhaustive-deps

  /** At the end: a walk by someone other than the maker is the second-person check. */
  async function finish() {
    const [g0, t0] = await Promise.all([wifiGate.current || [], scanWifi(source)]);
    const wifi = { gate: await scramble(g0, trail.id), tower: await scramble(t0, trail.id) };
    const r = secondPersonCheck(trail, await myId(), raw.current, live.steps.current, Date.now(), { pretend: source === 'demo', wifi });
    let t = r.counted && !detour?.points ? addCheck(trail, r.check) : trail;
    // A check the server gave you: the server reruns it and settles the points.
    if (serverReady && trail.checkAssignment && source !== 'demo' && !detour?.points) {
      try { const s = await submitCheck(trail.checkAssignment, raw.current, live.steps.current, wifi); t = { ...t, serverCheck: { ok: s.ok, cover: s.cover, at: Date.now() }, checkAssignment: null }; }
      catch (e) { t = { ...t, serverCheck: { error: e.message, at: Date.now() } }; }
    }
    if (t !== trail) await saveTrail(t);
    arrived(trail.id, { pretend: source === 'demo', fixes: raw.current.slice(-LIMITS.nearKeep) });
  }

  /** Shortest way to the same tower over recorded paths only, avoiding closed parts. */
  async function reroute() {
    const r = findRoute(await listTrails(), { from: me, place: trail.place, tower: trail.tower, pretendMode: source === 'demo' });
    if (!r) { setDetour('none'); return; }
    guide.current = new Guide(r.points); said.current = new Map(); setG(guide.current.update(me)); setDetour(r);
    if (Math.abs(turnTo(me, guide.current.line.at(10), heading ?? 0)) > 120) { said.current.set('start', Date.now()); if (lang !== 'off') speak(lang === 'hi' ? 'पीछे मुड़ें। दूसरे रास्ते से चलें।' : 'Turn back. Take the other recorded path.', lang); }
  }
  async function saveReports(reports, msg) {
    const t = { ...trail, reports }; await saveTrail(t); setTrail(t); flash(msg);
  }
  async function report(kind, what) {
    setReporting(false);
    try {
      let r = makeReport({ kind, what, at: g?.at ?? 0, pos: me, by: who, pretend: source === 'demo' }), extra = '';
      if (online && source !== 'demo') {
        try { const s = await sendReport(trail.id, r, raw.current); r = { ...r, pos: s.pos, server: true }; }
        catch (e) { extra = ` Not sent to the server (${e.message}), so it is saved on this phone only.`; }
      }
      await saveReports([...(trail.reports || []), r], `Reported: ${label(r)}. A second rider nearby must confirm it. It ends after ${kind === 'closed' ? LIMITS.closedHours : LIMITS.hazardHours} hours.${extra}`);
    } catch (e) { flash(e.message); }
  }
  async function reply(r, yes) {
    const out = answer(r, { by: who, pos: me, yes, pretend: source === 'demo' });
    if (out.error) { setSkip((x) => [...x, r.id]); flash(out.error); return; }
    // A report on the server is answered there: the server checks you are near it now.
    if (r.server && online) {
      try { await sendAnswer(r.id, yes, raw.current); }
      catch (e) { setSkip((x) => [...x, r.id]); flash(e.message); return; }
    }
    await saveReports((trail.reports || []).map((x) => (x.id === r.id ? out : x)), yes ? 'Thanks: confirmed.' : 'Thanks: marked as gone.');
  }

  /** The photo a rider most needs: the next stop ahead, or the one nearest the path when lost. */
  async function showPhoto() {
    const stops = trail.stops || [], at = g?.at ?? 0;
    const s = stops.find((x) => x.at >= at - 5) || stops.at(-1);
    if (!s) return;
    setPhoto({ src: await getMedia(s.photo), at: s.at, note: s.note, sign: s.sign, ahead: Math.round(s.at - at) });
  }

  if (trail === undefined) return <main className="screen"><p className="muted">Loading…</p></main>;
  if (!trail) return <main className="screen"><button className="link" onClick={back}>← Back</button><p>This trail is no longer on the phone.</p></main>;

  const soon = g && !onDetour ? ahead(trail.reports, g.at).filter((r) => source === 'demo' || !r.pretend).slice(0, 2) : [];
  const answered = (r) => r.by === who || [...r.confirms, ...r.clears].some((c) => c.by === who);
  const askAbout = me && who ? (trail.reports || []).find((r) => !answered(r) && !skip.includes(r.id) && ['reported', 'confirmed'].includes(status(r)) && metres(me, r.pos) <= LIMITS.reportNear) : null;
  const toGate = me && !onDetour ? metres(me, trail.line[0]) : null, notStarted = !onDetour && !g?.joined;
  let say = 'Waiting for GPS…', detail = '';
  if (g?.arrived) { say = `You have arrived at ${trail.tower}`; detail = 'Look for the entrance and the lift.'; }
  else if (!onDetour && g && !g.joined && toGate > LIMITS.offPathMin) { say = `Go to ${trail.gate} first`; detail = `It is ${metresText(toGate)} away, ${sideWords(turnTo(me, trail.line[0], heading ?? 0))}.`; }
  else if (lost) { say = { around: 'Turn around', ahead: 'Path is straight ahead', left: 'Path is on your left', right: 'Path is on your right' }[wayTo ?? 'ahead']; detail = `You have left the path. It is ${metresText(wayLine?.len ?? 0)} away: follow the dashed line.`; }
  else if (onDetour && g && g.at < 10 && Math.abs(turnTo(me, line.at(10), heading ?? 0)) > 120) { say = 'Turn back'; detail = `The detour starts behind you. ${metresText(g.left)} to ${trail.tower}.`; }
  else if (g?.wrong) { say = "You're going the wrong way"; detail = 'Turn around.'; }
  else if (g?.turn && g.turn.in < 60) { say = g.turn.in < 8 ? `Turn ${g.turn.side} now` : `In ${metresText(g.turn.in)}, turn ${g.turn.side}`; detail = `${metresText(g.left)} to ${trail.tower}`; }
  else if (g) { say = `Go straight to ${trail.tower}`; detail = `${metresText(g.left)} left`; }

  if (photo) return (
    <main className="photo-view" onClick={() => setPhoto(null)}>
      {photo.src ? <img src={photo.src} alt={`Stop photo at ${photo.at} m`} /> : <p>This photo is missing.</p>}
      <div className="photo-cap">
        <p><b>{photo.ahead > 5 ? `${metresText(photo.ahead)} ahead` : photo.ahead < -5 ? 'Just behind you' : 'Here'}</b>{photo.sign ? ` · sign: ${photo.sign}` : ''}{photo.note ? ` · ${photo.note}` : ''}</p>
        <button className="big" onClick={() => setPhoto(null)}>Back to the map</button>
      </div>
    </main>
  );

  return (
    <main className="screen follow">
      <header className="bar"><button className="link" onClick={back}>← Back</button><h1>{trail.tower}</h1>{source === 'demo' && <span className="badge">DEMO</span>}</header>
      {live.perm !== 'on' && live.perm !== 'idle' && <Permission perm={live.perm} source={source} onAllow={live.listen} onDemo={() => setSource('demo')} why="Following a trail needs your precise location while the app is open." />}
      {live.perm === 'on' && <>
        <section className={`say ${lost || g?.wrong ? 'say-lost' : g?.arrived ? 'say-done' : ''}`} aria-live="assertive">
          <div className="say-big">{say}</div>
          {detail && <div className="say-small">{detail}</div>}
        </section>
        {line && <FollowMap line={line} at={g?.at ?? 0} me={g?.shown ?? me} heading={heading} stops={onDetour ? [] : trail.stops} lost={lost} way={way?.points} />}
        {way?.streets && <p className="muted small">Walking route: <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">FOSSGIS</a>, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Fix the map</a></p>}
        {heading == null && <p className="muted small">No compass yet: the map turns once you start walking.</p>}
        {soon.map((r) => (
          <section key={r.id} className={`warn-box ${r.kind === 'closed' ? 'warn-closed' : ''}`} role="status">
            <b>{r.kind === 'closed' ? 'Path reported closed' : 'Careful'} {r.at - (g?.at ?? 0) > 5 ? `in ${metresText(r.at - (g?.at ?? 0))}` : 'here'}: {label(r)}</b>
            <span className="muted small">{status(r) === 'confirmed' ? 'Confirmed by another rider.' : 'One report, not yet confirmed.'}{r.pretend ? ' (demo)' : ''}</span>
            {r.kind === 'closed' && !detour && <button className="big" onClick={reroute}>Find a way around</button>}
            {r.kind === 'closed' && detour === 'none' && <p>No recorded path avoids this. Ask the guard, or call the customer.</p>}
            {r.kind === 'closed' && detour === 'none' && others.map((o) => <button key={o.id} className="big" onClick={() => other(o.id)}>Use the other trail from {o.gate}</button>)}
          </section>
        ))}
        {onDetour && <section className="warn-box" role="status"><b>Detour on recorded paths: {metresText(detour.length)}</b><span className="muted small">Joined from {detour.trails.length} saved trail{detour.trails.length === 1 ? '' : 's'} where their paths meet. It avoids the closed part.</span></section>}
        {askAbout && (
          <section className="warn-box" aria-live="polite">
            <b>Someone reported "{label(askAbout)}" here. Is it still there?</b>
            <div className="row"><button className="big" onClick={() => reply(askAbout, true)}>Yes, still there</button><button className="big" onClick={() => reply(askAbout, false)}>No, it's gone</button></div>
          </section>
        )}
        {note && <p className="muted small" role="status">{note}</p>}
        {notStarted && toGate > 40 && <button className="big" onClick={() => openMaps(trail.line[0].lat, trail.line[0].lng)}>Ride to the gate with Google Maps</button>}
        {(trail.stops || []).length > 0 && !g?.arrived && !onDetour && <button className="big" onClick={showPhoto}>Show me a photo</button>}
        {g?.arrived ? <button className="big go" onClick={finish}>I'm at the entrance</button> : <Accuracy live={live} />}
        {!g?.arrived && me && (reporting ? (
          <section className="report-sheet">
            <b>Report a problem here</b>
            <p className="muted small">Only about the path. Never a home or a person.</p>
            {Object.entries(CHOICES).map(([kind, list]) => (
              <div key={kind} className="choice-group"><span className="muted small">{kind === 'closed' ? 'The path is closed' : 'Hazard on the path'}</span>
                <div className="chips">{list.map(([k, text]) => <button key={k} className="chip" onClick={() => report(kind, k)}>{text}</button>)}</div>
              </div>
            ))}
            <button className="link" onClick={() => setReporting(false)}>Cancel</button>
          </section>
        ) : <button className="link" onClick={() => setReporting(true)}>Report a problem here</button>)}
        <div className="voice" role="group" aria-label="Voice">
          <span className="muted small">Voice</span>
          {[['en', 'English'], ['hi', 'हिंदी'], ['off', 'Off']].map(([k, label]) => <button key={k} className={`chip ${lang === k ? 'chip-on' : ''}`} aria-pressed={lang === k} onClick={() => pickLang(k)}>{label}</button>)}
        </div>
      </>}
      {source !== 'demo' && !trail.demo && <button className="link" onClick={() => setSource('demo')}>Use demo GPS</button>}
    </main>
  );
}
