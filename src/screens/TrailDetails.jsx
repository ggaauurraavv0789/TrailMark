import { useEffect, useState } from 'react';
import { getTrail, deleteTrail, getMedia, saveTrail, saveMedia, me } from '../lib/trails.js';
import { summary } from '../lib/feedback.js';
import { Snap } from '../Camera.jsx';
import { ClipRecorder } from '../Clip.jsx';
import { uid, del } from '../lib/db.js';
import { trailLength, metresText, dateText, isChecked } from '../lib/format.js';
import { useBack } from '../lib/useBack.js';
import { openMaps } from '../lib/walk.js';
import { exportTrail, fileName } from '../lib/share.js';
import { serverReady, user, uploadTrail, clipCheck, reportsOnline, pullReports } from '../lib/server.js';
import { isActive, label, status } from '../lib/reports.js';
import { shareBundle } from '../lib/device.js';

export default function TrailDetails({ id, go, back }) {
  useBack(back);
  const [t, setT] = useState(undefined);
  const [photo, setPhoto] = useState(null);
  const [msg, setMsg] = useState('');
  const [who, setWho] = useState(null);
  const [camera, setCamera] = useState(null);     // 'clip' or 'lift'
  useEffect(() => { me().then(setWho); }, []);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => { if (serverReady) user().then((u) => setSignedIn(!!u)).catch(() => {}); }, []);
  useEffect(() => { getTrail(id).then((x) => { setT(x); getMedia(x?.stops?.[0]?.photo).then(setPhoto); if (x) reportsOnline(x).then((on) => on && pullReports(x).then(setT)).catch(() => {}); }); }, [id]);
  if (t === undefined) return <main className="screen"><p className="muted">Loading…</p></main>;
  if (!t) return <main className="screen"><button className="link" onClick={back}>← Back</button><p>This trail is no longer on the phone.</p></main>;
  /** The maker adds or replaces the tower clip, or adds a lift photo, after saving. */
  async function addInside(kind, data) {
    setCamera(null);
    const media = await saveMedia(data), old = kind === 'clip' ? (t.inside || []).find((x) => x.kind === 'clip') : null;
    const item = { id: uid(), kind, media, note: kind === 'clip' ? 'Entrance to the lift' : 'Lift' };
    const next = { ...t, inside: [...(t.inside || []).filter((x) => x !== old), item] };
    await saveTrail(next); if (old) await del('media:' + old.media).catch(() => {});
    setT(next); setMsg(kind === 'clip' ? 'Clip saved.' : 'Lift photo saved.');
  }
  async function upload() {
    setMsg('Uploading…');
    try { const r = await uploadTrail(t); const next = { ...t, onServer: true }; await saveTrail(next); setT(next); setMsg(r.assigned ? `Uploaded. The server picked a second person to check it.${r.points === false ? ` ${r.reason}` : ''}` : `Uploaded. ${r.reason || ''}`); }
    catch (e) { setMsg(`Upload did not work: ${e.message}`); }
  }
  async function askAi() {
    setMsg('Asking the AI about the clip…');
    try { const r = await clipCheck(t.id); setMsg(`AI advice: ${r.answer === 'yes' ? 'Yes, this looks like the entrance' : r.answer === 'no' ? 'No, this may not be the right entrance' : 'Not sure'}${r.reason ? `. ${r.reason}` : ''}. This is advice only. It does not decide anything.`); }
    catch (e) { setMsg(`The AI check did not work: ${e.message}`); }
  }
  async function share() {
    setMsg('Preparing the file…');
    try { await shareBundle(await exportTrail(t.id), fileName(t)); setMsg(''); }
    catch (e) { setMsg(e?.message?.includes('cancel') ? '' : `Sharing did not work: ${e.message}`); }
  }
  async function remove() {
    if (!window.confirm(`Delete the trail to ${t.tower}? Its photos and clips are deleted too.`)) return;
    await deleteTrail(t.id); back();
  }
  if (camera === 'clip') return <ClipRecorder title="5 seconds: entrance to the lift" onClip={(b) => addInside('clip', b)} onCancel={() => setCamera(null)} />;
  if (camera === 'lift') return <Snap title="Lift photo" onPhoto={({ photo }) => addInside('photo', photo)} onCancel={() => setCamera(null)} />;
  const fb = summary(t), mine = who && who === t.createdBy && !t.demo, hasClip = (t.inside || []).some((x) => x.kind === 'clip');
  return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={back}>← Back</button><h1>{t.place}</h1>{t.demo && <span className="badge">DEMO</span>}</header>
      {photo && <img className="hero" src={photo} alt={`First stop on the way to ${t.tower}`} />}
      <dl className="facts">
        <dt>From</dt><dd>{t.gate}</dd>
        <dt>To</dt><dd>{t.tower}</dd>
        <dt>Path</dt><dd>{metresText(trailLength(t))}, {(t.stops || []).length} stop photo{(t.stops || []).length === 1 ? '' : 's'}{(t.inside || []).length ? `, ${(t.inside || []).length} inside` : ''}</dd>
        <dt>State</dt><dd>{t.demo ? 'Demo trail, made up for showing the app' : isChecked(t) ? `Checked by ${t.checks.filter((c) => c.ok && c.by !== t.createdBy).length === 1 ? 'a second person' : `${t.checks.filter((c) => c.ok && c.by !== t.createdBy).length} other people`}` : 'New: not yet checked by a second person'}</dd>
        {(fb.easy + fb['wrong-gate'] + fb.closed > 0) && <><dt>Riders said</dt><dd>{[['easy', 'easy'], ['wrong-gate', 'wrong gate'], ['closed', 'path closed']].filter(([k]) => fb[k]).map(([k, w]) => `${fb[k]} ${w}`).join(', ')}</dd></>}
        <dt>Made</dt><dd>{dateText(t.createdAt)}{t.makerName ? ` by ${t.makerName}` : ''}</dd>
      </dl>
      {(t.reports || []).filter((r) => isActive(r)).map((r) => <p key={r.id} className={`warn-box ${r.kind === 'closed' ? 'warn-closed' : ''}`}><b>{r.kind === 'closed' ? 'Closed' : 'Hazard'} at {r.at} m: {label(r)}</b> <span className="muted small">{status(r) === 'confirmed' ? 'confirmed' : 'not yet confirmed'}{r.pretend ? ' (demo)' : ''}</span></p>)}
      <button className="big go" onClick={() => go('follow', t.id)}>Follow this trail</button>
      {!t.demo && <button className="big" onClick={() => openMaps(t.line[0].lat, t.line[0].lng)}>Ride to {t.gate} with Google Maps</button>}
      {mine && <button className="big" onClick={() => setCamera('clip')}>{hasClip ? 'Replace the tower clip' : 'Add the tower clip'}</button>}
      {mine && <button className="big" onClick={() => setCamera('lift')}>Add a lift photo</button>}
      {serverReady && signedIn && mine && !t.fromServer && !t.onServer && <button className="big" onClick={upload}>Upload and ask for a check</button>}
      {serverReady && signedIn && hasClip && (t.onServer || t.fromServer) && <button className="big" onClick={askAi}>Ask the AI about the clip (advice)</button>}
      <button className="big" onClick={() => go('view3d', t.id)}>3D view</button>
      <button className="big" onClick={share}>Share this trail</button>
      {msg && <p className="muted small" role="status">{msg}</p>}
      <p className="muted small">Sends a file with the path, photos and clip. Another rider opens it in TRAILMARK. Your raw GPS stays on this phone.</p>
      <button className="link danger" onClick={remove}>Delete this trail</button>
    </main>
  );
}
