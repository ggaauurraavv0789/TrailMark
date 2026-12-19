// Radar maths: where things appear on a heading-up screen.
import { toXY, bearing } from './geo.js';

/**
 * Positions of `pts` relative to `me`, in metres, turned so `heading` points up.
 * x is to the right, y is ahead (up the screen).
 */
export function project(pts, me, heading = 0) {
  const f = toXY(me), h = (heading * Math.PI) / 180, s = Math.sin(h), c = Math.cos(h);
  return pts.map((p) => { const d = f(p); return { x: d.x * c - d.y * s, y: d.x * s + d.y * c }; });
}

/** Which way to face to reach `to`, compared to the direction they face: -180..180, negative is left. */
export function turnTo(me, to, heading = 0) { return ((bearing(me, to) - heading + 540) % 360) - 180; }

/** What to do to get back to the path: 'around', 'ahead', 'left' or 'right'. deg is the angle from the walking direction. */
export const wayWord = (deg) => (Math.abs(deg) >= 120 ? 'around' : Math.abs(deg) <= 25 ? 'ahead' : deg < 0 ? 'left' : 'right');

/** Clock-style words for a direction, for voice and text. */
export function sideWords(deg) {
  const a = Math.abs(deg);
  if (a <= 20) return 'straight ahead';
  if (a >= 150) return 'behind you';
  return deg < 0 ? (a < 60 ? 'slightly left' : 'on your left') : (a < 60 ? 'slightly right' : 'on your right');
}
