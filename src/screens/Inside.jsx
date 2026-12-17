import { useEffect, useState } from 'react';
import { getTrail, getMedia } from '../lib/trails.js';
import { useBack } from '../lib/useBack.js';
import { Check } from '../Camera.jsx';
import { ClipPlayer } from '../Clip.jsx';

const REASON = {
  notext: 'No sign could be read. Hold the phone closer, in better light.',
  nomatch: 'A sign was read, but it does not name this tower.',
  lookalike: 'The sign looks close but one letter or number may differ.',
  otherstep: 'This sign is from earlier on the path.',
  nosign: 'This trail has no tower name to compare with.',
  engine: 'The sign reader did not start.',
};

/** At the tower: GPS is weak inside, so show the clip and photos, and check the sign with the camera. */
export default function Inside({ id, back, done }) {
  useBack(back);
  const [t, setT] = useState(undefined);
  const [media, setMedia] = useState({});
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);
  useEffect(() => { getTrail(id).then(async (x) => { setT(x); const m = {}; for (const i of x?.inside || []) m[i.id] = await getMedia(i.media); setMedia(m); }); }, [id]);
  if (t === undefined) return <main className="screen"><p className="muted">Loading…</p></main>;
  if (!t) return <main className="screen"><button className="link" onClick={back}>← Back</button><p>This trail is no longer on the phone.</p></main>;
  if (checking) return <Check expected={t.tower} routeSigns={(t.stops || []).map((s) => s.sign).filter(Boolean)} onResult={(r) => { setResult(r); setChecking(false); }} onCancel={() => setChecking(false)} />;
  const inside = t.inside || [];
  return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={back}>← Back</button><h1>At {t.tower}</h1>{t.demo && <span className="badge">DEMO</span>}</header>
      <p className="muted">GPS is weak inside, so the radar stops here. Use the clip and photos to find the lift.</p>
      {inside.length === 0 && <p>No clip or lift photo was saved for this tower yet.</p>}
      {inside.map((x) => (
        <figure key={x.id}>
          {x.kind === 'clip' ? <ClipPlayer blob={media[x.id]} label={x.note || 'Entrance clip'} /> : media[x.id] && <img className="hero" src={media[x.id]} alt={x.note || 'Lift'} />}
          {x.note && <figcaption className="muted small">{x.note}</figcaption>}
        </figure>
      ))}
      {result && (
        <section className={`sign-result sign-${result.verdict}`} role="status">
          <b>{result.verdict === 'right' ? `This is ${t.tower}` : result.verdict === 'wrong' ? `This sign says ${result.seen}. This is not ${t.tower}.` : 'Not sure'}</b>
          {result.verdict === 'unsure' && <p className="muted small">{REASON[result.reason] || 'The sign could not be matched.'}{result.seen ? ` Read: ${result.seen}.` : ''}</p>}
        </section>
      )}
      <button className="big" onClick={() => setChecking(true)}>{result ? 'Check the sign again' : 'Check the tower sign'}</button>
      <button className="big go" onClick={() => done(t.id)}>Done</button>
    </main>
  );
}
