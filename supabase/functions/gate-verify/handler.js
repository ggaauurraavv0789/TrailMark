import { reply } from '../_shared/http.js';
import { checkCode } from '../_shared/gatecode.js';

/** Checks the gate code a maker typed when recording started, against the gate's secret. */
export async function handler({ trail_id }, { store }) {
  const t = typeof trail_id === 'string' ? await store.trail(trail_id) : null;
  if (!t) return reply(404, { error: 'Trail not found' });
  const g = t.proof?.gate;
  if (!g?.code || !Number.isFinite(g.at)) return reply(200, { result: 'none' });
  const gates = await store.gatesFor(t.place, t.gate);
  if (!gates.length) return reply(200, { result: 'no_gate' });
  let ok = false;
  for (const x of gates) if (await checkCode(x.secret, g.code, g.at / 1000)) { ok = true; break; }
  await store.setGateResult(t.id, ok);
  return reply(200, { result: ok ? 'ok' : 'wrong' });
}
