// Copied from src/lib by scripts/sync-server.mjs. Edit the original, then run npm run sync:server.
// Is a person really near a place right now? Judged from the last GPS readings their phone sent.
// Shared by the app (to answer quickly) and the server (which decides). A hidden fake GPS app can still fool it.
import { metres } from './geo.js';
import { LIMITS } from './limits.js';

/**
 * fixes: [{ lat, lng, acc, t, mock }], newest last. distanceTo(fix) gives metres to the place.
 * Needs a few recent, accurate readings, no fake GPS, and the newest ones all within `within` metres.
 */
export function presence(fixes, distanceTo, { within, fresh, now = Date.now() }) {
  const list = (Array.isArray(fixes) ? fixes : []).slice(-LIMITS.nearKeep)
    .filter((f) => f && [f.lat, f.lng, f.acc, f.t].every(Number.isFinite));
  if (list.some((f) => f.mock)) return { ok: false, error: 'A fake GPS app was on' };
  const good = list.filter((f) => f.acc <= LIMITS.nearAcc && f.t <= now + LIMITS.clockSkew * 1000 && f.t >= now - fresh * 1000);
  if (good.length < LIMITS.nearFixes) return { ok: false, error: 'Not enough recent, accurate GPS readings. Wait a few seconds outside and try again.' };
  const far = Math.max(...good.slice(-LIMITS.nearFixes).map(distanceTo));
  if (!(far <= within)) return { ok: false, error: `Go within ${within} m of the place to answer`, dist: Math.round(far) };
  return { ok: true, dist: Math.round(far) };
}

/** Near one point, now: for answering a report. */
export const nearPoint = (fixes, pos, now = Date.now()) => presence(fixes, (f) => metres(f, pos), { within: LIMITS.reportNear, fresh: LIMITS.nearFresh, now });
