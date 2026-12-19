import { useEffect, useRef } from 'react';
import { project } from './lib/radar.js';

const RING = [20, 40];

/**
 * Heading-up radar drawn from our own recorded path (no map tiles, works offline).
 * line: Line of the trail; at: metres along it; me: {lat,lng}; heading: degrees; stops: [{at}]; way: points of the dashed line back to the path.
 */
export default function Radar({ line, at, me, heading, stops = [], lost, way }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    c.width = w * dpr; c.height = h * dpr;
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.58, k = (Math.min(w, h) * 0.42) / RING[1];
    const P = (p) => ({ X: cx + p.x * k, Y: cy - p.y * k });
    g.font = '13px "Schibsted Grotesk Variable", sans-serif'; g.textAlign = 'left';
    for (const r of RING) { g.beginPath(); g.arc(cx, cy, r * k, 0, 7); g.strokeStyle = '#2B5040'; g.lineWidth = 1.5; g.stroke(); g.fillStyle = '#B9CFC4'; g.fillText(`${r} m`, cx + 4, cy - r * k - 4); }
    if (!me) return;
    const hd = heading ?? 0, step = 2, from = Math.max(0, at - 60), to = Math.min(line.len, at + 120);
    const part = (a, b) => { const out = []; for (let m = a; m < b; m += step) out.push(line.at(m)); out.push(line.at(b)); return project(out, me, hd).map(P); };
    const stroke = (pts, colour, width, dash = []) => { if (pts.length < 2) return; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.X, p.Y) : g.moveTo(p.X, p.Y))); g.strokeStyle = colour; g.lineWidth = width; g.setLineDash(dash); g.lineCap = g.lineJoin = 'round'; g.stroke(); g.setLineDash([]); };
    stroke(part(from, at), '#4D7464', 6);           // walked
    stroke(part(at, to), '#F5B800', 8);             // still to walk
    for (const s of stops) { if (s.at < at - 5 || s.at > to) continue; const p = P(project([line.at(s.at)], me, hd)[0]); g.beginPath(); g.arc(p.X, p.Y, 7, 0, 7); g.fillStyle = '#FFFFFF'; g.fill(); }
    const end = P(project([line.at(line.len)], me, hd)[0]);
    g.fillStyle = '#FFFFFF'; g.fillRect(end.X - 9, end.Y - 9, 18, 18); g.fillStyle = '#0F2E22'; g.font = '700 12px sans-serif'; g.textAlign = 'center'; g.fillText('T', end.X, end.Y + 4);
    if (lost && way) stroke(project(way, me, hd).map(P), '#FF8A65', 4, [10, 8]);
    // You: an arrow pointing up, which is the way they walk (or the phone faces, when standing).
    g.beginPath(); g.moveTo(cx, cy - 18); g.lineTo(cx + 12, cy + 12); g.lineTo(cx, cy + 5); g.lineTo(cx - 12, cy + 12); g.closePath();
    g.fillStyle = lost ? '#FF8A65' : '#FFFFFF'; g.fill(); g.strokeStyle = '#0F2E22'; g.lineWidth = 2; g.stroke();
  }, [line, at, me, heading, stops, lost, way]);
  return <canvas ref={ref} className="radar" role="img" aria-label="Radar: the path ahead, with you in the middle facing up" />;
}
