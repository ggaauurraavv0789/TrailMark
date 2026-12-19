// Rerouting: only over paths someone actually walked. Saved trails of one society are joined
// where their recorded paths meet (within LIMITS.joinGap). Nothing is ever drawn that nobody walked.
import { Line, metres, simplify } from './geo.js';
import { LIMITS } from './limits.js';
import { isActive } from './reports.js';

/** Points every few metres along each trail, linked to the next point and to points of other trails that touch. */
export function buildGraph(trails) {
  const nodes = [], edges = new Map();
  const link = (a, b, w) => { if (!edges.has(a)) edges.set(a, []); if (!edges.has(b)) edges.set(b, []); edges.get(a).push({ to: b, w }); edges.get(b).push({ to: a, w }); };
  for (const t of trails) {
    if (!(t.line?.length > 1)) continue;
    const L = new Line(t.line), first = nodes.length;
    for (let m = 0; m < L.len; m += LIMITS.routeStep) nodes.push({ trail: t.id, at: m, ...L.at(m) });
    nodes.push({ trail: t.id, at: L.len, ...L.at(L.len), end: true });
    for (let i = first + 1; i < nodes.length; i++) link(i - 1, i, nodes[i].at - nodes[i - 1].at);
  }
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    if (nodes[i].trail === nodes[j].trail) continue;
    const d = metres(nodes[i], nodes[j]); if (d <= LIMITS.joinGap) link(i, j, d);
  }
  return { nodes, edges };
}

/** Reports that close the path for this rider: active "closed" ones (demo reports only count in demo mode). */
export const closures = (trails, now = Date.now(), pretendMode = false) =>
  trails.flatMap((t) => (t.reports || []).filter((r) => r.kind === 'closed' && isActive(r, now) && (pretendMode || !r.pretend)));

/**
 * Shortest recorded way from `from` ({lat,lng}) to the tower `tower` of `place`, avoiding closed parts.
 * Returns { points, length, trails: [ids used] } or null when no recorded way exists.
 */
export function findRoute(trails, { from, place, tower, now = Date.now(), pretendMode = false }) {
  const same = trails.filter((t) => t.place === place);
  const { nodes, edges } = buildGraph(same), closed = closures(same, now, pretendMode);
  const blocked = nodes.map((n) => closed.some((r) => metres(n, r.pos) <= LIMITS.blockRadius));
  // Start at the nearest open point of any of these trails, if the rider is on or near one.
  let start = -1, best = Infinity;
  nodes.forEach((n, i) => { const d = metres(n, from); if (!blocked[i] && d < best) { best = d; start = i; } });
  if (start < 0 || best > LIMITS.offPathMax) return null;
  const goal = new Set(nodes.map((n, i) => (n.end && !blocked[i] && same.find((t) => t.id === n.trail)?.tower === tower ? i : -1)).filter((i) => i >= 0));
  if (!goal.size) return null;
  // Dijkstra over the open points.
  const dist = new Array(nodes.length).fill(Infinity), prev = new Array(nodes.length).fill(-1), done = new Uint8Array(nodes.length);
  dist[start] = 0;
  for (;;) {
    let u = -1; for (let i = 0; i < nodes.length; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) return null;
    if (goal.has(u)) {
      const path = []; for (let v = u; v >= 0; v = prev[v]) path.unshift(v);
      return { points: simplify(path.map((i) => ({ lat: nodes[i].lat, lng: nodes[i].lng })), 1), length: dist[u], trails: [...new Set(path.map((i) => nodes[i].trail))] };
    }
    done[u] = 1;
    for (const { to, w } of edges.get(u) || []) if (!blocked[to] && dist[u] + w < dist[to]) { dist[to] = dist[u] + w; prev[to] = u; }
  }
}
