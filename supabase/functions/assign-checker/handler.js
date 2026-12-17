import { reply } from '../_shared/http.js';

/** The maker asks for a second person. The server picks them; the maker is never told who. */
export async function handler({ trail_id }, { userId, store }) {
  if (typeof trail_id !== 'string') return reply(400, { error: 'trail_id missing' });
  const t = await store.trail(trail_id);
  if (!t) return reply(404, { error: 'Trail not found' });
  if (t.owner !== userId) return reply(403, { error: 'Only the maker can ask for a check' });
  if (t.status === 'checked') return reply(200, { assigned: false, reason: 'Already checked' });
  if (t.status === 'checking') return reply(200, { assigned: true, reason: 'A check is already waiting' });
  await store.expireChecks();
  const who = await store.pickChecker(trail_id);
  return who ? reply(200, { assigned: true }) : reply(200, { assigned: false, reason: 'No one else can check yet. Try again later.' });
}
