import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CreditButton from './Credits.jsx';
import { mapStyle } from './lib/mapstyle.js';
import { startMap } from './lib/mapwatch.js';
import { useTheme } from './lib/theme.js';
import { useBack } from './lib/useBack.js';
import { T } from './lib/i18n.js';

const INDIA = { lat: 22.6, lng: 79.5 };

/** Pick a place by hand: drag the pin, or tap the map. near: where to open it. The streets need internet. */
export default function PickMap({ near, onPick, onClose }) {
  const box = useRef(null), at = useRef(near || INDIA), theme = useTheme(), [state, setState] = useState('waiting'), [attempt, setAttempt] = useState(0);
  const [moved, setMoved] = useState(!!near);          // without a position, the pin must be moved first
  useBack(onClose);
  useEffect(() => {
    setState('waiting');
    const again = () => setAttempt((n) => n + 1); window.addEventListener('online', again);
    const stop = startMap(async () => {
      const { Map, Marker } = await import('./lib/maplib.js'), c = [at.current.lng, at.current.lat];
      const m = new Map({ container: box.current, style: mapStyle(theme), center: c, zoom: near ? 16 : 4, attributionControl: false });
      const pin = new Marker({ draggable: true, color: '#F5B800', scale: 1.4 }).setLngLat(c).addTo(m), keep = () => { const p = pin.getLngLat(); at.current = { lat: p.lat, lng: p.lng }; setMoved(true); };
      pin.on('dragend', keep); m.on('click', (e) => { pin.setLngLat(e.lngLat); keep(); });
      return m;
    }, { onReady: () => setState('ready'), onFail: () => setState('failed'), online: () => navigator.onLine !== false });
    return () => { window.removeEventListener('online', again); stop(); };
  }, [theme, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <section className="pick" role="dialog" aria-modal="true" aria-label={T('Pick on the map')}>
      <div ref={box} className="pick-map" />
      <p className="nav-note pick-note" role="status">{state === 'waiting' ? T('Loading the map…') : state === 'failed' ? T('The map needs internet. Check the connection and try again.') : T('Drag the pin, or tap the map, to the right place.')}</p>
      <div className="pick-end">
        {state === 'failed' && <button className="big" onClick={() => setAttempt((n) => n + 1)}>{T('Try again')}</button>}
        {state !== 'failed' && <button className="big gold" disabled={state !== 'ready' || !moved} onClick={() => onPick({ ...at.current })}>{T('Use this place')}</button>}
        <button className="big" onClick={onClose}>{T('Cancel')}</button>
      </div>
      <CreditButton />
    </section>, document.body);
}
