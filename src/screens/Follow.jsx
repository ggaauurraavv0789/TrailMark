import { useEffect, useMemo, useRef, useState } from 'react';
import { Track, Guide, Line, metres } from '../lib/geo.js';
import { getTrail, getMedia, saveTrail, listTrails, me as myId, account } from '../lib/trails.js';
import { CHOICES, makeReport, answer, ahead, label, status } from '../lib/reports.js';
import { LIMITS } from '../lib/limits.js';
import { findRoute } from '../lib/route.js';
import { serverReady, submitCheck, canVerify, reportsOnline, sendReport, sendAnswer, pullReports } from '../lib/server.js';
import { secondPersonCheck, addCheck, provesWalk } from '../lib/checks.js';
import { sendWalk, stillCounts } from '../lib/verify.js';
import { defaultSource, openMaps, scanWifi } from '../lib/walk.js';
import { scramble } from '../lib/wifi.js';
import { get, set } from '../lib/db.js';
import { speak, buzz, speechMs } from '../lib/device.js';
import { cue, rideCue, gateBrief, speakGateBrief, briefFits, PHRASES } from '../lib/voice.js';
import { useLive } from '../lib/useLive.js';
import { useBack } from '../lib/useBack.js';
import { metresText } from '../lib/format.js';
import { turnTo, sideWords, wayWord } from '../lib/radar.js';
import { Motion, Gait, facingOf } from '../lib/motion.js';
import { FootRoute } from '../lib/footroute.js';
import { Ride, Speed } from '../lib/ride.js';
import { sampleRide } from '../lib/sampleRide.js';
import { Sheet, useStepsAsk } from '../Sheet.jsx';
import Permission from '../Permission.jsx';
import FollowMap from '../FollowMap.jsx';
import { RuleChips, NightCard, DayNight, TimeBadge, useNight } from '../Rules.jsx';
import { RideGuard } from '../CrashGuard.jsx';
import { GpsChip } from '../GpsChip.jsx';
import { ClipPlayer } from '../Clip.jsx';
import { T, Tmade, getLang } from '../lib/i18n.js';
import { instruction, rideInstruction } from '../lib/instruction.js';
import { IconClose, IconTarget, IconWarn, IconVoice, IconMute, IconUp, IconTick } from '../brand/Icons.jsx';

/** Follow a trail on the map (or the offline one) from the gate to the tower. From further away it first guides the ride to the gate. */
export default function Follow({ id, back, arrived, other, rideFirst }) {
  const [trail, setTrail] = useState(undefined);
  const [source, setSource] = useState(null);
  const [g, setG] = useState(null);             // latest Guide result
  const [me, setMe] = useState(null);            // smoothed position
  const [motion, setMotion] = useState(null);    // { moving, course }: the walking direction
  const [pose, setPose] = useState('stand');     // the person on the map: stand, walk or run
  const [, redraw] = useState(0);
  const [lang, setLang] = useState('en');       // en, hi or off
  const [popup, setPopup] = useState(null);      // { stop, media }: the stop photo open now
  const shown = useRef(new Set());                // stops whose photo was already shown
  const [asking, setAsking] = useState(false);   // "Stop following?"
  const [free, setFree] = useState(false);       // the map was dragged away
  const recentre = useRef(null);
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState(''), [ending, setEnding] = useState(false);
  const [skip, setSkip] = useState([]);           // reports this rider will not be asked about again
  const flash = (msg) => { setNote(msg); setTimeout(() => setNote(''), 5000); };
  const [who, setWho] = useState(null);
  const [online, setOnline] = useState(false);     // signed in and the trail is on the server: reports go there
  const [mayCheck, setMayCheck] = useState(false); // the server says a good walk by this person checks this trail
  const [detour, setDetour] = useState(null);     // null, a route from findRoute(), or 'none'
  const [ride, setRide] = useState(null);         // riding to the gate: the latest Ride result
  const riding = useRef(null), gait = useRef(new Gait()), pace = useRef(null), steps0 = useRef(0);   // the Ride; steps before the trail started
  const [brief, setBrief] = useState('wait');     // the Gate Brief: wait, due, on (being spoken) or done
  const timer = useRef({ from: null, to: null });  // gate to tower: starts with the Gate Brief, never during the ride
  const crash = useRef(null), alarm = useRef(false);   // Impact check-in: gets the ride's GPS; while its countdown or help card is up, nothing else speaks
  const talk = useRef({ n: 0, busy: false }), moving = useRef(false);
  const { night, setNight } = useNight(trail);
  const sample = source === 'demo', roadsOnline = () => !sample && navigator.onLine !== false;   // the sample never asks a route server
  const [others, setOthers] = useState([]);       // other trails to the same tower, for when the path is closed
  useEffect(() => { myId().then(setWho); }, []);
  useEffect(() => { if (trail) listTrails().then((all) => setOthers(all.filter((x) => x.id !== trail.id && x.tower === trail.tower && x.place === trail.place))); }, [trail?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const track = useRef(new Track()), guide = useRef(null), mover = useRef(new Motion()), street = useRef(null), said = useRef(new Map()), raw = useRef([]), wifiGate = useRef(null);
  useEffect(() => { get('voice', getLang()).then(setLang); }, []);
  /** Everything spoken goes through here, so the Gate Brief knows when it is quiet. */
  function talking(speech) { const n = ++talk.current.n; talk.current.busy = true; return speech.then(() => { if (n === talk.current.n) talk.current.busy = false; return n === talk.current.n; }); }
  const speakNow = (text, l = lang) => (alarm.current ? Promise.resolve() : talking(speak(text, l)));
  const pickLang = (l) => { setLang(l); set('voice', l); if (brief === 'on') setBrief('due'); said.current = new Map(g?.joined ? [['start', 0]] : []); };   // repeat the current advice in the new language

  useEffect(() => { getTrail(id).then((x) => { setTrail(x); if (x) { guide.current = new Guide(x.line); setSource(x.demo ? 'demo' : defaultSource); } }); }, [id]);
  // Other riders' reports from the server, when signed in. Without internet the saved ones are used.
  useEffect(() => { if (!trail?.id) return; reportsOnline(trail).then((on) => { setOnline(on); if (on) pullReports(trail).then(setTrail).catch(() => {}); }).catch(() => {}); }, [trail?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!trail?.id || trail.demo) return undefined;
    let gone = false; const ask = () => canVerify(trail).then((y) => { if (!gone) setMayCheck(y); }).catch(() => {});
    ask(); window.addEventListener('online', ask); return () => { gone = true; window.removeEventListener('online', ask); };
  }, [trail?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = useLive(source, (f) => {
    if (riding.current) {
      // Riders take no steps, so steps are never used here. Nothing from the ride is kept: only the walked trail can count.
      const paced = pace.current.add(f); crash.current?.fix(paced);
      const n = track.current.add(paced), m = mover.current.update(f, n); if (!n) return;
      setMe(n); setMotion(m);
      const r = riding.current.update({ ...n, ...m }, roadsOnline());
      if (!r.arrived) { setRide(r); return; }
      walkNow(true);
    } else crash.current?.fix(f);
    raw.current.push(f);
    if (raw.current.length === 1) wifiGate.current = scanWifi(source); // routers near the start, as a supporting signal
    const n = track.current.add(f), m = mover.current.update(f, n, live.recentSteps()); if (!n || !guide.current) return;
    setMe(n); setMotion(m); setPose(gait.current.update(m, n.t)); setG(guide.current.update({ ...n, ...m }));
  }, { ride: true });
  const trailLine = useMemo(() => guide.current?.line, [trail, detour]); // eslint-disable-line react-hooks/exhaustive-deps
  const gateOnly = useMemo(() => trail && new Line([trail.line[0], trail.line[0]]), [trail]);      // no road route: just the gate's pin
  const isRide = !!ride, onRoad = ride?.state === 'route', line = isRide ? (onRoad && riding.current?.route?.line) || gateOnly : trailLine;

  function startRide() {
    riding.current = new Ride(trail.line[0], { route: sample ? sampleRide() : null, onRoute: () => { if (riding.current && here.current) setRide(riding.current.result(here.current, metres(here.current, trail.line[0]), roadsOnline())); } });
    pace.current = new Speed(); said.current = new Map(); timer.current = { from: null, to: null }; setBrief('wait'); setPopup(null); setG(null);
    setRide(riding.current.update({ ...me, ...motion }, roadsOnline()));
    if (sample) live.go('ride');
  }
  /** From riding to walking: the trail starts fresh here, so nothing from the ride is in the walk. */
  function walkNow(reached) {
    riding.current?.clear(); riding.current = null; setRide(null);
    raw.current = []; track.current = new Track(); mover.current = new Motion(); gait.current = new Gait(); guide.current = new Guide(trail.line); guide.current.coming = reached; wifiGate.current = null;
    steps0.current = live.steps.current ?? 0;
    said.current = new Map(reached ? [['gate', Date.now()], ['start', Date.now()]] : []); setG(null);
    if (reached) { flash(T("You've reached the gate. Now walking to the tower.")); if (lang !== 'off') speakNow(PHRASES[lang].rideDone()); buzz('right'); }
    trailStarts();
  }
  /** The walk from the gate begins: the timer starts, and the Gate Brief is due at the first quiet moment. */
  function trailStarts() { timer.current = { from: Date.now(), to: null }; setBrief((b) => (b === 'wait' ? 'due' : b)); }
  /** The walk ends, at the tower or by Exit. The time is kept with the trail on this phone. */
  async function stopTimer(done) {
    const c = timer.current; if (!c.from || c.to) return;
    c.to = Date.now();
    const last = { lastDurationSec: Math.round((c.to - c.from) / 1000), lastDurationDone: done }, saved = await getTrail(trail.id);
    if (saved) await saveTrail({ ...saved, ...last });
    setTrail((t) => ({ ...t, ...last }));
  }
  const leave = async (next) => { await stopTimer(false).catch((e) => console.warn('time not saved', e)); next(); };
  useEffect(() => () => riding.current?.clear(), []);
  const here = useRef(null); here.current = me && { ...me, ...motion };
  const walked = () => (live.steps.current == null ? null : live.steps.current - steps0.current);

  // Walking: the walking direction. Standing still: the compass. Riding: the last direction also while waiting at a signal.
  const heading = (isRide ? motion?.course : null) ?? facingOf(motion ?? {}, source === 'demo' ? null : live.heading);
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

  // Riding: the arrow to the gate, and what to say.
  const gateTurn = isRide && me ? turnTo(me, trail.line[0], heading ?? 0) : 0;
  useEffect(() => {
    if (alarm.current) return;
    const c = rideCue(ride, { way: wayWord(gateTurn) }, said.current, lang); if (!c) return;
    said.current.set(c.key, Date.now()); speakNow(c.text);
    if (/^ride:(new|behind)/.test(c.key)) buzz('wrong');
  }, [ride]); // eslint-disable-line react-hooks/exhaustive-deps

  const farOff = !!me && !!trail && !g?.joined && !detour?.points && metres(me, trail.line[0]) > LIMITS.rideOffer;
  // The sample walker rides when asked, listens to the Gate Brief at the gate, like a rider would, and then walks.
  const hold = brief !== 'done' && lang !== 'off' && !!gateBrief(trail?.rules, lang, night);
  useEffect(() => {
    if (live.perm !== 'on' || !sample || !me || isRide || farOff || hold || moving.current) return;
    moving.current = true; live.go(); if (night) flash(T('Sample: the walk goes on, so you can see the path.'));
  }, [live.perm, sample, !me, isRide, farOff, hold]); // eslint-disable-line react-hooks/exhaustive-deps
  // Opened from the search with "Ride to the gate, then walk": the ride starts by itself, once.
  const wantsRide = useRef(!!rideFirst);
  useEffect(() => { if (!g || isRide || !wantsRide.current) return; wantsRide.current = false; if (farOff) startRide(); }, [g, isRide, farOff]); // eslint-disable-line react-hooks/exhaustive-deps
  // Following started at the gate, without a ride.
  useEffect(() => { if (g && !isRide && !farOff && !timer.current.from) trailStarts(); }, [g, isRide, farOff]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (g?.arrived) stopTimer(true).catch((e) => console.warn('time not saved', e)); }, [g?.arrived]); // eslint-disable-line react-hooks/exhaustive-deps

  // Trail mode starts: ask once for the step counter, and say why first. Riding does not need it.
  const stepsAsk = useStepsAsk(source, !!g && !isRide && !farOff);

  // Speak each new instruction once, and buzz when leaving the path or arriving.
  useEffect(() => {
    if (!g || !trail || !me || alarm.current) return;
    const c = cue(g, { tower: trail.tower, way: wayTo, gateFirst: !detour?.points && !g.joined && metres(me, trail.line[0]) > LIMITS.offPathMin }, said.current, lang);
    if (!c) { briefNow(); return; }
    said.current.set(c.key, Date.now());
    speakNow(c.text);
    if (/^(lost|wrong|missed)/.test(c.key)) buzz('wrong'); else if (c.key === 'arrived') buzz('right');
  }, [g]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Turns and warnings always come first: the brief waits until nothing is being said and no turn is close. */
  function briefNow() {
    if (brief !== 'due' || talk.current.busy) return;
    const text = gateBrief(trail.rules, lang, night); if (!text) return;
    if (!briefFits(g, { moving: !!motion?.moving, secs: speechMs(text) / 1000 }, said.current)) return;
    setBrief('on'); talking(speakGateBrief(trail.rules, lang, night)).then(() => setBrief((b) => (b === 'on' ? 'done' : b)));
  }

  /** At the end: a walk by someone other than the maker is the second-person check. */
  async function finish() {
    if (ending) return; setEnding(true);
    try { await settle(); } catch (e) { setEnding(false); flash(Tmade(e.message)); }
  }
  async function settle() {
    const [g0, t0] = await Promise.all([wifiGate.current || [], scanWifi(source)]);
    const wifi = { gate: await scramble(g0, trail.id), tower: await scramble(t0, trail.id) };
    const by = await myId(), acct = await account();
    const r = secondPersonCheck(trail, by, raw.current, walked(), Date.now(), { pretend: source === 'demo', wifi, account: acct });
    let next = r.counted && !detour?.points ? addCheck(trail, r.check) : trail;
    // A check the server gave you: the server reruns it and settles the points.
    if (serverReady && trail.checkAssignment && source !== 'demo' && !detour?.points) {
      try { const s = await submitCheck(trail.checkAssignment, raw.current, walked(), wifi); next = { ...next, serverCheck: { ok: s.ok, cover: s.cover, at: Date.now() }, checkAssignment: null }; }
      catch (e) { next = { ...next, serverCheck: { error: e.message, at: Date.now() } }; }
    }
    // Anyone else who is signed in can check a new trail: the server reruns the checks and its own limits.
    else if (serverReady && acct && r.counted && !detour?.points && trail.serverStatus !== 'checked' && provesWalk(r.check)) next = await sendWalk(next, by, { raw: raw.current, steps: walked(), wifi });
    if (next !== trail) await saveTrail(next);
    arrived(trail.id, { pretend: source === 'demo', fixes: raw.current.slice(-LIMITS.nearKeep) });
  }

  /** Shortest way to the same tower over recorded paths only, avoiding closed parts. */
  async function reroute() {
    const r = findRoute(await listTrails(), { from: me, place: trail.place, tower: trail.tower, pretendMode: source === 'demo' });
    if (!r) { setDetour('none'); return; }
    guide.current = new Guide(r.points); said.current = new Map(); setG(guide.current.update(me)); setDetour(r);
    if (Math.abs(turnTo(me, guide.current.line.at(10), heading ?? 0)) > 120) { said.current.set('start', Date.now()); if (lang !== 'off') speakNow(lang === 'hi' ? 'वापस मुड़ें। दूसरे रास्ते से चलें।' : 'Turn back. Take the other recorded path.'); }
  }
  async function saveReports(reports, msg) {
    const next = { ...trail, reports }; await saveTrail(next); setTrail(next); flash(msg);
  }
  async function report(kind, what) {
    setReporting(false);
    try {
      let r = makeReport({ kind, what, at: g?.at ?? 0, pos: me, by: who, pretend: source === 'demo' }), extra = '';
      if (online && source !== 'demo') {
        try { const s = await sendReport(trail.id, r, raw.current); r = { ...r, pos: s.pos, server: true }; }
        catch (e) { extra = ` ${T('Not sent to the server ({why}), so it is saved on this phone only.', { why: Tmade(e.message) })}`; }
      }
      await saveReports([...(trail.reports || []), r], `${T('Reported: {what}. A second rider nearby must confirm it. It ends after {n} hours.', { what: T(label(r)), n: kind === 'closed' ? LIMITS.closedHours : LIMITS.hazardHours })}${extra}`);
    } catch (e) { flash(Tmade(e.message)); }
  }
  async function reply(r, yes) {
    const out = answer(r, { by: who, pos: me, yes, pretend: source === 'demo' });
    if (out.error) { setSkip((x) => [...x, r.id]); flash(Tmade(out.error)); return; }
    // A report on the server is answered there: the server checks you are near it now.
    if (r.server && online) {
      try { await sendAnswer(r.id, yes, raw.current); }
      catch (e) { setSkip((x) => [...x, r.id]); flash(Tmade(e.message)); return; }
    }
    await saveReports((trail.reports || []).map((x) => (x.id === r.id ? out : x)), yes ? T('Thanks: confirmed.') : T('Thanks: marked as gone.'));
  }

  // Near a stop its photo opens by itself, once. Closing it, or walking on, keeps it closed.
  useEffect(() => {
    if (!g || !me || !trail || onDetour) return undefined;
    const far = (x) => metres(me, line.at(x.at));
    if (popup && far(popup.stop) > LIMITS.stopGone) { setPopup(null); return undefined; }
    if (popup || g.arrived || !g.joined || lost) return undefined;
    const s = (trail.stops || []).filter((x) => x.photo && !shown.current.has(x.id) && far(x) <= LIMITS.stopPopup).sort((a, b) => far(a) - far(b))[0];
    if (!s) return undefined;
    shown.current.add(s.id);
    getMedia(s.photo).then((media) => { if (media) setPopup({ stop: s, media }); });
    return undefined;
  }, [g]); // eslint-disable-line react-hooks/exhaustive-deps

  useBack(() => { if (alarm.current) return; if (stepsAsk.open) stepsAsk.answer(false); else if (reporting) setReporting(false); else if (popup) setPopup(null); else if (live.perm !== 'on') back(); else setAsking((x) => !x); });

  if (trail === undefined) return <main className="screen"><p className="muted">{T('Loading…')}</p></main>;
  if (!trail) return <main className="screen"><button className="link" onClick={back}>← {T('Back')}</button><p>{T('This trail is no longer on the phone.')}</p></main>;

  const soon = g && !onDetour ? ahead(trail.reports, g.at).filter((r) => source === 'demo' || !r.pretend).slice(0, 2) : [];
  const answered = (r) => r.by === who || [...r.confirms, ...r.clears].some((c) => c.by === who);
  const askAbout = me && who ? (trail.reports || []).find((r) => !answered(r) && !skip.includes(r.id) && ['reported', 'confirmed'].includes(status(r)) && metres(me, r.pos) <= LIMITS.reportNear) : null;
  const toGate = me && !onDetour ? metres(me, trail.line[0]) : null, notStarted = !onDetour && !g?.joined;
  const { say, detail, tone, arrow } = isRide ? rideInstruction({ r: ride, gate: trail.gate, way: wayWord(gateTurn) }) : instruction({
    g, tower: trail.tower,
    gate: !onDetour && g && !g.joined && toGate > LIMITS.offPathMin ? { name: trail.gate, far: toGate, side: sideWords(turnTo(me, trail.line[0], heading ?? 0)) } : null,
    way: lost ? { word: wayTo ?? 'ahead', far: wayLine?.len ?? 0 } : null,
    startBehind: onDetour && g && g.at < 10 && Math.abs(turnTo(me, line.at(10), heading ?? 0)) > 120,
  });

  if (live.perm !== 'on' && !['idle', 'checking', 'starting'].includes(live.perm)) return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={back}>← {T('Back')}</button><h1>{trail.tower}</h1></header>
      <Permission follow perm={live.perm} source={source} onAllow={live.listen} why={T('Following a trail needs your precise location while the app is open.')} />
    </main>
  );

  const counting = (mayCheck || (serverReady && !!trail.checkAssignment)) && !sample && !isRide && !farOff && !detour && !!g?.joined && !lost && stillCounts(trail, raw.current, walked(), { arrived: !!g.arrived });
  const warning = soon[0], VOICE = { en: 'English', hi: 'हिंदी', off: T('Voice off') };
  const nextVoice = () => pickLang({ en: 'hi', hi: 'off', off: 'en' }[lang]);
  return (
    <main className="nav">
      {line && <FollowMap line={line} at={(isRide ? onRoad && ride.at : g?.at) || 0} me={(isRide ? ride.shown : g?.shown) ?? me} heading={heading} stops={onDetour || isRide ? [] : trail.stops} lost={isRide ? !onRoad : lost} way={isRide ? (onRoad || !me ? null : [me, trail.line[0]]) : way?.points} riding={isRide} pose={isRide ? 'ride' : pose} recentreRef={recentre} onFree={setFree} />}

      <div className="nav-top">
        <section className={`nav-card ${tone ? `nav-${tone}` : ''} ${arrow ? 'nav-turn' : ''}`} aria-live="assertive">
          {arrow && <span className="gate-arrow" style={{ transform: `rotate(${gateTurn}deg)` }}><IconUp /></span>}
          <div><div className="say-big">{say}</div>
          {detail && <div className="say-small">{detail}</div>}</div>
        </section>
        <div className="nav-chips">
          <button className="nav-pill" onClick={() => setAsking(true)}><IconClose />{T('Exit trail')}</button>
          <GpsChip live={live} />
          {timer.current.from && <TimeBadge secs={Math.max(0, Math.round(((timer.current.to || Date.now()) - timer.current.from) / 1000))} />}
          {source === 'demo' && <span className="badge">{T('SIMULATED')}</span>}
          {counting && <span className="tag tag-ok nav-tag"><IconTick />{T('This walk counts as a check')}</span>}
          {setNight && !isRide && !farOff && <DayNight night={night} setNight={setNight} />}
          {!sample && (isRide || farOff) && <button className="nav-pill nav-small" onClick={() => openMaps(trail.line[0].lat, trail.line[0].lng)}>{T('Open in Google Maps')}</button>}
          {!sample && isRide && ride.gateFar <= LIMITS.rideOffer && <button className="nav-pill nav-small" onClick={() => walkNow(false)}>{T('Walk from here')}</button>}
        </div>
        <RuleChips rules={trail.rules} night={night} />
        {night && !(sample && (isRide || farOff)) && <NightCard rules={trail.rules} />}
      </div>

      <div className="nav-bottom">
        <div className="nav-buttons">
          <button className={`fab ${free ? 'fab-on' : ''}`} onClick={() => recentre.current?.()} aria-label={T('Recentre')}><IconTarget /></button>
          {!g?.arrived && me && !isRide && !farOff && <button className="fab" onClick={() => setReporting(true)} aria-label={T('Report a problem')}><IconWarn /></button>}
          <RideGuard ref={crash} active={isRide && !sample} trail={trail} steps={live.recentSteps} onAlarm={(on) => { alarm.current = on; }} onNote={flash} />
          <button className="fab fab-voice" onClick={nextVoice} aria-label={T('Voice: {v}', { v: VOICE[lang] })}>{lang === 'off' ? <IconMute /> : <IconVoice />}<small>{lang === 'off' ? T('Off') : lang === 'hi' ? 'हिंदी' : 'English'}</small></button>
        </div>
        {note && <p className="nav-note" role="status">{note}</p>}
        {isRide ? null : popup ? (
          <section className="nav-photo" aria-label={T('Photo of this stop')}>
            {typeof popup.media === 'string' ? <img src={popup.media} alt={T('Stop photo at {m}', { m: metresText(popup.stop.at) })} /> : <ClipPlayer blob={popup.media} label={T('Clip of this stop')} />}
            <button className="photo-close" onClick={() => setPopup(null)} aria-label={T('Close photo')}><IconClose /></button>
            <p><b>{(sample ? Tmade(popup.stop.note) : popup.stop.note) || popup.stop.sign || T('Look for this')}</b>{popup.stop.note && popup.stop.sign ? <span className="muted"> · {popup.stop.sign}</span> : null}</p>
          </section>
        ) : askAbout ? (
          <section className="warn-box" aria-live="polite">
            <b>{T('Someone reported "{what}" here. Is it still there?', { what: T(label(askAbout)) })}</b>
            <div className="row"><button className="big" onClick={() => reply(askAbout, true)}>{T('Yes, still there')}</button><button className="big" onClick={() => reply(askAbout, false)}>{T("No, it's gone")}</button></div>
          </section>
        ) : warning ? (
          <section className={`warn-box ${warning.kind === 'closed' ? 'warn-closed' : ''}`} role="status">
            <b>{warning.kind === 'closed' ? T('Path reported closed') : T('Careful')} {warning.at - (g?.at ?? 0) > 5 ? T('in {m}', { m: metresText(warning.at - (g?.at ?? 0)) }) : T('here')}: {T(label(warning))}</b>
            <span className="small">{status(warning) === 'confirmed' ? T('Confirmed by another rider.') : T('One report, not yet confirmed.')}{warning.pretend ? ` (${T('demo')})` : ''}</span>
            {warning.kind === 'closed' && !detour && <button className="big" onClick={reroute}>{T('Find a way around')}</button>}
            {warning.kind === 'closed' && detour === 'none' && <p>{T('No recorded path avoids this. Ask the guard, or call the customer.')}</p>}
            {warning.kind === 'closed' && detour === 'none' && others.map((o) => <button key={o.id} className="big" onClick={() => leave(() => other(o.id))}>{T('Use the other trail from {gate}', { gate: o.gate })}</button>)}
          </section>
        ) : onDetour && !g?.arrived ? (
          <section className="nav-note" role="status"><b>{T('Detour on recorded paths: {m}', { m: metresText(detour.length) })}</b></section>
        ) : null}
        {farOff && !isRide && g && <button className="big gold" onClick={startRide}>{T('Ride to the gate')}</button>}
        {!sample && !isRide && !farOff && notStarted && toGate > 40 && <button className="big" onClick={() => openMaps(trail.line[0].lat, trail.line[0].lng)}>{T('Ride to the gate with Google Maps')}</button>}
        {g?.arrived && <button className="big go" disabled={ending} onClick={finish}>{ending ? T('Checking the walk…') : T("I'm at the entrance")}</button>}
      </div>

      {reporting && <Sheet title={T('Report a problem here')} onClose={() => setReporting(false)}>
        <p className="muted small">{T('Only about the path. Never a home or a person.')}</p>
        {Object.entries(CHOICES).map(([kind, list]) => (
          <div key={kind} className="choice-group"><span className="muted small">{kind === 'closed' ? T('The path is closed') : T('Hazard on the path')}</span>
            <div className="chips">{list.map(([k, text]) => <button key={k} className="chip" onClick={() => report(kind, k)}>{T(text)}</button>)}</div>
          </div>
        ))}
        <button className="big" onClick={() => setReporting(false)}>{T('Cancel')}</button>
      </Sheet>}
      {stepsAsk.sheet}
      {asking && <Sheet title={isRide ? T('Stop the ride?') : T('Stop following?')} onClose={() => setAsking(false)}>
        <div className="row"><button className="big" onClick={() => setAsking(false)}>{T('Keep going')}</button><button className="big stop" onClick={() => leave(back)}>{T('Stop')}</button></div>
      </Sheet>}
    </main>
  );
}
