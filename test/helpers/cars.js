// Made-up road answers in the route server's format, and pretend rides along them.
import { Line, bearing, metres, turnAngle } from '../../src/lib/geo.js';
import { fakeWalk } from '../../src/lib/sim.js';

/** corners: the road's corners. roads: the name of each stretch. Turns and distances are worked out from the shape. */
export function answer(corners, roads = [], speed = 7) {
  const at = (p) => [p.lng, p.lat], steps = corners.slice(0, -1).map((p, i) => {
    const d = metres(p, corners[i + 1]), a = i ? turnAngle(bearing(corners[i - 1], p), bearing(p, corners[i + 1])) : 0;
    const modifier = Math.abs(a) > 150 ? 'uturn' : Math.abs(a) < 20 ? 'straight' : `${Math.abs(a) < 45 ? 'slight ' : ''}${a > 0 ? 'right' : 'left'}`;
    return { distance: d, duration: d / speed, name: roads[i] || '', mode: 'driving', maneuver: { type: i ? 'turn' : 'depart', ...(i ? { modifier } : {}), location: at(p) } };
  });
  steps.push({ distance: 0, duration: 0, name: roads.at(-1) || '', mode: 'driving', maneuver: { type: 'arrive', location: at(corners.at(-1)) } });
  const sum = (k) => steps.reduce((n, s) => n + s[k], 0);
  return { code: 'Ok', routes: [{ distance: sum('distance'), duration: sum('duration'), geometry: { type: 'LineString', coordinates: new Line(corners).every(25).concat(corners).map((p) => ({ p, m: new Line(corners).near(p).at })).sort((a, b) => a.m - b.m).map((x) => at(x.p)) }, legs: [{ summary: '', steps }] }], waypoints: [] };
}
/** GPS readings of a ride. */
export const rideFixes = (pts, { speed = 8, noise = 3, seed = 7, t0 = 1e6 } = {}) => { const l = new Line(pts); return fakeWalk(pts, { speed, noise, seed, t0 }).map((f, i) => { const m = Math.min(l.len - 1, i * speed); return { ...f, course: bearing(l.at(m), l.at(m + 1)) }; }); };
