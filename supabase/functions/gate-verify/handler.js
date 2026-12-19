import { reply } from '../_shared/http.js';
import { checkCode } from '../_shared/gatecode.js';
import { LIMITS } from '../_shared/limits.js';

/**
 * Checks the gate code a maker typed when recording started, against the gate's secret.
 * It counts only if someone else owns the gate (a maker holding the secret could make any code),
 * and the code's time falls within the recording and is not later than the upload.
 */
export async function handler({ trail_id }, { store }) {
  const t = typeof trail_id === 'string' ? await store.trail(trail_id) : null;
  if (!t) return reply(404, { error: 'Trail not found' });
  const p = t.proof || {}, g = p.gate;
  if (!g?.code || !Number.isFinite(g.at)) return reply(200, { result: 'none' });
  const no = async (result) => { await store.setGateResult(t.id, false); return reply(200, { result }); };
  const skew = LIMITS.clockSkew * 1000, uploaded = new Date(t.created_at).getTime(), latest = Math.min(Date.now(), uploaded || Infinity) + skew;
  if (!Number.isFinite(p.startedAt) || !Number.isFinite(p.endedAt) || p.endedAt < p.startedAt) return no('no_time');
  if (g.at > latest || p.endedAt > latest) return no('future');
  if (g.at < p.startedAt - LIMITS.gateCodeEarly * 1000 || g.at > p.endedAt) return no('outside_recording');
  const gates = await store.gatesFor(t.place, t.gate);
  if (!gates.length) return reply(200, { result: 'no_gate' });
  const others = gates.filter((x) => x.owner !== t.owner);
  if (!others.length) return no('own_gate');
  let ok = false;
  for (const x of others) if (await checkCode(x.secret, g.code, g.at / 1000)) { ok = true; break; }
  await store.setGateResult(t.id, ok);
  return reply(200, { result: ok ? 'ok' : 'wrong' });
}
