// An unfinished recording: turning it into something that can be stored, and back.
import { Track, metres } from './geo.js';
import { LIMITS } from './limits.js';

/** The light part, saved every few seconds. Photos and clips are saved apart (see saveDraft in trails.js). */
export const draftOf = (rec, { step, names, sourceTag, gateProof, steps }) => ({ id: rec.id, step, names, sourceTag, gateProof, steps, startedAt: rec.startedAt, lastAt: rec.lastAt, gapMs: rec.gapMs, raw: rec.raw, wifi: rec.wifi });

/** Rebuilds the recording from a draft. The path is worked out again from the raw readings, so it is the same path. */
export function recFrom(d, now = Date.now()) {
  const track = new Track(); for (const f of d.raw || []) track.add(f);
  return { id: d.id, track, raw: [...(d.raw || [])], startedAt: d.startedAt, lastAt: now, gapMs: (d.gapMs || 0) + Math.max(0, now - d.lastAt), steps0: 0, stepsBefore: d.steps ?? null, wifi: d.wifi || {}, back: track.points.length > 0 };
}

/**
 * Should this reading be added? After a reopen the rider may be somewhere else, and a straight line to there is not a path
 * anyone walked. So nothing is added until they are back where it stopped. Returns { add, away } (away: metres still to go).
 */
export function goesOn(rec, f) {
  if (!rec.back) return { add: true, away: 0 };
  const away = metres(rec.track.points.at(-1), f);
  if (f.acc <= LIMITS.maxAcc && away <= LIMITS.resumeNear) { rec.back = false; return { add: true, away: 0, joined: true }; }
  return { add: false, away };
}

/** Seconds spent recording, without the time the app was closed. */
export const recSecs = (rec, until = Date.now()) => Math.max(0, Math.round((until - rec.startedAt - (rec.gapMs || 0)) / 1000));
export const draftLength = (d) => recFrom(d).track.length;
