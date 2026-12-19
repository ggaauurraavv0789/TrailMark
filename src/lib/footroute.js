// The way back to the path when someone has left it: a walking route over streets, or a straight line.
// Streets come from the FOSSGIS server (routing.openstreetmap.de), which is shared and free, so we ask rarely:
// only when off the path, and at most once every 20 seconds for the whole app.
import { Line, metres } from './geo.js';
import { LIMITS as L } from './limits.js';

export const SERVER = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot/';
let lastAsk = -Infinity;                                  // shared by every screen, and by Ride mode
/** The one request every 20 seconds that the whole app may make, walking or riding. */
export const slot = { free: (t) => t - lastAsk >= L.routeEvery * 1000, take: (t) => { lastAsk = t; } };
export const resetAsk = () => { lastAsk = -Infinity; };   // for tests
export const spot = (p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`;

/** Asks for a walking route. Returns its points, or throws. */
export async function askRoute(from, to, { fetchFn = fetch, signal } = {}) {
  const res = await fetchFn(`${SERVER}${spot(from)};${spot(to)}?overview=full&geometries=geojson`, { signal });
  if (!res.ok) throw new Error(`route ${res.status}`);
  const d = await res.json(), c = d?.code === 'Ok' && d.routes?.[0]?.geometry?.coordinates;
  if (!Array.isArray(c) || c.length < 2 || c.length > 5000 || !c.every((x) => Number.isFinite(x?.[0]) && Number.isFinite(x?.[1]))) throw new Error('no route');
  return c.map(([lng, lat]) => ({ lat, lng }));
}

export class FootRoute {
  constructor({ fetchFn, now = Date.now, onRoute = () => {} } = {}) { this.fetchFn = fetchFn; this.now = now; this.onRoute = onRoute; this.line = null; this.stop = null; }

  /** The line to draw now from `me` to `to` (the rejoin point). online=false never asks. */
  way(me, to, online) {
    const n = this.line?.near(me);
    if (n && n.off <= L.routeStray) return { streets: true, points: [me, ...this.line.pts.filter((_, i) => this.line.s[i] > n.at)] };
    this.line = null;
    if (online && !this.stop && slot.free(this.now())) this.ask(me, to);
    return { streets: false, points: [me, to] };
  }
  async ask(me, to) {
    slot.take(this.now());
    const c = this.stop = new AbortController(), timer = setTimeout(() => c.abort(), L.routeWait * 1000);
    try {
      const pts = [me, ...await askRoute(me, to, { fetchFn: this.fetchFn, signal: c.signal }), to].filter((p, i, a) => !i || metres(a[i - 1], p) > 0.5);
      if (c.signal.aborted || pts.length < 2) return;
      const line = new Line(pts.map(({ lat, lng }) => ({ lat, lng })));
      if (line.len > L.routeMax * metres(me, to) + 150) return;   // the street map does not know the way in
      this.line = line; this.onRoute();
    } catch { /* offline, slow or no route: the straight line stays */ } finally { clearTimeout(timer); if (this.stop === c) this.stop = null; }
  }
  /** Back on the path, or leaving the screen. */
  clear() { this.stop?.abort(); this.stop = null; this.line = null; }
}
