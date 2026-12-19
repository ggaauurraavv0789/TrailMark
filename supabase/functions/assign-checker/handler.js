import { reply } from '../_shared/http.js';
import { samePath } from '../_shared/geo.js';

/** The maker asks for a second person. The server picks them; the maker is never told who. */
export async function handler({ trail_id }, { userId, store }) {
  if (typeof trail_id !== 'string') return reply(400, { error: 'trail_id missing' });
  await store.expireChecks();          // first, so a check that ran out of time does not keep the trail waiting
  const t = await store.trail(trail_id);
  if (!t) return reply(404, { error: 'Trail not found' });
  if (t.owner !== userId) return reply(403, { error: 'Only the maker can ask for a check' });
  if (t.status === 'checked') return reply(200, { assigned: false, reason: 'Already checked' });
  if (t.status === 'checking') return reply(200, { assigned: true, reason: 'A check is already waiting' });
  // No points for a near-copy of a path shared earlier or already checked (even if that trail was deleted since).
  const copy = (await store.pathsNear(t)).some((o) => samePath(t.line, o.line));
  const who = await store.pickChecker(trail_id, !copy);
  if (!who) return reply(200, { assigned: false, reason: 'No one else can check yet. Try again later.' });
  return reply(200, copy ? { assigned: true, points: false, reason: 'This path nearly matches a trail already shared, so it earns no points. It can still be checked.' } : { assigned: true, points: true });
}
