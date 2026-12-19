import { useEffect, useRef, useState } from 'react';
import { T } from './lib/i18n.js';
import { get, set } from './lib/db.js';
import { stepsState, askSteps } from './lib/walk.js';

/** A small box over the screen, with the rest dimmed. Tapping outside closes it. */
export function Sheet({ title, onClose, children }) {
  return (
    <div className="sheet-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={title}><h2>{title}</h2>{children}</section>
    </div>
  );
}

/**
 * Asks once, on this phone, for the step counter, and says why before Android asks. `when`: steps are useful from now on.
 * Returns { open, answer(yes), sheet }. onSteps(true) when steps are counted.
 */
export function useStepsAsk(source, when, onSteps) {
  const [open, setOpen] = useState(false), asked = useRef(false);
  useEffect(() => {
    if (!when || asked.current) return;
    asked.current = true;
    (async () => { if (!(await get('stepsAsked', false)) && (await stepsState(source)) === 'prompt') setOpen(true); })().catch(() => {});
  }, [when, source]);
  async function answer(yes) { setOpen(false); await set('stepsAsked', true); if (yes && await askSteps()) onSteps?.(true); }
  return { open, answer, sheet: open && (
    <Sheet title={T('Count your steps?')} onClose={() => answer(false)}>
      <p>{T('Steps tell the app whether you are walking or standing still, so it gives fewer false warnings. Android calls this "physical activity". The app also works without it.')}</p>
      <button className="big go" onClick={() => answer(true)}>{T('Allow step counting')}</button><button className="big" onClick={() => answer(false)}>{T('Not now')}</button>
    </Sheet>
  ) };
}
