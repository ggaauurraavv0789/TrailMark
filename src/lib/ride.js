// Ride mode: the way to the gate by road, with turn-by-turn steps. Riders take no steps, so only GPS speed and movement count here.
// Roads come from the same shared, free FOSSGIS server as the walking route (footroute.js), with the car profile, the closest to a
// motorbike. One request in 20 seconds for the whole app, and never when offline.
import { Line, bearing, metres, turnAngle } from './geo.js';
import { LIMITS as L } from './limits.js';
import { slot, spot } from './footroute.js';

export const CAR_SERVER = 'https://routing.openstreetmap.de/routed-car/route/v1/driving/';
const SKIP = ['depart', 'arrive', 'new name', 'notification', 'merge', 'exit roundabout', 'exit rotary'];

/** What a rider must do at one step of the answer: left, right, keepLeft, keepRight, back or round. Null when they just go on. */
function sideOf({ type, modifier = '', exit }) {
  if (SKIP.includes(type)) return null;
  if ((type === 'roundabout' || type === 'rotary') && exit) return 'round';
  if (modifier === 'uturn') return 'back';
  const side = modifier.endsWith('left') ? 'left' : modifier.endsWith('right') ? 'right' : null;
  if (!side) return null;
  const slight = modifier.startsWith('slight') || ['fork', 'on ramp', 'off ramp'].includes(type);
  return slight ? side === 'left' ? 'keepLeft' : 'keepRight' : side;
}

/** Reads the server's answer. Returns { line, steps: [{ at, side, road, exit }], times: [{ at, secs }], secs }, or throws. */
export function readRide(d) {
  const r = d?.code === 'Ok' && d.routes?.[0], c = r && r.geometry?.coordinates;
  if (!Array.isArray(c) || c.length < 2 || c.length > 20000 || !c.every((x) => Number.isFinite(x?.[0]) && Number.isFinite(x?.[1]))) throw new Error('no route');
  const line = new Line(c.map(([lng, lat]) => ({ lat, lng }))), steps = [], times = []; let gone = 0;
  if (!(line.len > 0)) throw new Error('no route');
  for (const s of (r.legs || []).flatMap((x) => x.steps || [])) {
    const m = s.maneuver || {}, [lng, lat] = m.location || [], guess = Math.min(line.len, gone);
    // The place on our line. The distance so far keeps a road used twice apart.
    const at = Number.isFinite(lat) && Number.isFinite(lng) ? line.near({ lat, lng }, guess * 0.98 - 20, guess * 1.02 + 20).at : guess;
    times.push({ at, secs: Number(s.duration) || 0 }); gone += Number(s.distance) || 0;
    const side = sideOf(m); if (side) steps.push({ at, side, road: String(s.name || s.ref || '').slice(0, 60), exit: m.exit });
  }
  return { line, steps, times, secs: Number(r.duration) || 0 };
}

/** Some phones give no speed. Without one the smoothed position trails far behind at road speed, so work it out over the last seconds. */
export class Speed {
  constructor() { this.last = []; }
  add(f) {
    if (Number.isFinite(f.speed) && f.speed >= 0) return f;
    if (f.acc <= L.maxAcc) { this.last.push(f); while (this.last.length > 2 && f.t - this.last[0].t > 5000) this.last.shift(); }
    const a = this.last[0], s = a ? (f.t - a.t) / 1000 : 0;
    return { ...f, speed: s >= 2 ? Math.min(L.maxSpeed, metres(a, f) / s) : undefined };
  }
}

/** Asks for a road route with steps. */
export async function askRide(from, to, { fetchFn = fetch, signal } = {}) {
  const res = await fetchFn(`${CAR_SERVER}${spot(from)};${spot(to)}?overview=full&geometries=geojson&steps=true`, { signal });
  if (!res.ok) throw new Error(`route ${res.status}`);
  return readRide(await res.json());
}

/**
 * Guides a ride to `gate`. route: a route that is already known, for the sample. update() with each smoothed position, `moving` and `course` from Motion (without steps) and online.
 * Returns { state, at, left, secs, turn, shown, behind, gateFar, arrived, trip }:
 * state: 'route' on the road route; 'asking' while a route is on its way; 'offline' or 'failed' without one; 'end' where the road stops.
 * In every state but 'route' the screen shows an arrow towards the gate. off: they have left the last route.
 */
export class Ride {
  constructor(gate, { fetchFn, now = Date.now, onRoute = () => {}, route = null } = {}) { this.gate = gate; this.fetchFn = fetchFn; this.now = now; this.onRoute = onRoute; this.trip = 0; this.drop(); this.off = false; this.failed = false; this.near = 0; this.stop = null; this.arrived = false; this.closed = false; if (route) { this.route = route; this.trip = 1; } }
  drop() { this.route = null; this.at = 0; this.max = 0; this.bad = 0; this.ended = false; }

  update(p, online) {
    const far = metres(p, this.gate);
    this.near = far <= L.rideArrive ? this.near + 1 : 0;
    if (this.near >= L.rideArriveCount) { this.arrived = true; this.clear(); }
    if (!this.arrived && this.route) this.follow(p, far);
    if (!this.arrived && !this.route && online && !this.stop && slot.free(this.now())) this.ask(p);
    return this.result(p, far, online);
  }

  follow(p, far) {
    const line = this.route.line, gap = metres(line.at(line.len), this.gate);
    let n = line.near(p, this.at - L.rideBack, this.at + L.rideAhead);
    if (this.ended) { if (far > gap + L.rideEndStray) this.drop(); return; }                     // past the end of the road: only the arrow
    if (n.off > L.rideOff) {
      if (p.moving === false) return;                                                            // standing in weak GPS is not leaving the route
      if (++this.bad < L.rideOffCount) return;
      n = line.nearAhead(p, this.at);                                                            // joined it again further on?
      if (n.off > L.rideOff) { this.drop(); this.off = true; return; }
    }
    this.bad = 0; this.at = n.at; this.max = Math.max(this.max, n.at); this.off = false;
    if (this.max - this.at > L.rideBack * 0.75) { this.drop(); this.off = true; return; }        // riding back along it
    if (line.len - this.at <= L.rideEnd) this.ended = true;
  }

  async ask(p) {
    slot.take(this.now());
    const c = this.stop = new AbortController(), timer = setTimeout(() => c.abort(), L.routeWait * 1000); let route = null;
    try { route = await askRide(p, this.gate, { fetchFn: this.fetchFn, signal: c.signal }); if (c.signal.aborted) route = null; } catch { /* offline, slow or no route: the arrow stays */ }
    clearTimeout(timer); if (this.closed || this.stop !== c) return;
    this.stop = null; this.failed = !route;
    if (route) { this.drop(); this.off = false; this.route = route; this.trip++; }
    this.onRoute();
  }
  clear() { this.closed = true; this.stop?.abort(); this.stop = null; }

  result(p, far, online) {
    const r = this.route, base = { gateFar: far, arrived: this.arrived, off: this.off, trip: this.trip, at: this.at, shown: { lat: p.lat, lng: p.lng } };
    if (!r || this.ended) return { ...base, state: r ? 'end' : !online ? 'offline' : this.stop || !this.failed ? 'asking' : 'failed', left: far, secs: null, turn: null, behind: false };
    const { line, steps, times } = r, gap = metres(line.at(line.len), this.gate), turn = steps.find((s) => s.at > this.at + L.ridePassed);
    const secs = times.reduce((sum, t, i) => { const to = times[i + 1]?.at ?? line.len, w = to - t.at; return sum + (w > 0 ? t.secs * Math.max(0, Math.min(1, (to - this.at) / w)) : to > this.at ? t.secs : 0); }, 0);
    const behind = this.at < L.rideBehind && p.moving !== false && Number.isFinite(p.course) && Math.abs(turnAngle(bearing(line.at(this.at), line.at(this.at + 15)), p.course)) > 120;
    return { ...base, state: 'route', left: line.len - this.at + gap, secs, turn: turn && { ...turn, in: turn.at - this.at }, behind, shown: this.bad ? base.shown : line.at(this.at) };
  }
}
