// Copied from src/lib by scripts/sync-server.mjs. Edit the original, then run npm run sync:server.
// The second-person check. Only someone other than the maker can check a trail.
import { confirms, metres } from './geo.js';
import { LIMITS } from './limits.js';
import { wifiCheck } from './wifi.js';

/** The part of a walk from the first good reading at the gate, so riding to the gate does not count against it. */
export function fromGate(raw, gate) {
  const i = raw.findIndex((f) => f.acc <= LIMITS.maxAcc && metres(f, gate) <= LIMITS.confirmStart);
  return i < 0 ? raw : raw.slice(i);
}

/** Runs confirms() for a follower. Returns { counted:false, reason } when the walk can never count. */
export function secondPersonCheck(trail, by, raw, steps, at = Date.now(), { pretend = false, wifi = null } = {}) {
  if (trail.demo) return { counted: false, reason: 'demo' };
  if (pretend) return { counted: false, reason: 'pretend' };            // demo GPS never checks a trail
  if (!by || !trail.createdBy || by === trail.createdBy) return { counted: false, reason: 'own' };
  const r = confirms(trail.line, fromGate(raw, trail.line[0]), steps);
  // Wi-Fi is added after the result is decided, so it can support a check but never fail one.
  const any = (w) => (w?.gate?.length || 0) + (w?.tower?.length || 0) > 0;
  const checks = any(trail.wifi) || any(wifi) ? [...r.checks, wifiCheck(trail.wifi, wifi)] : r.checks;
  return { counted: true, check: { by, at, ok: r.ok, cover: Math.round(r.cover * 100) / 100, checks } };
}

/** Adds or replaces one person's check. A check by the maker is ignored. */
export function addCheck(trail, check) {
  if (!check?.by || check.by === trail.createdBy || trail.demo) return trail;
  return { ...trail, checks: [...(trail.checks || []).filter((c) => c.by !== check.by), check] };
}

/** Joins checks from two copies of the same trail, keeping each person's latest. */
export function mergeChecks(a = [], b = []) {
  const m = new Map();
  for (const c of [...a, ...b]) { const old = m.get(c.by); if (!old || c.at > old.at) m.set(c.by, c); }
  return [...m.values()];
}
