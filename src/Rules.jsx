import { useState } from 'react';
import { tap } from './lib/device.js';
import { T, getLang } from './lib/i18n.js';
import { parseNoticeText, joinRules, cleanRules, hasRules, nightRule, RULE_KEYS } from './lib/rules.js';
import { gateParts, hourText } from './lib/voice.js';
import { clock } from './lib/format.js';
import { Snap } from './Camera.jsx';
import { IconClose, IconMoon, IconTick, IconClock } from './brand/Icons.jsx';

/** A rule in the app's language, for a chip. */
export function ruleText(key, v) {
  if (key === 'bikeGate') {
    const { kind, n } = gateParts(v);
    return { main: T('Bikes: main gate'), outside: T('Park outside'), basement: n ? T('Park in basement B{n}', { n }) : T('Park in the basement'), service: T('Gate {n} (service)', { n }), gate: T('Bikes: gate {n}', { n }) }[kind];
  }
  if (key === 'liftRule') return { 'Service Lift Only': T('Service lift only'), 'Stairs Only': T('Stairs only'), 'Any Lift': T('Any lift') }[v];
  if (key === 'entryCheck') return v === 'MyGate' ? T('MyGate entry') : T('Sign the register');
  return T('No entry after {time}', { time: hourText(v, getLang()) });
}
const found = (rules) => RULE_KEYS.filter((k) => rules?.[k] != null);

/** The rules in a small row. With onRemove, one tap takes a rule away. night: the night card already shows the hour. */
export function RuleChips({ rules, onRemove, night }) {
  if (!hasRules(rules)) return null;
  return (
    <ul className="rule-row" aria-label={T('Society rules')}>
      {found(rules).filter((k) => !(night && k === 'curfewHour')).map((k) => <li key={k}>{onRemove
        ? <button className="rule rule-btn" onClick={() => onRemove(k)} aria-label={T('Remove: {rule}', { rule: ruleText(k, rules[k]) })}>{ruleText(k, rules[k])}<IconClose /></button>
        : <span className="rule">{ruleText(k, rules[k])}</span>}</li>)}
    </ul>
  );
}

/** Shown from the curfew hour until 5 am. */
export function NightCard({ rules }) {
  return (
    <section className="night-card" role="status"><IconMoon />
      <div><b>{T('Night rule active')}</b><span>{T('No tower entry after {time}. Drop at the gate security desk.', { time: hourText(rules.curfewHour, getLang()) })}</span></div>
    </section>
  );
}

// The sample walk has its own time of day, so the night rule can be shown at any hour. It starts at night, so the rule is seen.
let sampleNight = true;
/** Is the night rule on for this trail? { night, setNight }: setNight exists only for the sample walk. */
export function useNight(trail) {
  const [, redraw] = useState(0);
  if (!trail?.demo) return { night: nightRule(trail?.rules) };
  return { night: nightRule(trail.rules, sampleNight ? 23 : 13), setNight: (on) => { sampleNight = on; redraw((n) => n + 1); } };
}
export function DayNight({ night, setNight }) {
  return (
    <div className="day-night" role="group" aria-label={T('Time of day in the sample')}>
      {[[false, T('Day')], [true, T('Night')]].map(([on, text]) => <button key={text} aria-pressed={night === on} onClick={() => setNight(on)}>{text}</button>)}
    </div>
  );
}

/** The gate-to-tower time. */
export const TimeBadge = ({ secs }) => <span className="gps-chip time-chip" role="timer" aria-label={T('Time from gate to tower: {time}', { time: clock(secs) })}><IconClock />{clock(secs)}</span>;

/** Photo of a notice board, then its rules as chips: all on, one tap takes a wrong one out. The photo is not kept. */
export function NoticeScan({ old, onSave, onCancel }) {
  const [read, setRead] = useState(null), [off, setOff] = useState([]);
  if (!read) return <Snap title={T('Scan a notice board')} wait={T('Reading the notice…')} sharp onPhoto={({ text }) => { setOff([]); setRead(parseNoticeText(text)); }} onCancel={onCancel} />;
  const keys = found(read), keep = keys.filter((k) => !off.includes(k));
  const save = () => onSave(joinRules(old, { ...Object.fromEntries(keep.map((k) => [k, read[k]])), rawNote: read.rawNote }));
  return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={onCancel}>← {T('Back')}</button><h1>{T('Rules on the notice')}</h1></header>
      <section className="actions">
        {keys.length ? <>
          <p className="muted">{T('Check these against the board. Tap a rule to take it out.')}</p>
          <div className="rule-pick">{keys.map((k) => { const on = !off.includes(k); return <button key={k} className={`rule rule-btn ${on ? 'rule-on' : ''}`} aria-pressed={on} onClick={() => setOff(on ? [...off, k] : off.filter((x) => x !== k))}>{on ? <IconTick /> : <IconClose />}{ruleText(k, read[k])}</button>; })}</div>
          {read.rawNote && <p className="rule-note"><span className="muted small">{T('Read from the board')}</span>{read.rawNote}</p>}
          <button className="big go" disabled={!keep.length} onClick={() => { tap(); save(); }}>{T('Save these rules')}</button>
        </> : <p className="warn-box">{T('No rules found in this picture. Go closer, hold the phone straight and try again.')}</p>}
        <button className="big" onClick={() => { tap(); setRead(null); }}>{T('Scan again')}</button>
        <p className="muted small">{T('The camera can misread. The photo is not kept, only the rules.')}</p>
      </section>
    </main>
  );
}
/** The rules of a trail with a scan button, for Record and the trail details. */
export function RuleEditor({ rules, onChange, onScan }) {
  return (
    <section className="rule-edit">
      <RuleChips rules={rules} onRemove={(k) => onChange(cleanRules({ ...rules, [k]: null }))} />
      <button className="big" onClick={() => { tap(); onScan(); }}>{T('Scan a notice board')}</button>
    </section>
  );
}
