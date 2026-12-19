// Copied from src/lib by scripts/sync-server.mjs. Edit the original, then run npm run sync:server.
// Location maths. Everything works in metres on a small flat map around the first point.
import { LIMITS as L } from './limits.js';
const R = 6371000, rad = Math.PI / 180;
export const metres = (a, b) => Math.hypot((b.lng - a.lng) * rad * R * Math.cos(((a.lat + b.lat) / 2) * rad), (b.lat - a.lat) * rad * R);
export const bearing = (a, b) => (Math.atan2((b.lng - a.lng) * Math.cos(a.lat * rad), b.lat - a.lat) / rad + 360) % 360;
export const toXY = (o) => { const k = Math.cos(o.lat * rad) * rad * R; return (p) => ({ x: (p.lng - o.lng) * k, y: (p.lat - o.lat) * rad * R }); };
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const turnAngle = (a, b) => ((b - a + 540) % 360) - 180;

/** Cleans live GPS: drops poor fixes and impossible jumps, then smooths what is left. */
export class Track {
  constructor() { this.points = []; this.raw = []; this.v = -1; this.length = 0; this.far = 0; }
  add(f) {
    this.raw.push({ lat: f.lat, lng: f.lng, acc: f.acc, t: f.t, speed: f.speed ?? null, mock: !!f.mock });
    if (!(f.acc <= L.maxAcc)) return null;
    const last = this.now;
    if (!last) { this.now = { lat: f.lat, lng: f.lng, t: f.t, acc: f.acc }; this.v = f.acc ** 2; this.points.push(this.now); return this.now; }
    const dt = Math.max(0.2, (f.t - last.t) / 1000), jump = metres(last, f);
    if (jump > L.maxSpeed * dt + f.acc + L.jumpSlack && ++this.far < L.jumpTrust) return null; // a jump nobody could walk or ride
    if (this.far >= L.jumpTrust) this.v = 1e4;                                  // it stayed there, so believe it
    this.far = 0;
    this.v += dt * Math.max(1.4, f.speed || 0) ** 2;
    const k = this.v / (this.v + f.acc ** 2); this.v *= 1 - k;
    this.now = { lat: last.lat + k * (f.lat - last.lat), lng: last.lng + k * (f.lng - last.lng), t: f.t, acc: f.acc };
    const end = this.points.at(-1), step = metres(end, this.now);
    if (step >= L.minStep) { this.points.push(this.now); this.length += step; }
    return this.now;
  }
}

/** Removes points that do not change the shape by more than `tol` metres. */
export function simplify(pts, tol = L.simplifyTol) {
  if (pts.length < 3) return pts.slice();
  const f = toXY(pts[0]), q = pts.map(f), keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const todo = [[0, pts.length - 1]];
  while (todo.length) { const [a, b] = todo.pop(); let m = 0, at = 0; for (let i = a + 1; i < b; i++) { const d = seg(q[i], q[a], q[b]).d; if (d > m) { m = d; at = i; } } if (m > tol) { keep[at] = 1; todo.push([a, at], [at, b]); } }
  return pts.filter((_, i) => keep[i]);
}
function seg(p, a, b) { const dx = b.x - a.x, dy = b.y - a.y, sq = dx * dx + dy * dy, t = sq ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / sq)) : 0; return { d: Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy), t }; }

/** A path we can measure along. */
export class Line {
  constructor(pts) { this.pts = pts; this.f = toXY(pts[0]); this.q = pts.map(this.f); this.s = [0]; for (let i = 1; i < pts.length; i++) this.s.push(this.s[i - 1] + d2(this.q[i - 1], this.q[i])); this.len = this.s.at(-1); }
  /** Nearest place on the path. `from`..`to` limits the search so paths that cross themselves do not confuse it. */
  near(p, from = 0, to = Infinity) { const c = this.f(p); let best = { off: Infinity, at: 0 }; for (let i = 1; i < this.q.length; i++) { if (this.s[i] < from || this.s[i - 1] > to) continue; const r = seg(c, this.q[i - 1], this.q[i]); if (r.d < best.off) best = { off: r.d, at: this.s[i - 1] + r.t * (this.s[i] - this.s[i - 1]) }; } return best; }
  /** Nearest place at least `from` metres along: never a part before it. */
  nearAhead(p, from) { const c = this.f(p), m = Math.max(0, Math.min(this.len, from)); let best = { off: Infinity, at: m }; for (let i = 1; i < this.q.length; i++) { const w = this.s[i] - this.s[i - 1]; if (this.s[i] < m || !w) continue; const a = this.q[i - 1], b = this.q[i], t = Math.max((m - this.s[i - 1]) / w, seg(c, a, b).t), d = Math.hypot(c.x - a.x - t * (b.x - a.x), c.y - a.y - t * (b.y - a.y)); if (d < best.off) best = { off: d, at: this.s[i - 1] + t * w }; } return best; }
  at(m) { const x = Math.max(0, Math.min(this.len, m)); let i = 1; while (i < this.s.length - 1 && this.s[i] < x) i++; const w = this.s[i] - this.s[i - 1], t = w ? (x - this.s[i - 1]) / w : 0, a = this.pts[i - 1], b = this.pts[i] || a; return { lat: a.lat + t * (b.lat - a.lat), lng: a.lng + t * (b.lng - a.lng) }; }
  every(step) { const out = []; for (let m = 0; m < this.len; m += step) out.push(this.at(m)); out.push(this.at(this.len)); return out; }
  /** Real turns only: compares the direction 8 m before and after each corner. */
  turns(min = L.turnMinAngle) { const out = [], k = L.turnLook; for (let i = 1; i < this.pts.length - 1; i++) { const m = this.s[i]; if (m < L.turnEdge || this.len - m < L.turnEdge) continue; const a = turnAngle(bearing(this.at(m - k), this.at(m)), bearing(this.at(m), this.at(m + k))); if (Math.abs(a) < min) continue; const p = out.at(-1); if (p && m - p.at < L.turnMerge) { if (Math.abs(a) > Math.abs(p.angle)) out[out.length - 1] = { at: m, angle: a }; } else out.push({ at: m, angle: a }); } return out.map((t) => ({ ...t, side: Math.abs(t.angle) > 150 ? 'back' : t.angle > 0 ? 'right' : 'left' })); }
}

/**
 * Follows someone along a path. Call with each new position, with `moving` and `course` from Motion when known.
 * joined: has been on the path at least once. lost: really off it, for several readings and from every part of it.
 * shown: where to draw the person (on the route, unless lost or not there yet).
 * back: where to go when lost. Always the nearest place AHEAD of the furthest point walked, never the start again.
 * missed: the number of this missed turn while they walk straight on past it, or 0.
 * coming: set it when the walk starts a little before the gate. Until they walk on from the gate, no warning about direction.
 * Pass sure: false when the person may be standing still: then no warning starts.
 * wrong: 0, or the number of this wrong-way stretch (1, 2, ...) while they walk back towards the gate.
 * arrived: stays true after arriving, until they are at the gate again.
 */
export class Guide {
  constructor(pts) { this.line = new Line(pts); this.turns = this.line.turns(); this.at = 0; this.max = 0; this.bad = 0; this.skip = 0; this.away = 0; this.off = 0; this.lost = this.joined = this.done = false; this.top = null; this.low = 0; this.prog = 0; this.against = 0; this.wrong = 0; this.count = 0; this.missed = this.misses = this.past = 0; this.seen = []; this.coming = false; this.least = Infinity; }
  update(p) {
    const line = this.line, c = this.corner(p), lim = Math.max(L.offPathMin, Math.min(L.offPathMax, (p.acc || 5) * L.offPathAccScale)) + (c?.room ?? 0);
    let n = line.near(p, this.at - L.searchBack, this.at + L.searchAhead), jumped = false;
    const any = line.near(p), ahead = line.nearAhead(p, this.max);
    // Near another part of the path: believe it after a few readings, or at once when already lost. Ahead comes first.
    if (this.lost) { const to = ahead.off <= lim ? ahead : any; if (to.off <= lim) { n = to; jumped = true; } }
    else if (n.off > lim && any.off <= lim) { if (++this.skip >= L.rejoinCount) { n = any; jumped = true; } } else this.skip = 0;
    if (this.coming) { const d = metres(p, line.pts[0]); this.least = Math.min(this.least, d); if (d > this.least + L.gateAway) this.coming = false; }
    const still = p.sure === false || p.moving === false || this.coming;
    this.seen.push({ p, off: any.off }); if (this.seen.length > 60) this.seen.shift();
    if (n.off > lim) {
      if (still || this.alongside(p, n, lim)) { this.off = n.off; return this.result(p, line, ahead); }      // not walking away: no warning starts here
      this.bad++; this.away = p.moving && n.off > this.off ? this.away + 1 : 0;
      if (this.bad >= L.lostCount || this.away >= L.awayCount) { this.lost = true; this.top = null; this.wrong = this.against = 0; }
    } else {
      this.bad = this.away = 0; this.lost = false; this.joined = true; this.at = n.at; this.max = Math.max(this.max, n.at);
      this.direction(p, jumped);
    }
    this.off = n.off;
    const end = line.pts.at(-1), left = line.len - this.at;
    if (this.joined && !this.lost && left <= L.arriveLeft && metres(p, end) <= Math.max(L.arriveMin, Math.min(L.arriveMax, p.acc || 0))) this.done = true;
    else if (this.done && metres(line.pts[0], end) > 2 * L.arriveMax && metres(p, line.pts[0]) <= L.offPathMin) { this.done = this.lost = false; this.at = this.max = 0; this.top = null; }   // back at the gate: a new walk
    if (!still) this.turnMissed(p, any.off, c);
    return this.result(p, line, ahead);
  }
  result(p, line, ahead) {
    const left = line.len - this.at, on = this.joined && !this.lost, here = line.at(this.at), turn = this.turns.find((t) => t.at > this.at + 2);
    return { at: this.at, off: this.off, lost: this.lost && !this.done, joined: this.joined, wrong: this.done ? 0 : this.wrong, missed: this.done || this.lost ? 0 : this.missed, left, shown: on && !this.missed ? here : { lat: p.lat, lng: p.lng }, turn: turn && { side: turn.side, in: turn.at - this.at }, arrived: this.done, back: on ? here : line.at(ahead.at) };
  }
  /** Weak GPS: a little further out than the limit, but walking along the path and not getting further away. */
  alongside(p, n, lim) {
    if (this.lost || !((p.acc || 0) >= L.sideAcc) || n.off > lim + L.sideRoom) return false;
    const deg = this.angleOff(p), before = this.seen.filter((s) => p.t - s.p.t >= (L.sideSecs - 1) * 1000 && p.t - s.p.t <= (L.sideSecs + 1) * 1000);
    if (deg == null || deg > L.sideAngle || !before.length) return false;
    return n.off - before.reduce((a, s) => a + s.off, 0) / before.length < L.sideGrow;
  }
  /**
   * The turn close by, seen from this person: past = metres straight on past it, own = how much later than the path's their own
   * corner comes, because they keep to the outside of the road. Null when no turn is near.
   */
  corner(p) {
    const t = this.turns.find((x) => Math.abs(x.at - this.at) <= L.searchBack + L.missedPast); if (!t) return null;
    const line = this.line, prev = this.turns[this.turns.indexOf(t) - 1]?.at ?? 0, c = line.at(t.at), dir = bearing(line.at(Math.max(prev, t.at - L.turnStretch)), c);
    const f = toXY(c), ux = Math.sin(dir * rad), uy = Math.cos(dir * rad), rel = (q) => { const v = f(q); return { past: v.x * ux + v.y * uy, side: v.x * uy - v.y * ux }; };   // side: metres to the right
    const run = this.seen.map((s) => rel(s.p)).filter((r) => r.past < -6 && r.past > -35 && Math.abs(r.side) < 30), side = run.length ? run.reduce((m, r) => m + r.side, 0) / run.length : 0;
    const outside = (m) => Math.max(0, -m * Math.sign(t.angle)), out = outside(side), mid = run.length >> 1, avg = (a) => a.reduce((m, r) => m + outside(r.side), 0) / a.length, half = Math.min(90, Math.abs(t.angle)) / 2 * rad;      // metres to the outside
    // Room only for someone who kept their distance, not for someone already drifting away.
    const steady = run.length >= 6 && avg(run.slice(mid)) - avg(run.slice(0, mid)) < L.cornerGrow ? out : 0;
    return { past: rel(p).past, dir, angle: Math.abs(t.angle), own: out * Math.tan(half), room: Math.min(L.cornerRoom, steady * (1 / Math.cos(half) - 1)) };
  }
  /** Walking straight on past a turn, still in the old direction. */
  turnMissed(p, off, c) {
    if (this.done || this.lost || !c || !Number.isFinite(p.course)) { this.missed = this.past = 0; return; }
    if (this.missed) { if (off <= L.missedOff || c.past < L.missedPast / 2) this.missed = this.past = 0; return; }
    const straight = Math.abs(turnAngle(c.dir, p.course)) <= Math.min(L.missedWithin, c.angle / 2);
    this.past = straight && c.past > (p.rough ? L.missedRough : L.missedPast) + c.own && off >= L.missedOff ? this.past + 1 : 0;
    if (this.past >= L.missedCount) this.missed = ++this.misses;
  }
  /** Metres forward along the path. Negative when they have gone out past the gate. */
  progress(p) {
    if (this.at > 0.5) return this.at;
    const f = toXY(this.line.pts[0]), d = f(this.line.at(10)), q = f(p), len = Math.hypot(d.x, d.y) || 1;
    return Math.min(this.at, (q.x * d.x + q.y * d.y) / len);
  }
  /** Degrees between the walking direction and the path here, or null. Looks a little before and after, so corners are not mistaken. */
  angleOff(p) {
    if (!Number.isFinite(p.course)) return null;
    return Math.min(...[-L.turnLook, 0, L.turnLook].map((m) => { const a = Math.max(0, Math.min(this.line.len - 4, this.at + m - 2)); return Math.abs(turnAngle(bearing(this.line.at(a), this.line.at(a + 4)), p.course)); }));
  }
  /** Wrong way: they walk against the path, and they themselves moved back, not just their nearest point on it. */
  direction(p, jumped) {
    const now = this.progress(p), before = this.prog; this.prog = now;
    if (!this.top || jumped || (!this.wrong && now >= this.top.at)) { this.top = { at: now, p }; this.wrong = this.against = 0; return; }
    if (this.wrong) {
      this.low = Math.min(this.low, now);
      if (now >= this.low + L.wrongWayClear) { this.wrong = this.against = 0; this.top = { at: now, p }; }
      return;
    }
    if (p.sure === false || p.moving === false || this.coming) { this.against = 0; this.top = { at: now, p }; return; }                       // standing still is never the wrong way
    const deg = this.angleOff(p), against = deg == null ? null : deg >= L.wrongAngle, back = this.top.at - now;
    this.against = against && now < before ? this.against + 1 : 0;
    const enough = this.against >= L.wrongCount ? L.wrongMin : L.wrongWay;
    if (back < enough || against === false) return;
    const a = this.line.at(Math.max(0, now)), b = this.line.at(Math.max(0, now) + L.wrongWay), f = toXY(a), d = f(b), from = f(this.top.p), to = f(p), len = Math.hypot(d.x, d.y) || 1;
    if (((from.x - to.x) * d.x + (from.y - to.y) * d.y) / len >= enough * 0.7) { this.wrong = ++this.count; this.low = now; }
  }
}

const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
/** GPS test: how far apart are several walks of the same route? */
export function spread(walks) {
  const ls = walks.map((w) => new Line(w)), all = ls.map((a, i) => ls.flatMap((b, j) => (i === j ? [] : b.every(3).map((p) => a.near(p).off))));
  const mid = all.map((d) => pct(d, 0.5)), ref = mid.indexOf(Math.min(...mid)), d = all[ref];
  const typical = pct(d, 0.5), worst = pct(d, 0.9);
  return { ref, typical, worst, lengths: ls.map((l) => l.len), verdict: worst <= L.spreadGood ? 'good' : worst <= L.spreadUsable ? 'usable' : 'poor' };
}

/** Does this recording look like a real person moving? Each check says pass, fail or skip. */
export function realWalk(raw, steps) {
  const ok = raw.filter((p) => p.acc <= L.maxAcc), secs = ok.length > 1 ? (ok.at(-1).t - ok[0].t) / 1000 : 0;
  const t = new Track(); raw.forEach((p) => t.add(p)); const len = t.length;
  let jumps = 0, gap = 0; for (let i = 1; i < ok.length; i++) { const dt = (ok[i].t - ok[i - 1].t) / 1000; gap = Math.max(gap, dt); if (metres(ok[i - 1], ok[i]) > L.maxSpeed * Math.max(dt, 1) + ok[i].acc + ok[i - 1].acc) jumps++; }
  const avg = secs ? len / secs : 0, r = (id, state, text) => ({ id, state, text });
  return [
    r('mock', raw.some((p) => p.mock) ? 'fail' : 'pass', raw.some((p) => p.mock) ? 'A fake GPS app was on' : 'No fake GPS app found'),
    r('signal', ok.length >= L.minFixes && gap <= L.maxGap ? 'pass' : 'fail', ok.length < L.minFixes ? 'Too few good GPS readings' : gap > L.maxGap ? `GPS stopped for ${Math.round(gap)} seconds` : 'GPS ran the whole way'),
    r('speed', avg > L.maxAvgSpeed || jumps > L.maxJumps ? 'fail' : 'pass', jumps > L.maxJumps ? 'The position jumped in a way nobody can move' : `Average speed ${(avg * 3.6).toFixed(1)} km/h`),
    r('steps', steps == null || avg > L.walkSpeed || len < L.stepsFrom ? 'skip' : steps < L.minSteps || len / steps > L.maxStride ? 'fail' : 'pass', steps == null ? 'Step sensor not available' : avg > L.walkSpeed ? 'Riding, so steps are not counted' : `${steps} steps for ${Math.round(len)} m`),
  ];
}
/** Do two recorded paths go the same way between the same gate and tower? A near-copy earns no points. */
export function samePath(a, b) {
  if (!(a?.length > 1 && b?.length > 1)) return false;
  if (metres(a[0], b[0]) > L.sameEnds || metres(a.at(-1), b.at(-1)) > L.sameEnds) return false;
  const A = new Line(a), B = new Line(b);
  const on = (x, y) => { const pts = x.every(L.confirmEvery); return pts.filter((p) => y.near(p).off <= L.sameTol).length / pts.length; };
  return on(A, B) >= L.sameCover && on(B, A) >= L.sameCover;
}

/**
 * How many turns the walk made, in order, before missing one. Near each turn it must go along the path's
 * direction before the turn, then its direction after. Distance alone cannot tell the inside of a corner from a short cut.
 */
function turnsMade(line, turns, walk) {
  let pos = 0;
  for (let i = 0; i < turns.length; i++) {
    const m = turns[i].at, prev = i ? turns[i - 1].at : 0, next = turns[i + 1]?.at ?? line.len, c = line.at(m);
    const ways = [];
    if (m - prev >= L.turnLeg) ways.push(bearing(line.at(m - L.turnLeg), c));
    if (next - m >= L.turnLeg) ways.push(bearing(c, line.at(m + L.turnLeg)));
    for (const way of ways) {
      while (pos + L.turnStretch <= walk.len && !(metres(walk.at(pos + L.turnStretch / 2), c) <= L.turnNear && Math.abs(turnAngle(way, bearing(walk.at(pos), walk.at(pos + L.turnStretch)))) <= L.turnWithin)) pos++;
      if (pos + L.turnStretch > walk.len) return i;
    }
  }
  return turns.length;
}
/** Did a second person really walk this trail, from gate to tower, in the right order? */
export function confirms(trailPts, raw, steps) {
  const line = new Line(trailPts), t = new Track(); raw.forEach((p) => t.add(p)); const w = t.points;
  if (w.length < 2) return { ok: false, cover: 0, checks: realWalk(raw, steps) };
  const walk = new Line(w); let pos = 0, hit = 0; const want = line.every(L.confirmEvery);
  for (const p of want) { const n = walk.near(p, pos - 12, pos + 60); if (n.off <= L.confirmTol) { hit++; pos = Math.max(pos, n.at); } }
  const cover = hit / want.length, start = Math.min(...w.slice(0, 15).map((p) => metres(p, trailPts[0]))), end = Math.min(...w.slice(-15).map((p) => metres(p, trailPts.at(-1))));
  const checks = [...realWalk(raw, steps), { id: 'cover', state: cover >= L.confirmCover ? 'pass' : 'fail', text: `Stayed on ${Math.round(cover * 100)}% of the path` }, { id: 'ends', state: start <= L.confirmStart && end <= L.confirmEnd ? 'pass' : 'fail', text: start > L.confirmStart ? 'Did not start at the gate' : end > L.confirmEnd ? 'Did not reach the tower' : 'Started at the gate and reached the tower' }];
  const turns = line.turns(), made = turnsMade(line, turns, walk);
  if (turns.length) checks.push({ id: 'turns', state: made === turns.length ? 'pass' : 'fail', text: made === turns.length ? 'Made every turn' : `Did not make turn ${made + 1} of ${turns.length}` });
  return { ok: checks.every((c) => c.state !== 'fail'), cover, checks };
}
