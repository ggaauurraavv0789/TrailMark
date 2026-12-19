// Impact check-in (prototype): notices a possible crash while riding and asks the rider if they are safe. It does not replace 112.
// Pure logic, no sensors and no phone calls here. Times are in ms, speeds in m/s, acceleration in g (a phone at rest reads 1 g).
export const GUARD = {
  bucket: 50,         // ms: readings are joined into 20 a second, keeping the highest peak of each
  speed: 3.3,         // m/s: riding at least this fast...
  speedSecs: 5,       // s: ...within the last seconds
  stoppedFixes: 2,    // GPS readings in a row below `still` just before the bump: the rider had already stopped
  spike: 3.2,         // g
  tilt: 60,           // degrees: change in which way is down
  spin: 120,          // degrees turned in any direction after the bump (gyroscope): a tumbling phone may land the way it started
  tiltSecs: 3,        // s: after the bump, to see either of them
  verifySecs: 10,     // s
  still: 1.5,         // m/s: slower than this is stopped
  riding: 2.2,        // m/s: about 8 km/h, still riding
  ridingFrom: 6,      // s: after the bump. GPS speed needs a few seconds to fall after a crash
  steps: 4,           // steps that count as walking
  handled: 45,        // degrees turned after it had come to rest: someone picked it up
  quiet: 0.08,        // g: a phone lying still moves less than this
  countdown: 20,      // s
  cooldown: 120,      // s: after "I'm safe"
};
export const STATES = ['IDLE', 'ARMED', 'VERIFYING', 'COUNTDOWN', 'ESCALATED'];

const size = (v) => Math.hypot(v.x, v.y, v.z);
/** Degrees between two directions. */
export const angle = (a, b) => { const m = size(a) * size(b); return m ? (Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y + a.z * b.z) / m))) * 180) / Math.PI : 0; };

/**
 * IDLE → ARMED → VERIFYING → COUNTDOWN → ESCALATED. Feed it motion(), fix() and tick(); it calls on(state, incident).
 * An incident is { id, t, pos, outcome, peak, turned }. Outcomes: 'riding', 'walked', 'picked up', 'moving' (all "Bump ignored"), 'safe', 'sent'.
 */
export class CrashGuard {
  constructor({ on = () => {}, limits } = {}) { this.on = on; this.L = { ...GUARD, ...limits }; this.state = 'IDLE'; this.clear(); this.quietUntil = -Infinity; this.fixes = []; }
  clear() { this.past = []; this.b = null; this.bump = null; this.rest = null; this.lifted = 0; }

  arm() { if (this.state === 'IDLE') { this.clear(); this.go('ARMED'); } }
  /** Off. A countdown that is running is ended too, so it is only called when the ride is over or the rider switches it off. */
  disarm() { this.clear(); this.fixes = []; this.incident = null; if (this.state !== 'IDLE') this.go('IDLE'); }
  go(state) { this.state = state; this.on(state, this.incident); }

  /** A GPS reading: { lat, lng, acc, speed }. The last one is kept as the last known position. */
  fix(t, f) {
    this.last = { ...f, seen: t };
    if (Number.isFinite(f.speed)) { this.fixes.push({ t, v: f.speed }); while (this.fixes.length > 2 && t - this.fixes[0].t > 30000) this.fixes.shift(); }
  }

  /** Acceleration with gravity, in g, and how fast the phone turns in degrees a second (null without a gyroscope). */
  motion(t, x, y, z, turn = null) {
    if (this.state !== 'ARMED' && this.state !== 'VERIFYING') return;
    if (![x, y, z].every(Number.isFinite)) return;
    let b = this.b;
    if (b && t - b.t > 1000) { this.past = []; this.bump = null; b = null; }            // the sensor paused: nothing before this counts
    if (b && t - b.t >= this.L.bucket) { this.reading({ t: b.t, x: b.x / b.n, y: b.y / b.n, z: b.z / b.n, peak: b.peak, turn: b.turn / b.n }); b = null; }
    b ||= { t, x: 0, y: 0, z: 0, n: 0, peak: 0, turn: 0 };
    b.x += x; b.y += y; b.z += z; b.n++; b.peak = Math.max(b.peak, Math.hypot(x, y, z)); b.turn += turn || 0; this.b = b;
  }

  /** Average direction of "down" between two times, or null. In free fall there is no down. */
  down(from, to) {
    const m = { x: 0, y: 0, z: 0 }; let n = 0;
    for (let i = this.past.length - 1; i >= 0 && this.past[i].t >= from; i--) { const p = this.past[i]; if (p.t <= to) { m.x += p.x; m.y += p.y; m.z += p.z; n++; } }
    if (!n) return null;
    m.x /= n; m.y /= n; m.z /= n; return size(m) > 0.5 ? m : null;
  }

  reading(r) {
    const L = this.L; this.past.push(r); if (this.past.length > 120) this.past.splice(0, 20);   // at least 5 seconds
    if (this.state === 'VERIFYING') { this.watch(r.t); return; }
    if (!this.bump) {
      if (r.peak < L.spike || r.t < this.quietUntil || !this.wasRiding(r.t)) return;
      const ref = this.down(r.t - 2500, r.t - 300); if (!ref) return;
      this.bump = { t: r.t, ref, peak: r.peak, spun: 0, turned: 0 }; return;
    }
    const b = this.bump; b.peak = Math.max(b.peak, r.peak); b.spun += (r.turn * L.bucket) / 1000;
    const now = r.t - b.t >= 500 ? this.down(r.t - 450, r.t) : null; if (now) b.turned = Math.max(b.turned, angle(b.ref, now));
    if (b.turned >= L.tilt || b.spun >= L.spin) {
      this.incident = { id: `${Math.round(r.t)}-${Math.random().toString(36).slice(2, 8)}`, t: b.t, pos: this.last || null, outcome: null, peak: b.peak, turned: b.turned };
      this.checkFrom = r.t; this.rest = null; this.lifted = 0; this.go('VERIFYING');
    } else if (r.t - b.t > L.tiltSecs * 1000) { this.lastBump = b; this.bump = null; }   // kept for the test screen
  }
  wasRiding(t) {
    const L = this.L, f = this.fixes;
    if (!f.some((x) => t - x.t <= L.speedSecs * 1000 && x.v >= L.speed)) return false;
    return !(f.length >= L.stoppedFixes && f.slice(-L.stoppedFixes).every((x) => x.v < L.still));
  }

  /** While checking: has someone picked the phone up after it had come to rest? */
  watch(t) {
    const since = t - this.bump.t; if (since < 4500) return;
    this.rest ||= this.down(t - 1000, t);
    const now = this.down(t - 450, t); this.lifted = this.rest && now && angle(this.rest, now) >= this.L.handled ? this.lifted + 1 : 0;
    if (this.lifted >= 10) this.ignore('picked up');
  }
  /** Is the phone lying still? */
  still(t) {
    const p = this.past.filter((x) => x.t >= t - 5000); if (p.length < 20) return true;                  // no readings: it cannot say it moved
    const s = p.map(size), mean = s.reduce((a, b) => a + b, 0) / s.length;
    return Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / s.length) < this.L.quiet;
  }

  /** Call a few times a second. steps: steps in the last 8 seconds, or null when this phone counts none. */
  tick(t, steps = null) {
    const L = this.L;
    if (this.state === 'COUNTDOWN') { if (t >= this.until) this.escalate(); return; }
    if (this.state !== 'VERIFYING') return;
    const since = t - this.checkFrom, after = this.fixes.filter((f) => f.t >= this.bump.t + L.ridingFrom * 1000);
    if (after.length >= 2 && after.slice(-2).every((f) => f.v >= L.riding)) { this.ignore('riding'); return; }
    if (since >= 8500 && steps >= L.steps) { this.ignore('walked'); return; }
    if (since < L.verifySecs * 1000) return;
    const v = this.fixes.filter((f) => t - f.t <= 4000).map((f) => f.v).sort((a, b) => a - b), speed = v.length ? v[v.length >> 1] : null;   // null: GPS is lost
    if (speed != null && speed >= L.still) { this.ignore('moving'); return; }
    if (steps == null && !this.still(t)) { this.ignore('moving'); return; }                                   // without a step sensor only a still phone counts
    this.until = t + L.countdown * 1000; this.go('COUNTDOWN');
  }
  ignore(why) { this.finish(why); this.clear(); this.go('ARMED'); }
  finish(outcome) { this.incident = { ...this.incident, outcome, pos: this.last || this.incident.pos }; }

  secondsLeft(t) { return this.state === 'COUNTDOWN' ? Math.max(0, Math.ceil((this.until - t) / 1000)) : 0; }
  /** "I'm safe", in the countdown or later on the help card. */
  safe(t) {
    if (this.state !== 'COUNTDOWN' && this.state !== 'ESCALATED') return;
    if (this.state === 'COUNTDOWN') this.finish('safe');
    this.quietUntil = t + this.L.cooldown * 1000; this.clear(); this.go('ARMED');
  }
  /** "Need help now", or the countdown ran out. Works once for each incident. */
  escalate() { if (this.state !== 'COUNTDOWN') return; this.finish('sent'); this.go('ESCALATED'); }
}

/** '98765 43210', '+91-98765-43210' or '098765 43210' as '+919876543210', or null. Mobile numbers only: a landline gets no SMS. */
export function indianMobile(text = '') {
  const d = String(text).replace(/[\s().-]/g, ''), m = d.match(/^(?:\+?91|0)?([6-9]\d{9})$/);
  return m ? `+91${m[1]}` : null;
}
export const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const ready = (p) => !!(p?.name?.trim() && indianMobile(p.family) && indianMobile(p.store));
/** The profile as it is saved, with only what is needed. */
export const cleanProfile = (p = {}) => ({ name: String(p.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 30), family: indianMobile(p.family) || '', store: indianMobile(p.store) || '', blood: BLOOD.includes(p.blood) ? p.blood : '', mine: indianMobile(p.mine) || '' });   // mine: the rider's own number, only for the test SMS

const ageText = (s, hi) => (s < 90 ? `${Math.round(s)} ${hi ? 'सेकंड' : 's'}` : `${Math.round(s / 60)} ${hi ? 'मिनट' : 'min'}`);
/** The SMS: short, and useful to someone who does not know the app. test: says so first, for a live test. */
export function buildEmergencyPayload({ lat, lng, accuracy, gpsAgeSec, trailName, batteryPct, profile, time = new Date(), lang = 'en', test = false }) {
  const hi = lang === 'hi', known = Number.isFinite(lat) && Number.isFinite(lng), old = known && gpsAgeSec > 15;
  const clock = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`, name = profile?.name || (hi ? 'राइडर' : 'A rider');
  const mapsUrl = known ? `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}` : null;
  const facts = [
    known && Number.isFinite(accuracy) ? `±${Math.round(accuracy)} m` : null,
    old ? (hi ? `${ageText(gpsAgeSec, hi)} पुरानी जगह` : `position ${ageText(gpsAgeSec)} old`) : null,
    hi ? `समय ${clock}` : `time ${clock}`,
    Number.isFinite(batteryPct) ? (hi ? `बैटरी ${Math.round(batteryPct)}%` : `battery ${Math.round(batteryPct)}%`) : null,
  ].filter(Boolean).join(', ');
  const text = [
    `${test ? (hi ? 'टेस्ट, असली नहीं। ' : 'TEST, not real. ') : ''}${hi ? `${name}: शायद एक्सीडेंट हुआ है (possible crash)। तुरंत फ़ोन करें।` : `${name}: possible crash. Please call now.`}`,
    mapsUrl || (hi ? 'जगह पता नहीं' : 'Location not known'), facts,
    trailName ? (hi ? `पास में: ${trailName}` : `Near: ${trailName}`) : null,
    profile?.blood ? (hi ? `ब्लड ग्रुप: ${profile.blood}` : `Blood group: ${profile.blood}`) : null,
    hi ? 'TRAILMARK ऐप से अपने आप भेजा गया' : 'Sent automatically by the TRAILMARK app',
  ].filter(Boolean).join('\n');
  return { text, mapsUrl };
}
