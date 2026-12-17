import { useEffect, useMemo, useRef, useState } from 'react';
import { Track, Guide, metres, bearing } from '../lib/geo.js';
import { getTrail } from '../lib/trails.js';
import { defaultSource } from '../lib/walk.js';
import { useLive } from '../lib/useLive.js';
import { useBack } from '../lib/useBack.js';
import { metresText } from '../lib/format.js';
import { turnTo, sideWords } from '../lib/radar.js';
import Permission from '../Permission.jsx';
import Radar from '../Radar.jsx';
import { Accuracy } from './Record.jsx';

/** Follow a trail on the radar from the gate to the tower. */
export default function Follow({ id, back, arrived }) {
  useBack(back);
  const [trail, setTrail] = useState(undefined);
  const [source, setSource] = useState(null);
  const [g, setG] = useState(null);             // latest Guide result
  const [me, setMe] = useState(null);            // smoothed position
  const [course, setCourse] = useState(null);    // direction of movement, when there is no compass
  const track = useRef(new Track()), guide = useRef(null), prev = useRef(null);

  useEffect(() => { getTrail(id).then((t) => { setTrail(t); if (t) { guide.current = new Guide(t.line); setSource(t.demo ? 'demo' : defaultSource); } }); }, [id]);
  const live = useLive(source, (f) => {
    const n = track.current.add(f); if (!n || !guide.current) return;
    setMe(n); setG(guide.current.update(n));
    if (prev.current && metres(prev.current, n) > 3) { setCourse(bearing(prev.current, n)); prev.current = n; } else if (!prev.current) prev.current = n;
  });
  useEffect(() => { if (live.perm === 'on' && source === 'demo') live.go(); }, [live.perm, source]); // eslint-disable-line react-hooks/exhaustive-deps
  const line = useMemo(() => guide.current?.line, [trail]); // eslint-disable-line react-hooks/exhaustive-deps

  if (trail === undefined) return <main className="screen"><p className="muted">Loading…</p></main>;
  if (!trail) return <main className="screen"><button className="link" onClick={back}>← Back</button><p>This trail is no longer on the phone.</p></main>;

  const heading = source !== 'demo' && live.heading != null ? live.heading : course;
  const toGate = me ? metres(me, trail.line[0]) : null, notStarted = !g || g.at < 5;
  let say = 'Waiting for GPS…', detail = '';
  if (g?.arrived) { say = `You have arrived at ${trail.tower}`; detail = 'Look for the entrance and the lift.'; }
  else if (g?.lost) { say = 'You have left the path'; detail = `The path is ${sideWords(turnTo(me, g.back, heading ?? 0))}, ${metresText(metres(me, g.back))} away.`; }
  else if (notStarted && toGate > 40) { say = `Go to ${trail.gate} first`; detail = `It is ${metresText(toGate)} away, ${sideWords(turnTo(me, trail.line[0], heading ?? 0))}.`; }
  else if (g?.turn && g.turn.in < 60) { say = g.turn.in < 8 ? `Turn ${g.turn.side} now` : `In ${metresText(g.turn.in)}, turn ${g.turn.side}`; detail = `${metresText(g.left)} to ${trail.tower}`; }
  else if (g) { say = `Go straight to ${trail.tower}`; detail = `${metresText(g.left)} left`; }

  return (
    <main className="screen follow">
      <header className="bar"><button className="link" onClick={back}>← Back</button><h1>{trail.tower}</h1>{source === 'demo' && <span className="badge">DEMO</span>}</header>
      {live.perm !== 'on' && live.perm !== 'idle' && <Permission perm={live.perm} source={source} onAllow={live.listen} onDemo={() => setSource('demo')} why="Following a trail needs your precise location while the app is open." />}
      {live.perm === 'on' && <>
        <section className={`say ${g?.lost ? 'say-lost' : g?.arrived ? 'say-done' : ''}`} aria-live="assertive">
          <div className="say-big">{say}</div>
          {detail && <div className="say-small">{detail}</div>}
        </section>
        {line && <Radar line={line} at={g?.at ?? 0} me={me} heading={heading} stops={trail.stops} lost={g?.lost} back={g?.back} />}
        {heading == null && <p className="muted small">No compass yet: the radar turns once you start walking.</p>}
        {g?.arrived ? <button className="big go" onClick={() => arrived(trail.id)}>I'm at the entrance</button> : <Accuracy live={live} />}
      </>}
      {source !== 'demo' && !trail.demo && <button className="link" onClick={() => setSource('demo')}>Use demo GPS</button>}
    </main>
  );
}
