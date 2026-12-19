import { useEffect, useState } from 'react';
import { T, Tmade, getLang } from '../lib/i18n.js';
import { serverReady, user, onUser, signIn, signOut, profile, saveProfile, points, myChecks, downloadTrail } from '../lib/server.js';
import { privacyProblem } from '../lib/privacy.js';
import { useBack } from '../lib/useBack.js';

/** Sign-in, willingness to check others' trails, points, and checks the server gave you. */
export default function Account({ back, go }) {
  useBack(back);
  const [u, setU] = useState(undefined);
  const [p, setP] = useState(null);
  const [pts, setPts] = useState(null);
  const [checks, setChecks] = useState([]);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (!serverReady) return undefined; user().then(setU).catch(() => setU(null)); let off = () => {}; onUser(setU).then((f) => { off = f; }); return () => off(); }, []);
  useEffect(() => { if (!u) return; profile().then(setP).catch((e) => setMsg(Tmade(e.message))); points().then(setPts).catch(() => {}); myChecks().then(setChecks).catch(() => {}); }, [u]);

  const head = <header className="bar"><button className="link" onClick={back}>← {T('Back')}</button><h1>{T('Account')}</h1></header>;
  if (!serverReady) return <main className="screen">{head}<p>{T('The TRAILMARK server is not set up yet. Everything else works, and trails can be shared as files.')}</p></main>;
  if (u === undefined) return <main className="screen">{head}<p className="muted">{T('Loading…')}</p></main>;
  if (!u) return (
    <main className="screen">{head}
      <p>{T("Sign in to share trails with every rider, be picked to check other people's trails, and earn points. Following a trail never needs sign-in.")}</p>
      <button className="big go" onClick={() => signIn().catch((e) => setMsg(Tmade(e.message)))}>{T('Sign in with Google')}</button>
      {msg && <p className="err">{msg}</p>}
    </main>
  );
  async function update(changes) { try { setP(await saveProfile(changes)); } catch (e) { setMsg(Tmade(e.message)); } }
  async function getTrail(a) { setMsg(T('Downloading…')); try { await downloadTrail(a.trail, a.id); go('trail', a.trail.id); } catch (e) { setMsg(Tmade(e.message)); } }
  const homeProblem = privacyProblem(p?.home_place || '');
  return (
    <main className="screen">{head}
      <p className="muted small">{T('Signed in as {email}', { email: u.email })}</p>
      {pts && <section className="facts"><dt>{T('Points')}</dt><dd><b>{pts.released}</b>{pts.locked ? ` (${T('+{n} waiting for a second person', { n: pts.locked })})` : ''}</dd></section>}
      <p className="muted small">{T('Points have no cash value yet.')}</p>
      {p && <section className="actions">
        <label className="check-row"><input type="checkbox" checked={p.can_check} onChange={(e) => update({ can_check: e.target.checked })} /> {T("I can check other riders' trails")}</label>
        <label className="field">{T('My usual society (helps the server pick nearby checkers)')}
          <input defaultValue={p.home_place || ''} maxLength={60} onBlur={(e) => !privacyProblem(e.target.value) && update({ home_place: e.target.value.trim() || null })} />
          {homeProblem && <span className="err">{Tmade(homeProblem)}</span>}
        </label>
      </section>}
      <h2>{T('Checks for you')}</h2>
      {checks.length === 0 ? <p className="muted">{T('None right now.')}</p> : checks.map((a) => (
        <div key={a.id} className="trail-card">
          <b>{a.trail.place}: {a.trail.gate} → {a.trail.tower}</b>
          <span className="muted small">{T('Walk it from the gate to the tower before {time}.', { time: new Date(a.expires_at).toLocaleString(getLang() === 'hi' ? 'hi-IN' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}</span>
          <button className="big go" onClick={() => getTrail(a)}>{T('Get this trail')}</button>
        </div>
      ))}
      {msg && <p className="muted small" role="status">{msg}</p>}
      <button className="link" onClick={() => signOut().then(() => setU(null))}>{T('Sign out')}</button>
    </main>
  );
}
