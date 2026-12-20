import { useEffect, useState } from 'react';
import { tap } from '../lib/device.js';
import { T } from '../lib/i18n.js';
import { BLOOD, indianMobile, ready, buildEmergencyPayload } from '../lib/crashGuard.js';
import { phone, getSafety, saveSafety, getLog, clearLog } from '../lib/safety.js';
import { dateText } from '../lib/format.js';
import { useBack } from '../lib/useBack.js';
import { getLang } from '../lib/i18n.js';
import { label } from '../CrashGuard.jsx';

const PAGE = 5;
const OUTCOME = () => ({ riding: T('Bump ignored: kept riding'), walked: T('Bump ignored: walked'), 'picked up': T('Bump ignored: phone picked up'), moving: T('Bump ignored: still moving'), safe: T('Countdown: "I\'m safe"'), sent: T('An SMS and a call were prepared') });

/** Setup of the Impact check-in: details, how the SMS and call are prepared, and past incidents. Everything stays on this phone. */
export default function Safety({ back }) {
  useBack(back);
  const [s, setS] = useState(null), [p, setP] = useState(null), [tab, setTab] = useState('details'), [msg, setMsg] = useState(''), [log, setLog] = useState([]), [page, setPage] = useState(0);
  useEffect(() => { getSafety().then((x) => { setS(x); setP(x.profile); }); getLog().then(setLog); }, []);
  if (!s) return <main className="screen"><p className="muted">{T('Loading…')}</p></main>;
  const edit = (k) => (e) => { setMsg(''); setP({ ...p, [k]: e.target.value }); }, bad = (k) => !!p[k] && !indianMobile(p[k]);
  const keep = async (on, text) => { const next = await saveSafety({ on, profile: p }); setS(next); setP(next.profile); setMsg(text); };
  const toggle = () => { if (!s.on && !ready(p)) { setMsg(T('Fill in your name and both phone numbers first.')); return; } keep(!s.on, s.on ? T('Impact check-in is off.') : T('Impact check-in is on. It runs only in Ride mode, while this app is on the screen.')); };
  async function testSms() {
    const to = indianMobile(p.mine); if (!to) { setMsg(T('Type your own mobile number first.')); return; }
    await keep(s.on, '');
    const r = await phone.openSms([to], buildEmergencyPayload({ profile: p, lang: getLang(), test: true }).text);
    setMsg(r.ok ? T('Your SMS app has the test message. Press send there.') : T('The SMS app did not open.'));
  }
  const shown = log.slice(page * PAGE, page * PAGE + PAGE), O = OUTCOME();
  return (
    <main className="screen fixed-screen">
      <header className="bar"><button className="link" onClick={back}>← {T('Back')}</button><h1>{T('Impact check-in')}</h1></header>
      <p className="muted small">{label()}</p>
      <div className="tabs" role="tablist">{[['details', T('Details')], ['sms', T('SMS and call')], ['log', T('History')]].map(([k, text]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setMsg(''); }}>{text}</button>)}</div>
      {tab === 'details' && <>
        <button className="menu-row" role="switch" aria-checked={s.on} onClick={toggle}><span><b>{T('Check on me after a crash')}</b><small>{s.on ? T('On') : T('Off')}</small></span><i className="switch" aria-hidden="true" /></button>
        <div className="two">
          <label className="field">{T('Your name')}<input value={p.name} maxLength={30} autoComplete="off" onChange={edit('name')} /></label>
          <label className="field">{T('Blood group')}<select value={p.blood} onChange={edit('blood')}><option value="">{T('Optional')}</option>{BLOOD.map((b) => <option key={b}>{b}</option>)}</select></label>
        </div>
        {[['family', T('Family phone')], ['store', T('Store phone')]].map(([k, text]) => <label key={k} className="field">{text}<input type="tel" inputMode="tel" value={p[k]} maxLength={16} autoComplete="off" onChange={edit(k)} />{bad(k) && <span className="err">{T('Type a 10-digit Indian mobile number.')}</span>}</label>)}
        <p className="muted small" role="status">{msg || T('Saved on this phone only. It is never uploaded or shared with a trail.')}</p>
        <button className="big go push" disabled={bad('family') || bad('store')} onClick={() => { tap(); keep(s.on, T('Saved.')); }}>{T('Save')}</button>
      </>}
      {tab === 'sms' && <>
        <p>{T('If you do not answer the countdown, the app prepares an SMS and a call for you. Your SMS app opens with your place, for family and store. When you come back, the dialer opens with the family number.')}</p>
        <p><b>{T('You, or someone near you, must press send and call. The app cannot do that by itself.')}</b></p>
        <label className="field">{T('Your own number, for a test')}<input type="tel" inputMode="tel" value={p.mine || ''} maxLength={16} autoComplete="off" onChange={edit('mine')} />{bad('mine') && <span className="err">{T('Type a 10-digit Indian mobile number.')}</span>}</label>
        <button className="big" onClick={testSms}>{T('Prepare a test SMS')}</button>
        {msg && <p className="small" role="status">{msg}</p>}
      </>}
      {tab === 'log' && <>
        {!log.length && <p className="muted">{T('Nothing yet. Bumps and countdowns are listed here, on this phone only.')}</p>}
        <ul className="log">{shown.map((x) => <li key={x.id}><b>{O[x.outcome] || x.outcome}{x.test ? ` (${T('test')})` : ''}</b>{dateText(x.t)}, {new Date(x.t).toTimeString().slice(0, 5)} · {x.lat == null ? T('Location not known') : `${x.lat.toFixed(5)}, ${x.lng.toFixed(5)}`}</li>)}</ul>
        {log.length > 0 && <div className="two push">
          <button className="big" disabled={!log[(page + 1) * PAGE]} onClick={() => setPage(page + 1)}>{T('Older')}</button>
          <button className="big" disabled={!page} onClick={() => setPage(page - 1)}>{T('Newer')}</button>
          <button className="big" onClick={() => { if (window.confirm(T('Clear this list?'))) clearLog().then(() => { setLog([]); setPage(0); }); }}>{T('Clear')}</button>
        </div>}
      </>}
    </main>
  );
}
