import { useEffect, useRef, useState } from 'react';
import { startWalk, locationState } from './walk.js';
import { accState } from './gpstest.js';
import { StepLog } from './motion.js';

/**
 * Live GPS for a screen: permission, latest reading, steps and heading.
 * `onFix` is called with every reading. opts go to startWalk(). Listening stops when the screen closes.
 */
export function useLive(source, onFix, opts) {
  const [perm, setPerm] = useState('checking');
  const [fix, setFix] = useState(null);
  const [heading, setHeading] = useState(null);
  const [info, setInfo] = useState(null);
  const [now, setNow] = useState(Date.now());
  const stopRef = useRef(null), steps = useRef(null), log = useRef(new StepLog()), cb = useRef(onFix); cb.current = onFix;

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  async function listen() {
    stopRef.current?.(); stopRef.current = null; setPerm('starting'); steps.current = null; log.current = new StepLog();
    try {
      stopRef.current = await startWalk(source, {
        fix: (f) => { setFix({ ...f, seen: Date.now() }); cb.current?.(f); },
        steps: (n) => { steps.current = n; log.current.count(n); },
        step: () => log.current.step(),
        heading: setHeading,
        info: setInfo,
        error: (e) => { stopRef.current?.(); stopRef.current = null; setPerm(e.code || 'failed'); },
      }, opts);
      setPerm((p) => (p === 'starting' ? 'on' : p));
    } catch (e) { setPerm(e.code || 'failed'); }
  }

  useEffect(() => {
    let gone = false; setFix(null);
    if (!source) { setPerm('idle'); return undefined; }
    locationState(source).then((s) => { if (gone) return; if (s === 'granted') listen(); else setPerm(s === 'denied' ? 'denied' : 'ask'); });
    return () => { gone = true; stopRef.current?.(); stopRef.current = null; };
  }, [source]); // eslint-disable-line react-hooks/exhaustive-deps

  const age = fix ? Math.round((now - fix.seen) / 1000) : null, fresh = !!fix && age <= 5;
  return { perm, fix, fresh, age, state: fresh ? accState(fix.acc) : 'none', heading, info, steps, listen,
    /** Steps in the last few seconds, or null when this phone counts none. */
    recentSteps: () => log.current.recent(),
    /** Demo only: start moving along the demo route, or with 'ride' along the road to its gate. */
    go: (leg) => stopRef.current?.go?.(leg) };
}
