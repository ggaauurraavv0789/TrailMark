import { useEffect, useRef, useState } from 'react';
import { T } from '../lib/i18n.js';
import { tap } from '../lib/device.js';
import { useBack } from '../lib/useBack.js';
import { IconRoute, IconSearch, IconShield, IconTick, IconVoice } from '../brand/Icons.jsx';

const DONE = 'trailmark_tour_done';
export const tourDone = () => { try { return localStorage.getItem(DONE) === '1'; } catch { return true; } };
const remember = () => { try { localStorage.setItem(DONE, '1'); } catch { /* shown again next time */ } };

const steps = () => [
  [IconSearch, T('Search any place or saved trail'), T('Type a society, shop or landmark. Trails saved on this phone are found without internet.')],
  [IconRoute, T('Road to tower in one app'), T('Ride to the right gate, then walk to the tower with photos on the way. The walk works offline.')],
  [IconVoice, T('Gate rules, spoken aloud'), T('Hear the lift and night rules before you park. Scan a notice board in one tap to add them.')],
  [IconTick, T('Recorded once, checked by another rider'), T('Follow a new trail someone else made. If the whole walk passes, the server marks it Checked and the points unlock. Sign in first. Your own trails never count.')],
  [IconShield, T('Optional ride safety'), T('Turn on the impact check-in from the menu. After a hard hit it asks if you are fine, then opens a help card with big buttons. It does not replace 112.')],
];

/** Five short cards about the app: once after the first start, and again from the menu. */
export default function QuickTour({ onClose, onSample }) {
  const [i, setI] = useState(0), title = useRef(null), all = steps(), [Icon, name, text] = all[i], last = i === all.length - 1;
  const close = (next) => { remember(); onClose(); next?.(); };
  useBack(() => (i ? setI(i - 1) : close()));
  useEffect(() => { title.current?.focus(); }, [i]);
  function keys(e) {
    if (e.key === 'Escape') close();
    if (e.key !== 'Tab') return;
    const b = [...e.currentTarget.querySelectorAll('button')], first = b[0], end = b.at(-1);
    if (e.shiftKey && [first, title.current].includes(document.activeElement)) { e.preventDefault(); end.focus(); } else if (!e.shiftKey && document.activeElement === end) { e.preventDefault(); first.focus(); }
  }
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label={T('Quick tour')} onKeyDown={keys}>
      <div className="tour-top"><span className="muted">{T('{n} of {all}', { n: i + 1, all: all.length })}</span><button className="link" onClick={() => { tap(); close(); }}>{T('Skip')}</button></div>
      <div className="tour-bar" aria-hidden="true">{all.map((x, n) => <i key={n} className={n <= i ? 'on' : ''} />)}</div>
      <section key={i} className="tour-card" aria-live="polite">
        <span className="tour-pic"><Icon /></span>
        <h1 ref={title} tabIndex={-1}>{name}</h1>
        <p>{text}</p>
      </section>
      {last ? <><button className="big" onClick={() => close(onSample)}>{T('Try the sample walk')}</button><button className="big go" onClick={() => close()}>{T('Start')}</button></>
        : <button className="big go" onClick={() => setI(i + 1)}>{T('Next')}</button>}
    </div>
  );
}
