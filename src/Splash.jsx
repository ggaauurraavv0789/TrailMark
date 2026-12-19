import { useEffect, useState } from 'react';
import { T } from './lib/i18n.js';
import { HouseMark, Wordmark } from './brand/Logo.jsx';

const FULL = 4300, SHORT = 1500, CALM = 900;

const openedBefore = () => { try { return localStorage.getItem('opened') === '1'; } catch { return false; } };

/** First launch: the house appears, the rider walks up and knocks, then TRAILMARK and the tagline fade in. Later launches show the finished logo for 1.5 s. Tap to skip. */
export default function Splash({ onDone }) {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [short] = useState(openedBefore);
  const time = calm ? CALM : short ? SHORT : FULL;
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    try { localStorage.setItem('opened', '1'); } catch { /* plays in full again */ }
    const a = setTimeout(() => setLeaving(true), time - 350);
    const b = setTimeout(onDone, time);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  const skip = () => { setLeaving(true); setTimeout(onDone, 250); };
  return (
    <div className={`splash ${calm ? 'calm' : short ? 'short' : ''} ${leaving ? 'leaving' : ''}`} onClick={skip} role="presentation">
      <HouseMark className="splash-mark" />
      <Wordmark tagline className="splash-word" />
      <span className="sr-only" role="status">{T('TRAILMARK is starting')}</span>
    </div>
  );
}
