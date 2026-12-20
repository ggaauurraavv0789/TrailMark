import { useEffect, useState } from 'react';
import { T, Tn, Tmade } from '../lib/i18n.js';
import { getTrail, deleteTrail, getMedia, saveTrail, saveMedia, me, withMaker } from '../lib/trails.js';
import { counts } from '../lib/checks.js';
import { summary } from '../lib/feedback.js';
import { Snap } from '../Camera.jsx';
import { ClipRecorder } from '../Clip.jsx';
import { uid, del } from '../lib/db.js';
import { trailLength, metresText, dateText, isChecked, sourceText, clock } from '../lib/format.js';
import { useBack } from '../lib/useBack.js';
import { openMaps } from '../lib/walk.js';
import { exportTrail, fileName } from '../lib/share.js';
import { serverReady, user, uploadTrail, askChecker, trailStatus, clipCheck, reportsOnline, pullReports } from '../lib/server.js';
import { isActive, label, status } from '../lib/reports.js';
import { shareBundle } from '../lib/device.js';
import { hasRules } from '../lib/rules.js';
import { NoticeScan, RuleEditor, RuleChips, NightCard, DayNight, useNight } from '../Rules.jsx';

export default function TrailDetails({ id, go, back }) {
  useBack(back);
  const [t, setT] = useState(undefined);
  const [photo, setPhoto] = useState(null);
  const [msg, setMsg] = useState('');
  const [who, setWho] = useState(null);
  const [camera, setCamera] = useState(null);     // 'clip', 'lift' or 'notice'
  const { night, setNight } = useNight(t);
  useEffect(() => { me().then(setWho); }, []);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => { if (serverReady) user().then((u) => setSignedIn(!!u)).catch(() => {}); }, []);
  useEffect(() => { load().catch((e) => console.warn('trail not refreshed', e.message)); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  async function load() {
    let x = await getTrail(id); setT(x); if (!x) return;
    getMedia(x.stops?.[0]?.photo).then(setPhoto);
    const online = await reportsOnline(x), named = await withMaker(x);          // after the sign-in is known
    if (named !== x) { x = named; await saveTrail(x); setT(x); }
    if (!online) return;
    x = await pullReports(x); setT(x);
    const s = x.onServer && await trailStatus(x.id);
    if (s && (s.status !== x.serverStatus || s.gateOk !== !!x.gateOk)) { x = { ...x, serverStatus: s.status, gateOk: s.gateOk }; await saveTrail(x); setT(x); }
  }
  if (t === undefined) return <main className="screen"><p className="muted">{T('Loading…')}</p></main>;
  if (!t) return <main className="screen"><button className="link" onClick={back}>← {T('Back')}</button><p>{T('This trail is no longer on the phone.')}</p></main>;
  /** The maker adds or replaces the tower clip, or adds a lift photo, after saving. */
  async function addInside(kind, data) {
    setCamera(null);
    const media = await saveMedia(data), old = kind === 'clip' ? (t.inside || []).find((x) => x.kind === 'clip') : null;
    const item = { id: uid(), kind, media, note: kind === 'clip' ? 'Entrance to the lift' : 'Lift' };
    const next = { ...t, inside: [...(t.inside || []).filter((x) => x !== old), item] };
    await saveTrail(next); if (old) await del('media:' + old.media).catch(() => {});
    setT(next); setMsg(kind === 'clip' ? T('Clip saved.') : T('Lift photo saved.'));
  }
  async function saveRules(rules) { setCamera(null); const next = { ...t, rules }; await saveTrail(next); setT(next); }
  async function upload() {
    setMsg(T('Uploading…'));
    try { const r = await uploadTrail(t); const next = { ...t, onServer: true, serverStatus: r.assigned ? 'checking' : 'new' }; await saveTrail(next); setT(next); const left = r.rulesLeft ? ` ${T('The society rules were not uploaded. Share the trail as a file to send them.')}` : ''; setMsg((r.assigned ? `${T('Uploaded. The server picked a second person to check it.')}${r.points === false ? ` ${Tmade(r.reason)}` : ''}` : `${T('Uploaded.')} ${Tmade(r.reason || '')}`) + left); }
    catch (e) { setMsg(T('Upload did not work: {why}', { why: Tmade(e.message) })); }
  }
  /** Nobody was free, or the last check failed or ran out of time. */
  async function askAgain() {
    setMsg(T('Asking for a second person…'));
    try {
      const r = await askChecker(t.id), s = r.assigned ? 'checking' : r.reason === 'Already checked' ? 'checked' : 'new', next = { ...t, serverStatus: s };
      await saveTrail(next); setT(next);
      setMsg(r.assigned ? `${T('The server picked a second person to check it.')}${r.points === false ? ` ${Tmade(r.reason)}` : ''}` : Tmade(r.reason));
    } catch (e) { setMsg(T('Asking did not work: {why}', { why: Tmade(e.message) })); }
  }
  async function askAi() {
    setMsg(T('Asking the AI about the clip…'));
    try { const r = await clipCheck(t.id); setMsg(`${T('AI advice: {answer}.', { answer: r.answer === 'yes' ? T('Yes, this looks like the entrance') : r.answer === 'no' ? T('No, this may not be the right entrance') : T('Not sure') })} ${r.reason ? `${r.reason} ` : ''}${T('This is advice only. It does not decide anything.')}`); }
    catch (e) { setMsg(T('The AI check did not work: {why}', { why: Tmade(e.message) })); }
  }
  async function share() {
    setMsg(T('Preparing the file…'));
    try { await shareBundle(await exportTrail(t.id), fileName(t)); setMsg(''); }
    catch (e) { setMsg(e?.message?.includes('cancel') ? '' : T('Sharing did not work: {why}', { why: Tmade(e.message) })); }
  }
  async function remove() {
    if (!window.confirm(T('Delete the trail to {tower}? Its photos and clips are deleted too.', { tower: t.tower }))) return;
    await deleteTrail(t.id); back();
  }
  if (camera === 'clip') return <ClipRecorder title={T('5 seconds: entrance to the lift')} onClip={(b) => addInside('clip', b)} onCancel={() => setCamera(null)} />;
  if (camera === 'lift') return <Snap title={T('Lift photo')} onPhoto={({ photo }) => addInside('photo', photo)} onCancel={() => setCamera(null)} />;
  if (camera === 'notice') return <NoticeScan old={t.rules} onSave={saveRules} onCancel={() => setCamera(null)} />;
  const fb = summary(t), mine = who && who === t.createdBy && !t.demo, hasClip = (t.inside || []).some((x) => x.kind === 'clip');
  return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={back}>← {T('Back')}</button><h1>{t.demo ? Tmade(t.place) : t.place}</h1>{t.demo && <span className="badge">{T('DEMO')}</span>}</header>
      {photo && <img className="hero" src={photo} alt={T('First stop on the way to {tower}', { tower: t.tower })} />}
      <dl className="facts">
        <dt>{T('From')}</dt><dd>{t.gate}</dd>
        {t.gateOk === true && <><dt>{T('Gate')}</dt><dd>{T('Guard-verified gate')}</dd></>}
        <dt>{T('To')}</dt><dd>{t.tower}</dd>
        <dt>{T('Path')}</dt><dd>{metresText(trailLength(t))}, {Tn((t.stops || []).length, '{n} stop photo', '{n} stop photos')}{(t.inside || []).length ? `, ${T('{n} inside', { n: t.inside.length })}` : ''}</dd>
        <dt>{T('State')}</dt><dd>{t.demo ? T('Demo trail, made up for showing the app') : isChecked(t) ? Tn(Math.max(1, (t.checks || []).filter((c) => c.ok && counts(t, c)).length), 'Checked by a second person', 'Checked by {n} other people') : T('New: not yet checked by a second person')}{t.serverCheck?.pending && <><br /><span className="muted small">{T('Checked on this phone, will confirm when online')}</span></>}</dd>
        {(fb.easy + fb['wrong-gate'] + fb.closed > 0) && <><dt>{T('Riders said')}</dt><dd>{[['easy', 'Easy'], ['wrong-gate', 'Wrong gate'], ['closed', 'Path closed']].filter(([k]) => fb[k]).map(([k, w]) => `${T(w)} (${fb[k]})`).join(', ')}</dd></>}
        {t.lastDurationSec != null && <><dt>{T('Your last walk')}</dt><dd>{t.lastDurationDone ? T('{time} from gate to tower', { time: clock(t.lastDurationSec) }) : T('{time}, stopped before the tower', { time: clock(t.lastDurationSec) })}</dd></>}
        <dt>{T('Made')}</dt><dd>{dateText(t.createdAt)}{t.makerName ? `, ${t.makerName}` : ''}{sourceText(t) && <><br />{sourceText(t)}</>}</dd>
      </dl>
      {(hasRules(t.rules) || !t.demo) && <h2>{T('Society rules')}</h2>}
      {t.demo ? <RuleChips rules={t.rules} /> : <RuleEditor rules={t.rules} onChange={saveRules} onScan={() => setCamera('notice')} />}
      {setNight && hasRules(t.rules) && <DayNight night={night} setNight={setNight} />}
      {night && <NightCard rules={t.rules} />}
      {(t.reports || []).filter((r) => isActive(r)).map((r) => <p key={r.id} className={`warn-box ${r.kind === 'closed' ? 'warn-closed' : ''}`}><b>{T(r.kind === 'closed' ? 'Closed at {m} m: {what}' : 'Hazard at {m} m: {what}', { m: r.at, what: T(label(r)) })}</b> <span className="muted small">{status(r) === 'confirmed' ? T('confirmed') : T('not yet confirmed')}{r.pretend ? ` (${T('demo')})` : ''}</span></p>)}
      <button className="big go" onClick={() => go('follow', t.id)}>{T('Follow this trail')}</button>
      {!t.demo && <button className="big" onClick={() => openMaps(t.line[0].lat, t.line[0].lng)}>{T('Ride to {gate} with Google Maps', { gate: t.gate })}</button>}
      {mine && <button className="big" onClick={() => setCamera('clip')}>{hasClip ? T('Replace the tower clip') : T('Add the tower clip')}</button>}
      {mine && <button className="big" onClick={() => setCamera('lift')}>{T('Add a lift photo')}</button>}
      {serverReady && signedIn && mine && !t.fromServer && !t.onServer && <button className="big" onClick={upload}>{T('Upload and ask for a check')}</button>}
      {serverReady && signedIn && mine && t.onServer && !['checking', 'checked'].includes(t.serverStatus) && <><p className="muted small">{T('Uploaded, but nobody is checking it yet.')}</p><button className="big" onClick={askAgain}>{T('Ask again for a check')}</button></>}
      {mine && t.onServer && t.serverStatus === 'checking' && <p className="muted small">{T('Uploaded. Waiting for a second person to walk it.')}</p>}
      {serverReady && signedIn && hasClip && (t.onServer || t.fromServer) && <button className="big" onClick={askAi}>{T('Ask the AI about the clip (advice)')}</button>}
      <button className="big" onClick={() => go('view3d', t.id)}>{T('3D view')}</button>
      <button className="big" onClick={share}>{T('Share this trail')}</button>
      {msg && <p className="muted small" role="status">{msg}</p>}
      <p className="muted small">{T('Sends a file with the path, photos and clip. Another rider opens it in TRAILMARK. Your raw GPS stays on this phone.')}</p>
      <button className="link danger" onClick={remove}>{T('Delete this trail')}</button>
    </main>
  );
}
