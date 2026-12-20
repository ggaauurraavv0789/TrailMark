import { reply } from '../_shared/http.js';
import { secondPersonCheck, provesWalk } from '../_shared/checks.js';
import { samePath } from '../_shared/geo.js';

const isFix = (f) => f && Number.isFinite(f.lat) && Number.isFinite(f.lng) && Number.isFinite(f.acc) && Number.isFinite(f.t);
const DAY = 864e5, WHY = {
  missing: 'This trail is not on the server', own: 'You cannot check your own trail', same_phone: 'This trail was made on the same phone', no_phone: 'The maker must ask for a check again in the newest app',
  checked: 'This trail is already checked', busy: 'The server already picked someone to check this trail', pair_limit: 'You two can check each other only once in 7 days', day_limit: 'You can check at most 3 trails a day',
};

/** Someone who is not the maker walked a new trail. The server runs every check again itself, and all must pass. */
export async function handler({ trail_id, raw, steps, wifi, phone }, { userId, store }) {
  if (typeof trail_id !== 'string') return reply(400, { error: 'trail_id missing' });
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 20000 || !raw.every(isFix)) return reply(400, { error: 'The walk is missing or damaged' });
  const mark = typeof phone === 'string' ? phone : null, no = (s) => reply(409, { error: WHY[s] || WHY.missing, reason: s });
  const state = await store.verifyState(trail_id, userId, mark); if (state !== 'yes') return no(state);
  const now = Date.now(); if (raw.at(-1).t > now + 5 * 60e3 || raw[0].t < now - 7 * DAY) return reply(409, { error: 'This walk is too old to count', reason: 'old' });
  const t = await store.trail(trail_id);
  const hashes = (x) => (Array.isArray(x) ? x.filter((h) => typeof h === 'string' && /^[0-9a-f]{12}$/.test(h)).slice(0, 15) : []);
  const r = secondPersonCheck({ ...t, createdBy: t.owner, wifi: t.proof?.wifi ?? null }, userId, raw, Number.isFinite(steps) ? steps : null, now, { wifi: wifi ? { gate: hashes(wifi.gate), tower: hashes(wifi.tower) } : null });
  if (!r.counted) return no('own');
  const result = { cover: r.check.cover, checks: r.check.checks };
  if (!provesWalk(r.check)) return reply(200, { ok: false, ...result });
  const copy = (await store.pathsNear(t)).some((o) => samePath(t.line, o.line));          // a near-copy of another path earns nothing
  const done = await store.recordVerification(trail_id, userId, mark, !copy, { ...result, walker: true });
  return done === 'yes' ? reply(200, { ok: true, points: !copy, ...result }) : no(done);
}
