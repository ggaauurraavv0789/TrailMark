import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { T, getLang } from './lib/i18n.js';
import { CrashGuard, ready } from './lib/crashGuard.js';
import { phone, getSafety, saveSafety, addLog, messageFor, alertPeople } from './lib/safety.js';
import { speak, shake } from './lib/device.js';
import { IconShield, IconPhone, IconTick } from './brand/Icons.jsx';

export const label = () => T('Impact check-in (prototype). Helps riders, does not replace 112.');
const BUSY = ['VERIFYING', 'COUNTDOWN', 'ESCALATED'], ALARM = ['COUNTDOWN', 'ESCALATED'];

/**
 * The shield on the Ride map. Off: nothing but this button. On: listens to the motion sensor while `active` (Ride mode), and no longer.
 * A check that has already started is finished even when the ride ends, so a crash beside the gate is not lost.
 * ref.fix(f) takes the ride's GPS readings. onAlarm(true) while the countdown or the help card is up.
 */
export function RideGuard({ ref, active, trail, steps, onAlarm, onNote }) {
  const [set, setSet] = useState(null), [stage, setStage] = useState('IDLE'), [, redraw] = useState(0);
  const guard = useRef(null), now = useRef({}); now.current = { steps, onNote, onAlarm };
  useEffect(() => { let here = true; getSafety().then((s) => here && setSet(s)).catch(() => {}); return () => { here = false; }; }, []);
  const run = !!set?.on && (active || BUSY.includes(stage));
  useImperativeHandle(ref, () => ({ fix: (f) => guard.current?.fix(Date.now(), f) }), []);

  useEffect(() => {
    if (!run) return undefined;
    let felt = false;
    const g = guard.current = new CrashGuard({ on: (state, i) => {
      setStage(state);
      if (i?.outcome) addLog(i).catch(() => {});
      if (state === 'ARMED' && i && !['safe', 'sent'].includes(i.outcome)) now.current.onNote(T('Bump ignored'));
    } });
    const feel = (e) => { const a = e.accelerationIncludingGravity, r = e.rotationRate; if (a?.x == null) return; felt = true; g.motion(Date.now(), a.x / 9.81, a.y / 9.81, a.z / 9.81, r?.alpha == null ? null : Math.hypot(r.alpha, r.beta, r.gamma)); };
    window.addEventListener('devicemotion', feel);
    const timer = setInterval(() => { g.tick(Date.now(), now.current.steps()); if (ALARM.includes(g.state)) redraw((n) => n + 1); }, 250);
    const none = setTimeout(() => { if (!felt) now.current.onNote(T('This phone gives no motion readings, so Impact check-in cannot work.')); }, 4000);
    g.arm();
    return () => { window.removeEventListener('devicemotion', feel); clearInterval(timer); clearTimeout(none); guard.current = null; g.on = () => {}; g.disarm(); setStage('IDLE'); };
  }, [run]);
  const alarm = ALARM.includes(stage);
  useEffect(() => { now.current.onAlarm(alarm); }, [alarm]);
  useEffect(() => () => now.current.onAlarm(false), []);

  async function toggle() {
    if (!ready(set.profile)) { onNote(T('Set up Impact check-in in the side menu first.')); return; }
    const next = await saveSafety({ ...set, on: !set.on }); setSet(next); onNote(`${next.on ? T('On.') : T('Off.')} ${label()}`);
  }
  const g = guard.current;
  return <>
    {active && set && <button className="fab fab-guard" role="switch" aria-checked={set.on} aria-label={label()} onClick={toggle}><IconShield /><small>{set.on ? T('On') : T('Off')}</small></button>}
    {alarm && g && <Alarm stage={stage} secs={g.secondsLeft(Date.now())} incident={g.incident} trail={trail} profile={set.profile} onSafe={() => g.safe(Date.now())} onHelp={() => g.escalate()} />}
  </>;
}

/** The countdown, and after it the help card. dry: a test, nothing is sent. test: marks the message as a test. */
export function Alarm({ stage, secs, incident, trail, profile, dry = false, test = false, onSafe, onHelp }) {
  const [out, setOut] = useState(null), [sms, setSms] = useState(null), told = useRef(null), said = useRef(null), hi = getLang() === 'hi', lang = hi ? 'hi' : 'en';
  useEffect(() => { phone.loud(true); return () => { phone.loud(false); }; }, []);
  useEffect(() => {
    if (stage !== 'COUNTDOWN') return;
    shake();
    const line = secs === 10 ? (hi ? '10 सेकंड में मदद बुलाई जाएगी।' : 'Calling for help in 10 seconds.') : secs === 5 ? (hi ? 'पाँच सेकंड।' : 'Five seconds.') : said.current ? null : (hi ? 'क्या आप ठीक हैं? ठीक हैं तो हरा बटन दबाएँ।' : 'Are you OK? Press the green button if you are safe.');
    if (line && said.current !== line) { said.current = line; speak(line, lang); }
  }, [stage, secs]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (stage !== 'ESCALATED' || told.current === incident.id) return undefined;
    told.current = incident.id; let stop = null, gone = false;                                  // one incident tells people once
    speak(dry ? (hi ? 'यह टेस्ट है। कुछ नहीं भेजा गया।' : 'This is a test. Nothing was sent.') : (hi ? 'मदद बुलाई जा रही है।' : 'Calling for help.'), lang);
    (async () => {
      const message = await messageFor({ pos: incident.pos, profile, trail, lang, test }); setSms(message);
      const r = await alertPeople({ profile, text: message.text, dry, onChange: (s) => !gone && setOut(s) });
      if (gone) r.stop(); else stop = r.stop;
    })().catch((e) => console.warn('safety', e));
    return () => { gone = true; stop?.(); };
  }, [stage]); // eslint-disable-line react-hooks/exhaustive-deps

  const note = dry ? T('TEST: nothing is sent or called') : test ? T('LIVE TEST: sends to your numbers') : null;
  if (stage === 'COUNTDOWN') return (
    <section className="alarm" role="alertdialog" aria-modal="true" aria-label={T('Are you OK?')}>
      {note && <p className="alarm-test">{note}</p>}
      <h1>{T('Possible crash. Are you OK?')}</h1>
      <p>{T('If you do nothing, your family and store are told.')}</p>
      <div className="alarm-time" role="timer">{secs}</div>
      <button className="big safe" onClick={onSafe}>{T("I'm safe")}</button>
      <button className="big help" onClick={onHelp}>{T('Need help now')}</button>
      <p className="alarm-label">{label()}</p>
    </section>
  );
  return <HelpCard {...{ out, sms, incident, profile, dry, note, onClose: onSafe }} />;
}

const local = (n = '') => n.replace(/^\+91(\d{5})(\d{5})$/, '$1 $2');
const WHY = { airplane: () => T('Airplane mode is on.'), permission: () => T('Permission was not given.'), nosim: () => T('No SIM card.'), browser: () => T('A browser cannot do this.') };
function HelpCard({ out, sms, incident, profile, dry, note, onClose }) {
  const pos = incident.pos, age = pos ? Math.round((incident.asked ??= Date.now()) / 1000 - pos.seen / 1000) : 0, who = { family: T('family'), store: T('store') };
  const STATE = { sending: T('sending…'), sent: T('sent'), retrying: T('failed, trying again in 30 s'), failed: T('failed'), hand: T('not sent'), test: T('would be sent'), calling: T('calling…'), placed: T('call started') };
  const smsLine = (p) => `${T('SMS to {who} {number}', { who: who[p.who], number: local(p.number) })}: ${STATE[p.state]}`, callLine = (p) => `${T('Call to {who} {number}', { who: who[p.who], number: local(p.number) })}: ${p.state === 'test' ? T('would be called') : p.state === 'hand' ? T('not called') : p.state === 'failed' ? T('could not be placed') : STATE[p.state]}`;
  const tone = (s) => (['sent', 'placed', 'test'].includes(s) ? 'good' : ['failed', 'hand', 'retrying'].includes(s) ? 'bad' : ''), failed = out?.sms.some((p) => ['failed', 'retrying', 'hand'].includes(p.state)), numbers = [profile.family, profile.store].filter(Boolean);
  return (
    <section className="alarm" role="alertdialog" aria-modal="true" aria-label={T('Help card')}>
      {note && <p className="alarm-test">{note}</p>}
      <h1>{T('Possible crash. This person may need help.')}</h1>
      <p className="card-who"><span>{profile.name}</span>{profile.blood && <span className="card-blood">{T('Blood {group}', { group: profile.blood })}</span>}</p>
      {pos ? <p className="card-place">{pos.lat.toFixed(5)}, {pos.lng.toFixed(5)} (±{Math.round(pos.acc)} m){age > 15 ? ` · ${T('{n} s old', { n: age })}` : ''}</p> : <p className="card-place">{T('Location not known')}</p>}
      <ul className="card-did" role="status">
        {!out && <li>{T('Getting ready…')}</li>}
        {out?.sms.map((p) => <li key={p.who} className={tone(p.state)}>{smsLine(p)}</li>)}
        {out?.call.map((p) => <li key={`c${p.who}`} className={tone(p.state)}>{callLine(p)}</li>)}
        {out?.smsBlocked && <li>{WHY[out.smsBlocked]()} {T('Use the buttons below to send and call.')}</li>}
        {!out?.smsBlocked && out?.callBlocked && <li>{WHY[out.callBlocked]()} {T('Use the buttons below to call.')}</li>}
        {dry && sms && <li className="card-sms">{sms.text}</li>}
      </ul>
      <button className="big sos" disabled={dry} onClick={() => phone.dial('112')}><IconPhone />{T('Call 112')}</button>
      <div className="row">{[['family', profile.family], ['store', profile.store]].map(([k, n]) => n && <button key={k} className="big" disabled={dry} onClick={() => phone.dial(n)}><span>{k === 'family' ? T('Call family') : T('Call store')}</span><small>{local(n)}</small></button>)}
        {failed && sms && <button className="big" onClick={() => phone.openSms(numbers, sms.text)}><span>{T('Open SMS app')}</span><small>{T('message ready')}</small></button>}</div>
      <button className="big" onClick={onClose}><IconTick />{dry || note ? T('End the test') : T("I'm safe now, close")}</button>
      <p className="alarm-label">{label()}</p>
    </section>
  );
}
