import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Radar from './Radar.jsx';
import Rider, { BEAM } from './Rider.jsx';
import { bearing } from './lib/geo.js';
import { mapStyle, routeLayers, splitRoute, stopPoints, wayBack } from './lib/mapstyle.js';
import { T } from './lib/i18n.js';
import { useTheme } from './lib/theme.js';
import { startMap, MAP_RETRY } from './lib/mapwatch.js';

const ZOOM = 18, RIDE_ZOOM = 16.5, PITCH = 50;
const zoomOf = (p) => (p.riding ? RIDE_ZOOM : ZOOM);
const PIN = '<svg viewBox="0 0 40 52" width="40" height="52" aria-hidden="true"><path d="M20 50 C20 50 37 31 37 19 A17 17 0 0 0 3 19 C3 31 20 50 20 50 Z" fill="#F5B800" stroke="#8A6200" stroke-width="2.5"/><path d="M13 27 V13 H27 V27 Z M17 17 V19 M23 17 V19 M17 22 V24 M23 22 V24" fill="#14432E" stroke="#F5B800" stroke-width="2"/></svg>';
const marker = (html, name) => { const d = document.createElement('div'); d.className = name; d.innerHTML = html; return d; };

/**
 * Full-screen street map that turns with the rider, like a navigation app. Same props as Radar, which is shown
 * until the map is ready and whenever it cannot load, so following never depends on the internet.
 * riding: zooms out, for road speed. pose: which person the marker shows (Rider.jsx).
 * onFree(true) when the rider drags the map; recentreRef.current() brings it back.
 */
export default function FollowMap(props) {
  const { line, at, me, heading, stops, lost, way, riding, pose, recentreRef, onFree } = props;
  const box = useRef(null), map = useRef(null), beam = useRef(null), person = useRef(null), pin = useRef(null), seen = useRef(null), frame = useRef(0), held = useRef(false), following = useRef(true), latest = useRef(props);
  latest.current = props;
  const [mode, setMode] = useState('waiting');   // waiting, map or canvas
  const [spot, setSpot] = useState(null);        // the marker's element on the map: Rider is drawn into it
  const setFree = (on) => latest.current.onFree?.(on);   // the rider moved the map themselves
  const [attempt, setAttempt] = useState(0);
  const here = !!me, theme = useTheme();

  useEffect(() => {
    if (!here || !line) return undefined;
    setMode('waiting');
    let retry = 0;
    const again = () => setAttempt((n) => n + 1);
    const stop = startMap(async () => {
      const { Map, Marker, AttributionControl } = await import('./lib/maplib.js');
      const p = latest.current, m = new Map({ container: box.current, style: mapStyle(theme), center: [p.me.lng, p.me.lat], zoom: zoomOf(p), pitch: PITCH, bearing: facing(p), maxPitch: 60, attributionControl: false, fadeDuration: 100 });
      m.setPadding(padding(box.current));
      m.on('resize', () => m.setPadding(padding(box.current)));
      m.addControl(new AttributionControl({ compact: false }), 'bottom-left');
      m.on('load', () => {
        const empty = { type: 'FeatureCollection', features: [] };
        for (const id of ['walked', 'left', 'back', 'stops']) m.addSource(id, { type: 'geojson', data: empty });
        routeLayers(theme).forEach((l) => m.addLayer(l, m.getLayer('road-name') ? 'road-name' : undefined));
      });
      // The beam lies on the ground and turns. The round marker stands over it and stays upright.
      beam.current = new Marker({ element: marker(BEAM, 'map-beam'), rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat([p.me.lng, p.me.lat]).addTo(m);
      person.current = new Marker({ element: marker('', 'map-me') }).setLngLat([p.me.lng, p.me.lat]).addTo(m);
      const end = p.line.at(p.line.len);
      pin.current = new Marker({ element: marker(PIN, 'map-pin'), anchor: 'bottom' }).setLngLat([end.lng, end.lat]).addTo(m);
      // A finger on the map stops the camera from fighting it; moving the map frees it until Recentre.
      const c = m.getCanvasContainer();
      const hold = () => { held.current = true; }, letGo = () => { held.current = false; glide(); };
      c.addEventListener('pointerdown', hold); c.addEventListener('pointerup', letGo); c.addEventListener('pointercancel', letGo);
      for (const e of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart']) m.on(e, (x) => { if (x.originalEvent) { following.current = false; setFree(true); } });
      return m;
    }, {
      online: () => navigator.onLine !== false,
      onReady: (m) => { map.current = m; following.current = true; held.current = false; seen.current = null; setFree(false); setSpot(person.current.getElement()); setMode('map'); },
      onFail: () => { map.current = null; setSpot(null); setFree(false); setMode('canvas'); retry = setTimeout(again, MAP_RETRY); window.addEventListener('online', again); },
    });
    return () => { clearTimeout(retry); window.removeEventListener('online', again); cancelAnimationFrame(frame.current); frame.current = 0; map.current = null; setSpot(null); stop(); };
  }, [here, !!line, attempt, theme]); // eslint-disable-line react-hooks/exhaustive-deps

  // The route, stops and tower pin.
  useEffect(() => {
    const m = map.current; if (mode !== 'map' || !m) return;
    const r = splitRoute(line, at), end = line.at(line.len);
    m.getSource('walked').setData(r.walked); m.getSource('left').setData(r.left);
    m.getSource('stops').setData(stopPoints(line, stops)); m.getSource('back').setData(wayBack(lost && way));
    pin.current.setLngLat([end.lng, end.lat]);
  }, [mode, line, at, stops, lost, way]);
  useEffect(() => { beam.current?.getElement().classList.toggle('is-lost', !!lost); }, [mode, lost]);

  // Riding sees further ahead; walking sees the path close up.
  useEffect(() => { if (mode === 'map' && following.current) map.current?.setZoom(zoomOf(latest.current)); }, [mode, riding]);

  // Glides the marker and camera to the newest position and direction, then rests.
  function glide() {
    if (frame.current || !map.current) return;
    const step = () => {
      frame.current = 0;
      const m = map.current, p = latest.current; if (!m || !p.me) return;
      const to = { lng: p.me.lng, lat: p.me.lat, hd: facing(p) }, s = seen.current || to;
      const turn = ((to.hd - s.hd + 540) % 360) - 180, far = Math.abs(to.lng - s.lng) + Math.abs(to.lat - s.lat);
      const done = far < 2e-7 && Math.abs(turn) < 0.5, k = done || far > 0.002 ? 1 : 0.12;
      const n = { lng: s.lng + (to.lng - s.lng) * k, lat: s.lat + (to.lat - s.lat) * k, hd: s.hd + turn * k };
      seen.current = n;
      beam.current.setLngLat([n.lng, n.lat]).setRotation(n.hd); person.current.setLngLat([n.lng, n.lat]);
      if (following.current && !held.current) m.jumpTo({ center: [n.lng, n.lat], bearing: n.hd });
      if (!done) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }
  useEffect(() => { if (mode === 'map') glide(); }, [mode, me, heading, at]); // eslint-disable-line react-hooks/exhaustive-deps

  function recentre() {
    const m = map.current, s = seen.current; setFree(false); if (!m || !s) return;
    m.once('moveend', () => { following.current = true; glide(); });
    m.easeTo({ center: [s.lng, s.lat], bearing: s.hd, zoom: zoomOf(latest.current), pitch: PITCH, duration: 500 });
  }

  if (recentreRef) recentreRef.current = recentre;

  return (
    <div className="follow-map" data-mode={mode}>
      {/* MapLibre adds its own class names to the inner box, so React must not change that one. */}
      <div className={mode === 'map' ? 'map-frame' : 'map-frame map-hidden'}><div ref={box} className="map-box" role="region" aria-label={T('Map of the path ahead')} /></div>
      {mode === 'map' && spot && createPortal(<Rider pose={pose} lost={!!lost} />, spot)}
      {mode !== 'map' && <Radar {...props} />}
      {mode === 'canvas' && <p className="map-note">{riding ? T('No street map right now') : T('No street map: showing the saved path')}</p>}
    </div>
  );
}

/** Keeps the rider below the middle, so more of the path ahead is seen. */
const padding = (el) => ({ top: Math.round((el?.clientHeight || 800) * 0.32), bottom: Math.round((el?.clientHeight || 800) * 0.06), left: 0, right: 0 });

/** Where they are going (or facing, when standing), or the direction of the path when there is none yet. */
function facing({ heading, line, at }) {
  if (heading != null) return heading;
  return line ? bearing(line.at(Math.min(at, line.len - 8)), line.at(Math.min(line.len, at + 8))) : 0;
}
