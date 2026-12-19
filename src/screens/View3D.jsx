import { useEffect, useMemo, useRef, useState } from 'react';
import { T } from '../lib/i18n.js';
import { getTrail, listTrails } from '../lib/trails.js';
import { DRAW, useTheme } from '../lib/theme.js';
import { camera, scene, block } from '../lib/view3d.js';

const FONT = '13px "Schibsted Grotesk Variable", sans-serif';
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Tilted 3D view of the recorded paths of one society, with plain blocks for towers. Offline, no Google. */
export default function View3D({ id, back }) {
  const [trails, setTrails] = useState(null), [turn, setTurn] = useState(0), [tilt, setTilt] = useState(55);
  const theme = useTheme(), ref = useRef(null), drag = useRef(null);
  useEffect(() => { (async () => { const t = await getTrail(id); setTrails(t ? (await listTrails()).filter((x) => same(x.place, t.place) && !!x.demo === !!t.demo) : []); })(); }, [id]);
  const s = useMemo(() => (trails ? scene(trails, id) : null), [trails, id]);

  useEffect(() => {
    const c = ref.current, K = DRAW[theme]; if (!c || !s) return;
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    c.width = w * dpr; c.height = h * dpr;
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const P = camera({ width: w, height: h, span: s.span, turn, tilt, centre: s.centre });
    const line = (pts, z = 0) => { g.beginPath(); pts.forEach((p, i) => { const q = P({ ...p, z }); i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y); }); };

    // Ground grid every 10 m, so distance can be judged.
    const half = Math.ceil(s.span / 20) * 10; g.strokeStyle = K.grid; g.lineWidth = 1;
    for (let d = -half; d <= half; d += 10) {
      line([{ x: s.centre.x + d, y: s.centre.y - half }, { x: s.centre.x + d, y: s.centre.y + half }]); g.stroke();
      line([{ x: s.centre.x - half, y: s.centre.y + d }, { x: s.centre.x + half, y: s.centre.y + d }]); g.stroke();
    }
    // Other paths first, the chosen one on top.
    for (const p of [...s.paths].sort((a, b) => a.chosen - b.chosen)) {
      line(p.pts); g.strokeStyle = p.chosen ? K.route : K.other; g.lineWidth = p.chosen ? 4 : 2.5; g.lineJoin = g.lineCap = 'round';
      g.globalAlpha = p.chosen ? 1 : 0.7; g.stroke(); g.globalAlpha = 1;
    }
    g.font = FONT; g.textAlign = 'center';
    for (const gt of s.gates) { const q = P(gt.at); g.beginPath(); g.arc(q.x, q.y, 6, 0, 7); g.fillStyle = K.text; g.fill(); g.fillText(gt.name, q.x, q.y + 20); }
    // Tower blocks, far ones first. Each face is shaded by which way it points.
    const blocks = s.towers.map((t) => ({ t, b: block(t.at), d: P(t.at).depth })).sort((a, b) => b.d - a.d);
    for (const { t, b } of blocks) {
      const pc = b.corners.map(P);
      const faces = b.faces.map((f, i) => ({ f, i, d: f.reduce((a, k) => a + pc[k].depth, 0) / 4 })).sort((a, b2) => b2.d - a.d);
      for (const { f, i } of faces) {
        g.beginPath(); f.forEach((k, j) => (j ? g.lineTo(pc[k].x, pc[k].y) : g.moveTo(pc[k].x, pc[k].y))); g.closePath();
        g.fillStyle = K.walls[i === 1 ? 2 : i % 2 ? 1 : 0]; g.fill(); g.strokeStyle = K.wallEdge; g.lineWidth = 1; g.stroke();
      }
      const top = P({ ...t.at, z: 34 }); g.fillStyle = K.text; g.fillText(t.name, top.x, top.y);
    }
  }, [s, turn, tilt, theme]);

  const down = (e) => { drag.current = e.clientX; };
  const move = (e) => { if (drag.current == null) return; setTurn((v) => (v + (e.clientX - drag.current) * 0.5 + 360) % 360); drag.current = e.clientX; };
  const up = () => { drag.current = null; };

  return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={back}>← {T('Back')}</button><h1>{T('3D view')}</h1></header>
      {trails && !s && <p>{T('No recorded path to show.')}</p>}
      {s && <>
        <canvas ref={ref} className="view3d" aria-label={T('Tilted 3D view of the recorded paths and towers')}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
        <div className="row">
          <button className="big" onClick={() => setTurn((v) => (v + 315) % 360)}>⟲ {T('Turn')}</button>
          <button className="big" onClick={() => setTilt((v) => (v > 30 ? 0 : 55))}>{tilt > 30 ? T('Flat') : T('Tilted')}</button>
          <button className="big" onClick={() => setTurn((v) => (v + 45) % 360)}>{T('Turn')} ⟳</button>
        </div>
        <p className="muted">{T('Gold is this trail, blue are other trails of the same society. Drag to turn. Only recorded paths are shown. Tower blocks sit where paths end; their size and height are not measured.')}</p>
      </>}
    </main>
  );
}
