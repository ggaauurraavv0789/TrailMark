// A pretend walk for the demo and for tests. Noise drifts slowly, like real GPS beside buildings.
import { Line } from './geo.js';
export const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
export function fakeWalk(pts, { noise = 3, speed = 1.3, seed = 7, t0 = Date.now(), side = null } = {}) {
  const r = rng(seed), g = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.283 * r()), l = new Line(pts), out = []; let ex = g() * noise * 0.6, ey = g() * noise * 0.6, n = 0;
  for (let m = 0; ; m += speed) { const at = Math.min(m, l.len), p = l.at(at); ex = ex * 0.93 + g() * noise * 0.26; ey = ey * 0.93 + g() * noise * 0.26; const s = side && at > side.from && at < side.to ? side.by : 0; out.push({ lat: p.lat + (ey + s) / 111195, lng: p.lng + ex / (111195 * Math.cos(p.lat * Math.PI / 180)), acc: 3 + noise, t: t0 + n++ * 1000, speed, mock: false }); if (m >= l.len) break; }
  return out;
}
const o = { lat: 23.0300, lng: 72.5200 }, m = (x, y) => ({ lat: o.lat + y / 111195, lng: o.lng + x / (111195 * Math.cos(o.lat * Math.PI / 180)) });
export const demoLine = [m(0, 0), m(0, 55), m(48, 55), m(48, 108), m(22, 108), m(22, 120)];
