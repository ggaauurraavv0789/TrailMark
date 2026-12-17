import { reply } from '../_shared/http.js';
import { isActive } from '../_shared/reportrules.js';
import { nearPoint } from '../_shared/nearby.js';

/** Someone else says a report is still there (yes) or gone (no). They must be near the place now, by their recent GPS. */
export async function handler({ report_id, yes, fixes }, { userId, store }) {
  if (typeof yes !== 'boolean') return reply(400, { error: 'Say yes or no' });
  const r = typeof report_id === 'string' ? await store.report(report_id) : null;
  if (!r) return reply(404, { error: 'Report not found' });
  if (r.by === userId) return reply(403, { error: 'You reported this, so someone else must confirm it' });
  const answers = await store.answersFor(r.id), at = (x) => new Date(x).getTime();
  const state = { kind: r.kind, createdAt: at(r.created_at), confirms: answers.filter((a) => a.yes).map((a) => ({ by: a.by, at: at(a.at) })), clears: answers.filter((a) => !a.yes).map((a) => ({ by: a.by, at: at(a.at) })) };
  if (!isActive(state)) return reply(409, { error: 'This report has ended' });
  const near = nearPoint(fixes, r.pos);
  if (!near.ok) return reply(403, { error: near.error });
  await store.saveAnswer({ report_id: r.id, by: userId, yes, at: new Date().toISOString(), dist_m: near.dist });
  return reply(200, { ok: true });
}
