import { useEffect, useState } from 'react';
import { T } from './lib/i18n.js';
import { HouseMark, Wordmark } from './brand/Logo.jsx';

const FULL = 4300, CALM = 900;

/** Plays on every start: the house appears, the rider walks up and knocks, then TRAILMARK and the tagline fade in. Tap to skip. */
export default function Splash({ onDone }) {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const a = setTimeout(() => setLeaving(true), (calm ? CALM : FULL) - 350);
    const b = setTimeout(onDone, calm ? CALM : FULL);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  const skip = () => { setLeaving(true); setTimeout(onDone, 250); };
  return (
    <div className={`splash ${calm ? 'calm' : ''} ${leaving ? 'leaving' : ''}`} onClick={skip} role="presentation">
      <HouseMark className="splash-mark" />
      <Wordmark tagline className="splash-word" />
      <span className="sr-only" role="status">{T('TRAILMARK is starting')}</span>
    </div>
  );
}
