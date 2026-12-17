import { useEffect, useState } from 'react';
import { getTrail, deleteTrail, getMedia } from '../lib/trails.js';
import { trailLength, metresText, dateText, isChecked } from '../lib/format.js';
import { useBack } from '../lib/useBack.js';
import { openMaps } from '../lib/walk.js';

export default function TrailDetails({ id, go, back }) {
  useBack(back);
  const [t, setT] = useState(undefined);
  const [photo, setPhoto] = useState(null);
  useEffect(() => { getTrail(id).then((x) => { setT(x); getMedia(x?.stops?.[0]?.photo).then(setPhoto); }); }, [id]);
  if (t === undefined) return <main className="screen"><p className="muted">Loading…</p></main>;
  if (!t) return <main className="screen"><button className="link" onClick={back}>← Back</button><p>This trail is no longer on the phone.</p></main>;
  async function remove() {
    if (!window.confirm(`Delete the trail to ${t.tower}? Its photos and clips are deleted too.`)) return;
    await deleteTrail(t.id); back();
  }
  return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={back}>← Back</button><h1>{t.place}</h1>{t.demo && <span className="badge">DEMO</span>}</header>
      {photo && <img className="hero" src={photo} alt={`First stop on the way to ${t.tower}`} />}
      <dl className="facts">
        <dt>From</dt><dd>{t.gate}</dd>
        <dt>To</dt><dd>{t.tower}</dd>
        <dt>Path</dt><dd>{metresText(trailLength(t))}, {(t.stops || []).length} stop photo{(t.stops || []).length === 1 ? '' : 's'}{(t.inside || []).length ? `, ${(t.inside || []).length} inside` : ''}</dd>
        <dt>State</dt><dd>{t.demo ? 'Demo trail, made up for showing the app' : isChecked(t) ? 'Checked by a second person' : 'New: not yet checked by a second person'}</dd>
        <dt>Made</dt><dd>{dateText(t.createdAt)}{t.makerName ? ` by ${t.makerName}` : ''}</dd>
      </dl>
      <button className="big go" onClick={() => go('follow', t.id)}>Follow this trail</button>
      {!t.demo && <button className="big" onClick={() => openMaps(t.line[0].lat, t.line[0].lng)}>Ride to {t.gate} with Google Maps</button>}
      <button className="link danger" onClick={remove}>Delete this trail</button>
    </main>
  );
}
