import { useEffect, useState } from 'react';
import { getTrail, getMedia, saveTrail, me } from '../lib/trails.js';
import { FEEDBACK, addFeedback } from '../lib/feedback.js';
import { CHOICES, makeReport } from '../lib/reports.js';
import { reportsOnline, sendReport } from '../lib/server.js';
import { Line } from '../lib/geo.js';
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
export default function Inside({ id, back, done, pretend = false, fixes = [] }) {
  useBack(back);
  const [t, setT] = useState(undefined);
  const [media, setMedia] = useState({});
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);
  const [who, setWho] = useState(null);
  const [said, setSaid] = useState(null);         // feedback given: 'easy', 'wrong-gate', 'closed'
  const [closedWhy, setClosedWhy] = useState(null);
  const [sendNote, setSendNote] = useState('');
  useEffect(() => { me().then(setWho); }, []);
  useEffect(() => { getTrail(id).then(async (x) => { setT(x); const m = {}; for (const i of x?.inside || []) m[i.id] = await getMedia(i.media); setMedia(m); }); }, [id]);
  if (t === undefined) return <main className="screen"><p className="muted">Loading…</p></main>;
  async function give(value) {
    setSaid(value);
    const next = addFeedback(t, { by: who, value, pretend }); await saveTrail(next); setT(next);
  }
  // A closed report is placed at a real point on the recorded path: a stop, the gate or the tower.
  const L = t?.line?.length > 1 ? new Line(t.line) : null;
  const places = L ? [{ at: 0, label: 'At the gate' }, ...(t.stops || []).filter((x) => x.at > 0).map((x) => ({ at: x.at, label: `Near the stop at ${x.at} m${x.note ? ` (${x.note})` : ''}` })), { at: Math.round(L.len), label: 'At the tower' }] : [];
  async function reportAt(p) {
    let r = makeReport({ kind: 'closed', what: closedWhy, at: p.at, pos: L.at(p.at), by: who, pretend });
    if (!pretend && await reportsOnline(t).catch(() => false)) {
      try { await sendReport(t.id, r, fixes); r = { ...r, server: true }; setSendNote(''); }
      catch (e) { setSendNote(` Not sent to the server (${e.message}), so it is saved on this phone only.`); }
    }
    const next = { ...t, reports: [...(t.reports || []), r] }; await saveTrail(next); setT(next); setClosedWhy('done');
  }
  if (!t) return <main className="screen"><button className="link" onClick={back}>← Back</button><p>This trail is no longer on the phone.</p></main>;
  if (checking) return <Check expected={t.tower} routeSigns={(t.stops || []).map((s) => s.sign).filter(Boolean)} onResult={(r) => { setResult(r); setChecking(false); }} onCancel={() => setChecking(false)} />;
  const inside = t.inside || [];
  return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={back}>← Back</button><h1>At {t.tower}</h1>{t.demo && <span className="badge">DEMO</span>}</header>
      <CheckNote t={t} who={who} />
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
      <section className="feedback">
        {!said && <>
          <h2>How was it?</h2>
          <div className="row">{FEEDBACK.map(([k, text]) => <button key={k} className="big" onClick={() => give(k)}>{text}</button>)}</div>
        </>}
        {said === 'closed' && !closedWhy && <>
          <b>What was closed?</b>
          <div className="chips">{CHOICES.closed.map(([k, text]) => <button key={k} className="chip" onClick={() => setClosedWhy(k)}>{text}</button>)}</div>
        </>}
        {said === 'closed' && closedWhy && closedWhy !== 'done' && <>
          <b>Where on the path?</b>
          <div className="chips">{places.map((p) => <button key={p.at} className="chip" onClick={() => reportAt(p)}>{p.label}</button>)}</div>
        </>}
        {said && (said !== 'closed' || closedWhy === 'done') && <p className="ok" role="status">Thanks. {said === 'closed' ? 'The report needs a second rider nearby to confirm it.' : ''}{pretend ? ' (Demo GPS: not counted.)' : ''}{said === 'closed' ? sendNote : ''}</p>}
      </section>
      <button className="big go" onClick={() => done(t.id)}>Done</button>
    </main>
  );
}

/** What this walk meant for the second-person check. */
function CheckNote({ t, who }) {
  if (!who || t.demo) return null;
  if (t.createdBy === who) return <p className="sign-result">You made this trail, so your own walk cannot check it. Share it with another rider.</p>;
  if (t.serverCheck) return t.serverCheck.error
    ? <p className="sign-result sign-unsure">Your walk could not be sent to the server: {t.serverCheck.error}. Try again with internet.</p>
    : <p className={`sign-result ${t.serverCheck.ok ? 'sign-right' : 'sign-unsure'}`}>{t.serverCheck.ok ? 'The server checked your walk: passed. Points are released.' : 'The server checked your walk: it did not match the trail.'}</p>;
  const c = (t.checks || []).find((x) => x.by === who);
  if (!c) return null;
  return c.ok
    ? <p className="sign-result sign-right">Your walk checked this trail. Share it back to the person who made it, so their copy shows Checked too.</p>
    : <div className="sign-result sign-unsure"><b>Your walk did not check this trail</b><ul className="checks">{c.checks.filter((x) => x.state === 'fail').map((x) => <li key={x.id} className="fail">✗ {x.text}</li>)}</ul></div>;
}
