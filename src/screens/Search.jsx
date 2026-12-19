import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { listTrails } from '../lib/trails.js';
import { defaultSource, locationState, startWalk } from '../lib/walk.js';
import { PlaceSearch, SEARCH, addRecent, away, dropRecent, getRecent, marks, searchTrails, setRecent, trailTo } from '../lib/search.js';
import { isChecked, metresText } from '../lib/format.js';
import { useBack } from '../lib/useBack.js';
import { T, Tmade, getLang } from '../lib/i18n.js';
import { Sheet } from '../Sheet.jsx';
import { IconBack, IconClock, IconClose, IconPin, IconRoute, IconTarget } from '../brand/Icons.jsx';

const SPOT_WAIT = 20000;
let spot = null;   // the last position, kept only while the app is open

/** Search for a saved trail or any place. Saved trails work without internet. start: a place whose card is open again after a ride. */
export default function Search({ back, go, start }) {
  const [q, setQ] = useState(''), [trails, setTrails] = useState([]), [recent, setList] = useState([]);
  const [found, setFound] = useState({ state: 'idle', list: [] }), [me, setMe] = useState(spot), [gps, setGps] = useState(spot ? 'on' : 'off');
  const [place, setPlace] = useState(start || null), input = useRef(null), stop = useRef(null), live = useRef(null), places = useRef(null);
  places.current ||= new PlaceSearch({ on: setFound });

  // Runs straight after the tap on Home, so Android opens the keyboard.
  useLayoutEffect(() => { if (!start) input.current?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let here = true;
    listTrails().then((x) => here && setTrails(x)).catch(() => {}); getRecent().then((x) => here && setList(x)).catch(() => {});
    if (!spot) locationState(defaultSource).then((s) => { if (here && s === 'granted') locate(); });
    const again = () => places.current.again(); window.addEventListener('online', again);
    return () => { here = false; window.removeEventListener('online', again); places.current.stop(); quiet(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Near first: their position, or else the newest trail saved here.
  const near = me || trails.find((t) => !t.demo)?.line[0] || null, nearKey = near && `${near.lat.toFixed(2)},${near.lng.toFixed(2)}`;
  useEffect(() => { places.current.type(q, { near, lang: getLang() }); }, [q, nearKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /** One position is enough, then GPS goes off again. Android asks for the permission here if it must. */
  function locate() {
    if (live.current) return; setGps('finding');
    const done = (state) => { clearTimeout(timer); setGps(state); quiet(); }, timer = setTimeout(() => done('none'), SPOT_WAIT);
    live.current = startWalk(defaultSource, { fix: (f) => { spot = { lat: f.lat, lng: f.lng }; setMe(spot); done('on'); }, error: (e) => done(e.code === 'denied' ? 'denied' : 'none') })
      .then((off) => { if (live.current) stop.current = off; else off(); }, (e) => { live.current = null; done(['denied', 'approximate', 'off'].includes(e.code) ? e.code : 'none'); });
    stop.current = null;
  }
  function quiet() { stop.current?.(); stop.current = null; live.current = null; }
  /** The next screen starts its own GPS, so this one must be fully off first. */
  async function leave(next) { const l = live.current; live.current = null; if (l) await Promise.race([l, new Promise((ok) => { setTimeout(ok, 1500); })]); quiet(); next(); }

  const keep = (list) => { setList(list); setRecent(list).catch(() => {}); };
  function openTrail(t) { keep(addRecent(recent, { kind: 'trail', id: t.id, name: t.tower, address: t.place })); leave(() => go('trail', t.id)); }
  function openPlace(p) { input.current?.blur(); keep(addRecent(recent, { kind: 'place', id: p.id, name: p.name, address: p.address, lat: p.lat, lng: p.lng })); setPlace(p); }
  function openRecent(r) { if (r.kind === 'place') { openPlace(r); return; } const t = trails.find((x) => x.id === r.id); if (t) openTrail(t); else keep(dropRecent(recent, r)); }
  useBack(() => (place ? setPlace(null) : leave(back)));

  const mine = searchTrails(trails, q, me), typed = !!q.trim(), long = [...q.trim()].length >= SEARCH.letters, { state, list } = found;
  function enter(e) { e.preventDefault(); if (mine[0]) openTrail(mine[0].trail); else if (state === 'ok' && list[0]) openPlace(list[0]); else if (long) places.current.again(); }
  const walk = place && trailTo(place, trails), far = place && away(me, place);
  const gpsText = { off: T('Shows places near you first'), finding: T('Finding you…'), on: T('On: places near you come first'), denied: T('Location is not allowed. Search still works without it.'), approximate: T('Only approximate location was allowed. Search still works.'), none: T('No GPS position yet. Tap to try again.') };
  const shownRecent = recent.filter((r) => r.kind === 'place' || trails.some((t) => t.id === r.id));

  return (
    <main className="screen search">
      <form className="search-head" role="search" onSubmit={enter}>
        <button type="button" className="icon-btn" onClick={() => leave(back)} aria-label={T('Back')}><IconBack /></button>
        <label className="search-box">
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck="false" maxLength={80} placeholder={T('Search a place or trail')} aria-label={T('Search a place or trail')} />
          {q && <button type="button" onClick={() => { setQ(''); input.current?.focus(); }} aria-label={T('Clear the search')}><IconClose /></button>}
        </label>
      </form>

      {!typed && <button className="find-row" onClick={locate}><IconTarget /><span className="find-text"><b>{T('Use my location')}</b><small aria-live="polite">{gpsText[gps]}</small></span></button>}
      {!typed && (shownRecent.length > 0 ? (
        <section className="find-group" aria-label={T('Recent')}>
          <div className="find-head"><h2>{T('Recent')}</h2><button className="link" onClick={() => keep([])}>{T('Clear all')}</button></div>
          {shownRecent.map((r) => (
            <div key={r.kind + r.id} className="find-pair">
              <button className="find-row" onClick={() => openRecent(r)}><IconClock /><span className="find-text"><b>{r.name}</b><small>{r.address}</small></span></button>
              <button className="find-x" onClick={() => keep(dropRecent(recent, r))} aria-label={T('Remove {name} from recent', { name: r.name })}><IconClose /></button>
            </div>
          ))}
        </section>
      ) : <p className="muted find-hint">{T('Type the name of a society, shop or landmark, or one of your trails.')}</p>)}

      {typed && state === 'offline' && <p className="find-banner" role="status">{T('No internet, showing saved trails')}</p>}
      {mine.length > 0 && <section className="find-group" aria-label={T('Your trails')}>
        <h2>{T('Your trails')}</h2>
        {mine.map(({ trail: t, far: m }) => {
          const ok = isChecked(t), badge = t.demo ? T('DEMO') : ok ? T('Checked') : T('New'), society = t.demo ? Tmade(t.place) : t.place;
          return <button key={t.id} className="find-row" onClick={() => openTrail(t)} aria-label={[T('Trail'), t.tower, society, t.gate, badge, m != null && T('{m} away', { m: metresText(m) })].filter(Boolean).join(', ')}>
            <IconRoute /><span className="find-text"><b className="find-name"><Marked text={t.tower} q={q} /></b><small><Marked text={society} q={q} /> · <Marked text={t.gate} q={q} />{m != null && ` · ${metresText(m)}`}</small></span>
            <span className={`tag ${ok ? 'tag-ok' : ''}`}>{badge}</span></button>;
        })}
      </section>}

      {typed && !long && mine.length === 0 && <p className="muted find-hint">{T('Type 3 letters or more.')}</p>}
      {long && state !== 'offline' && state !== 'idle' && <section className="find-group" aria-label={T('Places')} aria-busy={state === 'loading'}>
        {!(state === 'empty' && mine.length === 0) && <h2>{T('Places')}</h2>}
        {state === 'loading' && <><span className="sr-only" role="status">{T('Searching…')}</span>{[0, 1, 2].map((i) => <div key={i} className="find-row find-wait" aria-hidden="true"><i /><span className="find-text"><i /><i /></span></div>)}</>}
        {state === 'ok' && list.map((p) => { const m = away(me, p); return (
          <button key={p.id} className="find-row" onClick={() => openPlace(p)} aria-label={[T('Place'), p.name, p.address, m != null && T('{m} away', { m: metresText(m) })].filter(Boolean).join(', ')}>
            <IconPin /><span className="find-text"><b className="find-name"><Marked text={p.name} q={q} /></b><small><Marked text={p.address} q={q} /></small></span>{m != null && <span className="find-far">{metresText(m)}</span>}</button>
        ); })}
        {state === 'empty' && (mine.length ? <p className="muted find-hint">{T('No other places found.')}</p>
          : <div className="find-none" role="status"><b>{T("No results for '{q}'", { q: q.trim() })}</b><p className="muted">{T('Check the spelling, or try the street or area name.')}</p></div>)}
        {state === 'error' && <div className="find-none" role="alert"><b>{T('The place search did not answer')}</b><p className="muted">{T('Your saved trails still work.')}</p><button className="big" onClick={() => places.current.again()}>{T('Try again')}</button></div>}
      </section>}
      {typed && state === 'offline' && mine.length === 0 && <div className="find-none"><b>{T("No saved trail matches '{q}'", { q: q.trim() })}</b><p className="muted">{T('Places need internet. The search runs again when you are back online.')}</p></div>}

      {place && <Sheet title={place.name} onClose={() => setPlace(null)}>
        {(place.address || far != null) && <p className="muted">{[place.address, far != null && T('{m} away', { m: metresText(far) })].filter(Boolean).join(' · ')}</p>}
        {walk ? <>
          <p>{T('A saved trail ends here: {name}', { name: `${walk.gate} → ${walk.tower}` })}</p>
          <button className="big gold" onClick={() => leave(() => go('follow', walk.id, { ride: true }))}>{T('Ride to the gate, then walk')}</button>
          <button className="big" onClick={() => openTrail(walk)}>{T('See the trail')}</button>
        </> : <>
          <p><b>{T('No walking trail here yet')}</b><br />{T('Record the first trail when you arrive.')}</p>
          <button className="big gold" onClick={() => leave(() => go('rideto', null, { place }))}>{T('Ride to this place')}</button>
          {far != null && far <= SEARCH.trailNear && <button className="big" onClick={() => leave(() => go('record'))}>{T('Record the first trail')}</button>}
        </>}
        <button className="link" onClick={() => setPlace(null)}>{T('Close')}</button>
      </Sheet>}
    </main>
  );
}

const Marked = ({ text, q }) => marks(text, q).map((x, i) => (x.hit ? <mark key={i}>{x.t}</mark> : <span key={i}>{x.t}</span>));
