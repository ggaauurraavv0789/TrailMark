import { useEffect, useRef } from 'react';
import { toXY } from './lib/geo.js';

// One colour per walk. Mint is kept for the live walk, so it is not used here.
export const WALK_COLOURS = ['#FFFFFF', '#8CC8F0', '#F5B800', '#C9A3E8', '#FF9B9B'];

/** Draws walks on top of each other, north up, with a scale bar. No map tiles, no coordinates shown. */
export default function WalkMap({ walks, live, best }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    c.width = w * dpr; c.height = h * dpr;
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const lines = walks.map((p, i) => ({ p: p || [], i })).filter((l) => l.p.length > 1);
    if (live && live.length > 1) lines.push({ p: live, i: 'live' });
    if (!lines.length) {
      g.fillStyle = '#B9CFC4'; g.font = '15px "Schibsted Grotesk Variable", sans-serif'; g.textAlign = 'center';
      g.fillText('Your walks will be drawn here', w / 2, h / 2); return;
    }
    const f = toXY(lines[0].p[0]), q = lines.map((l) => ({ ...l, xy: l.p.map(f) }));
    const all = q.flatMap((l) => l.xy), minX = Math.min(...all.map((p) => p.x)), maxX = Math.max(...all.map((p) => p.x));
    const minY = Math.min(...all.map((p) => p.y)), maxY = Math.max(...all.map((p) => p.y)), pad = 24;
    const k = Math.min((w - 2 * pad) / Math.max(maxX - minX, 10), (h - 2 * pad - 20) / Math.max(maxY - minY, 10));
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, X = (x) => w / 2 + (x - cx) * k, Y = (y) => (h - 20) / 2 - (y - cy) * k;
    // Best walk last, so it sits on top.
    q.sort((a, b) => (a.i === best) - (b.i === best));
    for (const l of q) {
      g.beginPath(); l.xy.forEach((p, j) => (j ? g.lineTo(X(p.x), Y(p.y)) : g.moveTo(X(p.x), Y(p.y))));
      g.strokeStyle = l.i === 'live' ? '#6EE7B7' : WALK_COLOURS[l.i]; g.lineWidth = l.i === best ? 4 : 2.5;
      g.lineJoin = g.lineCap = 'round'; g.globalAlpha = l.i === best || l.i === 'live' ? 1 : 0.85; g.stroke(); g.globalAlpha = 1;
      const s = l.xy[0]; g.beginPath(); g.arc(X(s.x), Y(s.y), 4, 0, 7); g.fillStyle = g.strokeStyle; g.fill();
    }
    // Scale bar: a round number of metres about a quarter of the width.
    const want = (w / 4) / k, step = [5, 10, 20, 25, 50, 100, 200, 500].find((s) => s >= want) || 1000, len = step * k;
    g.strokeStyle = '#B9CFC4'; g.lineWidth = 2; g.beginPath(); g.moveTo(pad, h - 12); g.lineTo(pad + len, h - 12); g.stroke();
    g.fillStyle = '#B9CFC4'; g.font = '13px "Schibsted Grotesk Variable", sans-serif'; g.textAlign = 'left';
    g.fillText(`${step} m`, pad + len + 8, h - 7); g.textAlign = 'right'; g.fillText('N ↑', w - pad, h - 7);
  }, [walks, live, best]);
  return <canvas ref={ref} className="walkmap" aria-label="Your walks drawn on top of each other" />;
}
