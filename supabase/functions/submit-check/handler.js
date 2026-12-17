import { reply } from '../_shared/http.js';
import { secondPersonCheck } from '../_shared/checks.js';

const isFix = (f) => f && Number.isFinite(f.lat) && Number.isFinite(f.lng) && Number.isFinite(f.acc) && Number.isFinite(f.t);

/** The chosen checker sends their walk. The server reruns confirms() itself and settles the points. */
export async function handler({ assignment_id, raw, steps, wifi }, { userId, store }) {
  if (typeof assignment_id !== 'string') return reply(400, { error: 'assignment_id missing' });
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 20000 || !raw.every(isFix)) return reply(400, { error: 'The walk is missing or damaged' });
  const a = await store.assignment(assignment_id);
  if (!a || a.checker !== userId) return reply(403, { error: 'This check was not given to you' });
  if (a.state !== 'open') return reply(409, { error: `This check is already ${a.state}` });
  if (new Date(a.expires_at) < new Date()) { await store.expireChecks(); return reply(409, { error: 'This check has expired' }); }
  const t = await store.trail(a.trail_id);
  const hashes = (x) => (Array.isArray(x) ? x.filter((h) => typeof h === 'string' && /^[0-9a-f]{12}$/.test(h)).slice(0, 15) : []);
  const walkWifi = wifi ? { gate: hashes(wifi.gate), tower: hashes(wifi.tower) } : null;
  const r = secondPersonCheck({ ...t, createdBy: t.owner, wifi: t.proof?.wifi ?? null }, userId, raw, Number.isFinite(steps) ? steps : null, Date.now(), { wifi: walkWifi });
  if (!r.counted) return reply(403, { error: 'You cannot check your own trail' });
  const result = { cover: r.check.cover, checks: r.check.checks };
  await store.recordCheck(a.id, r.check.ok, result);
  return reply(200, { ok: r.check.ok, ...result });
}
