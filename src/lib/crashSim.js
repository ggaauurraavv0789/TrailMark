// Pretend rides for the Impact check-in: phone sensors at 60 readings a second, GPS once a second, and steps.
// Used by the two tests in the side menu and by test/crash-sim.test.js. The sizes of bumps and falls are our guesses, not measured on a bike.
import { rng } from './sim.js';

const DT = 1000 / 60, rad = Math.PI / 180;
const rot = (v, ax, deg) => { const c = Math.cos(deg * rad), s = Math.sin(deg * rad), d = (v.x * ax.x + v.y * ax.y + v.z * ax.z) * (1 - c); return { x: v.x * c + (ax.y * v.z - ax.z * v.y) * s + ax.x * d, y: v.y * c + (ax.z * v.x - ax.x * v.z) * s + ax.y * d, z: v.z * c + (ax.x * v.y - ax.y * v.x) * s + ax.z * d }; };

/** A phone on a mount (or in a hand). `down` is gravity in the phone's own directions. */
class Phone {
  constructor(seed, out) {
    this.r = rng(1 + (seed * 7919) % 2147483640); for (let i = 0; i < 5; i++) this.r(); this.out = out; this.t = 1e6; this.v = this.shown = 0; this.gps = true; this.steps = []; this.slip = 0;
    this.sensor = this.r() < 0.1 ? 4 : this.r() < 0.5 ? 8 : 16;                     // g: the most one axis of this phone can read
    this.gyro = this.r() > 0.1; this.counts = this.r() > 0.15; this.nextFix = this.t;
    const a = this.u(20, 70) * rad; this.down = { x: 0, y: Math.sin(a), z: Math.cos(a) }; this.side = { x: 0, y: -Math.cos(a), z: Math.sin(a) }; this.pulses = []; this.turning = null;
    this.engine = this.u(0.03, 0.2); this.road = this.u(0.05, 0.2);
  }
  u(a, b) { return a + (b - a) * this.r(); }
  n() { return Math.sqrt(-2 * Math.log(this.r() + 1e-9)) * Math.cos(6.283 * this.r()); }
  any() { const v = { x: this.n(), y: this.n(), z: this.n() }, m = Math.hypot(v.x, v.y, v.z); return { x: v.x / m, y: v.y / m, z: v.z / m }; }
  /** A bump: half a sine wave of `g` lasting `ms`, along `dir` (default up), after `wait` ms. */
  hit(g, ms, dir = this.down, wait = 0) { this.pulses.push({ t: this.t + wait, ms, g, dir: { ...dir } }); }
  /** Turns the phone by `deg` around `ax` within `ms`. */
  turn(deg, ms, ax = this.roll()) { this.turning = { left: deg, per: deg / (ms / DT), rate: deg / (ms / 1000), ax }; }
  roll() { return { x: this.down.y * this.side.z - this.down.z * this.side.y, y: this.down.z * this.side.x - this.down.x * this.side.z, z: this.down.x * this.side.y - this.down.y * this.side.x }; }   // level, so all of it is tilt
  /** Goes on for `secs`. to: speed to reach by the end. shake: g. fall: no gravity is felt. push: a steady force, such as braking. */
  go(secs, { to = this.v, shake = null, fall = false, push = null, walk = false, each } = {}) {
    const n = Math.round((secs * 1000) / DT), dv = (to - this.v) / n; let foot = 0;
    for (let i = 0; i < n; i++) {
      this.t += DT; this.v += dv; each?.(i / n);
      let spin = this.n() * 3;
      if (this.turning) { const q = this.turning, d = Math.abs(q.left) < Math.abs(q.per) ? q.left : q.per; this.down = rot(this.down, q.ax, d); this.side = rot(this.side, q.ax, d); q.left -= d; spin = Math.abs(q.rate); if (Math.abs(q.left) < 1e-6) this.turning = null; }
      if (walk && this.t > foot) { foot = this.t + this.u(480, 600); this.hit(this.u(0.2, 1.1) * (this.r() < 0.03 ? 2.5 : 1), 90); if (this.counts) this.steps.push(this.t); }
      const s = shake ?? this.engine + this.road * Math.min(1.5, this.v / 8), k = fall ? 0.05 : 1, a = { x: this.down.x * k + this.n() * s, y: this.down.y * k + this.n() * s, z: this.down.z * k + this.n() * s };
      if (push) { a.x += this.side.x * push; a.y += this.side.y * push; a.z += this.side.z * push; }
      this.pulses = this.pulses.filter((p) => this.t < p.t + p.ms);
      for (const p of this.pulses) if (this.t >= p.t) { const g = p.g * Math.sin((Math.PI * (this.t - p.t)) / p.ms); a.x += p.dir.x * g; a.y += p.dir.y * g; a.z += p.dir.z * g; }
      for (const c of ['x', 'y', 'z']) a[c] = Math.max(-this.sensor, Math.min(this.sensor, a[c]));
      this.out.motion(this.t, a.x, a.y, a.z, this.gyro ? Math.abs(spin) : null);
      this.shown += (this.v - this.shown) * (DT / 900);                              // GPS speed follows about a second late
      if (this.t >= this.nextFix) { this.nextFix += 1000; if (this.gps) this.out.fix(this.t, { lat: 28.6129, lng: 77.2295, acc: 6, speed: Math.max(0, this.shown + this.n() * 0.25) }); }
      if (i % 15 === 0) this.out.tick(this.t, this.steps.length || walk ? this.steps.filter((x) => this.t - x < 8000).length : this.counts ? 0 : null);
    }
  }
  ride(kmh, secs = this.u(8, 14)) { this.go(3, { to: kmh / 3.6 }); this.go(secs); }
  stop(secs = this.u(2, 4)) { this.go(secs, { to: 0 }); }
}

const pothole = (p, kmh) => { const g = p.u(0.8, 1.2 + kmh * 0.09); p.hit(g, p.u(25, 60)); p.hit(-0.6 * g, 60, p.down, 70); p.hit(0.5 * g, 60, p.down, 150); p.turn(p.u(-12, 12), 80); };
const slipping = (p) => { if (p.r() < 0.05) p.turn(p.u(-40, 40), 200); };
const offMount = (p) => { p.turn(p.u(30, 110), p.u(500, 1200), p.any()); p.go(1.4, { shake: 0.12 }); };
const tumble = (p, ms) => p.turn(p.u(180, 900), ms, p.any());

/** Rides that must not reach the countdown. */
export const FALSE_ALARMS = {
  'Potholes, 10 to 60 km/h': (p) => { const v = p.u(10, 60); p.ride(v); for (let i = 0; i < 3; i++) { pothole(p, v); slipping(p); if (p.r() < 0.3) p.go(1.5, { to: p.v * 0.4 }); p.go(p.u(3, 7)); } p.go(12, { to: v / 3.6 }); },
  'Speed breakers, 10 to 60 km/h': (p) => { const v = p.u(10, 60); p.ride(v); for (let i = 0; i < 2; i++) { const g = p.u(0.5, 1 + v * 0.05); p.turn(p.u(5, 18), 150); p.hit(g, 110); p.hit(g * p.u(0.7, 1.2), 110, p.down, 260); p.go(0.3); p.turn(-p.u(5, 18), 200); slipping(p); p.go(p.u(4, 8)); } p.go(12); },
  'Hard braking to a stop': (p) => { const v = p.u(20, 60), g = p.u(0.5, 0.9); p.ride(v); p.hit(p.u(0.5, 2.5), 60, p.side); p.go(v / 3.6 / (g * 9.81), { to: 0, push: g }); p.hit(p.u(0.3, 1), 150, p.side); p.go(p.u(15, 25)); },
  'Stopping at a signal': (p) => { p.ride(p.u(15, 50)); p.stop(); p.go(p.u(14, 30)); p.ride(30, 6); },
  'Phone dropped while standing': (p) => { p.ride(p.u(15, 50)); p.stop(); p.go(p.u(2, 15)); offMount(p); p.go(p.u(1, 8), { shake: 0.08 }); tumble(p, 450); p.go(p.u(0.35, 0.5), { fall: true }); p.hit(p.u(4, 18), 20, p.any()); p.turn(p.u(20, 160), 250, p.any()); p.go(p.u(1.5, 8), { shake: 0.01 }); p.turn(p.u(60, 120), 900, p.any()); p.go(15, { shake: 0.1 }); },
  'Phone tossed on a seat': (p) => { p.ride(p.u(15, 50)); p.stop(); p.go(p.u(1, 12)); offMount(p); p.turn(p.u(60, 220), 400, p.any()); p.go(0.35, { fall: true }); p.hit(p.u(2, 7), 45, p.any()); p.hit(p.u(1, 3), 45, p.any(), 250); p.go(20, { shake: 0.01 }); },
  'Phone put in a pocket': (p) => { p.ride(p.u(15, 50)); p.stop(); p.go(p.u(0.5, 8)); offMount(p); p.turn(p.u(60, 150), 700, p.any()); p.hit(p.u(0.5, 3.2), 60, p.any(), 400); p.go(1.2, { shake: 0.25 }); p.go(18, { shake: 0.05 }); },
  'Bumpy unpaved road': (p) => { const v = p.u(10, 35); p.ride(v, 3); p.road *= 2; for (let i = 0; i < 14; i++) { pothole(p, v * p.u(0.6, 1.6)); slipping(p); p.go(p.u(0.6, 2.5), { to: (v / 3.6) * p.u(0.5, 1.2) }); } p.stop(); p.go(14); },
  'Walking after parking': (p) => { p.ride(p.u(15, 50)); p.stop(); p.go(p.u(1, 6)); offMount(p); p.go(22, { to: 1.3, shake: 0.1, walk: true }); },
};
const slide = (p, lost) => { const v = p.v; if (lost) p.gps = false; p.go(p.u(0.4, 2.5), { to: v * 0.1, shake: 0.5 }); p.v = 0; };
const fallOver = (p) => { const g = Math.exp(Math.log(7) + 0.45 * p.n()); p.hit(g, p.u(20, 60), p.any()); p.hit(g * p.u(0.3, 0.9), p.u(20, 60), p.any(), p.u(150, 500)); p.turn((p.r() < 0.5 ? -1 : 1) * (80 + 10 * p.n()), p.u(300, 800)); };
const lie = (p) => { if (p.r() < 0.3) p.go(p.u(3, 20), { shake: 0.06 }); p.go(20, { shake: 0.015 }); };            // sometimes the engine is still running
/** Crashes that must reach the countdown. */
export const CRASHES = {
  'Fall at 15 to 60 km/h, then lying still': (p) => { p.ride(p.u(15, 60)); if (p.r() < 0.5) p.go(p.u(0.2, 1), { to: p.v * 0.7, push: 0.7 }); fallOver(p); slide(p); lie(p); },
  'Crash and GPS is lost': (p) => { p.ride(p.u(15, 60)); fallOver(p); slide(p, true); lie(p); },
  'Crash, phone thrown away': (p) => { p.ride(p.u(15, 60)); p.hit(p.u(3, 14), p.u(20, 60), p.any()); tumble(p, 900); p.go(p.u(0.3, 0.8), { fall: true, to: p.v * 0.5 }); for (let i = 0; i < 3; i++) { p.hit(p.u(3, 16) / (i + 1), 20, p.any()); p.go(p.u(0.2, 0.5), { to: p.v * 0.4, shake: 0.4 }); } p.v = 0; p.go(20, { shake: 0.01 }); },
};
/** Not the rider's fault and not a crash: reported only. The rider can cancel. */
export const REPORTED = {
  'Phone falls off the mount, riding': (p) => { p.ride(p.u(15, 50)); const back = p.u(4, 25); tumble(p, 600); p.go(0.45, { fall: true }); for (let i = 0; i < 3; i++) { p.hit(p.u(4, 18) / (i + 1), 20, p.any()); p.go(p.u(0.2, 0.5), { to: p.v * 0.3, shake: 0.4 }); } p.v = 0; p.go(back, { shake: 0.01 }); p.turn(p.u(60, 120), 900, p.any()); p.go(14, { shake: 0.1 }); },
  'Bump tips the mount over, rider stops': (p) => { const v = p.u(20, 50); p.ride(v); p.hit(p.u(3, 6), 40); p.turn(p.u(50, 90), 300); p.stop(p.u(3, 6)); p.go(p.u(2, 10)); p.turn(-p.u(50, 90), 900); p.go(14); },
};
/** The two tests in the side menu. */
export const TEST_RIDES = { pothole: (p) => { p.sensor = 16; p.ride(40, 6); p.hit(4.5, 45); p.hit(-2, 60, p.down, 70); p.turn(8, 80); p.go(14); }, crash: (p) => { p.sensor = 16; p.gyro = true; p.ride(40, 6); p.hit(8, 45, p.any()); p.turn(85, 500); slide(p); p.go(30, { shake: 0.015 }); } };
/** Plays one ride into `out` (motion, fix, tick). */
export function play(ride, seed, out) { const p = new Phone(seed, out); ride(p); return p.t; }
