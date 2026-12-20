import { useEffect, useState } from 'react';
import { T, Tmade } from '../lib/i18n.js';
import { getTrail, getMedia, saveTrail, me, account } from '../lib/trails.js';
import { isOwn } from '../lib/checks.js';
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
  const [acct, setAcct] = useState(null);
  useEffect(() => { me().then(setWho); account().then(setAcct); }, []);
  useEffect(() => { getTrail(id).then(async (x) => { setT(x); const m = {}; for (const i of x?.inside || []) m[i.id] = await getMedia(i.media); setMedia(m); }); }, [id]);
  if (t === undefined) return <main className="screen"><p className="muted">{T('Loading…')}</p></main>;
  async function give(value) {
    setSaid(value);
    const next = addFeedback(t, { by: who, value, pretend }); await saveTrail(next); setT(next);
  }
  // A closed report is placed at a real point on the recorded path: a stop, the gate or the tower.
  const L = t?.line?.length > 1 ? new Line(t.line) : null;
  const places = L ? [{ at: 0, label: T('At the gate') }, ...(t.stops || []).filter((x) => x.at > 0).map((x) => ({ at: x.at, label: `${T('Near the stop at {m} m', { m: x.at })}${x.note ? ` (${x.note})` : ''}` })), { at: Math.round(L.len), label: T('At the tower') }] : [];
  async function reportAt(p) {
    let r = makeReport({ kind: 'closed', what: closedWhy, at: p.at, pos: L.at(p.at), by: who, pretend });
    if (!pretend && await reportsOnline(t).catch(() => false)) {
      try { await sendReport(t.id, r, fixes); r = { ...r, server: true }; setSendNote(''); }
      catch (e) { setSendNote(` ${T('Not sent to the server ({why}), so it is saved on this phone only.', { why: Tmade(e.message) })}`); }
    }
    const next = { ...t, reports: [...(t.reports || []), r] }; await saveTrail(next); setT(next); setClosedWhy('done');
  }
  if (!t) return <main className="screen"><button className="link" onClick={back}>← {T('Back')}</button><p>{T('This trail is no longer on the phone.')}</p></main>;
  if (checking) return <Check expected={t.tower} routeSigns={(t.stops || []).map((s) => s.sign).filter(Boolean)} onResult={(r) => { setResult(r); setChecking(false); }} onCancel={() => setChecking(false)} />;
  const inside = t.inside || [];
  return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={back}>← {T('Back')}</button><h1>{T('At {tower}', { tower: t.tower })}</h1>{t.demo && <span className="badge">{T('DEMO')}</span>}</header>
      <CheckNote t={t} who={who} acct={acct} />
      <p className="muted">{T('GPS is weak inside, so the map stops here. Use the clip and photos to find the lift.')}</p>
      {inside.length === 0 && <p>{T('No clip or lift photo was saved for this tower yet.')}</p>}
      {inside.map((x) => (
        <figure key={x.id}>
          {x.kind === 'clip' ? <ClipPlayer blob={media[x.id]} label={Tmade(x.note) || T('Entrance clip')} /> : media[x.id] && <img className="hero" src={media[x.id]} alt={Tmade(x.note) || T('Lift')} />}
          {x.note && <figcaption className="muted small">{Tmade(x.note)}</figcaption>}
        </figure>
      ))}
      {result && (
        <section className={`sign-result sign-${result.verdict}`} role="status">
          <b>{result.verdict === 'right' ? T('This is {tower}', { tower: t.tower }) : result.verdict === 'wrong' ? T('This sign says {seen}. This is not {tower}.', { seen: result.seen, tower: t.tower }) : T('Not sure')}</b>
          {result.verdict === 'unsure' && <p className="muted small">{T(REASON[result.reason] || 'The sign could not be matched.')}{result.seen ? ` ${T('Read: {seen}.', { seen: result.seen })}` : ''}</p>}
        </section>
      )}
      <button className="big" onClick={() => setChecking(true)}>{result ? T('Check the sign again') : T('Check the tower sign')}</button>
      <section className="feedback">
        {!said && <>
          <h2>{T('How was it?')}</h2>
          <div className="row">{FEEDBACK.map(([k, text]) => <button key={k} className="big" onClick={() => give(k)}>{T(text)}</button>)}</div>
        </>}
        {said === 'closed' && !closedWhy && <>
          <b>{T('What was closed?')}</b>
          <div className="chips">{CHOICES.closed.map(([k, text]) => <button key={k} className="chip" onClick={() => setClosedWhy(k)}>{T(text)}</button>)}</div>
        </>}
        {said === 'closed' && closedWhy && closedWhy !== 'done' && <>
          <b>{T('Where on the path?')}</b>
          <div className="chips">{places.map((p) => <button key={p.at} className="chip" onClick={() => reportAt(p)}>{p.label}</button>)}</div>
        </>}
        {said && (said !== 'closed' || closedWhy === 'done') && <p className="ok" role="status">{T('Thanks.')} {said === 'closed' ? T('The report needs a second rider nearby to confirm it.') : ''}{pretend ? ` (${T('Demo GPS: not counted.')})` : ''}{said === 'closed' ? sendNote : ''}</p>}
      </section>
      <button className="big go" onClick={() => done(t.id)}>{T('Done')}</button>
    </main>
  );
}

/** What this walk meant for the second-person check. */
function CheckNote({ t, who, acct }) {
  if (!who || t.demo) return null;
  if (isOwn(t, who, acct)) return <p className="sign-result"><b>{T("Your own walk, doesn't count as a check")}</b><br />{T('Share the trail with another rider, so they can check it.')}</p>;
  if (t.serverCheck?.pending) return <p className="sign-result sign-right">{T('Checked on this phone, will confirm when online')}</p>;
  if (t.serverCheck?.refused) return <p className="sign-result sign-unsure">{T('The server did not count this walk: {why}.', { why: Tmade(t.serverCheck.refused) })}</p>;
  if (t.serverCheck?.ok && t.serverCheck.points === false) return <p className="sign-result sign-right">{T('The server checked your walk: passed. This path is a near-copy of another one, so it earns no points.')}</p>;
  if (t.serverCheck) return t.serverCheck.error
    ? <p className="sign-result sign-unsure">{T('Your walk could not be sent to the server: {why}. Try again with internet.', { why: Tmade(t.serverCheck.error) })}</p>
    : <p className={`sign-result ${t.serverCheck.ok ? 'sign-right' : 'sign-unsure'}`}>{t.serverCheck.ok ? T('The server checked your walk: passed. Points are released.') : T('The server checked your walk: it did not match the trail.')}</p>;
  const c = (t.checks || []).find((x) => x.by === who);
  if (!c) return null;
  return c.ok
    ? <p className="sign-result sign-right">{T('Your walk checked this trail. Share it back to the person who made it, so their copy shows Checked too.')}</p>
    : <div className="sign-result sign-unsure"><b>{T('Your walk did not check this trail')}</b><ul className="checks">{c.checks.filter((x) => x.state === 'fail').map((x) => <li key={x.id} className="fail">✗ {Tmade(x.text)}</li>)}</ul></div>;
}
