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
import { ClipPlayer } from '../Clip.jsx';
import { T, Tmade, getLang } from '../lib/i18n.js';
import { instruction } from '../lib/instruction.js';
import { IconClose, IconTarget, IconWarn, IconVoice, IconMute } from '../brand/Icons.jsx';

/** Follow a trail on the map (or the offline one) from the gate to the tower. */
export default function Follow({ id, back, arrived, other }) {
  const [trail, setTrail] = useState(undefined);
  const [source, setSource] = useState(null);
  const [g, setG] = useState(null);             // latest Guide result
  const [me, setMe] = useState(null);            // smoothed position
  const [motion, setMotion] = useState(null);    // { moving, course }: the walking direction
  const [, redraw] = useState(0);
  const [lang, setLang] = useState('en');       // en, hi or off
  const [popup, setPopup] = useState(null);      // { stop, media }: the stop photo open now
  const shown = useRef(new Set());                // stops whose photo was already shown
  const [asking, setAsking] = useState(false);   // "Stop following?"
  const [free, setFree] = useState(false);       // the map was dragged away
  const recentre = useRef(null);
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
  useEffect(() => { get('voice', getLang()).then(setLang); }, []);
  const pickLang = (l) => { setLang(l); set('voice', l); said.current = new Map(g?.joined ? [['start', 0]] : []); };   // repeat the current advice in the new language

  useEffect(() => { getTrail(id).then((x) => { setTrail(x); if (x) { guide.current = new Guide(x.line); setSource(x.demo ? 'demo' : defaultSource); } }); }, [id]);
  // Other riders' reports from the server, when signed in. Without internet the saved ones are used.
  useEffect(() => { if (!trail?.id) return; reportsOnline(trail).then((on) => { setOnline(on); if (on) pullReports(trail).then(setTrail).catch(() => {}); }).catch(() => {}); }, [trail?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = useLive(source, (f) => {
    raw.current.push(f);
    if (raw.current.length === 1) wifiGate.current = scanWifi(source); // routers near the start, as a supporting signal
    const n = track.current.add(f), m = mover.current.update(f, n, live.recentSteps()); if (!n || !guide.current) return;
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
    let next = r.counted && !detour?.points ? addCheck(trail, r.check) : trail;
    // A check the server gave you: the server reruns it and settles the points.
    if (serverReady && trail.checkAssignment && source !== 'demo' && !detour?.points) {
      try { const s = await submitCheck(trail.checkAssignment, raw.current, live.steps.current, wifi); next = { ...next, serverCheck: { ok: s.ok, cover: s.cover, at: Date.now() }, checkAssignment: null }; }
      catch (e) { next = { ...next, serverCheck: { error: e.message, at: Date.now() } }; }
    }
    if (next !== trail) await saveTrail(next);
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

  useBack(() => { if (reporting) setReporting(false); else if (popup) setPopup(null); else if (live.perm !== 'on') back(); else setAsking((x) => !x); });

  if (trail === undefined) return <main className="screen"><p className="muted">{T('Loading…')}</p></main>;
  if (!trail) return <main className="screen"><button className="link" onClick={back}>← {T('Back')}</button><p>{T('This trail is no longer on the phone.')}</p></main>;

  const soon = g && !onDetour ? ahead(trail.reports, g.at).filter((r) => source === 'demo' || !r.pretend).slice(0, 2) : [];
  const answered = (r) => r.by === who || [...r.confirms, ...r.clears].some((c) => c.by === who);
  const askAbout = me && who ? (trail.reports || []).find((r) => !answered(r) && !skip.includes(r.id) && ['reported', 'confirmed'].includes(status(r)) && metres(me, r.pos) <= LIMITS.reportNear) : null;
  const toGate = me && !onDetour ? metres(me, trail.line[0]) : null, notStarted = !onDetour && !g?.joined;
  const { say, detail, tone } = instruction({
    g, tower: trail.tower,
    gate: !onDetour && g && !g.joined && toGate > LIMITS.offPathMin ? { name: trail.gate, far: toGate, side: sideWords(turnTo(me, trail.line[0], heading ?? 0)) } : null,
    way: lost ? { word: wayTo ?? 'ahead', far: wayLine?.len ?? 0 } : null,
    startBehind: onDetour && g && g.at < 10 && Math.abs(turnTo(me, line.at(10), heading ?? 0)) > 120,
  });

  if (live.perm !== 'on' && !['idle', 'checking', 'starting'].includes(live.perm)) return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={back}>← {T('Back')}</button><h1>{trail.tower}</h1></header>
      <Permission perm={live.perm} source={source} onAllow={live.listen} why={T('Following a trail needs your precise location while the app is open.')} />
    </main>
  );

  const warning = soon[0], VOICE = { en: 'English', hi: 'हिंदी', off: T('Voice off') };
  const nextVoice = () => pickLang({ en: 'hi', hi: 'off', off: 'en' }[lang]);
  return (
    <main className="nav">
      {line && <FollowMap line={line} at={g?.at ?? 0} me={g?.shown ?? me} heading={heading} stops={onDetour ? [] : trail.stops} lost={lost} way={way?.points} recentreRef={recentre} onFree={setFree} />}

      <div className="nav-top">
        <section className={`nav-card ${tone ? `nav-${tone}` : ''}`} aria-live="assertive">
          <div className="say-big">{say}</div>
          {detail && <div className="say-small">{detail}</div>}
        </section>
        <div className="nav-chips">
          <button className="nav-pill" onClick={() => setAsking(true)}><IconClose />{T('Exit trail')}</button>
          <GpsChip live={live} />
          {source === 'demo' && <span className="badge">{T('SIMULATED')}</span>}
        </div>
      </div>

      <div className="nav-bottom">
        <div className="nav-buttons">
          <button className={`fab ${free ? 'fab-on' : ''}`} onClick={() => recentre.current?.()} aria-label={T('Recentre')}><IconTarget /></button>
          {!g?.arrived && me && <button className="fab" onClick={() => setReporting(true)} aria-label={T('Report a problem')}><IconWarn /></button>}
          <button className="fab fab-voice" onClick={nextVoice} aria-label={T('Voice: {v}', { v: VOICE[lang] })}>{lang === 'off' ? <IconMute /> : <IconVoice />}<small>{lang === 'off' ? T('Off') : lang === 'hi' ? 'हिंदी' : 'English'}</small></button>
        </div>
        {note && <p className="nav-note" role="status">{note}</p>}
        {popup ? (
          <section className="nav-photo" aria-label={T('Photo of this stop')}>
            {typeof popup.media === 'string' ? <img src={popup.media} alt={T('Stop photo at {m}', { m: metresText(popup.stop.at) })} /> : <ClipPlayer blob={popup.media} label={T('Clip of this stop')} />}
            <button className="photo-close" onClick={() => setPopup(null)} aria-label={T('Close photo')}><IconClose /></button>
            <p><b>{popup.stop.note || popup.stop.sign || T('Look for this')}</b>{popup.stop.note && popup.stop.sign ? <span className="muted"> · {popup.stop.sign}</span> : null}</p>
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
            {warning.kind === 'closed' && detour === 'none' && others.map((o) => <button key={o.id} className="big" onClick={() => other(o.id)}>{T('Use the other trail from {gate}', { gate: o.gate })}</button>)}
          </section>
        ) : onDetour && !g?.arrived ? (
          <section className="nav-note" role="status"><b>{T('Detour on recorded paths: {m}', { m: metresText(detour.length) })}</b></section>
        ) : null}
        {notStarted && toGate > 40 && <button className="big" onClick={() => openMaps(trail.line[0].lat, trail.line[0].lng)}>{T('Ride to the gate with Google Maps')}</button>}
        {g?.arrived && <button className="big go" onClick={finish}>{T("I'm at the entrance")}</button>}
        {way?.streets && <p className="nav-credit">{T('Walking route')}: <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">FOSSGIS</a>, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">{T('Fix the map')}</a></p>}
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
      {asking && <Sheet title={T('Stop following?')} onClose={() => setAsking(false)}>
        <div className="row"><button className="big" onClick={() => setAsking(false)}>{T('Keep going')}</button><button className="big stop" onClick={back}>{T('Stop')}</button></div>
      </Sheet>}
    </main>
  );
}

/** A small box over the map, with the rest dimmed. Tapping outside closes it. */
function Sheet({ title, onClose, children }) {
  return (
    <div className="sheet-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={title}><h2>{title}</h2>{children}</section>
    </div>
  );
}

/** GPS accuracy in a few characters. */
function GpsChip({ live }) {
  const { fix, fresh, state, age } = live;
  return <span className={`gps-chip gps-${state}`} role="status"><i aria-hidden="true" />{fix?.mock ? T('Fake GPS is on') : fresh ? `GPS ±${Math.round(fix.acc)} m` : fix ? T('No GPS for {s} s', { s: age }) : T('Waiting for GPS…')}</span>;
}
