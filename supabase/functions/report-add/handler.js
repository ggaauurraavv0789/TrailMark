import { reply } from '../_shared/http.js';
import { Line } from '../_shared/geo.js';
import { LIMITS } from '../_shared/limits.js';
import { validChoice } from '../_shared/reportrules.js';
import { presence } from '../_shared/nearby.js';

export const DAILY_LIMIT = 20;

/**
 * A rider reports a closed path or a hazard on a shared trail. Fixed choices only.
 * The place is worked out here from the distance along the path, and the rider's recent GPS must show them on that path.
 */
export async function handler({ trail_id, id, kind, what, at_m, fixes }, { userId, store }) {
  if (typeof id !== 'string' || id.length < 8 || id.length > 64) return reply(400, { error: 'Bad report id' });
  if (!validChoice(kind, what)) return reply(400, { error: 'Pick one of the choices' });
  const t = typeof trail_id === 'string' ? await store.trail(trail_id) : null;
  if (!t) return reply(404, { error: 'Trail not found' });
  const line = new Line(t.line);
  if (!Number.isFinite(at_m) || at_m < 0 || at_m > line.len + 5) return reply(400, { error: 'The place must be on the path' });
  const here = presence(fixes, (f) => line.near(f).off, { within: LIMITS.reportOnPath, fresh: LIMITS.reportFresh });
  if (!here.ok) return reply(403, { error: here.error.startsWith('Go within') ? `Reports can be sent only from the path (within ${LIMITS.reportOnPath} m)` : here.error });
  if ((await store.countReports(userId, Date.now() - 86400e3)) >= DAILY_LIMIT) return reply(429, { error: 'Too many reports today' });
  if (await store.report(id)) return reply(409, { error: 'This report was already sent' });
  const pos = line.at(at_m);
  await store.insertReport({ id, trail_id: t.id, kind, what, at_m: Math.round(at_m), pos: { lat: pos.lat, lng: pos.lng }, by: userId });
  return reply(200, { id, pos });
}
