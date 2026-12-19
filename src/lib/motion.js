// Is the person walking, and which way? Steps decide when the phone counts them, because GPS wanders while you stand.
// While walking the arrow uses the GPS direction, standing still the phone's compass.
import { metres, bearing } from './geo.js';
import { LIMITS as L } from './limits.js';

const rad = Math.PI / 180;

export class Motion {
  constructor() { this.moving = this.far = false; this.v = null; this.vec = null; this.trail = []; }

  /**
   * f: the GPS reading; n: the smoothed position, or null when the reading was dropped.
   * steps: steps taken in the last `stepSecs` seconds, or null when this phone counts none.
   * Returns { moving, speed, sure, rough, course }. sure: really moving, so a warning may be given. rough: the phone gave no direction.
   */
  update(f, n, steps = null) {
    if (!n) return this.now();
    this.trail.push(n); while (this.trail.length > 2 && n.t - this.trail[0].t > 15000) this.trail.shift();
    const told = Number.isFinite(f.speed) && f.speed >= 0, v = told ? f.speed : this.measured(n);
    this.speed = v; this.v = this.v == null ? v : (this.v + v) / 2;
    const was = this.moving;
    this.moving = this.v > (was ? L.stillSpeed : L.moveSpeed);
    if (steps != null && steps < L.stepsWalking && this.v <= L.rideSpeed) this.moving = false;
    if (this.moving) this.movedAt = n.t; else if (n.t - (this.movedAt ?? -Infinity) > L.stopSecs * 1000) this.far = false;
    if (this.moving && !this.far) this.far = steps != null || this.realMove(n);
    if (!this.moving) return this.now();
    if (!was) this.vec = null;                                       // a new walk: forget the old direction
    this.rough = !(told && f.speed > L.stillSpeed && Number.isFinite(f.course));      // worked out from positions, so less sure
    const deg = this.rough ? this.pathDirection(n) : f.course;
    if (deg != null) {
      const x = Math.sin(deg * rad), y = Math.cos(deg * rad), k = this.vec ? L.courseMix : 1, o = this.vec || { x, y };
      this.vec = { x: o.x + (x - o.x) * k, y: o.y + (y - o.y) * k };
    }
    return this.now();
  }
  now() { return { moving: this.moving, speed: this.speed ?? 0, sure: this.moving && this.far, rough: !!this.rough, course: this.vec ? (Math.atan2(this.vec.x, this.vec.y) / rad + 360) % 360 : null }; }

  /** Speed from where they were about 8 seconds ago, for phones that do not give one. */
  measured(n) { const a = this.trail.find((p) => n.t - p.t <= 8000) || this.trail[0], s = (n.t - a.t) / 1000; return s >= 3 ? metres(a, n) / s : 0; }
  /** Without steps: has the average position moved far enough? GPS wandering around one place averages out. */
  realMove(n) {
    const mean = (from, to) => { const a = this.trail.filter((p) => n.t - p.t >= from * 1000 && n.t - p.t <= to * 1000); return a.length ? { lat: a.reduce((s, p) => s + p.lat, 0) / a.length, lng: a.reduce((s, p) => s + p.lng, 0) / a.length } : null; };
    const now = mean(0, 2), then = mean(L.realSecs - 2, L.realSecs);
    return !!now && !!then && metres(then, now) >= L.realMove;
  }
  /** Direction from the last place at least a few metres away. */
  pathDirection(n) { for (let i = this.trail.length - 2; i >= 0; i--) if (metres(this.trail[i], n) >= L.courseStep) return bearing(this.trail[i], n); return null; }
}

/**
 * Which person to show on the map: 'stand', 'walk' or 'run'. The middle speed of the last seconds decides, so one bad reading changes
 * nothing, and a new one must last a moment before it is shown, so it does not flicker.
 */
export class Gait {
  constructor() { this.last = []; this.want = this.shown = 'stand'; this.since = 0; }
  /** m: what Motion said; t: time of the reading in ms. */
  update({ moving, speed }, t) {
    const want = this.wanted(moving, speed, t);
    if (want !== this.want) { this.want = want; this.since = t; }
    if (want !== this.shown && t - this.since >= (want === 'stand' || (want === 'walk' && this.shown === 'stand') ? L.gaitStep : L.gaitHold) * 1000) this.shown = want;
    return this.shown;
  }
  wanted(moving, speed, t) {
    if (!moving) { this.last = []; return 'stand'; }
    this.last.push({ t, v: speed }); while (t - this.last[0].t > L.gaitSecs * 1000) this.last.shift();
    const v = this.last.map((x) => x.v).sort((a, b) => a - b), mid = v[v.length >> 1];
    return mid > (this.shown === 'run' ? L.walkAgain : L.runSpeed) ? 'run' : 'walk';
  }
}

/**
 * Remembers when steps came in. Android's step counter gives a total, sometimes late; its step detector gives one event per step, sooner.
 * recent(): steps in the last few seconds, or null until the phone has shown that it counts steps at all.
 */
export class StepLog {
  constructor() { this.total = null; this.counted = []; this.felt = []; }
  count(n, t = Date.now()) { if (this.total != null && n > this.total) this.counted.push({ t, n: n - this.total }); this.total = n; }
  step(t = Date.now()) { this.felt.push({ t, n: 1 }); }
  recent(t = Date.now()) {
    if (!this.counted.length && !this.felt.length) return null;
    const last = (a) => { while (a.length > 1 && t - a[0].t > 60000) a.shift(); return a.reduce((s, x) => s + (t - x.t < L.stepSecs * 1000 ? x.n : 0), 0); };
    return Math.max(last(this.counted), last(this.felt));
  }
}

/** The direction to draw and to speak from: walking direction when moving, compass when standing. */
export const facingOf = ({ moving, course } = {}, compass) => (moving && course != null ? course : compass ?? course ?? null);
