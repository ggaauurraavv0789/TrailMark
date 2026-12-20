// Another rider's walk can check a new trail without the server picking them. The server decides; this file sends the walk,
// and keeps it on the phone while there is no internet.
import { get, set } from './db.js';
import { getTrail, saveTrail, account } from './trails.js';
import { metres } from './geo.js';
import { LIMITS } from './limits.js';
import { provesWalk, secondPersonCheck } from './checks.js';
import { serverReady, verifyWalk } from './server.js';

const KEY = 'pendingVerify', WEEK = 7 * 864e5, TOO_OLD = 'This walk is too old to count';
let kv = { get, set };
/** Tests pass an in-memory store. */
export const useQueue = (s) => { kv = s; };

/**
 * Can this walk still count, judged by what has happened so far? Used for the chip, so it says no whenever it is not sure.
 * At the end the whole check runs.
 */
export function stillCounts(trail, raw, steps, { arrived = false, by = 'x', account: acct = null } = {}) {
  if (!trail || steps == null || steps <= 0 || !raw.length || raw.some((f) => f.mock)) return false;
  const from = raw.findIndex((f) => f.acc <= LIMITS.maxAcc && metres(f, trail.line[0]) <= LIMITS.confirmStart);
  if (from < 0) return false;
  if (arrived) { const r = secondPersonCheck(trail, by, raw, steps, undefined, { account: acct }); return r.counted && provesWalk(r.check); }
  const good = raw.slice(from).filter((f) => f.acc <= LIMITS.maxAcc);
  return good.every((f, i) => !i || f.t - good[i - 1].t <= LIMITS.maxGap * 1000);
}

/** What the server's answer means for the trail on this phone. A walk it does not allow is not a check here either. */
export function applyAnswer(t, by, r, at = Date.now()) {
  const { serverCheck: _, ...rest } = t, without = (t.checks || []).filter((c) => c.by !== by);
  if (r.offline) return { ...t, serverCheck: { pending: true, at } };
  if (r.ok) return { ...rest, serverStatus: 'checked', serverCheck: { ok: true, points: r.points !== false, at } };
  if (r.reason === 'checked') return { ...rest, serverStatus: 'checked' };
  if (r.reason === 'missing') return rest;                       // a trail shared only as a file
  if (r.reason) return { ...rest, checks: without, serverCheck: { refused: r.error, at } };
  return { ...rest, checks: without, serverCheck: { ok: false, cover: r.cover, at } };
}

/** Sends a walk that passed on this phone. Without internet it waits here. Returns the trail to save. */
export async function sendWalk(t, by, walk) {
  const r = await verifyWalk(t.id, walk);
  if (!r.offline) return applyAnswer(t, by, r);
  const all = await kv.get(KEY, []);
  await kv.set(KEY, [...all.filter((x) => x.id !== t.id), { id: t.id, by, walk, account: await account(), at: Date.now() }]);
  return t.onServer || t.fromServer ? applyAnswer(t, by, r) : t;    // nothing is promised for a trail that may not be on the server
}

let busy = null;
/** Sends the walks that were waiting. Runs when the app opens and when the internet comes back. */
export const sendWaiting = () => (busy ||= flush().finally(() => { busy = null; }));
async function flush() {
  if (!serverReady) return;
  const who = await account();
  for (const x of await kv.get(KEY, [])) {
    const old = Date.now() - x.at > WEEK;
    if (!old && x.account !== who) continue;                       // only the person who walked it
    const r = old ? { reason: TOO_OLD, error: TOO_OLD } : await verifyWalk(x.id, x.walk);
    if (r.offline) return;
    const t = await getTrail(x.id); if (t) await saveTrail(applyAnswer(t, x.by, r));
    await kv.set(KEY, (await kv.get(KEY, [])).filter((y) => y.id !== x.id || y.at !== x.at));
  }
}
