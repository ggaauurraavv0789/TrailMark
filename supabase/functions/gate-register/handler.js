import { reply } from '../_shared/http.js';
import { newSecret } from '../_shared/gatecode.js';
import { privacyProblem } from '../_shared/privacy.js';

/** A guard's phone registers a gate. The secret is made here, stored here, and sent back once so the phone can show codes offline. */
export async function handler({ place, gate }, { userId, store }) {
  for (const [k, v] of [['place', place], ['gate', gate]]) {
    if (typeof v !== 'string' || !v.trim() || v.length > 60) return reply(400, { error: `${k} missing` });
    const p = privacyProblem(v); if (p) return reply(400, { error: p });
  }
  const secret = newSecret();
  const { id } = await store.insertGate({ owner: userId, place: place.trim(), gate: gate.trim(), secret });
  return reply(200, { id, secret });
}
