import { useEffect, useRef } from 'react';
import { project } from './lib/radar.js';
import { DRAW, useTheme } from './lib/theme.js';
import { T } from './lib/i18n.js';
import Rider, { BEAM } from './Rider.jsx';

const DOWN = 0.63;   // the person is this far down the screen
const SPAN = 62, RIDE_SPAN = 180;   // metres from the rider to the nearest side of the screen, on a phone

/**
 * The map without internet: our own recorded path drawn in the street map's style. Turns with the rider.
 * line: Line of the trail; at: metres along it; me: {lat,lng}; heading: degrees; stops: [{at}]; way: points of the dashed line back to the path.
 * riding: shows a wider area. pose: which person the marker shows.
 */
export default function Radar({ line, at, me, heading, stops = [], lost, way, riding, pose = 'stand' }) {
  const ref = useRef(null), theme = useTheme();
  useEffect(() => {
    const c = ref.current; if (!c) return undefined;
    const draw = () => {
      const K = DRAW[theme], dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
      c.width = w * dpr; c.height = h * dpr;
      const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = K.ground; g.fillRect(0, 0, w, h);
      if (!me) return;
      const cx = w / 2, cy = h * DOWN, k = Math.min(w, 560) / 2 / (riding ? RIDE_SPAN : SPAN), cell = riding ? 60 : 20, hd = heading ?? 0;
      const P = (p) => ({ X: cx + p.x * k, Y: cy - p.y * k });
      const stroke = (pts, colour, width, dash = []) => { if (pts.length < 2) return; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.X, p.Y) : g.moveTo(p.X, p.Y))); g.strokeStyle = colour; g.lineWidth = width; g.setLineDash(dash); g.lineCap = dash.length ? 'butt' : 'round'; g.lineJoin = 'round'; g.stroke(); g.setLineDash([]); };
      // A quiet grid, 20 m apart (60 m when riding) and fixed to the ground, so movement and distance can be seen.
      const o = line.at(0), north = (n, e) => ({ lat: o.lat + n / 111195, lng: o.lng + e / (111195 * Math.cos(o.lat * Math.PI / 180)) });
      const mn = Math.round((me.lat - o.lat) * 111195 / cell) * cell, me_ = Math.round((me.lng - o.lng) * 111195 * Math.cos(o.lat * Math.PI / 180) / cell) * cell, far = Math.ceil(h / k / cell) * cell;
      for (let d = -far; d <= far; d += cell) for (const ends of [[north(mn + d, me_ - far), north(mn + d, me_ + far)], [north(mn - far, me_ + d), north(mn + far, me_ + d)]]) stroke(project(ends, me, hd).map(P), K.grid, 1);
      const part = (a, b) => { const out = [line.at(a), ...line.pts.filter((_, i) => line.s[i] > a && line.s[i] < b), line.at(b)]; return project(out, me, hd).map(P); };
      stroke(part(0, at), K.walked, 10);
      const todo = part(at, line.len); stroke(todo, K.edge, 16); stroke(todo, K.route, 11);
      if (lost && way) stroke(project(way, me, hd).map(P), K.back, 5, [9, 7]);
      for (const s of stops) { const p = P(project([line.at(s.at)], me, hd)[0]); g.beginPath(); g.arc(p.X, p.Y, 7, 0, 7); g.fillStyle = K.stop; g.fill(); g.strokeStyle = K.stopEdge; g.lineWidth = 3; g.stroke(); }
      // The tower: the same gold pin as on the street map.
      const end = P(project([line.at(line.len)], me, hd)[0]);
      g.save(); g.translate(end.X - 20, end.Y - 50);
      g.fillStyle = K.route; g.strokeStyle = K.edge; g.lineWidth = 2.5; const pin = new Path2D('M20 50 C20 50 37 31 37 19 A17 17 0 0 0 3 19 C3 31 20 50 20 50 Z'); g.fill(pin); g.stroke(pin);
      g.fillStyle = '#14432E'; g.fillRect(13, 12, 14, 15); g.fillStyle = K.route; for (const [x, y] of [[16, 15], [21.5, 15], [16, 20.5], [21.5, 20.5]]) g.fillRect(x, y, 2.8, 3);
      g.restore();
    };
    draw();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null; ro?.observe(c); return () => ro?.disconnect();
  }, [line, at, me, heading, stops, lost, way, theme]);
  return <>
    <canvas ref={ref} className="radar" role="img" aria-label={T('Map of the path ahead, with you in the middle')} />
    {/* You: the same marker as on the street map. The map turns, so the beam always points up. */}
    {me && <div className="radar-me" style={{ top: `${DOWN * 100}%` }}><div className={`map-beam ${lost ? 'is-lost' : ''}`} dangerouslySetInnerHTML={{ __html: BEAM }} /><Rider pose={pose} lost={!!lost} /></div>}
  </>;
}
