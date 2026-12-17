// A tilted 3D picture of recorded paths and simple tower blocks. Only our own data and plain maths: no map tiles, works offline.
// Tower blocks are drawn at the end of each recorded path. Their height is a fixed guess, not a measured value.
import { toXY } from './geo.js';

export const BLOCK = { size: 14, height: 30 }; // metres, a drawing guess only

/**
 * Returns a projector from ground metres { x east, y north, z up } to screen pixels.
 * turn: degrees the scene is rotated (0 = north up). tilt: degrees from straight down (0 = flat map, 60 = strongly tilted).
 */
export function camera({ width, height, span, turn = 0, tilt = 55, centre = { x: 0, y: 0 } }) {
  const a = (turn * Math.PI) / 180, t = (tilt * Math.PI) / 180;
  const scale = (Math.min(width, height) * 0.8) / Math.max(span, 20);
  const dist = Math.max(span, 20) * 2.2; // camera distance, for gentle perspective
  return ({ x, y, z = 0 }) => {
    const dx = x - centre.x, dy = y - centre.y;
    const rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a); // turn about the centre
    const sy = ry * Math.cos(t) + z * Math.sin(t), depth = ry * Math.sin(t) - z * Math.cos(t); // tilt away from the viewer
    const k = dist / (dist + depth);
    return { x: width / 2 + rx * scale * k, y: height / 2 - sy * scale * k, depth };
  };
}

/** Builds the scene for one place: every path in metres, the chosen one marked, plus one block per tower end. */
export function scene(trails, chosenId) {
  const list = trails.filter((t) => t.line?.length > 1);
  if (!list.length) return null;
  const origin = (list.find((t) => t.id === chosenId) || list[0]).line[0], xy = toXY(origin);
  const paths = list.map((t) => ({ id: t.id, chosen: t.id === chosenId, pts: t.line.map(xy) }));
  const towers = new Map();
  for (const t of list) { const key = t.tower.trim().toLowerCase(); if (!towers.has(key)) towers.set(key, { name: t.tower, at: xy(t.line.at(-1)) }); }
  const gates = new Map();
  for (const t of list) { const key = t.gate.trim().toLowerCase(); if (!gates.has(key)) gates.set(key, { name: t.gate, at: xy(t.line[0]) }); }
  const all = paths.flatMap((p) => p.pts), xs = all.map((p) => p.x), ys = all.map((p) => p.y);
  const centre = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + BLOCK.size * 2;
  return { paths, towers: [...towers.values()], gates: [...gates.values()], centre, span };
}

/** The 8 corners of a tower block, then its faces as corner indexes (bottom, top, 4 sides). */
export function block({ x, y }, size = BLOCK.size, height = BLOCK.height) {
  const h = size / 2;
  const c = [[-h, -h], [h, -h], [h, h], [-h, h]];
  const corners = [...c.map(([a, b]) => ({ x: x + a, y: y + b, z: 0 })), ...c.map(([a, b]) => ({ x: x + a, y: y + b, z: height }))];
  return { corners, faces: [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]] };
}
