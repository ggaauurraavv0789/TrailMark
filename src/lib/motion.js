// Which way is the person going? While walking: the GPS direction. Standing still: the phone's compass.
import { metres, bearing } from './geo.js';
import { LIMITS as L } from './limits.js';

const rad = Math.PI / 180;

export class Motion {
  constructor() { this.moving = false; this.v = null; this.vec = null; this.trail = []; }

  /** f: the GPS reading; n: the smoothed position, or null when the reading was dropped. Returns { moving, course }. */
  update(f, n) {
    if (!n) return this.now();
    this.trail.push(n); while (this.trail.length > 2 && n.t - this.trail[0].t > 15000) this.trail.shift();
    const told = Number.isFinite(f.speed) && f.speed >= 0, v = told ? f.speed : this.measured(n);
    this.v = this.v == null ? v : (this.v + v) / 2;
    const was = this.moving;
    this.moving = this.v > (was ? L.stillSpeed : L.moveSpeed);
    if (!this.moving) return this.now();
    if (!was) this.vec = null;                                       // a new walk: forget the old direction
    const deg = told && f.speed > L.stillSpeed && Number.isFinite(f.course) ? f.course : this.pathDirection(n);
    if (deg != null) {
      const x = Math.sin(deg * rad), y = Math.cos(deg * rad), k = this.vec ? L.courseMix : 1, o = this.vec || { x, y };
      this.vec = { x: o.x + (x - o.x) * k, y: o.y + (y - o.y) * k };
    }
    return this.now();
  }
  now() { return { moving: this.moving, course: this.vec ? (Math.atan2(this.vec.x, this.vec.y) / rad + 360) % 360 : null }; }

  /** Speed from where they were about 8 seconds ago, for phones that do not give one. */
  measured(n) { const a = this.trail.find((p) => n.t - p.t <= 8000) || this.trail[0], s = (n.t - a.t) / 1000; return s >= 3 ? metres(a, n) / s : 0; }
  /** Direction from the last place at least a few metres away. */
  pathDirection(n) { for (let i = this.trail.length - 2; i >= 0; i--) if (metres(this.trail[i], n) >= L.courseStep) return bearing(this.trail[i], n); return null; }
}

/** The direction to draw and to speak from: walking direction when moving, compass when standing. */
export const facingOf = ({ moving, course } = {}, compass) => (moving && course != null ? course : compass ?? course ?? null);
